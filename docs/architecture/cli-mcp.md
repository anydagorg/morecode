# CLI and MCP

`crates/morecode`: the binary, with the clap CLI and the MCP server (stdio).

## Decisions

- **D1.** The CLI and MCP are thin clients of the HTTP routes: they never open the store. They start
  `serve` in the background when it is not running.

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
| `rest` | `morecode_api::routes()` in `crates/morecode-api/src/lib.rs` | add `METHOD /path`, spelled as in `parity.json`. Return the list from the same declaration that builds the router, so a listed route is a served one. |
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
