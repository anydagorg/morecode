//! The parts of the `morecode` binary that its tests also read: the CLI's command tree and the MCP
//! tool list. The parity test compares both, and the API's routes, with `docs/parity.json`.
//! [`client`] is the HTTP client the CLI and the MCP server share.

pub mod cli;
pub mod client;
pub mod mcp;
