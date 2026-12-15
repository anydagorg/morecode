//! The axum routes, SSE events, token gate, OpenAPI document and embedded UI.
//!
//! Knows nothing about how a run is sandboxed: it is given a [`morecode_judge::Judge`].
//! See `docs/architecture/api.md`.

mod auth;
mod backups;
mod error;
mod events;
mod routes;
mod runs;
pub mod server;
mod state;
mod ui;

use std::sync::LazyLock;

use axum::Router;
use axum::http::{Method, StatusCode, Uri};
use axum::middleware;

use error::ApiError;

pub use auth::Token;
pub use routes::agents::{CLIENT_HEADER, TOOL_HEADER};
pub use state::AppState;

/// The server's router: the routes and the UI, all behind the token. A call that passes the token
/// and comes from `morecode mcp` is kept as the last use by an agent.
pub fn router(state: AppState, token: Token) -> Router {
    let (api, _) = routes::router().split_for_parts();
    api.method_not_allowed_fallback(not_allowed)
        .fallback(ui::serve)
        .layer(middleware::from_fn_with_state(
            state.clone(),
            routes::agents::record,
        ))
        .layer(middleware::from_fn_with_state(token, auth::gate))
        .with_state(state)
}

async fn not_allowed(method: Method, uri: Uri) -> ApiError {
    ApiError::new(
        StatusCode::METHOD_NOT_ALLOWED,
        "method_not_allowed",
        format!("{} does not take {method}", uri.path()),
    )
}

/// The OpenAPI document, as `docs/api/openapi.json` holds it.
pub fn openapi_json() -> &'static str {
    static DOCUMENT: LazyLock<String> = LazyLock::new(|| {
        let mut json = routes::document()
            .to_pretty_json()
            .expect("the document is plain JSON");
        json.push('\n');
        json
    });
    &DOCUMENT
}

/// Every route the server serves, as `METHOD /path` with `{name}` for a path parameter, for
/// example `GET /api/problems/{slug}`. Read from the declarations that build the router.
///
/// The parity test compares this with `docs/parity.json`.
pub fn routes() -> Vec<String> {
    let document: serde_json::Value =
        serde_json::from_str(openapi_json()).expect("the document is JSON");
    let methods = ["get", "put", "post", "delete", "options", "head", "patch"];
    document["paths"]
        .as_object()
        .into_iter()
        .flatten()
        .flat_map(|(path, item)| {
            methods
                .iter()
                .filter(|method| item.get(**method).is_some())
                .map(move |method| format!("{} {path}", method.to_ascii_uppercase()))
        })
        .collect()
}
