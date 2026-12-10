# Core

`crates/morecode-core`: the store, progress, drafts, stars, custom cases, settings, the scheduler and
machine resources. It knows nothing of HTTP, Python or the sandbox.

## Decisions

- **D3.** Progress, history, drafts, stars, custom cases and settings live in SQLite (`morecode.db`,
  WAL). Index tables rebuild from the packs; user tables get versioned migrations and a daily backup
  copy.
- **D8.** Workers and a memory budget are a scheduler admission rule: a run starts only when a worker
  and its memory are free, and a problem that needs more memory takes several slots. Neither setting
  can exceed what the machine has (in Docker, the container's limits); the server refuses higher
  values from every door.

## The store

Module `morecode_core::store`. All SQL in MoreCode lives here; everything else calls the typed
functions on `Store`. The store has no route, command or tool of its own, so it adds nothing to
`docs/parity.json`: the features built on it do.

### Where the data lives

`DataDir::from_env()`: `$MORECODE_HOME`, else `$XDG_DATA_HOME/morecode`, else
`~/.local/share/morecode`. Empty variables count as unset. A relative `MORECODE_HOME` is an error
(`StoreError::RelativeDataDir`); a relative `XDG_DATA_HOME` is ignored, as the XDG spec says. The
store creates the data directory and `backups/` with mode `0700`; an existing one keeps its mode.

```
<data dir>/
  morecode.db                              the database (WAL: also -wal and -shm while open)
  packs/<pack>/                            the user's problem packs (see catalog.md)
  backups/morecode-YYYY-MM-DD.db           daily copies of the user tables, newest 7 kept
  backups/morecode-before-vN-YYYY-MM-DD-HHMMSS.db
                                           the copy taken before migrating away from version N
                                           (UTC; -2, -3… added if the name is taken)
```

### Tables

Times are milliseconds since the Unix epoch (UTC). Durations carry their unit in the column name.

| Table | Kind | Columns |
|---|---|---|
| `submissions` | user | `id` (only grows), `slug`, `language`, `mode` (`run`/`submit`), `code`, `verdict`, `passed`, `total`, `runtime_ns`, `memory_kb`, `ref_ratio`, `error` (why no case ran: a syntax error, a sandbox failure), `created_at` |
| `submission_cases` | user | `submission`, `case_index` (run order), `name`, `verdict`, `time_ns`, `memory_kb`, `input`, `expected`, `output`, `stderr` |
| `progress` | user | `slug`, `status` (`todo`/`attempted`/`solved`), `starred`, `best_submission`, `solved_at`, `time_spent_ms` |
| `drafts` | user | `slug`, `language`, `code`, `updated_at` |
| `custom_cases` | user | `id`, `slug`, `input` (JSON array of arguments), `expected` (one JSON value; none: run without checking), `origin` (`typed`/`kept`), `source_submission`, `created_at` |
| `settings` | user | `key`, `value` (one JSON value; `set_setting` refuses anything else), `updated_at` |
| `problems` | index | `slug`, `pack`, `position` (display order in the pack), `title`, `title_folded` (lowercase, for search and sorting), `topic_list` (the topics again, as a JSON array, so listing needs no query per problem), `difficulty` (`easy`/`medium`/`hard`), `limits` (JSON), `hash` |
| `problem_topics` | index | `slug`, `topic` |
| `problems_fts` | index | FTS5 over `title`, kept in step with `problems` by triggers |

**No user table refers to an index table**, so the index can be dropped and rebuilt at any time
without touching user data. Verdicts are stored as the judge names them; the store does not
interpret them. `Store::problems()` lists problems in display order: by pack, then `position`
(the order of the pack's optional `problems = [...]` list in `pack.toml`, #3), then slug. Which
settings exist, and their limits (D8), belong to the settings feature.

`Store::submissions(slug, limit)` lists history **newest first**, of one problem or of all, at most
`limit` rows (the newest). One problem's history reads `submissions_by_slug` and all of it reads
the id, so neither scans nor sorts; a test checks both query plans.

`Store::search_problems(query)` is the problem list: the index joined with `progress` and the best
submission, filtered and sorted ([`catalog.md`](catalog.md#search)). The catalog is what fills the
index, and `DataDir::packs_dir()` (`<data dir>/packs`) is where it looks for the user's packs.

### Opening

`Store::open(dir)` (or `Store::open_with_clock(dir, clock)`), in this order:

1. Refuse a database whose `user_version` is newer than `LATEST_VERSION`, without changing it
   (`StoreError::SchemaTooNew`). A file that is not SQLite is refused the same way.
2. `journal_mode = WAL`, `synchronous = FULL`, a 10 s busy timeout. SQLite's busy handler does
   not cover the switch to WAL, so when several connections open a new database at once it is
   retried on `SQLITE_BUSY` for up to the same 10 s.
3. If an existing database needs migrating, write a fresh
   `backups/morecode-before-vN-<date>-<HHMMSS>.db` (a new name every time: an existing copy is
   never reused or overwritten), then run every pending migration and the `user_version` bump in
   **one** write transaction, with foreign keys off; `PRAGMA foreign_key_check` runs after each
   migration, inside the transaction, and a row left pointing nowhere rolls everything back
   (`StoreError::ForeignKeyViolation`).
4. `foreign_keys = ON`.
5. If any index table is missing, or `index_meta.version` differs from the build's, drop them all
   and create them empty. `OpenReport::index_recreated` tells the catalog to refill.

`Store::open_report()` says what happened. A `Store` is one connection: `Send`, not `Sync`. Share it
behind a mutex, or open one per thread; WAL lets them read while one writes, and writes wait for
each other up to the busy timeout.

### Migrations

`crates/morecode-core/src/store/migrations/NNNN_*.sql`, listed in `migrations.rs`. Forward-only:
to change a user table, append a migration; never edit or reorder a released one. No statement of
a migration may start with `BEGIN`, `COMMIT`, `END`, `ROLLBACK`, `SAVEPOINT`, `RELEASE`, `VACUUM`,
`PRAGMA`, `ATTACH` or `DETACH` (a test checks): the runner owns the transaction, the version and
the pragmas. A trigger's `CREATE TRIGGER … BEGIN … END` body is allowed. Version 1 creates the
user tables.

Foreign keys are off while migrations run because SQLite cannot turn them off inside a
transaction, and with them on, its recipe for changing a table (create `t_new`, copy the rows,
drop `t`, rename `t_new` to `t`) would cascade the drop: dropping `submissions` would empty
`submission_cases` and clear `progress.best_submission`. Use that recipe freely; the check after
each migration catches a copy that lost rows.

The index tables are not migrated. To change their layout, edit `index.rs` and bump
`INDEX_VERSION`; every database rebuilds its index on the next open.

### Backups

`Store::daily_backup()` writes `backups/morecode-<today UTC>.db` unless it exists, then deletes
every daily copy but today's and the newest 6 others (`KEEP_DAILY` is 7); today's is kept even if
a wrong clock once left copies dated in the future. Files with any other name are left alone.
`serve` is to call it at start-up and once a day while running (#34).

Each copy is made with SQLite's online backup API in **one step**: one read transaction, so the
copy is a consistent snapshot while other connections keep writing (WAL). Copying a few pages per
step would restart after every write from another connection and, under steady writes, never
finish. A busy or locked step is retried for up to the busy timeout, then the backup fails with
`StoreError::BackupBusy` rather than hang.

The copy goes into a `.partial` file of its own (`morecode-<pid>-<n>.partial`, so simultaneous
backups never share one), is stripped of the index tables, switched to `journal_mode = DELETE`,
vacuumed, checked with `PRAGMA quick_check` and synced, and only then hard-linked to its final name
(renamed on a file system without hard links). Linking never replaces a file: when two
`daily_backup()` calls race, one publishes today's copy and the other returns `None`.

To restore: quit MoreCode; move `morecode.db`, `morecode.db-wal` and `morecode.db-shm` aside (to a
folder of their own, not deleted: they are the newest data you have if the restore goes wrong);
copy the backup to `morecode.db`; start MoreCode. The index is rebuilt from the packs.

### Time

Every timestamp the store writes comes from a `Clock`. `SystemClock` is the real one; tests pass a
`ManualClock` and move it (`advance`, `advance_days`), which is how the daily backup is tested.
Backup dates are UTC.

### Testing against the store

```rust
let tmp = tempfile::TempDir::new()?;
let clock = Arc::new(ManualClock::at(Date::new(2026, 12, 10).unwrap()));
let store = Store::open_with_clock(DataDir::new(tmp.path()), clock.clone())?;
```

Never open the real data directory in a test.

## Progress

Module `morecode_core::progress`: the rules for what the user does; its SQL is in the store. Progress
is keyed by slug, and a problem that leaves its pack keeps it, so only the functions that need the
problem (starter code, signature) take the catalog or the `pack::Problem`.

### Status and best submission

Not started (`todo`) → `attempted` on the first Run or Submit, whatever its verdict → `solved` on the
first accepted **Submit** (a Run tries only some cases). It never goes back. `solved_at` is the time
of that first solve. Drafts, stars and the timer change no status.

The verdict that passes is `progress::ACCEPTED` (`"accepted"`), for a submission and for one case.

`best_submission` is the fastest accepted Submit by `runtime_ns`. A tie keeps the earlier one; a
submission without a runtime counts as slower than any timed one.

### One change, one statement

`progress::record_submission` writes the submission, its cases and the progress in **one write
transaction** (`Store::record_submission`). Stars and time spent are single upserts that name only
their own column. So two connections cannot undo each other's changes; `Store::save_progress`,
which replaces the whole row, is for tests and no feature calls it.

### Test cases

A custom case is checked against the problem's signature when it is added
(`pack::Signature::decode_args`, and the checker's `expected` type) and stored in canonical form:
`input` is the JSON array of arguments, `expected` one JSON value. Under the `custom` checker,
`expected` is any JSON. A bad case is refused with every reason, and nothing is stored.

`keep_case` copies a failing case of a recorded Run or Submit, with the `expected` the run recorded,
if any. That reads `submission_cases`, so whoever records a run writes each case's `input` as the
whole JSON array of arguments and its `expected` (from the pack or the reference) as one JSON value,
neither of them cut short.

`run_cases(store, problem)` gives a Run its cases: the problem's examples in the order it names
them, then the custom cases, oldest first. Each is a `RunCase` whose `source.name()` (`pack:3`,
`custom:7`) is the name to record its result under. A custom case that no longer fits a changed
signature is not run: it is returned in `skipped` with the reason, and stays stored.

### What the doors expose

None of these has a route, command or tool yet: #16 (API), #23 (CLI) and #24 (MCP) add them and mark
`docs/parity.json`. A route should answer "unknown problem" itself (`Catalog::problem`) where the
function takes only a slug.

| `parity.json` feature | Functions in `progress` |
|---|---|
| `draft` | `load_draft` (the draft, else the starter), `save_draft`, `reset_draft` |
| `run`, `submit` | `run_cases` (Run), `record_submission` (both) |
| `history`, `submission` | `history`, `submission` |
| `cases` | `custom_cases`, `add_case`, `keep_case`, `delete_case` |
| `progress` | `of`, `Store::all_progress` (not started ones: `Catalog::search`) |
| `stars` | `set_star`, `starred` (and `Catalog::search` with `starred`) |
| none yet | `add_time_spent`, `time_spent`, in whole seconds, saturating |
