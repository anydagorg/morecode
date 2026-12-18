//! The parts of the `morecode` binary that its tests also read: the CLI's command tree and the MCP
//! tool list. The parity test compares both, and the API's routes, with `docs/parity.json`.
//! [`client`] is the HTTP client the CLI and the MCP server share; [`position`] reads lint's spans,
//! [`visuals`] a wiki page's captions, [`topics`] leaves hidden topics out, and [`files`] writes
//! the files they are asked for, for both.

pub mod cli;
pub mod client;
pub mod files;
pub mod mcp;
pub mod position;
pub mod topics;
pub mod visuals;
