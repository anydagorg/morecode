//! The theme, and the workers and memory budget.

use axum::Json;
use axum::extract::State;
use morecode_core::resources::LimitsUpdate;
use morecode_core::store::Store;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use crate::error::{ApiError, ApiJson, Failures};
use crate::state::{App, AppState};

const THEME_KEY: &str = "theme";
const DEFAULT_THEME: &str = "system";
const THEME_LIMIT: usize = 64;

#[derive(Serialize, ToSchema)]
pub(crate) struct Settings {
    /// `system`, or the name of a folder in `themes/`.
    theme: String,
    /// How many runs may go at once.
    workers: u32,
    /// The memory all running runs may hold together.
    memory_budget_mb: u64,
}

/// Only the settings given are changed.
#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct SettingsUpdate {
    theme: Option<String>,
    /// From 1 to the cores `/api/machine` reports.
    workers: Option<u64>,
    memory_budget_mb: Option<u64>,
}

fn theme(store: &Store) -> Result<String, morecode_core::store::StoreError> {
    Ok(store
        .setting(THEME_KEY)?
        .and_then(|value| serde_json::from_str(&value).ok())
        .unwrap_or_else(|| DEFAULT_THEME.to_owned()))
}

fn current(app: &App) -> Result<Settings, ApiError> {
    let limits = app.scheduler.limits();
    Ok(Settings {
        theme: app.store(theme)?,
        workers: limits.workers,
        memory_budget_mb: limits.memory_budget_mb,
    })
}

#[utoipa::path(
    get, path = "/api/settings", operation_id = "getSettings", tag = "settings",
    summary = "Read the settings",
    responses((status = 200, description = "The settings", body = Settings), Failures),
)]
pub(crate) async fn get_settings(
    State(state): State<AppState>,
) -> Result<Json<Settings>, ApiError> {
    let settings = state.blocking(current).await?;
    Ok(Json(settings))
}

/// A folder name of `themes/`, which only the UI reads; `system` is one too.
fn is_theme_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= THEME_LIMIT
        && name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

#[utoipa::path(
    patch, path = "/api/settings", operation_id = "updateSettings", tag = "settings",
    summary = "Change the theme, workers or memory budget",
    request_body = SettingsUpdate,
    responses((status = 200, description = "The settings now", body = Settings), Failures),
)]
pub(crate) async fn patch(
    State(state): State<AppState>,
    ApiJson(update): ApiJson<SettingsUpdate>,
) -> Result<Json<Settings>, ApiError> {
    let settings = state
        .blocking(move |app| {
            // Both checks pass before either part is written.
            if let Some(name) = &update.theme
                && !is_theme_name(name)
            {
                return Err(ApiError::refused(
                    "invalid_theme",
                    "a theme is `system` or the name of a folder in themes/",
                ));
            }
            let limits = LimitsUpdate {
                workers: update.workers,
                memory_budget_mb: update.memory_budget_mb,
            };
            if limits != LimitsUpdate::default() {
                app.store(|store| app.scheduler.save_limits(store, limits))?;
            }
            if let Some(name) = &update.theme {
                let value = serde_json::Value::from(name.as_str()).to_string();
                app.store(|store| store.set_setting(THEME_KEY, &value))?;
            }
            current(app)
        })
        .await?;
    Ok(Json(settings))
}
