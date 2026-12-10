//! The UI built from `ui/` and embedded in the binary. A release build holds the files; a debug
//! build reads them from `ui/dist` as they are asked for.

use std::borrow::Cow;

use axum::http::{Method, StatusCode, Uri, header};
use axum::response::{IntoResponse, Response};
use rust_embed::RustEmbed;

use crate::error::ApiError;

#[derive(RustEmbed)]
#[folder = "../../ui/dist"]
#[allow_missing = true]
struct Assets;

const INDEX: &str = "index.html";

/// What is served for `/` when the UI was not built.
const NOT_BUILT: &str = "<!doctype html><meta charset=\"utf-8\"><title>MoreCode</title>\
<p>The server is running, but its user interface was not built into it. \
Run <code>npm run build</code> in <code>ui/</code> and build MoreCode again.</p>";

fn page(body: Cow<'static, [u8]>, mime: &str) -> Response {
    // Vite names the files under `assets/` by their contents; the page that names them must be
    // fetched again.
    let cache = if mime.starts_with("text/html") {
        "no-cache"
    } else {
        "max-age=3600"
    };
    (
        [
            (header::CONTENT_TYPE, mime),
            (header::CACHE_CONTROL, cache),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        ],
        body,
    )
        .into_response()
}

/// Everything that is not a route: the UI's files, `index.html` for any other page, and a JSON
/// 404 under `/api`.
pub(crate) async fn serve(method: Method, uri: Uri) -> Response {
    let path = uri.path();
    if path == "/api" || path.starts_with("/api/") {
        return ApiError::not_found("unknown_route", format!("there is no {method} {path}"))
            .into_response();
    }
    if method != Method::GET && method != Method::HEAD {
        return ApiError::new(
            StatusCode::METHOD_NOT_ALLOWED,
            "method_not_allowed",
            "pages are only read",
        )
        .into_response();
    }
    let name = path.trim_start_matches('/');
    if let Some(asset) = Assets::get(name) {
        return page(asset.data, asset.metadata.mimetype());
    }
    // A file that is not there is not a page; any other address is the app's.
    if name
        .rsplit('/')
        .next()
        .is_some_and(|last| last.contains('.'))
        && name != INDEX
    {
        return ApiError::not_found("not_found", format!("there is no {path}")).into_response();
    }
    match Assets::get(INDEX) {
        Some(index) => page(index.data, "text/html; charset=utf-8"),
        None => page(
            Cow::Borrowed(NOT_BUILT.as_bytes()),
            "text/html; charset=utf-8",
        ),
    }
}
