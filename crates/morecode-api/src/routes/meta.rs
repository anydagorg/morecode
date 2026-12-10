//! Health and the OpenAPI document. Neither is a feature.

use axum::Json;
use axum::extract::State;
use axum::http::header;
use axum::response::IntoResponse;
use serde::Serialize;
use utoipa::ToSchema;

use crate::error::{ApiError, Failures};
use crate::state::AppState;

#[derive(Serialize, ToSchema)]
pub(crate) struct Health {
    /// Always `ok`: a server that answers is up.
    status: &'static str,
    version: &'static str,
    /// How many problems are loaded.
    problems: usize,
}

#[utoipa::path(
    get, path = "/api/health", operation_id = "getHealth", tag = "server",
    summary = "Whether the server is up",
    responses((status = 200, description = "It is", body = Health), Failures),
)]
pub(crate) async fn health(State(state): State<AppState>) -> Result<Json<Health>, ApiError> {
    // On the blocking pool: the catalog's lock is held while a new problem is read in.
    let problems = state.blocking(|app| Ok(app.catalog().len())).await?;
    Ok(Json(Health {
        status: "ok",
        version: env!("CARGO_PKG_VERSION"),
        problems,
    }))
}

#[utoipa::path(
    get, path = "/api/openapi.json", operation_id = "getOpenApi", tag = "server",
    summary = "This document",
    responses((status = 200, description = "OpenAPI 3.1", body = serde_json::Value), Failures),
)]
pub(crate) async fn openapi() -> impl IntoResponse {
    (
        [(header::CONTENT_TYPE, "application/json")],
        crate::openapi_json(),
    )
}
