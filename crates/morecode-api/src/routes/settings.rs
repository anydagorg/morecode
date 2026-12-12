//! The theme, the text sizes, and the workers and memory budget.

use std::ops::RangeInclusive;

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

const CODE_SIZE_KEY: &str = "code_size_px";
const DEFAULT_CODE_SIZE: u32 = 13;
const CODE_SIZES: RangeInclusive<u32> = 10..=28;

const APP_TEXT_KEY: &str = "app_text_percent";
const DEFAULT_APP_TEXT: u32 = 100;
/// The steps the screens are drawn and checked at; the UI has the same ones.
const APP_TEXTS: [u32; 5] = [90, 100, 110, 125, 150];

#[derive(Serialize, ToSchema)]
pub(crate) struct Settings {
    /// `system`, or the name of a folder in `themes/`.
    theme: String,
    /// The size of the text in the code editor, and of nothing else.
    code_size_px: u32,
    /// The size of all other text, as a share of the theme's.
    app_text_percent: u32,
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
    /// From 10 to 28.
    code_size_px: Option<u64>,
    /// 90, 100, 110, 125 or 150.
    app_text_percent: Option<u64>,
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

fn is_code_size(size: u32) -> bool {
    CODE_SIZES.contains(&size)
}

fn is_app_text(percent: u32) -> bool {
    APP_TEXTS.contains(&percent)
}

/// The number kept under `key`, or `default` when there is none that is allowed.
fn size(
    store: &Store,
    key: &str,
    allowed: fn(u32) -> bool,
    default: u32,
) -> Result<u32, morecode_core::store::StoreError> {
    Ok(store
        .setting(key)?
        .and_then(|value| serde_json::from_str(&value).ok())
        .filter(|size| allowed(*size))
        .unwrap_or(default))
}

/// `asked` as a size that is allowed, or the refusal `code`.
fn checked(
    asked: Option<u64>,
    allowed: fn(u32) -> bool,
    code: &'static str,
    message: &'static str,
) -> Result<Option<u32>, ApiError> {
    asked
        .map(|size| {
            u32::try_from(size)
                .ok()
                .filter(|size| allowed(*size))
                .ok_or_else(|| ApiError::refused(code, message))
        })
        .transpose()
}

fn current(app: &App) -> Result<Settings, ApiError> {
    let limits = app.scheduler.limits();
    Ok(Settings {
        theme: app.store(theme)?,
        code_size_px: app
            .store(|store| size(store, CODE_SIZE_KEY, is_code_size, DEFAULT_CODE_SIZE))?,
        app_text_percent: app
            .store(|store| size(store, APP_TEXT_KEY, is_app_text, DEFAULT_APP_TEXT))?,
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
    summary = "Change the theme, text sizes, workers or memory budget",
    request_body = SettingsUpdate,
    responses((status = 200, description = "The settings now", body = Settings), Failures),
)]
pub(crate) async fn patch(
    State(state): State<AppState>,
    ApiJson(update): ApiJson<SettingsUpdate>,
) -> Result<Json<Settings>, ApiError> {
    let settings = state
        .blocking(move |app| {
            // Every check passes before any part is written.
            if let Some(name) = &update.theme
                && !is_theme_name(name)
            {
                return Err(ApiError::refused(
                    "invalid_theme",
                    "a theme is `system` or the name of a folder in themes/",
                ));
            }
            let code_size = checked(
                update.code_size_px,
                is_code_size,
                "invalid_code_size_px",
                "code_size_px must be from 10 to 28",
            )?;
            let app_text = checked(
                update.app_text_percent,
                is_app_text,
                "invalid_app_text_percent",
                "app_text_percent must be 90, 100, 110, 125 or 150",
            )?;
            let limits = LimitsUpdate {
                workers: update.workers,
                memory_budget_mb: update.memory_budget_mb,
            };
            if limits != LimitsUpdate::default() {
                app.store(|store| app.scheduler.save_limits(store, limits))?;
            }
            let looks: Vec<(&str, String)> = [
                (
                    THEME_KEY,
                    update.theme.as_deref().map(serde_json::Value::from),
                ),
                (CODE_SIZE_KEY, code_size.map(serde_json::Value::from)),
                (APP_TEXT_KEY, app_text.map(serde_json::Value::from)),
            ]
            .into_iter()
            .filter_map(|(key, value)| Some((key, value?.to_string())))
            .collect();
            if !looks.is_empty() {
                let looks: Vec<(&str, &str)> = looks
                    .iter()
                    .map(|(key, value)| (*key, value.as_str()))
                    .collect();
                app.store(|store| store.set_settings(&looks))?;
            }
            current(app)
        })
        .await?;
    Ok(Json(settings))
}
