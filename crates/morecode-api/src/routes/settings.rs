//! The theme, the primary colour, the text sizes, whether topics are hidden, whether the app opens where you left off,
//! whether the timer starts when you type, which sidebar sections are folded and which decks
//! and topics are open into their parts.

use std::ops::RangeInclusive;

use axum::Json;
use axum::extract::State;
use morecode_core::store::{
    BLIND_SETTING, FOLDED_SECTIONS_SETTING, OPEN_DECKS_SETTING, OPEN_TOPICS_SETTING,
    REMEMBER_PLACE_SETTING, Store, TIMER_ON_TYPING_SETTING,
};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use crate::error::{ApiError, ApiJson, Failures};
use crate::state::{App, AppState};

use super::subjects::Subject;

const THEME_KEY: &str = "theme";
const DEFAULT_THEME: &str = "system";
const THEME_LIMIT: usize = 64;

const PRIMARY_KEY: &str = "primary";
const DEFAULT_PRIMARY: &str = "green";
/// The colours a theme's `color.primaries` has (`themes/<name>/theme.json`); the UI has the same.
const PRIMARIES: [&str; 5] = ["green", "blue", "purple", "rose", "graphite"];

const CODE_SIZE_KEY: &str = "code_size_px";
const DEFAULT_CODE_SIZE: u32 = 13;
const CODE_SIZES: RangeInclusive<u32> = 10..=28;

const APP_TEXT_KEY: &str = "app_text_percent";
const DEFAULT_APP_TEXT: u32 = 100;
/// The steps the screens are drawn and checked at; the UI has the same ones.
const APP_TEXTS: [u32; 5] = [90, 100, 110, 125, 150];

/// The most decks, or topics, kept open: far more than any pack has.
const OPEN_LIMIT: usize = 500;

#[derive(Serialize, ToSchema)]
pub(crate) struct Settings {
    /// `system`, or the name of a folder in `themes/`.
    theme: String,
    /// The colour of the main buttons, the progress bars, the open tab and the done marks: `green`,
    /// `blue`, `purple`, `rose` or `graphite`.
    primary: String,
    /// The size of the text in the code editor, and of nothing else.
    code_size_px: u32,
    /// The size of all other text, as a share of the theme's.
    app_text_percent: u32,
    /// Hide a problem's topics until it is solved. A problem's `topics_hidden` says whether its
    /// topics are.
    blind: bool,
    /// After a restart, each screen opens where it was left: the list's set and filters, the
    /// lesson, the open problem. The places are kept by the app, in the browser; with this off it
    /// keeps none.
    remember_place: bool,
    /// The solve timer starts on the first change to the code of a problem whose timer is not
    /// running or paused. The timer is the app's; with this off it starts only from its button.
    timer_on_typing: bool,
    /// The sidebar's sections that are folded to their name: a section is a subject, and each is
    /// listed once, in the order they were folded. None by default.
    folded_sections: Vec<Subject>,
    /// The decks of Cards & quizzes that are open into their lesson parts, each as `<subject>/<topic
    /// slug>` (`system-design/foundations`) and listed once, in the order they were opened. None by
    /// default; a deck no installed pack has stays listed, and opens again if it comes back.
    open_decks: Vec<String>,
    /// The topics of Learn that are open into their lesson parts, each as `<subject>/<topic slug>`
    /// (`system-design/foundations`) and listed once, in the order they were opened. Null until one
    /// was opened or folded: Learn then has the current topic open. A topic no installed pack has
    /// stays listed.
    #[schema(required = true)]
    open_topics: Option<Vec<String>>,
}

/// Only the settings given are changed.
#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct SettingsUpdate {
    theme: Option<String>,
    /// `green`, `blue`, `purple`, `rose` or `graphite`.
    primary: Option<String>,
    /// From 10 to 28.
    code_size_px: Option<u64>,
    /// 90, 100, 110, 125 or 150.
    app_text_percent: Option<u64>,
    blind: Option<bool>,
    remember_place: Option<bool>,
    timer_on_typing: Option<bool>,
    /// The sections to keep folded, replacing the list: `[]` unfolds every one.
    folded_sections: Option<Vec<Subject>>,
    /// The decks to keep open into their parts, each as `<subject>/<topic slug>`, replacing the
    /// list: `[]` folds every one. Anything else is 422 `invalid_open_decks`.
    open_decks: Option<Vec<String>>,
    /// The topics to keep open into their parts on Learn, each as `<subject>/<topic slug>`,
    /// replacing the list: `[]` folds every one. Anything else is 422 `invalid_open_topics`.
    open_topics: Option<Vec<String>>,
}

fn theme(store: &Store) -> Result<String, morecode_core::store::StoreError> {
    Ok(store
        .setting(THEME_KEY)?
        .and_then(|value| serde_json::from_str(&value).ok())
        .unwrap_or_else(|| DEFAULT_THEME.to_owned()))
}

/// The primary colour kept, or the default when there is none that is allowed.
fn primary(store: &Store) -> Result<String, morecode_core::store::StoreError> {
    Ok(store
        .setting(PRIMARY_KEY)?
        .and_then(|value| serde_json::from_str::<String>(&value).ok())
        .filter(|name| PRIMARIES.contains(&name.as_str()))
        .unwrap_or_else(|| DEFAULT_PRIMARY.to_owned()))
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

/// The folded sections the store keeps, each once, those that are not a subject left out.
fn folded(store: &Store) -> Result<Vec<Subject>, morecode_core::store::StoreError> {
    let mut sections = Vec::new();
    for id in store.folded_sections()? {
        if let Ok(subject) = serde_json::from_value::<Subject>(serde_json::Value::from(id))
            && !sections.contains(&subject)
        {
            sections.push(subject);
        }
    }
    Ok(sections)
}

/// Whether `name` names a topic, and so its deck, as `<subject>/<topic slug>`, whether or not a
/// pack has it.
fn is_topic_name(name: &str) -> bool {
    name.split_once('/').is_some_and(|(subject, topic)| {
        serde_json::from_value::<Subject>(serde_json::Value::from(subject)).is_ok()
            && !topic.is_empty()
            && topic.len() <= THEME_LIMIT
            && topic
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
    })
}

/// `names` each once, as they were first opened.
fn once(names: &[String]) -> Vec<&str> {
    let mut once: Vec<&str> = Vec::new();
    for name in names {
        if !once.contains(&name.as_str()) {
            once.push(name);
        }
    }
    once
}

/// The names a kept list has, each once, those that name no topic left out.
fn named(kept: &[String]) -> Vec<String> {
    once(kept)
        .into_iter()
        .filter(|name| is_topic_name(name))
        .map(str::to_owned)
        .collect()
}

/// Whether `asked` is a list of topics that may be kept; one not given is.
fn may_be_kept(asked: Option<&[String]>) -> bool {
    asked.is_none_or(|names| {
        names.len() <= OPEN_LIMIT && names.iter().all(|name| is_topic_name(name))
    })
}

fn current(app: &App) -> Result<Settings, ApiError> {
    Ok(Settings {
        theme: app.store(theme)?,
        primary: app.store(primary)?,
        code_size_px: app
            .store(|store| size(store, CODE_SIZE_KEY, is_code_size, DEFAULT_CODE_SIZE))?,
        app_text_percent: app
            .store(|store| size(store, APP_TEXT_KEY, is_app_text, DEFAULT_APP_TEXT))?,
        blind: app.store(Store::blind)?,
        remember_place: app.store(Store::remember_place)?,
        timer_on_typing: app.store(Store::timer_on_typing)?,
        folded_sections: app.store(folded)?,
        open_decks: named(&app.store(Store::open_decks)?),
        open_topics: app.store(Store::open_topics)?.as_deref().map(named),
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
    summary = "Change the theme, the primary colour, the text sizes, whether topics are hidden, whether places are kept, whether the timer starts when you type, which sidebar sections are folded or which decks and topics are open",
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
            if let Some(name) = &update.primary
                && !PRIMARIES.contains(&name.as_str())
            {
                return Err(ApiError::refused(
                    "invalid_primary",
                    "primary must be green, blue, purple, rose or graphite",
                ));
            }
            let code_size = checked(
                update.code_size_px,
                is_code_size,
                "invalid_code_size_px",
                "code_size_px must be from 10 to 28",
            )?;
            if !may_be_kept(update.open_decks.as_deref()) {
                return Err(ApiError::refused(
                    "invalid_open_decks",
                    "open_decks is a list of decks, each as `<subject>/<topic slug>` \
                     (`system-design/foundations`)",
                ));
            }
            if !may_be_kept(update.open_topics.as_deref()) {
                return Err(ApiError::refused(
                    "invalid_open_topics",
                    "open_topics is a list of topics, each as `<subject>/<topic slug>` \
                     (`system-design/foundations`)",
                ));
            }
            let app_text = checked(
                update.app_text_percent,
                is_app_text,
                "invalid_app_text_percent",
                "app_text_percent must be 90, 100, 110, 125 or 150",
            )?;
            let values: Vec<(&str, String)> = [
                (
                    THEME_KEY,
                    update.theme.as_deref().map(serde_json::Value::from),
                ),
                (
                    PRIMARY_KEY,
                    update.primary.as_deref().map(serde_json::Value::from),
                ),
                (CODE_SIZE_KEY, code_size.map(serde_json::Value::from)),
                (APP_TEXT_KEY, app_text.map(serde_json::Value::from)),
                (BLIND_SETTING, update.blind.map(serde_json::Value::from)),
                (
                    REMEMBER_PLACE_SETTING,
                    update.remember_place.map(serde_json::Value::from),
                ),
                (
                    TIMER_ON_TYPING_SETTING,
                    update.timer_on_typing.map(serde_json::Value::from),
                ),
                (
                    FOLDED_SECTIONS_SETTING,
                    update.folded_sections.as_ref().map(|sections| {
                        // Each once, as the first fold left it.
                        let mut once: Vec<&Subject> = Vec::new();
                        for section in sections {
                            if !once.contains(&section) {
                                once.push(section);
                            }
                        }
                        serde_json::json!(once)
                    }),
                ),
                (
                    OPEN_DECKS_SETTING,
                    update
                        .open_decks
                        .as_deref()
                        .map(|decks| serde_json::json!(once(decks))),
                ),
                (
                    OPEN_TOPICS_SETTING,
                    update
                        .open_topics
                        .as_deref()
                        .map(|topics| serde_json::json!(once(topics))),
                ),
            ]
            .into_iter()
            .filter_map(|(key, value)| Some((key, value?.to_string())))
            .collect();
            if !values.is_empty() {
                let values: Vec<(&str, &str)> = values
                    .iter()
                    .map(|(key, value)| (*key, value.as_str()))
                    .collect();
                app.store(|store| store.set_settings(&values))?;
            }
            current(app)
        })
        .await?;
    Ok(Json(settings))
}
