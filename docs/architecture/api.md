# API

`crates/morecode-api`: the axum routes, SSE events, the token gate, the OpenAPI document and the
embedded UI. It knows nothing of how a run is sandboxed: the binary builds the one `Judge` and
hands it over.

## Decisions

- **D1.** The HTTP API is the only way into the core: the UI, the CLI and MCP all use it.
- **D2, D12.** `morecode serve` serves the same UI to the desktop window and to a browser (port 4400
  in Docker).
- **D8.** The server works out how many runs may go at once, and in how much memory, from what the
  machine has. No client can change it.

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
| 404 | `unknown_problem`, `unknown_page`, `unknown_run`, `unknown_submission`, `unknown_not_run`, `unknown_case`, `unknown_set`, `nothing_to_pick`, `unknown_route`, `not_found` |
| 405 | `method_not_allowed` |
| 409 | `slug_taken`, `run_finished`, `runs_active` (a restore or a reset while a run is queued or running) |
| 413, 415 | `too_large` (bodies over 2 MiB; a backup over 512 MiB), `not_json` |
| 422 | a refusal: `invalid_theme`, `invalid_primary`, `invalid_code_size_px`, `invalid_app_text_percent`, `invalid_body` (wrong fields), `invalid_case`, `case_passed`, `case_without_input`, `invalid_slug`, `invalid_problem`, `pack_unloadable`, `problem_unloadable`, `page_unloadable`, `relative_path`, `no_such_directory`, `run_too_big`, `no_cases`, `invalid_value`, `not_solved`, `invalid_review_date`, `syntax_error` (format of code that does not parse), `not_a_backup`, `backup_too_new`, `confirmation_required` (a reset without `{"confirm": "RESET"}`) |
| 500 | `internal_error` |
| 503 | `shutting_down` |

A route that takes a slug answers 404 for a problem no pack has, even if the store still holds a
draft or progress for it. `GET /api/submissions?slug=` and `GET /api/not-run?slug=` are the
exception: they list the history of a
problem that has left its pack, and are 404 only for a slug with neither.

## Routes

The list, with every request and response, is [`../api/openapi.json`](../api/openapi.json), served
at `/api/openapi.json`. What is worth saying beyond it:

- `GET /api/problems`: repeat `difficulty`, `topic` or `status` to allow any of several. Status is
  `todo` (not started), `attempted` or `solved`. `set=<id>` keeps a [set's](catalog.md#sets)
  problems, in its order unless `sort` says otherwise; `sort=set` without `set` is 400
  `invalid_query`. `topic` finds a problem under any of its `topics`, whose first is the
  [main one](content.md#topics).
  `sort=path` lists them in the [learning path's](catalog.md#the-learning-path) order.
- `GET /api/subjects`: the [subjects](catalog.md#subjects) the installed packs teach, Algorithms
  first, each `{ id, name, packs, topics, topics_done, pages, pages_read, problems, solved }`. A
  subject's `id`, what every `subject` below takes, is `algorithms`, `system-design`,
  `data-engineering` or `machine-learning`, and two subjects may have a topic of the same name: a
  topic is read with its subject. The bundled packs teach Algorithms, System design (`system-design-core`), Data engineering
  (`data-engineering-core`) and Machine learning (`machine-learning-core`); a debug build also loads the sample pack from `testdata/dev-packs/`.
- `GET /api/quizzes`: the [quizzes](core.md#quizzes), of `subject` (every subject's when left out;
  one no installed pack teaches is 404 `unknown_subject`) and of `topic` (named in any case), each
  `{ slug, pack, subject, title, topic, question_count, attempts, best, passed, pass_percent }`,
  where `best` is `{ score, questions, passed, taken_at }` or null. `GET /api/quizzes/{slug}` is the
  same with `questions`, each `{ number, question, choices }` and no answer. `POST
  /api/quizzes/{slug}/check` takes `{ number, choice }` (the question from 1, the choice from 0) and
  gives `{ number, choice, answer, right, why, part }`, keeping nothing; `POST
  /api/quizzes/{slug}/attempts` takes `{ answers }`, one choice a question, and answers 201 with
  `{ quiz, attempt, new_best, results }`. Answers that do not fit the quiz are 422
  `invalid_answers`, and a quiz no pack has is 404 `unknown_quiz`.
- `GET /api/path`: the [learning path](catalog.md#the-learning-path) of `subject` (`algorithms`
  when left out; one no installed pack teaches is 404 `unknown_subject`), in one answer for the
  sidebar, Learn, a lesson, Today and Problems:

  ```
  { "subject": "algorithms",
    "topics": [ {
        "number": 4, "slug": "two-pointers", "name": "Two Pointers",
        "group": "Core patterns" | null,
        "builds_on": [ { "number": 3, "slug": "arrays-and-hashing", "name": "Arrays & Hashing" } ],
        "lesson": { "minutes": 8, "read": false,
                    "parts": [ { "slug": "two-pointers", "title": "Two pointers", "overview": true,
                                 "minutes": 3, "read": false, "read_at": null } ] },
        "problems": [ { "slug": "valid-palindrome", "title": "Valid Palindrome",
                        "difficulty": "easy", "status": "todo", "solved": false,
                        "topics_hidden": false } ],
        "solved": 0, "total": 6,
        "cards": 0, "known": 0, "due": 0,
        "state": "not_started" | "in_progress" | "done" } ],
    "current": "two-pointers" | null,
    "done": 3, "total": 20 }
  ```

  The topics come in the order to learn them, which is the file's (the first of the packs'
  `roadmaps/`): `number` is the place, from 1, and a topic's `builds_on` are all before it. The
  topics of a `group` are next to each other, and `group` is `null` on every topic of a path with
  none. `lesson.parts` are wiki pages (`GET
  /api/wiki/{slug}` reads one, `PUT /api/wiki/{slug}/read` marks it); the overview comes first;
  `lesson.read` is true when there is a page and every page is read; a topic with no page has
  `minutes: 0`. `cards`, `known` and `due` count the topic's [deck](#flashcards) (0 with none).
  `state` is `done` when the lesson is read, every problem solved and every card known (S6),
  `in_progress` when any has started and it is not done, else `not_started`. `current` is the `slug`
  of the topic in progress worked on last (a lesson part read, a Run, a Submit or a draft saved of
  one of its problems, or a card answered; [core.md](core.md#the-current-topic)), else the first not
  started; `null` when all are done. With no path in
  any pack it is `{topics: [], current: null, done: 0, total: 0}`. (Until 0.5.0 it also had
  `roadmap`, the file's id, for the roadmap routes, which are gone.) Everything is
  sent whatever the setting `blind` says, as `GET /api/problems` does: a problem's
  `topics_hidden` says that being listed under its topic gives the topic away, and a door that
  hides topics does not show it there.
- `topics_hidden`, on a problem of `GET /api/problems`, `GET /api/problems/{slug}`,
  `GET /api/sets/{id}` and `GET /api/path`, says whether to [hide its topics](catalog.md#hidden-topics). `topics`, `wiki`
  and a set's sections are sent as ever: the client leaves them out. While the setting `blind` is on,
  `GET /api/problems` and `GET /api/progress` list the easiest first, then by title, unless `sort`
  says otherwise (`sort=difficulty` then breaks its ties by title too, not by the pack's order).
- `GET /api/pick`: one problem that is not solved, at random, as the list gives it. It takes the
  filters of `GET /api/problems`, without `sort`; 404 `nothing_to_pick` when none passes.
- `/api/sets`: `GET` lists the packs' sets with their counts, each read-only with the `pack` it
  comes from; `GET /api/sets/{id}` reads one, its sections in order, each problem with its
  `position` (from 0), title, difficulty, status and star, and the counts. There is no route that
  makes, changes or deletes a set.
- `GET /api/problems/{slug}`: `case_count` is how many cases a Submit checks, the examples and the
  hidden cases together; the user's own are not in it. `statement`, `hints` and `solution` are the pack's Markdown unchanged,
  and `images` maps each [pack image](content.md#images) they show, by the path as written, to a
  `data:` URL. Sending them inline needs no route for pack files, so they reach a browser and
  `morecode://` alike, behind the token, with nothing more to fetch.
- `POST /api/problems`: a [template](catalog.md#a-new-problem) in the user's `local` pack.
- `GET /api/problems/{slug}`: `wiki` lists the [wiki pages](catalog.md#the-wiki) of its topics and
  those that name it, the main topic's first.
- `GET /api/wiki` (with `text`, a filter on the topic and the title, and `subject`, `algorithms`
  when left out) and `GET /api/wiki/{slug}` (a page of any subject): the index of the subject's
  pages, [in the order to read it](catalog.md#the-wiki), and one page with its `markdown`, `problems`
  (each as the list gives it, status included), `backlinks`, `images` (as a problem's), `visuals` and
  the
  `previous` and `next` page of its topic, null at the topic's ends. `overview` is the topic in one
  line on the topic's overview page, and null on any other; a page belongs to the first of its
  `topics`. `visuals` has, by the path as written, each [visual](content.md#visuals) as `{visual}`,
  its data with what the pack left out filled in, or as `{error}`, why it cannot be shown. A
  link to another page is `wiki:<slug>` in the Markdown, which the client resolves. Every page in
  an answer (the list, the page, its `backlinks`, `previous` and `next`, a problem's `wiki`) has
  `read`, and `read_at` (milliseconds since the Unix epoch) when it is [marked
  read](core.md#lesson-read-marks), null when it is not.
- `PUT /api/wiki/{slug}/read` marks a page read and `DELETE /api/wiki/{slug}/read` takes the mark
  away; both answer `{slug, read, read_at}`. A page that is marked keeps the day it was first marked
  when it is marked again, and unmarking a page that is not marked is no error. A slug that no pack
  has as a wiki page, a problem's included, is 404 `unknown_page`; the mark of a page that has left
  every pack stays, but cannot be reached until it is back.
- `POST /api/problems/{slug}/cases`: `{input, expected?}` adds a case, `{submission, index}` keeps a
  failing one from a recorded run.
- `PATCH /api/settings`: only the fields given; nothing is written if any is refused. `blind`
  (`true` or `false`) is whether to [hide topics until a problem is solved](catalog.md#hidden-topics);
  `remember_place` (`true` or `false`, `true` until set) is whether each tab opens where you left
  it after a restart. The places themselves are the app's, kept in the browser
  ([ui.md](ui.md#where-you-left-off)); the server keeps the switch only. `timer_on_typing` (`true` or
  `false`, `true` until set) is whether the solve timer starts on the first change to the code
  ([ui.md](ui.md#the-timer-starts-on-the-first-change-to-the-code)); the timer is the app's, the
  server keeps the switch only. `open_decks` (`[]` until set) and `open_topics` (`null` until set,
  as [Learn](ui.md#learn) then has the current topic open) are the decks of Cards & quizzes and the
  topics of Learn open into their lesson parts, each as `<subject>/<topic slug>`; each is kept once,
  in the order it was opened, a `PATCH` with a list replaces the list, and a name of another form is
  422 `invalid_open_decks` or `invalid_open_topics`. Settings are kept by a reset and travel in a
  backup, so what is open follows the user's data. `folded_sections`, the sidebar's folded sections,
  went in 0.9.0 with the sections (C9): a value an older version kept is not read, and a `PATCH` with
  it is 422 `invalid_body` like any unknown field.
- `GET /api/agents`: `setup`, how to add MoreCode to Claude Code, OpenCode and any other MCP client
  (each `{agent, name, steps}`, a step `{what, kind, text}` with `kind` `command` or `json`);
  `link`, only when `APPIMAGE` is set in the server's environment, the two commands that link the
  AppImage as `~/.local/bin/morecode`, with its path quoted for the shell; and `last_use`,
  `{client, tool, at}` or `null`. A call with `X-MoreCode-Client` (and `X-MoreCode-Tool`), as
  `morecode mcp` sends them, is kept as the last use once it is past the token gate
  ([cli-mcp.md](cli-mcp.md#the-last-use-by-an-agent)).
- `POST /api/packs/check`: `path` is a directory on the server's machine, absolute.
- `GET /api/backup`: all the user data as one SQLite file (`application/vnd.sqlite3`), named
  `morecode-backup-<local date>.db` by its `Content-Disposition`. `POST /api/restore` takes such a
  file as its body, raw, up to 512 MiB, and replaces all the user data with it
  ([how](core.md#backing-up-and-restoring)); it answers `from_version`, `schema_version`, `rows` by
  table and `before_restore`, the path of the copy taken before on the server's machine. A refusal
  changes nothing.
- `POST /api/reset`: the body is `{"confirm": "RESET"}`, and nothing else is accepted. It copies the
  data to `backups/morecode-before-reset-…db` and clears all progress ([what stays and what
  goes](core.md#resetting-all-progress)); it answers `{"before_reset": "<path of the copy on the
  server's machine>", "cleared": {"<table>": <rows removed>, …}}`, and `POST /api/restore` takes
  that copy. Without the confirmation it is `422 confirmation_required`; while a run or a submit is
  queued or running it is `409 runs_active`. A refusal changes nothing, and takes no copy.
- A restore and a reset check that no run is queued or running, and do their work, under the
  write side of a lock (`App::when_idle`) that queueing a run takes the read side of: a run asked
  for meanwhile waits for them and is queued on the new data, so none can start after the check
  and record a submission on the data being replaced or cleared.
- `GET /api/submissions`: the newest 100 unless `limit` says otherwise; without code, which
  `GET /api/submissions/{id}` has.
- `GET /api/machine`: what the machine has, `workers` and `memory_budget_mb`
  ([what runs may take of it](core.md#limits)), the scheduler's `load`, the sandbox and `data_dir`,
  the folder that holds your data on the server's machine (`/data` in the Docker image), which
  Settings says beside its backup and restore.
- `GET /api/submissions/{id}`: a failing case's `message` is the one its `case` event carried; it is
  `null` for a case that passed or was recorded before messages were kept.
- `GET /api/stats`: the numbers of the [stats](core.md#stats): `solved` and `total` loaded
  problems, `by_difficulty` (`easy`, `medium`, `hard`, each `{solved, total}`), `weeks` (always 12,
  oldest first, this one last, each `{start, new, reviewed}` with `start` the local Monday as
  `YYYY-MM-DD`) and `topics` (ranked first, weakest first, then the unranked by name: `subject`, `name`,
  `total`, `solved`, `right_first_time`, `usual_time_seconds` as the median or `null`, `ranked`).
  A problem that left its pack counts only in the weeks, and an empty history answers zeros.
- `GET /api/today`: what to do today, [as the core says](core.md#today): `{areas: [{id, name,
  solved, total, solved_this_week, cards, cards_known, steps}]}`, an area per subject an installed
  pack teaches, `algorithms` first and always there (`system-design`, `data-engineering` and `machine-learning` have no
  problems: their counts of them are 0). Each step is tagged by its `kind`, in this order and each left out when there is
  none: `review` (`problems`, the `today` list of `GET /api/reviews`, in Algorithms' area only;
  `decks`, the area's decks with cards due in the queue's order; and `estimate_seconds`), `continue` (`problem`,
  `draft_saved_at`, `last_worked_at` in milliseconds, `usual_seconds`) and `next_topic` (`topic`,
  the first of the learning path with problems left, `solved`, `total` and `lesson`, a wiki page
  summary). A field with no value
  (`estimate_seconds`, `draft_saved_at`, `usual_seconds`, `lesson`) is left out, not `null`.
- `GET /api/activity?weeks=16`: what was done on each day, and the streak, [as the core
  says](core.md#activity). `weeks` is 1 to 53 (16 when left out; anything else is 422
  `invalid_weeks`). The answer is `{days, streak}`: `days` has seven for each week, oldest first and
  ending today, each `{date, solved, reviewed, read, cards, quizzes, amount}` with `date` as `YYYY-MM-DD` on the
  user's local calendar and `amount` what a heat map draws; `streak` is `{current, longest, today_done}`.
- `GET /api/problems/{slug}/solve-times`: how long each accepted Submit of the problem took,
  oldest first: `times` is a list of `{submission, seconds, created_at}` and `best` is the smallest
  (`null` when none carried a time; the earliest wins a tie). `POST /api/submissions` takes an
  optional `elapsed_seconds`; it is kept only when the verdict is Accepted. A Run never stores one.
  A negative time is 422 `invalid_body`, as is one over a week (604800 seconds).
- `GET /api/reviews`: the [review queue](core.md#reviews), as `{queue, due, today, coming,
  mastered}`, each in order. `queue` is today's queue, every subject in one ([S11](core.md#flashcards)):
  each row tagged by its `kind`, `problem` (a review of `today`, as below) or `deck` (a deck of
  `GET /api/decks` with cards due, one row however many), the most overdue first; `due` is how many
  rows it has, a deck counted once, the Review badge (S12). Without decks `queue` is `today`. `today` has at most five, less those done today, and `coming` goes on where it ends: what is
  due and waits for another day, then every later date. `mastered` is the mastered problems, the last
  to be mastered first. A review has its `problem` as the list gives it, its `state` (`unsolved`,
  `coming`, `due`, `finished` (mastered), `never`), the `day` and how many `days` from today that is
  (negative when late), the `step` (0 to 3 for Day 1, Day 3, Day 7 and Day 30; `null` once
  mastered), `if_passed` (what a pass gives: `{"kind": "next_step", "days": 3}`, with 3, 7 or 30, or
  `{"kind": "mastered"}`; `null` when `step` is), `mastered_on` (a day; `null` unless mastered),
  `by_hand`, `started_at`, and the last solve that counted: `solved_at`, `solve_time_seconds` and why
  it was a struggle, `struggles`. Days are the user's calendar days. `GET /api/today` gives the same
  reviews, and the decks, in its review step. A deck (`DeckState`) has `due_day` and `due_days`: the
  earliest day of its due cards, which orders it among the problems.
- `GET /api/reviews/{slug}`: the same of one problem, solved or not, whatever its state. After an
  accepted Submit it says when the problem comes back. `PUT` `{date}` sets that
  [by hand](core.md#a-date-set-by-hand): `3d`, `2027-01-04`, `never` or `auto`. A problem not solved
  is 422 `not_solved`; another text, or a day that cannot be, 422 `invalid_review_date`.
- `POST /api/reviews/{slug}/start`: [starts the review](core.md#starting-one) and empties the editor
  if the problem is due and it was not started before; `started` says whether this request did. Send
  it each time a problem is opened. Either way the answer has the `review` and the `draft` to show,
  and `not_run` is the id of the code it kept, if any.
- `POST /api/reviews/{slug}/opened` `{what}` (204): the user opened a `hint`, the `solution` or a
  `submission`. The last needs which one, as `submission` or `not_run` (an id), since only code from
  before the review makes it a struggle.
- `GET /api/not-run` and `GET /api/not-run/{id}`: [code that was never
  run](core.md#code-that-was-never-run), listed and read as submissions are (`slug`, `limit`; newest
  first, without code in the list).
- `PUT /api/drafts/{slug}`: `keep_current: true` first keeps the draft it replaces, if that was never
  run.
- <a id="flashcards"></a>The [flashcards](core.md#flashcards) of a topic's deck
  ([`cards/<topic>.toml`](content.md#cardstopictoml)), addressed by subject and topic slug:
  - `GET /api/decks` lists every deck, of `subject` or of all (Algorithms first, each in its path's
    order), each `{subject, topic, name, group, cards, known, due, new, mastered, answered_at,
    parts}`. `parts` (P5) is each lesson part its cards name, once, with the same counts over the
    part's cards (`{slug, title, cards, known, due, new, mastered}`), in the lesson's order; a card
    with no part is counted in the deck only. `due=true` keeps those with a card due: which decks
    have due cards, and how many, for Today and Review (S11). An unknown `subject` is 404
    `unknown_subject`.
  - `GET /api/decks/{subject}/{topic}` is one, `{deck, cards}`: each card `{id, pack, question,
    answer, part, state, known, day, days, step, if_right, answered_at, answers}`, with `part` its
    lesson page `{slug, title}` (`title` null when no pack has the page) or null, `state` `new`,
    `due`, `coming` or `mastered`, `day` and `days` as a review's (a card answered wrong is due on
    the day of that answer), and `if_right` what a right answer today gives, `{"kind": "days",
    "days": 3}` or `{"kind": "mastered"}`. 404 `unknown_deck` when no pack has it.
  - `POST /api/decks/{subject}/{topic}/sessions` (201) starts a session of its due cards, or with
    `{"every_card": true}` of all of them; `{"part": "<slug>"}` (P5) holds only the cards of one
    lesson part of the deck, its due cards or every card by the same rule; the body may be left out.
    With nothing due and not every card asked for it is 422 `nothing_due`; a card never answered is
    `new`, not due, so a deck's first session asks for every card. A part no card of the deck comes
    from is 404 `unknown_part`. A session is `{id, subject, deck, part, due, every_card,
    started_at, cards, left, next, right, wrong, over}`, with `part` the part of the deck it is of
    (null for a whole deck), `due` how many cards of its part, its deck (or subject) are
    due now and each card's `topic` and `topic_name` its deck's: `cards` in its order as they stand now, `left` the ids still
    to answer, `next` the first of them or null, `right` how many cards were last answered right in
    it, `wrong` how many wrong answers it had, and `over` when nothing is left.
  - `POST /api/card-sessions` `{subject}` (201) starts a session of every due card of the subject,
    across its decks, deck by deck in the path's order: its section's "Study the N due" (S9). `deck`
    is null in it. 422 `nothing_due` when no card is due, 404 `unknown_subject` for one no pack
    teaches.
  - `GET /api/card-sessions/{id}` reads one, 404 `unknown_session` when there is none.
  - `POST /api/card-sessions/{id}/answers` `{card, right}` answers a card: it answers `{card,
    session}`, the card as it stands now. A wrong card stays in `left`, after the others; a right
    one leaves it. A card that is not left is 422 `card_not_left`, and an over session 422
    `session_over`.
- `POST /api/lint` and `POST /api/format` take `{code}` and run the bundled ruff
  ([judge.md](judge.md#lint-and-format)). Lint answers the diagnostics with UTF-16 spans, which is
  what the editor counts; format answers the formatted code, or 422 `syntax_error`.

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
floor); more than the whole budget is 422 `run_too_big`. A Submit also runs the
reference solution and is judged against it ([judge.md](judge.md#comparison-with-the-reference)).
It is pinned to the scheduler's cores only where a cpuset set them
aside (`Machine::pins_runs`).

### Events

`GET /api/runs/{id}/events` is `text/event-stream`. Each event has an `id` (its position, from 0), an
`event` name, and a `data` line of JSON whose `event` field is the same name (`RunEvent` in the
document):

| Event | Data |
|---|---|
| `queued` | `position` (0 is next). Sent while it waits, and may be sent once even for a run that starts at once. |
| `started` | `total` |
| `step` | `step`: what a Submit goes on to, `reference` (the reference solution runs), `solution` (its cases follow) or `comparing` (every case passed) |
| `case` | the judge's [case report](judge.md#events), with `name` (`pack:3`, `custom:7`) |
| `finished` | the judge's summary, with `submission` (its id in the history, or `null`), `record_error`, `comparison` with the reference (`null` for a Run, and for a Submit that failed a case) and `ref_ratio` ([below](#what-is-recorded), or `null`) |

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
A Submit that passed every case also records `ref_ratio`, its CPU time over the reference solution's
(`comparison.ratio`), accepted or not, which its `finished` event, `GET /api/submissions` and `GET /api/submissions/{id}` give. A Submit that
carried `elapsed_seconds` records it too, as `solve_time_seconds`, but only when the verdict is
Accepted; a Submit with another verdict, and every Run, drops it.

## The store, and not blocking

A `Store` is one SQLite connection (`Send`, not `Sync`) and its calls block, so no handler holds
one. `AppState::blocking` moves the work to tokio's blocking pool, where `App::store` lends it an
idle connection (opening one if none is, keeping at most 4 afterwards). WAL lets them read while one
writes. A run's thread records its result the same way. The catalog is behind a `RwLock`, written
only when a problem is created. The judge runs code only inside a scheduler job, on that job's
thread. A Run is submitted to share the machine with others, a Submit to [run
alone](core.md#slots), so that nothing MoreCode does slows what it measures.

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
