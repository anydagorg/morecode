# CLI and MCP

`crates/morecode`: the binary, with the clap CLI and the MCP server (stdio).

## Decisions

- **D1.** The CLI and MCP are thin clients of the HTTP routes: they never open the store. They start
  `serve` in the background when it is not running, and find it through
  [`server.json`](api.md#morecode-serve).

## Finding the server

`morecode::client::Client::connect()` is the one way in, for the CLI and for MCP:

1. Read [`server.json`](api.md#morecode-serve) in the data directory and ask `GET /api/health` with
   its token. An answer is the server; a missing file or no answer (a server that was killed leaves
   the file) means there is none.
2. Otherwise start the same executable with `serve` and ask again until it answers. It runs in its
   own process group, so a Ctrl-C in the terminal does not reach it, and goes on after the command
   has ended. Its stderr is appended to `<data>/server.log` (emptied past 1 MiB); its stdout, which
   carries the token, is thrown away. A server that does not come up is reported with what it wrote
   there. When two clients start one at once, the second `serve` exits and both use the first.

The client never uses a proxy from the environment: the server is on this machine, and the token
must go nowhere else.

`get`, `post`, `put`, `patch` and `delete` give the route's JSON (`null` for 204) or an `Error`
with the API's `code` and `message`; `judge` queues a Run or a Submit and waits for its `finished`
event, handing each event to the caller;
`topic_names` turns topics written in any case into the packs' spelling; `path` builds an address
from percent-encoded parts. The calls block. A client holds one server's address and token, so a
long-lived process connects again for each piece of work.

## The CLI

`crates/morecode/src/cli.rs` is the clap tree, `commands.rs` calls the routes and `render.rs` turns
their answers into text. `--help` on any command lists its arguments.

| Command | Route |
|---|---|
| `problems [text] [--difficulty D] [--topic T] [--status S] [--starred] [--set ID] [--sort O] [--topics]` | `GET /api/problems` |
| `pick [text]`, with the filters of `problems` | `GET /api/pick` |
| `show <slug> [--hints] [--solution] [--topics]` | `GET /api/problems/{slug}` |
| `draft get\|set\|reset <slug> [file]` | `/api/drafts/{slug}` |
| `solve-times <slug>` | `GET /api/problems/{slug}/solve-times` |
| `lint <file>`, `fmt <file> [--write]` | `POST /api/lint`, `POST /api/format` |
| `run <slug> <file>`, `submit <slug> <file> [--elapsed SECONDS]` | `POST /api/runs`, `POST /api/submissions`, then the events |
| `cancel <id>` | `DELETE /api/runs/{id}` |
| `history [slug] [--limit N]` | `GET /api/submissions` and `GET /api/not-run` |
| `history --id N`, `history --not-run N` | `GET /api/submissions/{id}`, `GET /api/not-run/{id}` |
| `review [slug]` | `GET /api/reviews`, `GET /api/reviews/{slug}` |
| `review set <slug> <date>` | `PUT /api/reviews/{slug}` |
| `review start <slug>` | `POST /api/reviews/{slug}/start` |
| `case list\|add\|keep\|rm <slug> …` | `/api/problems/{slug}/cases` |
| `progress`, `star <slug>`, `unstar <slug>` | `GET /api/progress`, `/api/stars/{slug}` |
| `stats` | `GET /api/stats` |
| `today` | `GET /api/today` |
| `activity [--weeks N]` | `GET /api/activity` |
| `sets`, `set show <id> [--topics]` | `GET /api/sets`, `GET /api/sets/{id}` |
| `path [--subject S]` | `GET /api/path` |
| `subjects` | `GET /api/subjects` |
| `decks [--subject S] [--due]`, `deck <topic> [--subject S]` | `GET /api/decks`, `GET /api/decks/{subject}/{topic}` |
| `study <topic> [--subject S] [--all]`, `study show <session>` | `POST /api/decks/{subject}/{topic}/sessions`, `GET /api/card-sessions/{id}` |
| `study due [--subject S]` | `POST /api/card-sessions` |
| `study answer <session> <card> right\|wrong` | `POST /api/card-sessions/{id}/answers` |
| `quizzes [--subject S] [--topic T]`, `quiz show <slug>` | `GET /api/quizzes`, `GET /api/quizzes/{slug}` |
| `quiz check <slug> <number> <letter>`, `quiz take <slug> <letters>…` | `POST /api/quizzes/{slug}/check`, `POST /api/quizzes/{slug}/attempts` |
| `config get [key]`, `config set <key> <value>` | `/api/settings` |
| `machine` | `GET /api/machine` |
| `backup [file] [--force]`, `restore <file> [--yes]` | `GET /api/backup`, `POST /api/restore` |
| `reset [--yes]` | `POST /api/reset` |
| `new <slug> [--title] [--difficulty] [--topic]`, `pack check <dir>` | `POST /api/problems`, `POST /api/packs/check` |
| `wiki [--text T] [--subject S]`, `wiki <slug>` | `GET /api/wiki`, `GET /api/wiki/{slug}` |
| `wiki read <slug> [--undo]` | `PUT /api/wiki/{slug}/read`, `DELETE /api/wiki/{slug}/read` |
| `mcp setup [--agent claude-code\|opencode\|other]` | `GET /api/agents` |

`serve`, `doctor` and `mcp` (which serves MCP) are not features, nor are the parents `draft`, `case`, `set`,
`config`, `pack` and `quiz`: `doctor` reads the sandbox itself, with no server.

- A `<file>` of `-` is standard input.
- `show` ends with the problem's wiki pages (`Wiki: two-pointers`), when it has any; `wiki <slug>`
  prints the page's Markdown, then its problems, the pages that link to it, and the previous and
  next page of its topic. `wiki` lists the pages [in the order to read them](catalog.md#the-wiki),
  an overview with its topic in one line, and `read` after a page that is [marked
  read](core.md#lesson-read-marks); `wiki <slug>` says `Read 2 days ago` under the topics. `wiki read
  <slug>` marks a page (`marked <slug> read`) and with `--undo` takes the mark away. Since `wiki
  read` is a subcommand, no page can be read with `wiki <slug>` when its slug is `read`. The captions of a [visual](content.md#visuals) take its
  place, numbered by step; `--json` has its data.
- `path` prints the [learning path](catalog.md#the-learning-path): a line with how many topics are
  done and the current one, then the topics in their groups, each as `✓` (done), `▶` (the current
  topic) or `·`, its number and name, its state, its lesson (`lesson read`, `lesson 1/3 read`,
  `lesson not read` or `no lesson`) with its read time, `2/5 solved` or `no problems`, and for a
  topic with a [deck](core.md#flashcards) `3/5 known` (in place of `no problems` when it has none).
  With no group in the path the topics are one list. A problem counts under its main topic, the first that
  `show` prints; `problems --topic` finds it under any. `--json` has the route's answer. `problems --sort
  path` lists the problems in the path's order.
- `subjects` prints one line a [subject](catalog.md#subjects): its name, its id (what `--subject`
  takes: `algorithms`, `system-design`, `data-engineering`, `machine-learning`), its topics done, pages read and, when it has problems,
  problems solved, and its packs. `path --subject` and `wiki --subject` (and `get_path` and
  `list_wiki_pages` with `subject`) give that subject's; left out, they are Algorithms', and a
  subject no installed pack teaches is refused with `unknown_subject`. `path` names a subject other
  than Algorithms in its first line (`Learning path of System design: …`).
- `decks` lists the decks of [flashcards](core.md#flashcards), of every subject unless `--subject`
  says: each with its topic's name and slug, its subject, its cards and how many are known and
  due; `--due` keeps those with a card due. `deck <topic>` prints each card's question and answer,
  the lesson part it comes from and when it comes back. `study <topic>` starts a session of the
  deck's due cards (every card with `--all`) and prints its id, how far it is and the next card,
  with what a right answer gives and the command that answers it; `study answer <session> <card>
  right` (or `wrong`) answers that card and prints the next, until the session is over, and `study
  show <session>` prints where one is. A card answered wrong comes back before the session ends.
  `deck` and `study` take System design's decks unless `--subject` says otherwise. Two subjects may
  have a topic of the same name, so a session or a quiz of a subject other than System design names it
  after the topic (`Session 1 of Foundations · Data engineering`). Since `show` and
  `answer` are subcommands, no deck can be studied with `study <topic>` when its slug is `show` or
  `answer`.
- `quizzes` lists the [quizzes](core.md#quizzes), one a line: slug, title, topic and subject,
  `10 questions`, and `best 8 of 10, passed` or `not taken`; of every subject unless `--subject`
  names one. `quiz show <slug>` prints its questions with their choices lettered `A.`, `B.`, … and
  no answer. A choice is given by its letter, in any case: `quiz check <slug> 3 B` says `Right.` or
  `Not quite: the answer is C.`, then why and `Read more: morecode wiki <page>`, and keeps nothing;
  `quiz take <slug> ABCA…` (one letter a question, in one word or several) is an attempt: its score,
  whether it passed, the best score (`(a new best)`), and each question as `✓` or `✕` with why. A
  letter past `F`, or answers that do not fit the quiz, are refused. The API and MCP name a choice
  by its index from 0, and a question by its number from 1.
- `pick` prints the title, difficulty and slug of a problem that is not solved, at random; with none
  left it says so and exits 1.
- `backup` writes `morecode-backup-YYYY-MM-DD.db` in the working directory, the name the server
  gives it, unless a file is named; `-` is standard output. It never replaces a file without
  `--force`, and writes through a file of its own beside it, mode `0600`, so a failed backup leaves
  no half file. `restore` reads a file or, with `-`, standard input; it asks first on a terminal
  and otherwise needs `--yes`, as it does when the backup comes on standard input. It prints what
  came back and where the data as it was before went. So a container's data comes out with
  `docker exec <c> morecode backup - > morecode.db` and goes back with
  `docker exec -i <c> morecode restore - --yes < morecode.db`.
- `reset` clears all your progress ([what goes](core.md#resetting-all-progress)): on a terminal it
  asks you to type `RESET`, and otherwise needs `--yes`. It sends `{"confirm": "RESET"}`, and
  prints what was removed and the copy it took first, which `morecode restore` takes.
- `config set theme paper-dark` chooses Paper, Paper dark or follows the system with `system`,
  and `config set primary blue` chooses the primary colour (`green`, `blue`, `purple`, `rose` or
  `graphite`; [the themes](ui.md#themes)).
- `config set blind on` (`off`, `true` and `false` too) [hides topics until a problem is
  solved](#hidden-topics). `config set remember_place off` (`on`, `true` and `false` too) stops
  each tab opening where you left it ([ui.md](ui.md#where-you-left-off)); it is on until set.
  `config set timer_on_typing off` (`on`, `true` and `false` too) stops the solve timer starting on
  the first change to the code ([ui.md](ui.md#the-timer-starts-on-the-first-change-to-the-code)); it
  is on until set.
  `config set open_topics system-design/foundations` (topics, one or several with commas, or `none`)
  opens topics into their parts on [Learn](ui.md#learn), as `open_decks` does decks on [Cards &
  quizzes](ui.md#cards--quizzes).
- A run's cases are numbered from 1, as `case keep <slug> <number>` takes them (the API's `index`
  is from 0). `case keep` uses the newest run of the problem unless `--submission` names one.
- A set's problems are numbered from 1 too (the API's `position` is from 0).
- `run` and `submit` show each case on stderr as it ends (one line that is rewritten, on a
  terminal), then the result and the failing cases on stdout. The first line on stderr is the run's
  id, for `cancel`.
- An accepted `submit` says how its runtime stands to the reference solution's and, when
  `--elapsed SECONDS` was given, how long the user took: `1.2× the reference · solved in 18:42`.
  One that works but costs too much is not accepted (exit code 2), and says what it used too much of,
  the limit, and what kind of approach to look for; an accepted one far slower than the reference
  says that there is probably a faster approach. `history` shows the same ratio as `1.2× ref`. `submit --elapsed SECONDS` sends the workspace
  timer's time, which the server keeps only when the submission is accepted.
- `solve-times` lists each accepted submission's time, oldest first, with its submission id and how
  long ago it was; the best is marked `best`.
- `history` lists submissions and [code that was never run](core.md#code-that-was-never-run)
  together, newest first; the latter are marked `Not run`, and `--not-run` with their number prints
  one. With `--json` the two routes' answers are one list in the same order, where each piece of code
  that was never run has `"not_run": true`: the two count their ids apart.
- `review` prints [what to review today](core.md#what-is-for-today), then what comes next, then what
  is mastered. Each review has its step (`Day 1`, `Day 3`, `Day 7` or `Day 30`), a date as
  `3 days late`, `today`, `tomorrow`, a day of the coming week, or the date, and `if you pass: back
  in 3 days` (or `mastered`); a mastered problem has `mastered 17 December 2026`. `review <slug>`
  says when one problem comes back and why, with its step and what a pass gives, or that it is
  mastered since a day. What to review today is the route's `queue`: a deck of flashcards with
  cards due is a row among the problems, `caching  3 cards  6 of 14 known  2 days late  System
  design: each card on its own` (S11), studied with `morecode study <topic>`. The `<date>` of `review set` is `3d`, `2027-01-04`, `never` or
  `auto`.
- `show --hints`, `show --solution`, `history --id` and `history --not-run` also send `POST
  /api/reviews/{slug}/opened`, with `--json` too: what you read here counts [as it does in the
  app](core.md#the-steps). If that fails the command does not.
- `stats` prints the solved count and each difficulty, the last 12 weeks with their starting day
  (the last one `this week`) and their `New` and `Reviewed` counts, then the ranked topics with
  solved, right first time and usual time, and the unranked topics by name under
  `Not ranked yet (under three solved):`. A topic of a subject other than Algorithms is followed by
  the subject's name. Before the first solve it prints `Nothing solved yet.`
  (`docs/architecture/core.md`, "Stats" has what each number means). `--json` prints the route's
  answer.
- `today` prints each area's counts (an area per subject; `System design: 4 of 17 cards known`, and
  `N of M cards known` after the solved counts of an area with cards), then its steps numbered in
  the order to do them: the reviews due (with the time they take and a row for each problem and
  each deck with cards due), the problem to continue (with when its draft
  was saved and its usual time) and the next topic with the lesson to read first
  (`morecode wiki <slug>`). With no step it says `nothing to do today`. `--json` prints the
  route's answer.
- `activity` draws the last weeks (16, or `--weeks` 1 to 53) as a heat map: a column for each week,
  Monday at the top, a shade for each day by its `amount` (`·` nothing, then `░ ▒ ▓ █` for 1, 2, 3 to 4
  and 5 or more; ten cards make one), then the counts of the weeks and the streak (`Streak: 3 days, longest 5 days;
  nothing yet today: one more keeps it`). `--json` prints the route's answer.
- `mcp setup` prints [how to add MoreCode to an agent](#adding-it-to-an-agent): Claude Code,
  OpenCode and Other, each command or JSON under what it is for, then the two commands that link the
  AppImage when the server runs from one, then the [last use by an agent](#the-last-use-by-an-agent).
  `--agent` prints one agent's setup alone. `--json` prints the route's answer, whatever `--agent`
  says.
- `machine` shows the cores and the memory, how many runs may go at once and in how much memory, what
  is running, and the sandbox's report.
- `--json`, on every command, prints the route's answer as the server gave it; nothing else is
  printed, and a failure is the API's `{code, message}` on stderr. `run` and `submit` print one
  object: the queued run (`id`, `total`, `skipped`), `cases` and `finished`. `config get <key>`
  prints the value alone, and `cancel` and `case rm`, whose routes answer nothing, print `null`.

| Exit code | When |
|---|---|
| 0 | success; also a `run` that was judged, whatever it found |
| 1 | a refused or failed request, a wrong command line, a `run` that was cancelled or that MoreCode could not do, a pack that `pack check` finds wrong, a degraded sandbox for `doctor` |
| 2 | a `submit` whose verdict is not Accepted |

### Hidden topics

With the setting `blind` on, the CLI and the MCP server leave out the topics of each problem the
server marks [`topics_hidden`](catalog.md#hidden-topics), and what names them (`topics.rs`, for both):

- its topics, for which `problems`, `show` and `set show` say "topic hidden". `problems` has a column
  of topics only when it hides one or with `--topics`;
- the wiki pages of `show` and `get_problem`, and a `wiki:` link in the statement, which becomes
  `[topic hidden]`;
- a set's section titles and its order: `set show` and `get_set` give one list, easiest first. The
  numbers in a set go too, as they tell which problems are side by side.

`--topics`, or `show_topics` over MCP, gives everything. `--json` is the route's answer, so it has the
topics, with `topics_hidden` beside them. The MCP tools of the reviews leave hidden topics out of
their answers too, and the server's instructions tell an agent not to name one.

### `lint`

- `lint` prints one `file:line:column: CODE message` for each diagnostic, with `  fix: <what ruff
  would do>` below when it has a fix; `<stdin>` is the file for `-`, and `no problem found` stands
  for none. The route's `span` counts UTF-16 code units, so the line and the column (both from 1,
  the column in characters) are worked out from the code sent (`position.rs`, which the MCP's
  `lint_code` uses too), with lines and columns as ruff counts them: a lone `\r` ends a line, and a
  leading byte order mark is not a column. Finding something is still exit code 0.

### Tests

`crates/morecode/tests/cli.rs` runs the binary against a server that its first command starts on a
temporary data directory (skipped without the bundled runtime, failing under
`MORECODE_REQUIRE_SANDBOX`), and against a stand-in server to see the requests it sends.
`render.rs` holds the plan's terminal examples as unit tests.

## The MCP server

`morecode mcp` serves [MCP](https://modelcontextprotocol.io) over stdio, with
[`rmcp`](https://crates.io/crates/rmcp): tools only, no resources or prompts.
`crates/morecode/src/mcp.rs` declares each tool with its description and argument types (the JSON
schema is made from them, and an unknown argument is refused); `mcp/shape.rs` cuts answers down to
size.

### Adding it to an agent

The app shows this setup in **Settings › Agents**, with a Copy button for each command, and
`morecode mcp setup` prints it; both come from `GET /api/agents`, whose text a test keeps the same
as this section's. From an AppImage they also show the two commands that link it as `morecode`
(see the README), with the AppImage's own path, as the server finds it in `APPIMAGE`.

With `morecode` on the `PATH`, as [the packages give it](desktop.md#from-a-terminal-and-an-mcp-client)
(from a checkout, give the binary's full path, such as `$PWD/target/debug/morecode`):

Claude Code, for every project of yours (leave out `--scope user` for this one only):

```sh
claude mcp add --scope user morecode -- morecode mcp
```

OpenCode (2.x), for every project (leave out `--global` for this one only):

```sh
opencode mcp add --global morecode -- morecode mcp
```

or by hand in its `opencode.json`:

```json
{
  "mcp": {
    "servers": {
      "morecode": { "type": "local", "command": ["morecode", "mcp"] }
    }
  }
}
```

Any other MCP client, in the `mcpServers` of its configuration:

```json
{
  "mcpServers": {
    "morecode": { "command": "morecode", "args": ["mcp"] }
  }
}
```

`claude mcp list` and `opencode mcp list` then show it as connected. It uses the same data directory
as the app, so what an agent solves shows there. `MORECODE_HOME` in the server's environment picks
another.

### Tools

| Tool | Arguments (optional in brackets) | Route |
|---|---|---|
| `list_problems` | [`text`, `difficulty[]`, `topics[]`, `status[]`, `starred`, `set`, `sort`, `show_topics`] | `GET /api/problems` |
| `pick_problem` | [`text`, `difficulty[]`, `topics[]`, `status[]`, `starred`, `set`] | `GET /api/pick` |
| `get_problem` | `slug`, [`hints`, `solution`, `show_topics`] | `GET /api/problems/{slug}` |
| `get_draft`, `save_draft`, `reset_draft` | `slug`, `code` to save | `/api/drafts/{slug}` |
| `get_solve_times` | `slug` | `GET /api/problems/{slug}/solve-times` |
| `lint_code`, `format_code` | `code` | `POST /api/lint`, `POST /api/format` |
| `run_code`, `submit_solution` | `slug`, `code`; [`elapsed_seconds`] for a Submit | `POST /api/runs`, `POST /api/submissions`, then the events |
| `cancel_run` | `id` | `DELETE /api/runs/{id}` |
| `list_submissions` | [`slug`, `limit`] | `GET /api/submissions` and `GET /api/not-run` |
| `get_submission` | `id` [`not_run`] | `GET /api/submissions/{id}`, or `GET /api/not-run/{id}` |
| `list_reviews` | [`slug`] | `GET /api/reviews`, `GET /api/reviews/{slug}` |
| `set_review`, `start_review` | `slug`, and `date` to set | `PUT /api/reviews/{slug}`, `POST /api/reviews/{slug}/start` |
| `list_test_cases` | `slug` | `GET /api/problems/{slug}/cases` |
| `add_test_case` | `slug`, and `input` [`expected`] or `submission` and `index` | `POST /api/problems/{slug}/cases` |
| `delete_test_case` | `slug`, `id` | `DELETE /api/problems/{slug}/cases/{id}` |
| `get_progress` | | `GET /api/progress` |
| `get_stats` | | `GET /api/stats` |
| `get_today` | | `GET /api/today` |
| `get_activity` | [`weeks`] | `GET /api/activity` |
| `get_path` | [`subject`] | `GET /api/path` |
| `list_subjects` | | `GET /api/subjects` |
| `list_decks`, `get_deck` | [`subject`, `due`]; `topic` [`subject`] | `GET /api/decks`, `GET /api/decks/{subject}/{topic}` |
| `start_card_session`, `get_card_session` | `topic` [`subject`, `every_card`]; `session` | `POST /api/decks/{subject}/{topic}/sessions`, `GET /api/card-sessions/{id}` |
| `start_due_card_session` | [`subject`] | `POST /api/card-sessions` |
| `answer_card` | `session`, `card`, `right` | `POST /api/card-sessions/{id}/answers` |
| `list_quizzes`, `get_quiz` | [`subject`, `topic`]; `slug` | `GET /api/quizzes`, `GET /api/quizzes/{slug}` |
| `check_quiz_answer`, `submit_quiz` | `slug`, `number`, `choice`; `slug`, `answers[]` | `POST /api/quizzes/{slug}/check`, `POST /api/quizzes/{slug}/attempts` |
| `star_problem`, `unstar_problem` | `slug` | `/api/stars/{slug}` |
| `list_sets`, `get_set` | ; `id` [`show_topics`] | `GET /api/sets`, `GET /api/sets/{id}` |
| `get_settings`, `update_settings` | [`theme`, `primary`, `code_size_px`, `app_text_percent`, `blind`, `remember_place`, `timer_on_typing`, `open_decks`, `open_topics`] to update | `/api/settings` |
| `get_machine` | | `GET /api/machine` |
| `create_problem` | `slug`, [`title`, `difficulty`, `topics[]`] | `POST /api/problems` |
| `check_pack` | `path` | `POST /api/packs/check` |
| `create_backup`, `restore_backup` | `path` | `GET /api/backup`, `POST /api/restore` |
| `reset_progress` | `confirm` (`"RESET"`) | `POST /api/reset` |
| `list_wiki_pages`, `get_wiki_page` | [`text`, `subject`]; `slug` | `GET /api/wiki`, `GET /api/wiki/{slug}` |
| `mark_read` | `slug`, [`read`] | `PUT /api/wiki/{slug}/read`, or `DELETE` when `read` is false |

### The last use by an agent

Every route a tool calls carries two headers, set by the client of `morecode mcp`
(`Client::with_caller`): `X-MoreCode-Client`, the `clientInfo.name` the MCP client gave in its
`initialize` (`unknown` when it gave none), and `X-MoreCode-Tool`, the tool it called. Both are
percent-encoded. The server, past the token gate, keeps the latest call that has
`X-MoreCode-Client` as the last use: the client, the tool and the time, under the setting
`agent_last_use` ([`Store::record_agent_use`](core.md)). Only the latest is kept, not a log, and a
call that is refused counts too. The CLI and the UI send neither header, so they change nothing.

`GET /api/agents` answers it as `last_use: {client, tool, at}` (`at` in milliseconds since the
epoch), or `null` before any agent has used MoreCode; Settings › Agents shows it as "Last used by an
agent 5 minutes ago, claude-code, calling list_problems".

The setup has no tool: an agent that could call one is already set up. So the feature is in
[`no_mcp`](#no-mcp-tool).

### What a tool answers

- The route's JSON, as text. A refusal is a result marked `isError` with the API's
  `{code, message}`. A route that answers nothing gives `{"cancelled": id}` or `{"deleted": id}`.
- **Cases are counted from 0**, as the API counts them (the CLI shows them from 1): the `index` of
  `run_code`, `submit_solution` and `get_submission`, `finished.failed_case`, the server's messages,
  and the `index` that `add_test_case` takes. So are a set's: the `position` of `get_set`.
- `run_code` and `submit_solution` wait for the verdict and answer `{id, total, skipped, cases,
  finished}`. A Run lists every case; a Submit only those that did not pass. A case that passed
  keeps `index`, `name`, `verdict`, `time_ns` and what it printed, there and in `get_submission`.
- A model's context is small beside a large test case, so a case's `input` (each argument), `expected`,
  `output`, `message`, `stdout` and `stderr` over 2000 bytes keep their start and end, with the whole
  length in between; so do `finished`'s `error`, `stdout` and `stderr`. Code is never cut.
- `get_problem` leaves out the hints and the solution article unless asked, so an agent can coach
  without spoiling. It always leaves out `images`: base64 an agent cannot look at, whose
  alternative text is in the Markdown. So does `get_wiki_page`, which has the captions of each
  [visual](content.md#visuals) in its place in the Markdown, not its drawing data.
- A problem's [hidden topics](#hidden-topics) are left out unless `show_topics` asks for them.
- `get_progress` lists only the problems started or starred; the counts cover all.
- `list_submissions` has [code that was never run](core.md#code-that-was-never-run) among the
  submissions, marked `not_run`, as `history --json` does.
- **What an agent reads is not what you opened**: `get_problem` and `get_submission` note nothing, so
  an agent can read the hints to coach you and your review stays clean.
- `create_backup` writes the file itself, at `path` (a relative one from where the MCP server
  runs), never over one: that is `file_exists`. `restore_backup` reads it and sends it. Its
  description says it replaces all the user's data and is only for when they ask; it is marked
  destructive.
- `reset_progress` takes `confirm`, which must be `RESET`: any other value is the route's
  `confirmation_required`. Its description says it clears all the user's progress and is only for
  when they ask; it is marked destructive, and answers the route's JSON.
- `get_stats` says in its description what it is good for: choosing what to practise next. It
  answers the route's JSON, the same numbers the command prints.
- `get_today` says in its description that it tells an agent what to work on next. It answers the
  route's JSON, the same steps the command prints.
- `get_activity` takes `weeks` (1 to 53; 16 when left out) and answers the route's JSON, the same
  days and streak the command draws.
- `lint_code` adds `line` and `column` (from 1, in characters) to each diagnostic, beside its `span`
  in UTF-16 code units.
- `check_pack` takes a relative `path` from the MCP server's working directory.

A client that cancels a `run_code` or `submit_solution` call (`notifications/cancelled`) cancels the
run too. Closing stdin ends `morecode mcp`; the `serve` it started goes on.

### Tests

`crates/morecode/tests/mcp.rs` is an MCP client over the process's stdio against a real server
(skipped without the bundled runtime, as the CLI's tests), including wave 1's "list the unsolved
Medium problems and submit one".

## Parity

Every feature has a route, a CLI command and an MCP tool. [`../parity.json`](../parity.json) lists
them, and `crates/morecode/tests/parity.rs` compares the list with what the code offers. What only
the desktop app can do is [listed apart](#desktop-only), and so is what has [no MCP tool](#no-mcp-tool).

### An entry

```json
{
  "id": "stars",
  "what": "Star and unstar a problem",
  "status": "planned",
  "rest": ["PUT /api/stars/{slug}", "DELETE /api/stars/{slug}"],
  "cli": ["star", "unstar"],
  "mcp": ["star_problem", "unstar_problem"]
}
```

| Field | Meaning |
|---|---|
| `id` | unique name of the feature |
| `what` | what a user can do |
| `status` | `planned` or `done` |
| `landed` | optional, only while `planned`: the doors already built, of `rest`, `cli`, `mcp` |
| `rest` | `METHOD /api/...`, with `{name}` for a path parameter |
| `cli` | command paths without arguments or flags, such as `case add` |
| `mcp` | tool names |

The names in a planned entry are the intended ones. An issue that has to build something different
changes the entry in the same pull request.

### Desktop only

The `desktop_only` list holds what the Electron shell does and so has no route, command or tool:

| Field | Meaning |
|---|---|
| `id` | unique name, which no feature has |
| `what` | what a user can do |
| `why` | why it has no route, command or tool |

All three are required and not empty, and there is no other field. Keep the list short: a feature
that the server could offer belongs in `features`.

### No MCP tool

The `no_mcp` list holds the features that have a route and a command but no MCP tool, with why:

| Field | Meaning |
|---|---|
| `id` | the `id` of a feature, whose `mcp` is `[]` |
| `what` | what a user can do |
| `why` | why there is no tool |

All three are required and not empty, there is no other field, and an `id` is listed once. A
feature with no tool must be in the list, and a feature in the list must have no tool. Today it is
`agents`: the setup of an agent is no use to an agent that is already set up.

### The three registries

| Door | Registry | How to register |
|---|---|---|
| `rest` | `morecode_api::routes()` in `crates/morecode-api/src/lib.rs` | nothing to list by hand: add the handler with its `#[utoipa::path]` to `routes::router()`, which builds the server and the list from it ([`api.md`](api.md#one-declaration)). |
| `cli` | `morecode::cli::commands()` in `crates/morecode/src/cli.rs` | nothing to do: it is read from the clap tree, so add the subcommand to `Cli`. Hidden commands do not count. |
| `mcp` | `morecode::mcp::tools()` in `crates/morecode/src/mcp.rs` | nothing to do: it is read from the router the server serves, so add a `#[tool]` method to `Server`. |

### Marking a door built

1. Build the route, command or tool, and register it.
2. In `parity.json`, add the door to the feature's `landed`, for example `"landed": ["rest"]`.
3. Whoever builds the last of the three sets `"status": "done"` and removes `landed`.

The test checks every door of a `done` feature and the `landed` doors of a planned one, and names
what is missing:

```
feature `stars` is missing cli `unstar`, mcp `unstar_problem`
```

The test also works the other way. Every name a registry offers must be listed by some feature, in
any status, or be one of the explicit exceptions in `not_features` (in `tests/parity.rs`):

```
rest `PUT /api/stars/{slug}` is offered but no feature in docs/parity.json lists it
cli `star` is offered but no feature in docs/parity.json lists it
```

So a new route, command or tool fails until you add the feature (or the `landed` door) that lists it.
The exceptions are what is not a feature: the health and OpenAPI routes (`GET /api/health`,
`GET /api/openapi.json`), the CLI's `serve`, `doctor` and `mcp`, and the parent commands `draft`,
`case`, `set`, `config` and `pack`, whose subcommands are the features. Keep that list short. An
exception the code no longer offers fails too, so the list cannot hide a name that comes back.
