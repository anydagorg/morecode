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

For MCP: `get`, `post`, `put`, `patch` and `delete` give the route's JSON (`null` for 204) or an
`Error` with the API's `code` and `message`; `judge` queues a Run or a Submit and waits for its
`finished` event; `topic_names` turns topics written in any case into the packs' spelling; `path`
builds an address from percent-encoded parts. The calls block. A client holds one server's address
and token, so a long-lived process connects again after `Error::Connection`.

## The CLI

`crates/morecode/src/cli.rs` is the clap tree, `commands.rs` calls the routes and `render.rs` turns
their answers into text. `--help` on any command lists its arguments.

| Command | Route |
|---|---|
| `problems [text] [--difficulty D] [--topic T] [--status S] [--starred] [--sort O]` | `GET /api/problems` |
| `show <slug> [--hints] [--solution]` | `GET /api/problems/{slug}` |
| `draft get\|set\|reset <slug> [file]` | `/api/drafts/{slug}` |
| `time show <slug>`, `time add <slug> <seconds>` | `/api/problems/{slug}/time` |
| `lint <file>`, `fmt <file> [--write]` | `POST /api/lint`, `POST /api/format` |
| `run <slug> <file>`, `submit <slug> <file>` | `POST /api/runs`, `POST /api/submissions`, then the events |
| `cancel <id>` | `DELETE /api/runs/{id}` |
| `history [slug] [--limit N]`, `history --id N` | `GET /api/submissions`, `GET /api/submissions/{id}` |
| `case list\|add\|keep\|rm <slug> …` | `/api/problems/{slug}/cases` |
| `progress`, `star <slug>`, `unstar <slug>` | `GET /api/progress`, `/api/stars/{slug}` |
| `config get [key]`, `config set <key> <value>` | `/api/settings` |
| `machine`, `calibrate` | `GET /api/machine`, `POST /api/machine/calibration` |
| `new <slug> [--title] [--difficulty] [--topic]`, `pack check <dir>` | `POST /api/problems`, `POST /api/packs/check` |

`serve` and `doctor` are not features: `doctor` reads the sandbox itself, with no server.

- A `<file>` of `-` is standard input.
- A run's cases are numbered from 1, as `case keep <slug> <number>` takes them (the API's `index`
  is from 0). `case keep` uses the newest run of the problem unless `--submission` names one.
- `run` and `submit` show each case on stderr as it ends (one line that is rewritten, on a
  terminal), then the result and the failing cases on stdout. The first line on stderr is the run's
  id, for `cancel`.
- `--json`, on every command, prints the route's answer as the server gave it; nothing else is
  printed, and a failure is the API's `{code, message}` on stderr. `run` and `submit` print one
  object: the queued run (`id`, `total`, `skipped`), `cases` and `finished`. `config get <key>`
  prints the value alone, and `cancel` and `case rm`, whose routes answer nothing, print `null`.

| Exit code | When |
|---|---|
| 0 | success; also a `run` that was judged, whatever it found |
| 1 | a refused or failed request, a wrong command line, a `run` that was cancelled or that MoreCode could not do, a pack that `pack check` finds wrong, a degraded sandbox for `doctor` |
| 2 | a `submit` whose verdict is not Accepted |

Until their routes exist, `lint` and `fmt` (#17) and `calibrate` (#87) pass the server's refusal
on. They expect `lint` to answer a list of diagnostics, alone or under `diagnostics`, each with
`code`, `message` and `location: {row, column}` (anything else is printed as it is), and `fmt` to
answer `{code}`.

### Tests

`crates/morecode/tests/cli.rs` runs the binary against a server that its first command starts on a
temporary data directory (skipped without the bundled runtime, failing under
`MORECODE_REQUIRE_SANDBOX`), and against a stand-in server for what the real one cannot do yet.
`render.rs` holds the plan's terminal examples as unit tests.

## Parity

Every feature has a route, a CLI command and an MCP tool. [`../parity.json`](../parity.json) lists
them, and `crates/morecode/tests/parity.rs` compares the list with what the code offers.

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

### The three registries

| Door | Registry | How to register |
|---|---|---|
| `rest` | `morecode_api::routes()` in `crates/morecode-api/src/lib.rs` | nothing to list by hand: add the handler with its `#[utoipa::path]` to `routes::router()`, which builds the server and the list from it ([`api.md`](api.md#one-declaration)). |
| `cli` | `morecode::cli::commands()` in `crates/morecode/src/cli.rs` | nothing to do: it is read from the clap tree, so add the subcommand to `Cli`. Hidden commands do not count. |
| `mcp` | `morecode::mcp::tools()` in `crates/morecode/src/mcp.rs` | return the tool's name, taken from the same list the server serves. |

### Marking a door built

1. Build the route, command or tool, and register it.
2. In `parity.json`, add the door to the feature's `landed`, for example `"landed": ["rest"]`.
3. Whoever builds the last of the three sets `"status": "done"` and removes `landed`.

The test checks every door of a `done` feature and the `landed` doors of a planned one, and names
what is missing:

```
feature `stars` is missing cli `unstar`, mcp `unstar_problem`
```

It does not fail on a route, command or tool that no feature lists, so add the entry yourself when
you build something new. `serve`, `mcp`, health and the like are not features.
