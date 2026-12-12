# API

`crates/morecode-api`: the axum routes, SSE events, the token gate, the OpenAPI document and the
embedded UI. It knows nothing of how a run is sandboxed: the binary builds the one `Judge` and
hands it over.

## Decisions

- **D1.** The HTTP API is the only way into the core: the UI, the CLI and MCP all use it.
- **D2, D12.** `morecode serve` serves the same UI to the desktop window and to a browser (port 4400
  in Docker).
- **D8.** The server refuses a workers or memory setting above what the machine has, whichever client
  sends it.

## `morecode serve`

```
morecode serve [--port N] [--host ADDR] [--allow-remote]
```

127.0.0.1 and a free port by default. An address that is not loopback needs `--allow-remote`
(Docker). It prints one line once it answers, `MoreCode is serving http://127.0.0.1:PORT/?token=…`,
and runs until `SIGINT` or `SIGTERM`: then it removes `server.json`, cancels every run (their event
streams end with `finished`) and exits, waiting at most 5 s.

On stderr it says what [opening the database](core.md#opening) did, and it keeps a
[daily backup](core.md#when-serve-backs-up) of the user data while it runs.

In the [data directory](core.md#where-the-data-lives):

| File | What |
|---|---|
| `server.json` | `{"host": "127.0.0.1", "port": 41234, "pid": 4321, "token": "…"}`, mode `0600`, replaced atomically. `host` is where to connect (loopback when the server listens on every address). A server that was killed leaves it behind. |
| `server.lock` | locked for as long as the server runs, so there is **one server per data directory**, and with it one queue. A second `serve` exits naming the first one's pid and address, and touches nothing. It does so at once when the first one answers. When nothing answers (the first is starting, stopping, or was just killed: the kernel closes its port before its lock), it tries the lock again for up to 12 s. |

A client reads `server.json` (`morecode_api::server::ServerInfo::read(data)`, with
`default_data_dir()`) and asks `GET /api/health`; no answer means there is no server.

## The token

A new 256-bit token for every launch. **Every request needs it**, pages and files included; without
it the answer is 401. Two ways:

- `Authorization: Bearer <token>`: the CLI, MCP and Electron.
- A cookie, for a browser: `GET /?token=<token>` (any address outside `/api`) answers 303 to the
  same address without the token and sets `morecode_token_<port>` (`HttpOnly`, `SameSite=Strict`),
  `<port>` being the one the browser used. The UI's code never sees the token.

A browser also sends the cookie with requests that other pages on this machine start (another port
is the same site), so a request that only has the cookie and is not a `GET` or `HEAD` must come from
this server's page: an `Origin` that is not the `Host` is 403 `cross_origin`.

## Errors

Every refusal and failure is `{"code": "...", "message": "..."}`, the message written for a person.

| Status | Codes |
|---|---|
| 400 | `invalid_body` (not JSON), `invalid_query` |
| 401 | `unauthorized` |
| 403 | `cross_origin` |
| 404 | `unknown_problem`, `unknown_page`, `unknown_run`, `unknown_submission`, `unknown_case`, `unknown_set`, `not_in_set`, `unknown_route`, `not_found` |
| 405 | `method_not_allowed` |
| 409 | `slug_taken`, `run_finished` |
| 413, 415 | `too_large` (bodies over 2 MiB), `not_json` |
| 422 | a refusal: `invalid_workers`, `invalid_memory_budget_mb`, `invalid_theme`, `invalid_code_size_px`, `invalid_app_text_percent`, `invalid_body` (wrong fields), `invalid_case`, `case_passed`, `case_without_input`, `invalid_slug`, `invalid_problem`, `pack_unloadable`, `problem_unloadable`, `page_unloadable`, `relative_path`, `no_such_directory`, `run_too_big`, `no_cases`, `invalid_value`, `set_read_only`, `invalid_set`, `syntax_error` (format of code that does not parse) |
| 500 | `internal_error` |
| 503 | `shutting_down` |

A route that takes a slug answers 404 for a problem no pack has, even if the store still holds a
draft or progress for it. `GET /api/submissions?slug=` is the exception: it lists the history of a
problem that has left its pack, and is 404 only for a slug with neither.

## Routes

The list, with every request and response, is [`../api/openapi.json`](../api/openapi.json), served
at `/api/openapi.json`. What is worth saying beyond it:

- `GET /api/problems`: repeat `difficulty`, `topic` or `status` to allow any of several. Status is
  `todo` (not started), `attempted` or `solved`. `set=<id>` keeps a [set's](catalog.md#sets)
  problems, in its order unless `sort` says otherwise; `sort=set` without `set` is 400
  `invalid_query`. `topic` finds a problem under any of its `topics`, whose first is the
  [main one](content.md#topics).
- `/api/sets`: `GET` lists the sets with their counts, `POST` `{title, description?}` makes one of
  your own (201). `GET`, `PATCH` `{title?, description?}` and `DELETE` (204) on `/api/sets/{id}`;
  `PUT`, `PATCH` `{position}` (from 0) and `DELETE` on `/api/sets/{id}/problems/{slug}` add, move
  and remove. Every write but delete answers the whole set. `pack` is `null` on your own sets; on a
  set with a pack, every write is 422 `set_read_only`.
- `GET /api/problems/{slug}`: `statement`, `hints` and `solution` are the pack's Markdown unchanged,
  and `images` maps each [pack image](content.md#images) they show, by the path as written, to a
  `data:` URL. Sending them inline needs no route for pack files, so they reach a browser and
  `morecode://` alike, behind the token, with nothing more to fetch.
- `GET /api/roadmaps`, `GET /api/roadmaps/{id}`: the packs' [roadmaps](catalog.md#roadmaps). One
  roadmap has its `topics` by `layer`, then `position`, each with its counts, `done` and `problems`
  (those whose main topic it is), and `edges` as `{from, to}` topic names, `from` the prerequisite.
  An id no pack has is 404 `unknown_roadmap`.
- `POST /api/problems`: a [template](catalog.md#a-new-problem) in the user's `local` pack.
- `GET /api/problems/{slug}`: `wiki` lists the [wiki pages](catalog.md#the-wiki) of its topics and
  those that name it, the main topic's first.
- `GET /api/wiki` (with `text`, a filter on the topic and the title) and `GET /api/wiki/{slug}`: the
  index, [in the order to read it](catalog.md#the-wiki), and one page with its `markdown`, `problems`
  (each as the list gives it, status included), `backlinks`, `images` (as a problem's), `visuals` and
  the
  `previous` and `next` page of its topic, null at the topic's ends. `overview` is the topic in one
  line on the topic's overview page, and null on any other; a page belongs to the first of its
  `topics`. `visuals` has, by the path as written, each [visual](content.md#visuals) as `{visual}`,
  its data with what the pack left out filled in, or as `{error}`, why it cannot be shown. A
  link to another page is `wiki:<slug>` in the Markdown, which the client resolves.
- `POST /api/problems/{slug}/cases`: `{input, expected?}` adds a case, `{submission, index}` keeps a
  failing one from a recorded run.
- `PATCH /api/settings`: only the fields given; nothing is written if any is refused.
- `POST /api/packs/check`: `path` is a directory on the server's machine, absolute.
- `GET /api/submissions`: the newest 100 unless `limit` says otherwise; without code, which
  `GET /api/submissions/{id}` has.
- `GET /api/machine`: `calibration` is the stored [calibration](#calibration), `null` on a machine
  never calibrated: `speed_factor` (1 is the machine the limits were designed on, 2 one twice as
  fast), `calibrated_at` (milliseconds since the Unix epoch), `current`, `false` when it was
  measured with another runtime, processor or sandbox (the next start redoes it), and `other_work`
  (`busy_cpus` of `cpus`, the CPUs MoreCode may use or its CPU quota, and `busy` when that was more
  than about a third of what the calibration's own runs left of them: the next start redoes it too;
  `null` where the machine cannot say). The route only reads; it never starts a calibration.
- `GET /api/submissions/{id}`: a failing case's `message` is the one its `case` event carried; it is
  `null` for a case that passed or was recorded before messages were kept.
- `GET /api/problems/{slug}/solve-times`: how long each accepted Submit of the problem took,
  oldest first: `times` is a list of `{submission, seconds, created_at}` and `best` is the smallest
  (`null` when none carried a time; the earliest wins a tie). `POST /api/submissions` takes an
  optional `elapsed_seconds`; it is kept only when the verdict is Accepted. A Run never stores one.
  A negative time is 422 `invalid_body`, as is one over a week (604800 seconds).
- `POST /api/lint` and `POST /api/format` take `{code}` and run the bundled ruff
  ([judge.md](judge.md#lint-and-format)). Lint answers the diagnostics with UTF-16 spans, which is
  what the editor counts; format answers the formatted code, or 422 `syntax_error`.
- `POST /api/machine/calibration` takes an optional `{references}` (`on_first_use`, the default,
  or `all`) and answers with a [stream](#calibration).

### One declaration

Each handler's `#[utoipa::path]` is its only declaration. `routes::router()` builds the axum router
and the OpenAPI document from it (`utoipa-axum`), and `morecode_api::routes()`, which the
[parity test](cli-mcp.md#parity) reads, lists the document's operations. So a listed route is a
served one. To add a route: write the handler with its attribute and add it to `routes::router()`.

`docs/api/openapi.json` is checked in, and a test fails when it differs from the generated one:

```
MORECODE_UPDATE_OPENAPI=1 cargo test -p morecode-api --test openapi
(cd ui && npm run gen:api)
```

## Runs

`POST /api/runs` (Run: the examples, then the user's cases) and `POST /api/submissions` (Submit:
every case of the pack) answer 202 with `{id, total, skipped}`. The run is a
[scheduler](core.md#the-scheduler) job needing the problem's `memory_mb` (at least the judge's 64 MiB
floor); more than the whole budget is 422 `run_too_big`. Its time limit is the
[calibrated](#calibration) one. It is pinned to the scheduler's cores only where a cpuset set them
aside (`Machine::pins_runs`).

### Events

`GET /api/runs/{id}/events` is `text/event-stream`. Each event has an `id` (its position, from 0), an
`event` name, and a `data` line of JSON whose `event` field is the same name (`RunEvent` in the
document):

| Event | Data |
|---|---|
| `queued` | `position` (0 is next). Sent while it waits, and may be sent once even for a run that starts at once. |
| `started` | `total` |
| `case` | the judge's [case report](judge.md#events), with `name` (`pack:3`, `custom:7`) |
| `finished` | the judge's summary, with `submission` (its id in the history, or `null`), `record_error` and `ref_ratio` ([below](#what-is-recorded), or `null`) |

**The stream ends after exactly one `finished`**, whatever happened: a run cancelled while queued
has verdict `cancelled`, and one MoreCode failed to run has `internal_error`. Reading a stream gives
every event from the first, however late; `Last-Event-ID` resumes after that event. Several readers
may follow one run. The server keeps finished runs' events for the last 64 runs or 64 MiB of them
(never fewer than 8); after that a run is 404 and its result is in the history.

`DELETE /api/runs/{id}` cancels: 204, then `finished` arrives on the stream; 409 once it has ended.

### What is recorded

A finished run is written with `progress::record_submission` before `finished` is sent, so a client
that reads `submission` can use it at once. A **cancelled** run is not recorded, nor is one that
never reached the judge. Input and expected value are kept whole, so a failing case can be kept.
An accepted Submit also records `ref_ratio`, its fastest runtime over the reference solution's, which
its `finished` event, `GET /api/submissions` and `GET /api/submissions/{id}` give. A Submit that
carried `elapsed_seconds` records it too, as `solve_time_seconds`, but only when the verdict is
Accepted; a Submit with another verdict, and every Run, drops it.

## Calibration

The [judge measures](judge.md#calibration), [core keeps](core.md#calibration), and
`src/calibration.rs` says when. A calibration is one scheduler job that reserves the whole memory
budget, so it takes every worker and runs alone. It measures the machine's speed and saves it,
which forgets every reference time kept before; a cancelled or failed one saves nothing. It times
no reference unless asked for `all`, which times that of every problem the catalog lists: minutes
on a large catalog, during which runs wait, so it is for pack authors and unattended runs. Asking
while a calibration that does at least as much is queued or running follows it; asking for `all`
while one of the machine alone is going queues a second one behind it.

A calibration made while other work kept the machine busy ([judge.md](judge.md#on-a-busy-machine))
is saved only when there is no current calibration made on an idle machine to keep instead; when
there is, it ends `busy`, saves nothing and forgets no reference time. A busy one that was kept is redone at the next start.

- **At start-up**, when there is no stored calibration, it is from another machine, runtime or
  sandbox, or it was made on a busy machine (`AppState::calibrate_if_needed`). It is queued before
  the first request is taken, so a run sent meanwhile waits for it (`queued`, then `started`). It is a job like a run, so it takes a
  job id, and shows in `/api/machine`'s `load`.
- **On demand**, `POST /api/machine/calibration`: `text/event-stream` of `CalibrationEvent`, as
  `queued` (waiting for runs to end), `progress` (`done`, `total`, `slug`, `null` for the
  benchmark) and one `finished` (`outcome` `calibrated`, `busy` (measured on a busy
  machine and not kept), `cancelled` or `failed`, `speed_factor` as measured, `timed`, `failed` with
  each untimed problem's `slug` and `reason`, `other_work` as in `GET /api/machine`, `error`). Without `all` there
  is one step, `timed` is 0 and `failed` is empty. Each reader gets the
  state now and then the changes; a slow one skips to the newest. Closing the stream does not stop
  the calibration.

**A run's limits** are `Calibration::limits(problem, cases)`. A problem with no current reference
time (its first run since the last calibration, or since it or the machine changed) is timed first,
inside the run's own job, and the time is kept for the next run. Such a timing may share the machine
with other runs or other programs. When they kept it busy the time is kept, as a limit that is too
generous is better than the ceiling, but marked so, and the problem's next run times it again
([judge.md](judge.md#on-a-busy-machine)). A reference that cannot be timed leaves the 10 s ceiling and no ratio, and is tried again by the next run.

## The store, and not blocking

A `Store` is one SQLite connection (`Send`, not `Sync`) and its calls block, so no handler holds
one. `AppState::blocking` moves the work to tokio's blocking pool, where `App::store` lends it an
idle connection (opening one if none is, keeping at most 4 afterwards). WAL lets them read while one
writes. A run's thread records its result the same way. The catalog is behind a `RwLock`, written
only when a problem is created. The judge runs code only inside a scheduler job, on that job's
thread; asking what this machine is (`Judge::environment`, which starts the bundled Python the first
time) is the one thing done outside one.

Nothing watches the packs on disk: files edited by hand show on the next read of the problem, but a
new or renamed problem, or a changed title, appears in the list after a restart.

## The UI

`ui/dist` is embedded with `rust-embed` (a debug build reads it from disk), so build the UI
(`npm run build` in `ui/`) **before** a release build of the binary. A path that is no file gets
`index.html` (the app's own routes are in the hash); without a built UI, `/` says so. Unknown
addresses under `/api` are JSON 404s.

## Tests

`crates/morecode-api/tests/` drives the router over a temporary data directory, the checkout's
starter pack and the real judge (skipped without the bundled runtime, failing under
`MORECODE_REQUIRE_SANDBOX`); every route answers 401 without the token.
`crates/morecode/tests/serve.rs` runs the binary and talks to it over a socket.
