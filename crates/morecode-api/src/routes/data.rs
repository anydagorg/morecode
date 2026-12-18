//! Backing up all the user data, putting a backup back, and clearing all progress.

use std::collections::BTreeMap;

use axum::Json;
use axum::body::{Body, Bytes};
use axum::extract::State;
use axum::http::{StatusCode, header};
use axum::response::{IntoResponse, Response};
use http_body_util::{BodyExt, LengthLimitError, Limited};
use morecode_core::store::{LATEST_VERSION, Reset, Restored};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use crate::error::{ApiError, ApiJson, Failures};
use crate::state::AppState;

/// The media type of an SQLite database file.
pub(crate) const SQLITE: &str = "application/vnd.sqlite3";

/// The largest backup `POST /api/restore` reads.
pub(crate) const RESTORE_LIMIT: usize = 512 << 20;

/// What a restore did.
#[derive(Serialize, ToSchema)]
pub(crate) struct RestoreAnswer {
    /// The schema version the backup was at. It was migrated to `schema_version`.
    from_version: i64,
    /// The schema version of the data now.
    schema_version: i64,
    /// How many rows each user table holds now, by table.
    rows: BTreeMap<String, u64>,
    /// Where the data as it was just before the restore was copied, on the server's machine.
    before_restore: String,
}

impl From<Restored> for RestoreAnswer {
    fn from(restored: Restored) -> Self {
        Self {
            from_version: restored.from_version,
            schema_version: LATEST_VERSION,
            rows: restored.rows,
            before_restore: restored.before_restore.display().to_string(),
        }
    }
}

#[utoipa::path(
    get, path = "/api/backup", operation_id = "backUp", tag = "data",
    summary = "Download a backup of all your data",
    description = "Progress, history, drafts, stars, your cases and sets, review dates and \
        settings, as one SQLite database file: the same kind of copy as the daily one in \
        `backups/`, without the index the packs rebuild. The server goes on working while it is \
        taken.",
    responses(
        (status = 200, description = "The backup", content_type = "application/vnd.sqlite3",
            body = Vec<u8>,
            headers(("Content-Disposition" = String,
                description = "`attachment; filename=\"morecode-backup-YYYY-MM-DD.db\"`"))),
        Failures,
    ),
)]
pub(crate) async fn back_up(State(state): State<AppState>) -> Result<Response, ApiError> {
    let (bytes, date) = state
        .blocking(|app| {
            app.store(|store| Ok::<_, ApiError>((store.backup_bytes()?, store.local_today()?)))
        })
        .await?;
    let name = format!("morecode-backup-{date}.db");
    Ok((
        [
            (header::CONTENT_TYPE, SQLITE.to_owned()),
            (
                header::CONTENT_DISPOSITION,
                format!("attachment; filename=\"{name}\""),
            ),
        ],
        Bytes::from(bytes),
    )
        .into_response())
}

#[utoipa::path(
    post, path = "/api/restore", operation_id = "restore", tag = "data",
    summary = "Replace all your data with a backup",
    description = "The body is a backup file: one from `GET /api/backup`, a copy from \
        `backups/`, or a whole `morecode.db`, up to 512 MiB. A backup of an older MoreCode is \
        migrated. Every user table is replaced in one transaction, after a copy of the data as it \
        was to `backups/morecode-before-restore-YYYY-MM-DD-HHMMSS.db`, which is never deleted \
        automatically. Any refusal or failure changes nothing. Refused while a run or a submit \
        is queued or running.",
    request_body(content = Vec<u8>, content_type = "application/vnd.sqlite3",
        description = "The backup file"),
    responses(
        (status = 200, description = "What was restored", body = RestoreAnswer),
        Failures,
    ),
)]
pub(crate) async fn restore(
    State(state): State<AppState>,
    body: Body,
) -> Result<Json<RestoreAnswer>, ApiError> {
    let bytes = read_backup(body).await?;
    let restored = state
        .blocking(move |app| {
            app.when_idle(|| app.store(|store| store.restore_backup(&bytes)))
                .unwrap_or_else(|| Err(runs_active("restore")))
        })
        .await?;
    Ok(Json(restored.into()))
}

fn runs_active(then: &str) -> ApiError {
    ApiError::new(
        StatusCode::CONFLICT,
        "runs_active",
        format!(
            "a run or a submit is queued or running; wait for it to end, or cancel it, then {then}"
        ),
    )
}

/// The word that must be sent to reset all progress.
pub(crate) const RESET_CONFIRMATION: &str = "RESET";

/// What to send to reset all progress.
#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct ResetRequest {
    /// Must be `RESET`: without it, nothing is changed.
    #[serde(default)]
    confirm: String,
}

/// What a reset did.
#[derive(Serialize, ToSchema)]
pub(crate) struct ResetAnswer {
    /// Where the data as it was just before the reset was copied, on the server's machine. It is a
    /// backup: `POST /api/restore` takes it.
    before_reset: String,
    /// How many rows were removed from each table that was cleared, by table.
    cleared: BTreeMap<String, u64>,
}

impl From<Reset> for ResetAnswer {
    fn from(reset: Reset) -> Self {
        Self {
            before_reset: reset.before_reset.display().to_string(),
            cleared: reset.cleared,
        }
    }
}

#[utoipa::path(
    post, path = "/api/reset", operation_id = "resetProgress", tag = "data",
    summary = "Clear all your progress, after a backup",
    description = "Takes a copy of your data to \
        `backups/morecode-before-reset-YYYY-MM-DD-HHMMSS.db` (a backup `POST /api/restore` takes, \
        never deleted automatically), then clears every solution, submission, draft, review and \
        date, star, case of your own, timer and read mark, and the code that was never run, in \
        one transaction: the app is as on a first start with the same packs. Settings and your \
        own sets stay. The body must be `{\"confirm\": \"RESET\"}`: without it (`confirmation_required`) \
        or while a run or a submit is queued or running (`runs_active`), nothing is changed.",
    request_body = ResetRequest,
    responses(
        (status = 200, description = "What was cleared, and where the copy went", body = ResetAnswer),
        Failures,
    ),
)]
pub(crate) async fn reset(
    State(state): State<AppState>,
    ApiJson(request): ApiJson<ResetRequest>,
) -> Result<Json<ResetAnswer>, ApiError> {
    if request.confirm != RESET_CONFIRMATION {
        return Err(ApiError::refused(
            "confirmation_required",
            format!("send {{\"confirm\": \"{RESET_CONFIRMATION}\"}} to clear all your progress"),
        ));
    }
    let reset = state
        .blocking(|app| {
            app.when_idle(|| app.store(|store| store.reset_progress()))
                .unwrap_or_else(|| Err(runs_active("reset")))
        })
        .await?;
    Ok(Json(reset.into()))
}

async fn read_backup(body: Body) -> Result<Bytes, ApiError> {
    match Limited::new(body, RESTORE_LIMIT).collect().await {
        Ok(collected) => Ok(collected.to_bytes()),
        Err(error) if error.downcast_ref::<LengthLimitError>().is_some() => Err(ApiError::new(
            StatusCode::PAYLOAD_TOO_LARGE,
            "too_large",
            format!(
                "a backup is at most {} MiB; this one is larger",
                RESTORE_LIMIT >> 20
            ),
        )),
        Err(error) => Err(ApiError::new(
            StatusCode::BAD_REQUEST,
            "invalid_body",
            format!("the backup did not arrive whole: {error}"),
        )),
    }
}
