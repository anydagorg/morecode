# Architecture

One file per area. The agreed design is [`../plan.md`](../plan.md); the decision IDs (D1 to D12)
refer to its table. Update an area's file in the same pull request that changes what it describes.

| File | Area | Code |
|---|---|---|
| [`core.md`](core.md) | store, progress, settings, scheduler, resources | `crates/morecode-core` |
| [`catalog.md`](catalog.md) | loading, indexing and searching packs | `crates/morecode-core` |
| [`content.md`](content.md) | the pack format and the starter pack | `crates/morecode-judge`, `packs/` |
| [`judge.md`](judge.md) | runtime, harness, checkers, sandbox, comparison with the reference | `crates/morecode-judge` |
| [`api.md`](api.md) | HTTP routes, SSE, the token gate, OpenAPI | `crates/morecode-api` |
| [`cli-mcp.md`](cli-mcp.md) | the CLI, the MCP server and parity | `crates/morecode` |
| [`ui.md`](ui.md) | screens, themes, the API client | `ui/` |
| [`desktop.md`](desktop.md) | the Electron shell, packages, Docker | `desktop/` |
| [`updates.md`](updates.md) | the desktop app's updater, channels, nightly builds | `desktop/`, `ui/`, `.github/workflows/` |

## How the parts fit

One binary, `morecode`, has three modes: `serve`, the CLI and `mcp` (D1). The UI, the CLI and MCP
all go through the same HTTP routes, so they see the same data and share one judge queue. What each
layer may not know is in [`CLAUDE.md`](../../CLAUDE.md).

Nothing at run time may need the network, except the desktop app's [updater](updates.md), and only
while its Settings toggle is on.
