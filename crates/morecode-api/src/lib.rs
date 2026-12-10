//! The axum routes, SSE events, token gate, OpenAPI document and embedded UI.
//!
//! Knows nothing about how a run is sandboxed.

/// Every route the server serves, as `METHOD /path` with `{name}` for a path parameter, for example
/// `GET /api/problems/{slug}`. None yet.
///
/// The parity test compares this with `docs/parity.json`.
pub fn routes() -> Vec<String> {
    Vec::new()
}
