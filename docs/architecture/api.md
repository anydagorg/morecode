# API

`crates/morecode-api`: the axum routes, SSE events, the token gate, the OpenAPI document and the
embedded UI. It knows nothing of how a run is sandboxed.

## Decisions

- **D1.** The HTTP API is the only way into the core: the UI, the CLI and MCP all use it.
- **D2, D12.** `morecode serve` serves the same UI to the desktop window and to a browser (port 4400
  in Docker).
- **D8.** The server refuses a workers or memory setting above what the machine has, whichever client
  sends it.

## Routes

`morecode_api::routes()` lists every route served, for the parity test; see
[`cli-mcp.md`](cli-mcp.md#parity).
