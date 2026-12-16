//! Every refusal and failure is the same JSON: a code for programs and a message for a person.

use std::collections::BTreeMap;

use axum::Json;
use axum::body::HttpBody;
use axum::extract::rejection::{JsonRejection, PathRejection};
use axum::extract::{FromRequest, FromRequestParts, OptionalFromRequest, Request};
use axum::http::request::Parts;
use axum::http::{StatusCode, header};
use axum::response::{IntoResponse, Response};
use morecode_core::activity::ActivityError;
use morecode_core::catalog::CatalogError;
use morecode_core::progress::CaseError;
use morecode_core::reviews::ReviewError;
use morecode_core::scheduler::SubmitError;
use morecode_core::sets::SetError;
use morecode_core::store::StoreError;
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use utoipa::openapi::{Ref, RefOr};
use utoipa::{IntoResponses, ToSchema};

/// The body of every error response.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[schema(as = Error)]
pub struct ErrorBody {
    /// Stable, in snake_case, for programs.
    pub code: String,
    /// For a person; the CLI and MCP print it as it is.
    pub message: String,
}

/// The component every route's `default` response points to.
pub(crate) const FAILURE: &str = "Error";

/// The `default` response of every route, for the OpenAPI document.
pub struct Failures;

impl IntoResponses for Failures {
    fn responses() -> BTreeMap<String, RefOr<utoipa::openapi::Response>> {
        BTreeMap::from([(
            "default".to_owned(),
            Ref::from_response_name(FAILURE).into(),
        )])
    }
}

/// A refusal or a failure, with the status it is answered with.
#[derive(Debug)]
pub struct ApiError {
    pub status: StatusCode,
    pub code: &'static str,
    pub message: String,
}

impl ApiError {
    pub fn new(status: StatusCode, code: &'static str, message: impl Into<String>) -> Self {
        Self {
            status,
            code,
            message: message.into(),
        }
    }

    pub fn not_found(code: &'static str, message: impl Into<String>) -> Self {
        Self::new(StatusCode::NOT_FOUND, code, message)
    }

    /// The request was understood and is refused (422).
    pub fn refused(code: &'static str, message: impl Into<String>) -> Self {
        Self::new(StatusCode::UNPROCESSABLE_ENTITY, code, message)
    }

    pub fn unknown_problem(slug: &str) -> Self {
        Self::not_found("unknown_problem", format!("there is no problem `{slug}`"))
    }

    /// MoreCode's own fault. The cause goes to the server's log and to the client, which is the
    /// same user.
    pub fn internal(cause: impl std::fmt::Display) -> Self {
        eprintln!("morecode: internal error: {cause}");
        Self::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal_error",
            cause.to_string(),
        )
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let body = ErrorBody {
            code: self.code.to_owned(),
            message: self.message,
        };
        (self.status, Json(body)).into_response()
    }
}

impl From<StoreError> for ApiError {
    fn from(error: StoreError) -> Self {
        match error {
            StoreError::Invalid { .. } => Self::refused("invalid_value", error.to_string()),
            StoreError::NotABackup { .. } => Self::refused("not_a_backup", error.to_string()),
            StoreError::BackupTooNew { .. } => Self::refused("backup_too_new", error.to_string()),
            other => Self::internal(other),
        }
    }
}

impl From<CatalogError> for ApiError {
    fn from(error: CatalogError) -> Self {
        match error {
            CatalogError::Store(error) => error.into(),
            unknown @ CatalogError::UnknownSet(_) => {
                Self::not_found("unknown_set", unknown.to_string())
            }
            unloadable @ CatalogError::Unloadable { .. } => {
                Self::refused("problem_unloadable", unloadable.to_string())
            }
            unloadable @ CatalogError::UnloadablePage { .. } => {
                Self::refused("page_unloadable", unloadable.to_string())
            }
        }
    }
}

impl From<SetError> for ApiError {
    fn from(error: SetError) -> Self {
        let message = error.to_string();
        match error {
            SetError::Store(error) => error.into(),
            SetError::Unknown(_) => Self::not_found("unknown_set", message),
            SetError::ReadOnly { .. } => Self::refused("set_read_only", message),
            SetError::UnknownProblem(_) => Self::not_found("unknown_problem", message),
            SetError::NotInSet { .. } => Self::not_found("not_in_set", message),
            SetError::Invalid(_) => Self::refused("invalid_set", message),
        }
    }
}

impl From<CaseError> for ApiError {
    fn from(error: CaseError) -> Self {
        let message = error.to_string();
        match error {
            CaseError::Store(error) => error.into(),
            CaseError::Invalid(_) => Self::refused("invalid_case", message),
            CaseError::NoSubmission { .. } => Self::not_found("unknown_submission", message),
            CaseError::NoCase { .. } => Self::not_found("unknown_case", message),
            CaseError::Passed { .. } => Self::refused("case_passed", message),
            CaseError::NoInput { .. } => Self::refused("case_without_input", message),
        }
    }
}

impl From<ReviewError> for ApiError {
    fn from(error: ReviewError) -> Self {
        let message = error.to_string();
        match error {
            ReviewError::Catalog(error) => error.into(),
            ReviewError::UnknownProblem(_) => Self::not_found("unknown_problem", message),
            ReviewError::NotSolved(_) => Self::refused("not_solved", message),
            ReviewError::InvalidDate(_) => Self::refused("invalid_review_date", message),
            ReviewError::UnknownSubmission { .. } => Self::not_found("unknown_submission", message),
            ReviewError::UnknownNotRun { .. } => Self::not_found("unknown_not_run", message),
        }
    }
}

impl From<ActivityError> for ApiError {
    fn from(error: ActivityError) -> Self {
        match error {
            ActivityError::Store(error) => error.into(),
            weeks @ ActivityError::Weeks(_) => Self::refused("invalid_weeks", weeks.to_string()),
        }
    }
}

impl From<SubmitError> for ApiError {
    fn from(error: SubmitError) -> Self {
        let message = error.to_string();
        match error {
            SubmitError::TooBig { .. } => Self::refused("run_too_big", message),
            SubmitError::ShutDown => {
                Self::new(StatusCode::SERVICE_UNAVAILABLE, "shutting_down", message)
            }
        }
    }
}

/// A JSON request body, refused as [`ErrorBody`] JSON rather than axum's plain text.
pub struct ApiJson<T>(pub T);

impl<S: Send + Sync, T: DeserializeOwned> FromRequest<S> for ApiJson<T> {
    type Rejection = ApiError;

    async fn from_request(request: Request, state: &S) -> Result<Self, Self::Rejection> {
        match <Json<T> as FromRequest<S>>::from_request(request, state).await {
            Ok(Json(value)) => Ok(Self(value)),
            Err(rejection) => {
                let code = match &rejection {
                    JsonRejection::MissingJsonContentType(_) => "not_json",
                    _ if rejection.status() == StatusCode::PAYLOAD_TOO_LARGE => "too_large",
                    _ => "invalid_body",
                };
                Err(ApiError::new(
                    rejection.status(),
                    code,
                    rejection.body_text(),
                ))
            }
        }
    }
}

/// A body that may be left out: `None` for a request with no body and no `Content-Type`.
impl<S: Send + Sync, T: DeserializeOwned> OptionalFromRequest<S> for ApiJson<T> {
    type Rejection = ApiError;

    async fn from_request(request: Request, state: &S) -> Result<Option<Self>, Self::Rejection> {
        let empty = request.body().size_hint().exact() == Some(0);
        if empty && !request.headers().contains_key(header::CONTENT_TYPE) {
            return Ok(None);
        }
        <Self as FromRequest<S>>::from_request(request, state)
            .await
            .map(Some)
    }
}

/// The query string, where a repeated key (`difficulty=easy&difficulty=hard`) fills a list.
pub struct ApiQuery<T>(pub T);

impl<S: Send + Sync, T: DeserializeOwned> FromRequestParts<S> for ApiQuery<T> {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, _: &S) -> Result<Self, Self::Rejection> {
        serde_html_form::from_str(parts.uri.query().unwrap_or_default())
            .map(Self)
            .map_err(|error| {
                ApiError::new(StatusCode::BAD_REQUEST, "invalid_query", error.to_string())
            })
    }
}

/// Path parameters. A parameter that does not parse names nothing, so it is a 404.
pub struct ApiPath<T>(pub T);

impl<S: Send + Sync, T: DeserializeOwned + Send> FromRequestParts<S> for ApiPath<T> {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        match axum::extract::Path::<T>::from_request_parts(parts, state).await {
            Ok(axum::extract::Path(value)) => Ok(Self(value)),
            Err(rejection @ PathRejection::FailedToDeserializePathParams(_)) => {
                Err(ApiError::not_found("not_found", rejection.body_text()))
            }
            Err(rejection) => Err(ApiError::internal(rejection.body_text())),
        }
    }
}
