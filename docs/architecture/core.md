# Core

`crates/morecode-core`: the store, progress, drafts, stars, custom cases, settings, the scheduler and
machine resources. It knows nothing of HTTP, Python or the sandbox.

## Decisions

- **D3.** Progress, history, drafts, stars, custom cases and settings live in SQLite (`morecode.db`,
  WAL). Index tables rebuild from the packs; user tables get versioned migrations and a daily backup
  copy.
- **When a problem comes back is worked out, never stored** (#328): from its Submits, what was opened
  and the dates set by hand, [each time it is asked](#reviews). So the rules may change and lose
  nothing, and what was solved before they existed takes part.
- **D8.** Workers and a memory budget are a scheduler admission rule: a run starts only when a worker
  and its memory are free, and a problem that needs more memory takes several slots. Both follow from
  what the machine has (in Docker, the container's limits); nobody sets them. A Submit runs alone.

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
  backups/morecode-before-restore-YYYY-MM-DD-HHMMSS.db
                                           the copy taken before a restore (the same way)
  backups/morecode-before-reset-YYYY-MM-DD-HHMMSS.db
                                           the copy taken before all progress is reset (the same way)
```

None of the three kinds of `before-` copy is ever deleted automatically.

### Tables

Times are milliseconds since the Unix epoch (UTC). Durations carry their unit in the column name.

| Table | Kind | Columns |
|---|---|---|
| `submissions` | user | `id` (only grows), `slug`, `language`, `mode` (`run`/`submit`), `code`, `verdict`, `passed`, `total`, `runtime_ns`, `memory_kb`, `ref_ratio`, `error` (why no case ran: a syntax error, a sandbox failure), `solve_time_seconds` (an accepted Submit's elapsed time; `NULL` otherwise), `created_at` |
| `submission_cases` | user | `submission`, `case_index` (run order), `name`, `verdict`, `time_ns`, `memory_kb`, `input`, `expected`, `output`, `stderr`, `message` (why it did not pass: the traceback, the checker's reason or the limit) |
| `progress` | user | `slug`, `status` (`todo`/`attempted`/`solved`), `starred`, `best_submission`, `solved_at`, `time_spent_ms` (kept from an older version; nothing reads it) |
| `drafts` | user | `slug`, `language`, `code`, `updated_at` |
| `custom_cases` | user | `id`, `slug`, `input` (JSON array of arguments), `expected` (one JSON value; none: run without checking), `origin` (`typed`/`kept`), `source_submission`, `created_at` |
| `settings` | user | `key`, `value` (one JSON value; `set_setting` refuses anything else), `updated_at`. `agent_last_use` is `{client, tool, at}`, the [last use by an agent](cli-mcp.md#the-last-use-by-an-agent) (`record_agent_use`, `last_agent_use`): only the latest, each name cut to 100 characters without control characters |
| `sets` | user (legacy) | `id` (only grows), `title`, `description`, `created_at`: the removed lists feature of 0.4, kept by migration 3; nothing in this build reads or writes it, and backups copy it so going back to 0.4 loses nothing |
| `set_items` | user (legacy) | `set_id`, `slug`, `position` (from 0 without gaps): a slug once in a set; deleted with its set; kept and copied as `sets` is |
| `review_dates` | user | `id`, `slug`, `choice` (`day`/`never`/`auto`), `day` (`YYYY-MM-DD` where the user is; only with `day`), `set_at`: each choice [made by hand](#a-date-set-by-hand), one row each |
| `attempt_events` | user | `id`, `slug`, `what` (`review_started`/`hint`/`solution`/`submission`: what was started or opened), `made_at` (only with `submission`: when the code that was opened was recorded), `at` |
| `not_run` | user | `id` (only grows), `slug`, `language`, `code`, `created_at`: code that was in the editor and [never run](#code-that-was-never-run) |
| `lesson_reads` | user | `id` (only grows), `slug`, `read_at`: one row each time a wiki page is [marked read](#lesson-read-marks); no foreign key, and no index table is read to write it |
| `quiz_attempts` | user | `id` (only grows), `quiz` (the quiz's slug), `answers` (a JSON array: the choice picked for each question, from 0), `score` (how many were right, at most `questions`), `questions` (how many the quiz had then, at least 1), `taken_at`: one row each time a [quiz](#quizzes) is taken to the end; no foreign key |
| `card_sessions` | user | `id` (only grows), `subject`, `topic` (the deck's topic as a slug; NULL for a session of every due card of the subject), `part` (the wiki page's slug its cards come from; NULL for a whole deck or subject, and then `topic` must be NULL or the cards whole), `every_card` (0 or 1; always 0 with no topic), `cards` (the ids it started with, a JSON array in the order to show them), `started_at`: a [flashcard session](#flashcards) |
| `card_answers` | user | `id` (only grows), `session` (deleted with it), `card` (the card's id; no foreign key), `right` (0 or 1), `at`: each answer to a card, one row each |
| `problems` | index | `slug`, `pack`, `position` (display order in the pack), `title`, `title_folded` (lowercase, for search and sorting), `topic_list` (the topics as a JSON array, in the pack's order, the main one first, so listing needs no query per problem), `difficulty` (`easy`/`medium`/`hard`), `limits` (JSON), `hash`, `subject` (its pack's) |
| `problem_topics` | index | `slug`, `topic`, for the topic filter; it has no order |
| `problems_fts` | index | FTS5 over `title`, kept in step with `problems` by triggers |
| `wiki_pages` | index | FTS5 over the wiki pages' `name` (the topic and the title), with `name_folded`, `slug`, `pack`, `subject`, `title`, `topic_list` and `overview` kept unindexed beside it; `rowid` is a page's place in the index ([the wiki](catalog.md#the-wiki)) |

**No user table refers to an index table**, so the index can be dropped and rebuilt at any time
without touching user data. Verdicts are stored as the judge names them; the store interprets none
but `accepted`, to decide whether a submission keeps its solve time. `Store::problems()` lists
problems in display order: by pack, then `position`
(the order of the pack's optional `problems = [...]` list in `pack.toml`, #3), then slug. Which
settings exist, and what they may be, belong to the settings feature. A database from 0.3.0 or
before may also hold `workers`, `memory_budget_mb`, `calibration` and `reference_time.<slug>`, which
nothing reads any more (#301).
`Store::set_settings` writes several keys in one transaction.

`Store::submissions(slug, limit)` lists history **newest first**, of one problem or of all, at most
`limit` rows (the newest). One problem's history reads `submissions_by_slug` and all of it reads
the id, so neither scans nor sorts; a test checks both query plans.

The problem list is the index joined with `progress` and the best submission, filtered and sorted
([`catalog.md`](catalog.md#search)); only `Catalog::search` calls it, since it resolves a `set`
filter. The catalog is what fills the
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
user tables; version 2 adds `submission_cases.message`, which stays empty for cases recorded before
it; version 3 adds `sets` and `set_items`, kept though nothing reads or writes them now; version 4
adds `submissions.solve_time_seconds`, which
stays `NULL` for a submission recorded before it and for every submission that is not an accepted
Submit; version 5 adds `review_dates`, `attempt_events` and `not_run`, and the index
`submits_by_slug`, which holds all the [review queue](#reviews) reads of a Submit; version 6 adds
`lesson_reads`, empty for a store that had none; version 7 adds `quiz_attempts`, likewise; version 8
adds `card_sessions` and `card_answers` ([flashcards](#flashcards)), likewise; version 9 lets a
session name no topic (a section's, S9), making both tables again with every row, its id and each
table's high-water mark of ids kept, sessions still before answers; version 10 lets a session name
one lesson part of a deck (P5), adding `card_sessions.part` at the end, so every row stays.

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
[`serve` calls it](#when-serve-backs-up).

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

#### When `serve` backs up

`morecode serve` calls `daily_backup()` once the store is open and the server listens, then checks
again every hour, so a server left running writes the next day's copy within an hour of UTC
midnight (of time awake: the timer does not count a suspended machine's). The copy is made beside
the server, on tokio's blocking pool, and delays neither start-up nor requests. A failure is logged
as a warning and the next check tries again.

Before the first copy it calls `Store::remove_stale_partials()`, which deletes the partial files
(and their `-journal`, `-wal` and `-shm`) that a crashed backup left: those whose process no longer
runs, and those not written to for five minutes. Files with any other name are left alone.

At start-up `serve` also logs the `OpenReport` on stderr: the schema version, a migration's two
versions and the copy taken before it, whether the index was recreated, and the journal mode.

`server::serve_with` takes a `Timing` (the store's clock and the check interval); `tests/backup.rs`
in `morecode-api` moves a `ManualClock` over midnight under a running server.

### Backing up and restoring

`Store::backup_bytes()` is the same copy as the daily one, taken now and given as the bytes of the
file (the partial it went through is deleted): `GET /api/backup`, `morecode backup` and the
`create_backup` tool. The server goes on working while it is taken.

`Store::restore_backup(bytes)` (module `store::restore`) puts any of these back: a file
`backup_bytes()` wrote, a daily or `before-` copy, or a whole `morecode.db`. It runs while the server
does, and other connections see the result at once. In order:

1. The bytes go to a partial file in `backups/`, so a crash leaves nothing that
   `remove_stale_partials()` does not delete. They must start with SQLite's header, and the file
   must pass `quick_check` and have a `user_version` from 1 to `LATEST_VERSION`: else
   `StoreError::NotABackup`, or `StoreError::BackupTooNew` for a newer one.
2. That file is migrated with the same migrations as opening, and must then have the user tables
   with exactly this build's columns. The user tables are worked out from the migrations
   themselves, on an in-memory database, so a new table is restored with no change here.
3. The data as it is now is copied to `backups/morecode-before-restore-<UTC date>-<HHMMSS>.db`, and
   then the write lock is taken. A backup cannot read the database while its own connection holds
   that lock, so if `PRAGMA data_version` says another connection wrote in between, the copy is
   taken again (up to 5 times).
4. In that one transaction, with the backup attached: every user table is emptied and filled from
   the backup's, and so are their rows of `sqlite_sequence`, so an id is still never reused.
   Foreign keys are deferred and checked once at the end; a row that refers to nothing is
   `NotABackup`. Any failure rolls it all back, and the `before-restore` copy, which is then the
   data as it still is, is deleted.

The index tables are not touched: they hold what the packs on this machine say. Progress on a
problem of a pack this machine does not have is restored by its slug, as the store keeps it
anyway. The user's own packs in `packs/` are files, and are not in a backup.

`tests/restore.rs` covers a restore over changes, the copy taken before, another connection, a
daily copy and a whole `morecode.db`, the legacy `sets` rows, every older schema version, a newer
one, and what is not a backup (empty, random, truncated, damaged, another program's, other columns),
with nothing changed after a refusal.

### Resetting all progress

`Store::reset_progress()` (module `store::reset`) clears what the person did and keeps what they set
up: `POST /api/reset`, `morecode reset` and the `reset_progress` tool (#393, decision M15). In
order, and in one write transaction, like a restore's last step:

1. The data as it is now is copied to `backups/morecode-before-reset-<UTC date>-<HHMMSS>.db`, the
   way a restore's is (taken again if another connection wrote before the lock). It is a backup
   like any other: `Store::restore_backup` takes it, so a reset can be undone whole.
2. Every user table is emptied but those in `reset::KEPT`: `settings` (the theme, the primary colour, text sizes,
   updates and the last use by an agent), and `sets` and `set_items` (a set is something the
   person made, not progress). The tables are read from the migrations, as a restore's are, so a
   table added later is **cleared** with no change here, unless it is named in `KEPT`.
3. Foreign keys are checked at the end. Any failure rolls it all back and deletes the copy, which
   is then the data as it still is.

What goes: submissions and their cases, solves and their times, stars (`progress`), drafts, the code
that was [never run](#code-that-was-never-run), custom cases, review dates and the record of what
was opened (`review_dates`, `attempt_events`), the wiki's read marks (`lesson_reads`), the quiz
attempts with their best scores (`quiz_attempts`), and the flashcard sessions and answers
(`card_sessions`, `card_answers`). The ids
that only grow are **not** reset, so a number is never given to something else after a reset. The
index tables are not touched: the same packs are there, so the app is as on a first start with them.

It returns `Reset { before_reset, cleared }`, the copy's path and the rows removed from each table.
Refusing without the confirmation, and while a run is queued or running, is the caller's: the store
asks neither (the server's lock is in [api.md](api.md)). `tests/reset.rs` covers every table,
what stays, restoring the copy (and a property test of it over random work), ids, and a reset of
nothing; it lists every user table with whether a reset keeps it, so a migration that adds one
fails it until someone decides.

### Time

Every timestamp the store writes comes from a `Clock`. `SystemClock` is the real one; tests pass a
`ManualClock` and move it (`advance`, `advance_days`), which is how the daily backup is tested.
Backup dates are UTC. `Date` is a calendar date without a time zone.

The **user's calendar day** is `Store::local_date(ms)`: the day a moment was on where the user is,
with the offset of that moment, summer time included. `Store::local_today()` is the clock's. One SQL
expression gives it, `local_date_sql` in `store/clock.rs` (SQLite's `localtime`), to these and to the
queries of the [stats](#stats) and the [reviews](#reviews). The time zone is that of the server's
process: `TZ`, else the system's. [In Docker](desktop.md#the-docker-image) that is UTC unless `TZ`
says otherwise.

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

### Solve times

A submission may carry the workspace timer's elapsed seconds (`elapsed_seconds`). The store keeps
them in `submissions.solve_time_seconds` **only when it is an accepted Submit**; a Run, and a
submission with any other verdict, stores `NULL`. A time over a week is refused, as a timer left
running rather than a solve.

`progress::solve_times` reads a problem's times **oldest first**: each with its submission id, its
seconds and when it was recorded, and `best`, the smallest time (the earliest of a tie). A
submission recorded without a time adds none.

### Stats

Module `morecode_core::progress::stats`: the numbers of `GET /api/stats`. `Store::stats_input` reads
the indexed problems (slug, difficulty, subject and main topic only), the submissions (id, slug, mode,
verdict, day and solve time only: never code or cases) and the local day of the store's clock;
`progress::count_stats` is a **pure function** over those plain rows. The SQL is in the store, and
one test holds that the rows are counted without reading code or cases, and one times 152 solved
problems with 10,000 submissions.

- **Solved**: loaded problems with an accepted Submit, overall and for each difficulty (the same as
  `GET /api/progress`). A problem that left its pack has no difficulty or topic now: it counts in
  the weeks, not in the totals or the topics.
- **New**: the first accepted Submit of a problem, on the local day it happened. **Reviewed**:
  another accepted Submit on a **later** local day, at most one for each problem and day; a second
  accepted Submit on the day of the first solve is nothing.
- **Right first time**: the problem's first Submit ever (by id), skipping a Submit MoreCode failed to
  judge (`internal_error`). Runs never count against it.
- **Usual time**: the median of the timed accepted Submits (`solve_time_seconds`), halfway between
  the two in the middle for an even count; `None` when none was timed.
- **Weeks**: always the last 12 weeks, this one included, oldest first, each starting on a Monday
  (the local day of the clock's now picks this week). Each has its starting day, `new` and
  `reviewed`, weeks without a solve too.
- **Topics**: each main topic (`topics[0]`, as on the learning path) of a
  [subject](catalog.md#subjects) with at least one loaded problem, with its subject, its total, solved, right-first-time count among the solved and usual time. Ranked once three
  of its problems are solved: ranked topics come first, **weakest first** (smallest share right
  first time, then the longer usual time, a topic with no time after those with one, then the
  name); the unranked follow by name. Topics of the same name in two subjects are counted apart, and
  go in the subjects' order. The topics' solved add up to the solved loaded problems that
  have a topic.
- An empty history answers zeros and no topic is ranked.

### Today

Module `morecode_core::today`: `today(store, catalog)` is what `GET /api/today` answers, a list of
areas, **one per subject** an installed pack teaches (S11), in `Subject::ALL`'s order:
**Algorithms** (`algorithms`) always, first, then **System design** (`system-design`), **Data
engineering** (`data-engineering`) and **Machine learning** (`machine-learning`), each when a pack teaches it. Every problem is Algorithms', the section with Problems; another subject's area has its
decks and no problems (its `solved`, `total` and `solved_this_week` are 0). An area has its `solved`
and `total`, the problems `solved_this_week` (first solves since Monday, as the [stats](#stats)'
last week counts `new`; a review is not one), `cards` and `cards_known` (its decks' cards, and how
many are [known](#when-a-card-comes-back): "32 of 160 cards known", S13), and its `steps`, in this
order, each **left out when there is none**:

1. **Review**: the problems of `reviews::queue`'s `today` list, in its order, so exactly those
   `GET /api/reviews` says are due (Algorithms' area only), and `decks`, the area's decks with cards
   due in the queue's order (`Queue::decks` of its subject); there is a step when either has one.
   `estimate_seconds` adds, for each problem, the usual time of its difficulty, and is left out
   unless every difficulty among them has one.
2. **Continue** (Algorithms' area): of the problems not solved, the one with the latest draft (`drafts.updated_at`) or
   Run or Submit (`Store::worked_on`; a tie goes to the first slug). It gives the problem, when
   its draft was saved (left out when it has none), `last_worked_at` and `usual_seconds`. Solved, it
   goes, and the one before it comes back.
3. **Next topic** (Algorithms' area): the first topic of the Algorithms [learning path](catalog.md#the-learning-path)
   (`Catalog::path(store, Subject::Algorithms)`), in its order, that has problems left (`solved` fewer than its problems, so a
   topic with no problem is passed over), with its counts and its **first lesson**: the first page
   of the topic in the Algorithms wiki's order, its overview and then its pages by `order`. Finishing a topic
   moves on to the next one. With no path there is no step. This is not the path's
   [current topic](#the-current-topic): the UI's Pick up reads that from `GET /api/path`.

The **usual time** of a difficulty is the median of the timed accepted Submits of its problems
(`progress::usual_times`, pure like `count_stats`, over the stats' rows); a difficulty with none
has no usual time, and nothing is made up. Days are the user's local days, as everywhere.

### Activity

Module `morecode_core::activity`: `activity(store, weeks)` is what `GET /api/activity` answers,
`weeks` being 1 to 53 (`ActivityError::Weeks` otherwise). Nothing is stored: every number is counted
again from rows that are, so a lesson unmarked or a date that moves is never out of step.

- **Days** are the user's local days, as the reviews' (`review_dates.day`): every row's day is worked
  out by SQLite's `localtime` at the moment of the row, so the day a clock change is in has 23 or 25
  hours and none is missed or counted twice. Today is `Store::local_today()`, the store's clock's;
  there is no second clock. The answer has `weeks` times seven days, oldest first, the last one
  today.
- **Solved** is the first accepted Submit of a problem; **reviewed** is an accepted Submit of a problem
  that was due, which is `Solve::reviewed` of `reviews::rule::solves`, the same walk
  `reviews::rule::review` makes (so "only the first accepted Submit of a day counts" and a date set by
  hand or `never` count as they do for the queue). An accepted Submit of a problem that was not
  due, or a second one the same day, counts nothing. A Run never counts. A problem that left its pack
  keeps what it did, with Medium's time as its limit for a struggle, as its difficulty is unknown.
- **Read** is a lesson marked read (`Store::lesson_read_days`: one for each marked lesson, on the day
  of its mark). A lesson unmarked leaves the days it was on.
- **Cards** is how many different cards were answered that day, right or wrong
  (`Store::card_answer_days`), and **quizzes** how many different quizzes were taken to the end
  (`Store::quiz_days`): one that came back the same day counts once, as a Submit does.
- **The amount** (`Counts::amount`) is what a heat map draws: one for each solve, review, lesson and
  quiz, and one for every ten cards or part of ten (`CARDS_PER_THING`), as a card takes seconds. It
  is 0 only for a day with nothing, so a day of one card is on the map, as it is in the streak. The
  route sends it, so the screen and the CLI draw the same.
- **The streak** is `{current, longest, today_done}`, counted over every day there is, not only
  those listed. A day counts when it has at least one thing in it. `current` is the run that
  reaches today, or yesterday when nothing is done yet today, so one more thing today keeps it
  until midnight; a day with nothing before that makes it 0. `longest` is never less than `current`.
- `count` is the pure part, from the things done (a day and which of the five) to the answer;
  proptests check that the counts add up to the events and that `longest >= current`.

### One change, one statement

`progress::record_submission` writes the submission, its cases and the progress in **one write
transaction** (`Store::record_submission`). A star is a single upsert that names only its own
column. So two connections cannot undo each other's changes; `Store::save_progress`, which replaces
the whole row, is for tests and no feature calls it.

### Lesson read marks

`lesson_reads` (module `store::lesson_reads`) is the read mark of a wiki lesson: a row for each time
a page is marked, with its `slug` and `read_at` (milliseconds, from the store's clock).

- `mark_lesson_read(slug)` marks a page and gives when. A page that is marked already changes
  nothing, so it keeps the day it was first marked; a second request does not make a second day of
  practice. `unmark_lesson_read(slug)` deletes all the page's rows and says whether there were any.
  So a page has one mark, and marking it again after unmarking it takes the new day.
- `lesson_reads()` gives each marked slug with when it was last marked, and `lesson_read_at(slug)`
  one: the routes put them on the pages they list.
- **The slug refers to no table.** The wiki is an index of the packs, which rebuilds. A page that
  leaves every pack keeps its mark, and reads as marked again if it comes back. The routes refuse a
  slug that no pack has ([the API](api.md)); the store does not look.
- It is a user table, so a backup and a restore carry the marks with no change to either: a restore
  also gives the table's `rows` count (`lesson_reads`).

#357's case studies build on this table, and so does the activity of Home.

### Quizzes

A quiz (S8) is multiple-choice questions on one topic, from a pack's `quizzes/`
([content](content.md#quizzes)). The catalog holds every quiz whole, as quizzes are small, once
their topics and parts are resolved ([catalog](catalog.md#quizzes)); `quiz_attempts` (module
`store::quiz_attempts`) keeps what the user did with them.

- **An attempt answers every question once**, in order, each with the index of a choice from 0.
  `Catalog::take_quiz(store, slug, answers)` checks the answers against the quiz (an answer per
  question, each naming one of its choices: `AnswerError` otherwise, and nothing is recorded),
  scores them, records the attempt (`Store::record_quiz_attempt`) and gives `Taken`: the attempt,
  each question checked (`Checked`: the choice, the right one, `why` and the lesson `part`), the
  quiz with its record, and `new_best`.
- **One answer can be checked at once** with `Catalog::check_answer(slug, number, choice)`, the
  question numbered from 1: the right choice and why, as the quiz screen shows after each question.
  It records nothing; only a whole attempt counts.
- **The best score is worked out, never stored**: `QuizRecord::of(attempts)` gives the number of
  attempts, the last, and the best, the attempt with the most right for its number of questions
  (`QuizAttempt::beats` compares by cross-multiplying, so a quiz whose length changed still
  compares), the first of equals. An attempt keeps `questions`, so its score keeps its meaning if
  the quiz changes. `Store::quiz_records()` gives each quiz's record, by slug.
- **8 of 10 passes**: `passes(score, questions)` is true at `PASS_PERCENT` (80) or more right, and a
  quiz is passed when its best attempt is. A property test holds the rule to the 80 % line, and
  another holds the best to beat no attempt.
- **A quiz is practice only.** It changes no topic's state (S6: a System design topic is done on
  its lesson and its cards) and never comes back in Review (S8): neither [the path](#the-current-topic)
  nor [the review queue](#reviews) reads `quiz_attempts`, and an attempt is not work on a topic for
  the current topic. `tests/quizzes.rs` checks both with the sample pack's quiz.
- Like `lesson_reads`, **the slug refers to no table**: a quiz that leaves every pack keeps its
  attempts and has its best score again when it comes back. It is a user table, so backups carry it,
  and a reset clears it.

### The current topic

The [learning path](catalog.md#the-learning-path)'s current topic (`LearningPath::current`, what
`GET /api/path` gives as `current`; B14) is the topic in progress that was worked on last, else the
first not started, else none. **Each subject has its own**, over its own path: reading a part of a
System design lesson moves System design's current topic and never Algorithms' or Data
engineering's, and a topic's state
counts only its subject's pages, problems and cards. `TopicState::of(TopicCounts)` is the rule (S6):
a topic is **done** when it has something to do and every part of its lesson is read, every problem
solved and every card [known](#flashcards) (its last answer right); **in progress** when a part is
read, a problem started or a card answered; else not started. So a System design topic, with no
problems yet, is done exactly when its lesson is read and every card's last answer is right, and a
wrong answer takes it back to in progress. `Catalog::path(store, subject)` gives each topic its
`worked_at`, the latest of:

- **a part of its lesson marked read**: the part's `read_at` ([lesson read marks](#lesson-read-marks)),
  so marking a part that is marked already changes nothing, and unmarking it takes its time away;
- **a Run or a Submit of one of its problems**: the problem's latest `submissions.created_at`;
- **a draft of one of its problems saved**: its `drafts.updated_at`, in the editor's language
  (`progress::LANGUAGE`);
- **a card of its deck answered**: the card's latest `card_answers.at`.

The last two are `Store::worked_on`, the same reading [Today's Continue](#today) makes. A problem
in several topics counts for its **main topic only** (the first of its `topics`), the one whose
problems it is listed under and whose state it moves ([catalog.md](catalog.md#the-learning-path)):
a draft of 3Sum (Two Pointers, then Arrays & Hashing) works on Two Pointers. Done topics are never
current however late they were worked on, and a tie goes to the first on the path.
`current_topic(&[(state, worked_at)])` is the rule, pure, with a property test; the route reads
`current` from the core and does not count it again.

### Test cases

A custom case is checked against the problem's signature when it is added
(`pack::Meta::canonical_case`: the arguments, a design problem's calls, and the checker's `expected`
type) and stored in canonical form:
`input` is the JSON array of arguments, `expected` one JSON value. Under the `custom` checker,
`expected` is any JSON. A bad case is refused with every reason, and nothing is stored.

A case may come without an `expected` value: the judge takes it from the reference solution. Under
the `custom` checker that needs the problem's `check.py` to define `expected`
([`content.md`](content.md#checkpy)); when it does not (`Problem::derives_expected`, a text check:
core runs no Python), `add_case` and `keep_case` refuse a case without one (`CaseError::Invalid`,
the reason naming the problem's checker).

`keep_case` copies a failing case of a recorded Run or Submit, with the `expected` the run recorded,
if any. That reads `submission_cases`, so whoever records a run writes each case's `input` as the
whole JSON array of arguments and its `expected` (from the pack or the reference) as one JSON value,
neither of them cut short.

`run_cases(store, problem)` gives a Run its cases: the problem's examples in the order it names
them, then the custom cases, oldest first. Each is a `RunCase` whose `source.name()` (`pack:3`,
`custom:7`) is the name to record its result under. A custom case that no longer fits a changed
problem (its signature, or a `check.py` that lost its `expected` while the case has no value) is not
run: it is returned in `skipped` with the reason, and stays stored.

### Code that was never run

Two things take the place of what is in the editor without the user having run it: starting a
[review](#starting-one), and restoring older code (`reviews::replace_draft`). Both keep the draft
first, in `not_run` and in the same transaction, when it would be lost otherwise: it is not blank, not
the starter code, and not the code of any Run or Submit of the problem. The same code is not kept
twice in a row for a problem. It is no submission: it has no verdict and counts in no number, no
status and no best time.

### What the doors expose

The [routes](api.md) are built on these; #23 (CLI) and #24 (MCP) add the other two doors. A route
answers "unknown problem" itself (`Catalog::contains`) where the function takes only a slug.

| `parity.json` feature | Functions in `progress` |
|---|---|
| `draft` | `load_draft` (the draft, else the starter), `save_draft`, `reset_draft` |
| `run`, `submit` | `run_cases` (Run), `record_submission` (both) |
| `history`, `submission` | `history`, `submission` |
| `solve-times` | `solve_times` |
| `cases` | `custom_cases`, `add_case`, `keep_case`, `delete_case` |
| `progress` | `of`, `Store::all_progress` (not started ones: `Catalog::search`) |
| `stats` | `stats` (`count_stats` over `Store::stats_input`) |
| `today` | `today::today` (reviews, `Store::worked_on`, `Catalog::path` of Algorithms, `progress::usual_times`) |
| `path`, `subjects` | `Catalog::path(store, subject)`, `Catalog::subjects` (with `Catalog::has_subject` for `unknown_subject`) |
| `quizzes`, `quiz`, `quiz-check`, `quiz-attempt` | `Catalog::quizzes(store, subject, topic)`, `Catalog::quiz` with `Catalog::quiz_summary`, `Catalog::check_answer`, `Catalog::take_quiz` ([quizzes](#quizzes)) |
| `activity` | `activity::activity` (`reviews::rule::solves`, `Store::lesson_read_days`, `card_answer_days`, `quiz_days`) |
| `stars` | `set_star`, `starred` (and `Catalog::search` with `starred`) |
| `decks`, `deck` | `cards::decks` (with `due_only`, which decks have due cards and how many), `cards::deck` |
| `card-session`, `answer-card` | `cards::start`, `cards::session`, `cards::answer` |

and those in [`reviews`](#reviews): `queue`, `of`, `set_date`, `start` and `note_opened` for the
`reviews` feature, `replace_draft` for `draft`, and `not_run` and `Store::not_run` for `history` and
`submission`.

## Reviews

A solved problem comes back after a while, and later each time it is solved cleanly. Module
`morecode_core::reviews`. `reviews::rule` is the rule, and knows no store: `review(history,
difficulty, today)` is a pure function from what happened to one problem to where it stands, and the
steps and limits are its constants. The SQL is in `store/reviews.rs` and `store/not_run.rs`.

### The steps

The steps are `rule::STEPS = [1, 3, 7, 30]` days: **Day 1, Day 3, Day 7, Day 30**, then the
problem is **mastered**. A problem is on the step of the review it waits for, counted from 0: after
its first solve it is on Day 1 (step 0).

| | Solved cleanly | Struggled |
|---|---|---|
| First solve | back on day 1 | back on day 1 |
| A review at Day 1, 3 or 7 | the next step: back in 3, 7 or 30 days | back on day 1 |
| A review at Day 30 | **mastered** | back on day 1 |

So a run of clean reviews goes 1, 3, 7, 30, mastered. A first solve starts at Day 1 whether it was a
struggle or not.

- A **solve** is an accepted Submit, and only the first of a calendar day [where the user
  is](#time). What is submitted later that day changes nothing.
- A clean solve **before its date** keeps the step: the same gap starts again from that day. A
  struggle is one at any time.
- A **mastered** problem (`Standing::Finished`) has no date and no step. Solved cleanly again it
  stays mastered, on the day it first was (`mastered_on`); a struggle brings it back on day 1.
- Reviews are worked out from the history each time, so a store from 0.4 (steps of 3, 7, 21, 60 and
  150 days) needs no migration: its problems take the new steps by themselves, and none comes back
  further than 30 days after its last solve, unless the user chose the date.

What the rule says of a problem (`Review`) includes, for the Review screen and the result panel:

| | |
|---|---|
| `step` | 0 to 3 (Day 1 to Day 30), the review it waits for; `None` before the first solve and once mastered |
| `if_passed` | what a clean review at that step gives: `Days(3)`, `Days(7)`, `Days(30)` or `Mastered`; `Some` exactly when `step` is |
| `mastered_on` | the day it was mastered, while it is; a struggle takes it away |

A solve is a **struggle** when, in the attempt that ended in it, any of these happened:

| | |
|---|---|
| `failed_submits` | two Submits or more were not accepted. A Run is none, and neither is an `internal_error` |
| `hint`, `solution` | one was opened |
| `older_code` | code from before the review was opened: a submission, or code that was never run. What this same review recorded is not older, nor is anything before the first solve |
| `slow` | the solve carried a time over 15, 30 or 45 minutes, for Easy, Medium and Hard |

The **attempt** begins when the review was started; without that, the day after the solve before it;
and for a first solve, at the beginning.

### A date set by hand

`reviews::set_date` takes a number of days (`3d`), a day, `never` or `auto`. A day wins over the
worked-out one until the next solve, and never until it is changed, also after a solve; auto goes
back to the rule. None changes the step, but a day set by hand is the problem's date like another: a
clean solve on it or after it is on time and goes one step further, one before it keeps the step.
Under never the steps go on as they would, so auto finds the right date.

`review_dates` keeps every choice rather than the last: whether an *earlier* solve was on time depends
on the date it had then, and that must not change when another is chosen later.

Refused: a problem not solved yet, a day in the past or over ten years away, and today for a problem
already solved today, which would stay due whatever was submitted.

### What is for today

`reviews::queue` gives two lists, each the longest overdue first, then by difficulty and title.
`today` is what is due, at most five less the reviews done today (solves of a problem that was due);
`coming` is everything else that has a date, with what is due and waits for another day first. A
problem whose day has come can be reviewed whether it is among the five or not. `mastered` is the
mastered problems, which have no date: the last to be mastered first, then by title. One that left its
pack is in no list, and is back with its date when the pack is.

It reads `submits_by_slug` alone of the submissions, never the code or the cases beside it (a test
checks the query plan), and `tests/reviews_performance.rs` holds its time with 152 solved problems
and 10,000 submissions.

### Starting one

`reviews::start` does all of this in **one write transaction**, so of two clients that send it at
once, the second finds it done:

1. Work out where the problem stands. Not due, or its review is already started: nothing changes.
2. Keep the draft if it was [never run](#code-that-was-never-run).
3. Remove the draft, so the starter code is back.
4. Write `review_started`.

So it can be sent each time a problem is opened. A review is the same one until the problem is
solved, also the next day, and also when its date is moved by hand meanwhile: the editor is emptied
once.

`reviews::note_opened` writes that a hint, the solution or some code was opened, once a day in an
attempt, as a second time would change nothing. Whether it counts is the rule's to say.

## Flashcards

A System design topic is practised with its deck (S7): a card's question, then its answer, which the
user grades **I got it wrong** or **I got it right**. Module `morecode_core::cards`; the decks are the
catalog's ([catalog.md](catalog.md#decks)), the answers the store's (`store/cards.rs`). Like a
problem's review, **when a card comes back is worked out from its answers each time**, never stored:
`cards::rule::review(answers, today)` is a pure function, and `rule::pending` says what a session has
left.

### When a card comes back

The days are the problems' ([the steps](#the-steps), M4), and the code that moves a step is the same
(`reviews::rule::next_step` and `day_after`):

| | Right | Wrong |
|---|---|---|
| A new card, or one whose last answer was wrong | back on day 1 | due now: back in this session |
| Answered on or after its day, at Day 1, 3 or 7 | the next step: back in 3, 7 or 30 days | due now: its days start again |
| Answered on or after its day, at Day 30 | **mastered** | due now: its days start again |
| Answered before its day | the same step again, from today | due now: its days start again |

So right answers go 1, 3, 7, 30, mastered, and a wrong answer at any time sends the next right one
back to day 1. A card is **known** while its last answer is right, mastered ones included; that is
what a topic's [state](#the-current-topic) counts. What `review` says of a card (`CardReview`):
`standing` (`New`, `Coming`, `Due`, `Mastered`), `day` and `days` (when it comes back; a wrong one
on the day of that answer), `step`, `known`, `if_right` (what a right answer today gives: `Days(n)`
or `Mastered`), `last` and `answers`. Days are those [where the user is](#time). A property test
walks random answer sequences over random days and checks each step against this table.

### Sessions

`cards::start(store, catalog, subject, topic, every_card)` starts a session of a deck: its **due**
cards (their day come, or their last answer wrong), or with `every_card` all of them, in the deck's
order. A card never answered is **new**, not due, as a problem never solved is not: a deck is
started the first time with `every_card`, and a new deck is not among those with cards due. Asking for the due ones when none is refused (`CardError::NothingDue`),
so a session always has a card. The session keeps that list (`card_sessions.cards`): cards added to
the deck later are not in it, and one that leaves every pack is left out of it as it is read.

`cards::start(…, part)` starts a session of **one lesson part** of the deck (P5): only the cards that
name that part, by the same rule as a deck's (the due ones, or with `every_card` every card of the
part). The part must be one the deck has (`CardError::UnknownPart`), and asking for its due cards
when none is is refused (`CardError::NothingDueInPart`). The session keeps the part's slug
(`card_sessions.part`), its view says it (`Session::part`), and each answer counts for the card and
its deck as any answer does.

`cards::start_due(store, catalog, subject)` is the section's own review (S9, "Study the N due"): one
session of **every due card of the subject**, across its decks, deck by deck in the order `decks`
lists them (the path's), each deck's in its order. Its row names no topic; `Session::deck` is `None`
and each card says its topic (`CardState::topic`, `topic_name`). Nothing due is refused
(`CardError::NothingDueIn`). It is studied as a deck's session: the same `left`, the same answers,
and each card keeps its own days. `Session::due` counts the cards due now of what the session is of,
its part, its deck or its subject.

What it has **left** (`Session::left`, the first is the next) is `rule::pending`: the cards it never
answered, in its order, then those whose last answer in it was wrong, in the order of those answers.
So a wrong card comes back after the others, and again until it is answered right; a property test
checks that over random answers. The session is **over** when nothing is left.

`cards::answer(store, catalog, session, card, right)` records an answer. The card must be one the
session has left (`CardError::NotLeft`, which lists them): a card answered right in it is done, and
an over session takes none (`SessionOver`). The check is made **in the write transaction**
(`Store::answer_card`), so of two clients that answer the same card at once, the second is refused.
An answer counts for the card wherever it was given: its days follow every answer, of every session.

`cards::decks(store, catalog, subject, due_only)` gives each deck with its counts (`cards`, `known`,
`due`, `new`, `mastered`), when it was last answered and `due_day` and `due_days` (the earliest day
of its due cards, and how many days from today that is: how overdue the deck is; `None` with none
due), and its **parts** (P5): each lesson part its cards name, once, with the same counts over the
part's cards only, in the lesson's order (a part not in the lesson after those); a card with no part
is counted in the deck only, so the parts' `cards` add up to the deck's cards that have a part. The
decks are in their subject's path order; with `due_only`, only those with a card due.

**In the review queue** (S11, S12). `cards::due_decks(store, catalog)` is those decks, of every
subject, the most overdue first (`due_days`, a tie keeping the path's order): `reviews::queue` gives
them as `Queue::decks`. `Queue::due()` is **today's queue**, every subject in one: `today` and `decks`
merged by how overdue each row is (a problem's `days`, a deck's `due_days`), the most first, a
problem before a deck on the same day, each list keeping its own order. A deck is one row however
many cards it has due, and there is no limit of five on decks. `GET /api/reviews` answers it as
`queue` (each row tagged `kind`: `problem` or `deck`) with `due`, its length, which the Review badge
shows; without decks `queue` is `today`. `GET /api/today` puts each area's decks in its Review step.
A quiz is never in it (S8).

## Resources and the scheduler

Modules `morecode_core::resources` (what the machine has, the limits that follow) and
`morecode_core::scheduler` (the queue in front of them). Neither has a route, command or tool of
its own: the `settings`, `machine`, `run` and `cancel` features in `docs/parity.json` are built on
them (#16, #22, #27). Memory is in MB of 1024 × 1024 bytes throughout.

### The machine

`Machine::detect()` reads, from `/` (`Machine::detect_at(root)` from any other root, which is how
the tests fake a container):

| What | From | Limited by |
|---|---|---|
| CPU ids | `proc/self/status` `Cpus_allowed_list` (the affinity mask, so cpusets count), narrowed to `sys/devices/system/cpu/online` (the raw mask also lists offline CPUs and a VM's hotplug slots: `0-127` on a 4-CPU guest); if the two do not overlap at all, the mask alone. Without a mask, `available_parallelism` CPUs, the lowest online ids (else `0..n`) | cgroup v2 `cpu.max` (`quota period`, whole cores rounded down, at least 1); cgroup v1 `cpu/cpu.cfs_quota_us` ÷ `cpu.cfs_period_us`. The lowest ids are kept. |
| Memory | `proc/meminfo` `MemTotal`; without it 1024 MB | cgroup v2 `memory.max`; cgroup v1 `memory/memory.limit_in_bytes` |

cgroup v2 limits are read from the process's own cgroup (`proc/self/cgroup`, line `0::<path>`)
and every parent up to `sys/fs/cgroup`, and the lowest wins; in a container with a cgroup
namespace the path is `/`, so that is the container's limit. `max` means no limit; missing,
unreadable or malformed files are skipped, so a host on cgroup v1, or none, simply has no cgroup
limit beyond the v1 files above. cgroup v1 is read only at the controller's mount root
(`sys/fs/cgroup/cpu/…`, `sys/fs/cgroup/memory/…`), which is the container's own cgroup inside a
v1 container; a process in a nested v1 cgroup on a host is not limited by it. `cpu_limited_by_cgroup()`
and `memory_limited_by_cgroup()` say whether a cgroup lowered the value, for the machine page.

**Pinning:** `Machine::pins_runs()` is true only when the affinity mask leaves out online CPUs
(`cpus_narrowed_by_affinity`, a cpuset) and no CPU quota applies. A CPU quota is a share of time, not a set of CPUs, so a quota-limited
container keeps the lowest ids of its mask. Two containers on one host, each with `--cpus 2` and
no cpuset, both assign runs to CPUs 0 and 1: pinning to the assigned cores would make them
compete for the same two CPUs while the others idle.

`max_memory_mb` = memory − 2048 (`SYSTEM_RESERVE_MB`), at least 1024 (`MIN_MAX_MEMORY_MB`), but
never more than the memory itself. A container limited to 2 GB gets 1024; to 4 GB, 2048.

### Limits

`Machine::limits()` gives `Limits { workers, memory_budget_mb }`: half the cores, at least 1, and a
quarter of the memory, at least 512 MB (`MIN_MEMORY_BUDGET_MB`, what the largest problem of the
bundled packs needs) and at most `max_memory_mb`. Nothing stores or changes them: more workers never
made a solution faster, as a run has one process and the memory its problem allows.

### Slots

Each worker brings `memory_budget_mb / workers` of memory. A run needing `memory_mb` takes
`Limits::slots_for(memory_mb)` = `ceil(memory_mb × workers / memory_budget_mb)` slots, at least 1,
and reserves `Limits::memory_of_slots(slots)` = `slots × memory_budget_mb / workers` (rounded
down; never less than `memory_mb`). A run needs more slots than there are workers exactly when it
needs more than the whole budget.

Some jobs **run alone**: one starts only when nothing else runs, takes every worker and the whole
budget (or the memory it needs, if that is more), and nothing starts beside it.

- One submitted with `Scheduler::submit_alone`, as every Submit is: it times the user's solution
  against the reference, and another run would slow either.
- One that needs more than the budget, so there is always room for the largest problem the machine
  can hold. One that needs more than `max_memory_mb` could never start, and is refused
  (`SubmitError::TooBig`).

### The scheduler

`Scheduler::new(machine, limits)` (or `with_listener`), which brings `limits` within the machine. A
job is a closure and the memory it needs:
`submit(memory_mb, |ctx: &RunContext| …) -> Result<JobHandle, SubmitError>`, or `submit_alone`. The
scheduler knows nothing of what the job does; the runner (#9) passes the judge's work in.

- **Ids.** `JobId` numbers jobs from 1, growing, never reused while the scheduler lives. It
  travels as a plain number (`DELETE /api/runs/{id}`): `JobId::from(u64)`, `"7".parse::<JobId>()`
  (decimal), `JobId::get()`, `u64::from(id)` and `Display`. A number the scheduler never gave,
  or a job that has ended, is simply not found: `Scheduler::cancel` returns false,
  `Scheduler::status` and `Scheduler::handle` return `None`.
- **Outcomes.** Every job ends exactly once, as one of `Outcome::Finished` (its closure
  returned), `Outcome::Cancelled(CancelReason::{Requested, ShutDown})` (left the
  queue, or was asked to stop and then returned) or `Outcome::Failed(Failure::{Panicked,
  NoThread})` (its closure panicked, or no thread could be started for it and it never ran).
  `Failed` wins over `Cancelled`: a cancelled job that panics failed. `Failed` is a MoreCode
  bug or a machine out of resources, never the user's verdict; the runner reports it as an
  internal error, not as a result.

- **Admission, FIFO.** Only the head of the queue may start, and it starts when its slots fit:
  used slots + its slots ≤ `workers`, reserved memory + its reservation ≤ `memory_budget_mb`, and
  a free core for each slot; or, when it runs alone, once nothing else runs. Nothing overtakes it,
  so a big job, or one that runs alone, is never starved by small ones.
- **Cores.** A starting job is assigned the lowest free CPU ids, one per slot
  (`RunContext::cores`, `JobHandle::cores`, `JobStatus::Running { cores, .. }`); no two running
  jobs share one. The scheduler pins nothing: the runner applies the assignment through the
  sandbox, where the platform allows.
- **Threads.** A started job runs on a `std` thread of its own (`morecode-run-<id>`), since a run
  blocks on a child process. Its slots are freed when the closure returns or panics (the panic
  hook prints the message; the outcome is `Failed(Panicked)`). If the thread cannot be spawned,
  the job ends `Failed(NoThread)` at once and frees its slots, which may start the next job; a
  long queue on a machine out of threads is failed in a loop, not by recursion. The state is
  behind one `std` mutex held only for bookkeeping, never while a job runs, so every method
  except `JobHandle::wait`/`wait_timeout` returns at once and is
  safe to call from tokio (`cancel` runs the job's cancel callbacks on the calling thread, which
  must be quick).
- **Events.** A `Listener` (`Arc<dyn Fn(&Event) + Send + Sync>`) hears every
  `Event::Queued { id, position }` (on submit and whenever a job moves up),
  `Event::Started { id, cores, reserved_mb }` and `Event::Ended { id, outcome }` (exactly one per
  job, before its waiters wake), in order. It is called under the lock: it must not block (a
  non-blocking channel send) or call the scheduler. A panic in it is caught and printed, and the
  scheduler carries on as if it had returned. The job delivers its own results.
- **Cancel.** Only through the scheduler: `Scheduler::cancel(id)` / `JobHandle::cancel()` (and
  `shutdown`). The job's `CancelToken` (`RunContext::cancel_token`) can be observed but not
  cancelled from outside the crate, and `JobHandle` has none, so there is no way to cancel a job
  behind the scheduler's back. A waiting job leaves the queue and ends `Cancelled(Requested)` at
  once (its closure is dropped, never run); a running job's token is cancelled
  (`is_cancelled`, `wait_timeout`, or an `on_cancel` callback that, say, kills the process
  group), it shows `Running { cancelling: true, .. }`, keeps its slots, and ends
  `Cancelled(Requested)` when its closure returns.
- **Cancel callbacks and the end of a job.** `on_cancel` callbacks run on the thread that
  cancels, or at once if the token already is cancelled. When the closure returns, the job's
  thread **closes** the token before the job ends: it waits for any callback already running,
  drops every callback not run (so a result sender a callback captured is closed when the job
  ends, not when the last handle goes) and runs none afterwards. So once a job has ended, none of
  its callbacks is running or will run, and its slots are not reused while one is. A callback
  must still tolerate running **while the closure finishes**: the cancel may come just after the
  closure's child exited. For #9: the closure reaps the child, so a callback that kills by pid or
  process group must not signal a pid that has been reaped (and may have been reused); share a
  "reaped" flag under a lock with the closure, or signal through a pidfd. A callback must not
  block for long (the job cannot end while it runs) and must not call the scheduler; a panic in
  it is caught.
- **Shutdown.** `Scheduler::shutdown()` refuses new jobs (`SubmitError::ShutDown`), cancels the
  waiting ones and asks the running ones to stop (`Cancelled(ShutDown)`); it does not wait.
- **Looking.** `JobHandle::status()` (`Queued { position }`, `Running { .. }`, `Ended(outcome)`),
  `Scheduler::status(id)` while the job is live, `Scheduler::snapshot()` (limits, used workers,
  reserved memory, the queue, the running jobs).

`tests/scheduler.rs` holds a proptest state machine over the real scheduler: random submits,
cancels, finishes and a shutdown, with some jobs that run alone and some too big for the budget.
Its jobs return only when the test lets them, even once cancelled, so it sees jobs while they
are cancelling. A model says where each job is; after every step the test checks that each job
is where the model says (a cancelled running job still holds its slots and shows `cancelling`),
that jobs started in submission order, that what runs is within the limits (workers and memory) or
alone, that cores are distinct, that the head waits only when it does not
fit, and that every job that ended has exactly one `Ended` event, with the outcome the model
expects, and the others none. These deliberate bugs each fail it on every run: freeing a running
job's slots when it is cancelled, `shutdown` not cancelling running jobs, and emitting `Ended` twice.
Spawn failure is injected through a `cfg(test)` hook in the module's unit tests.
