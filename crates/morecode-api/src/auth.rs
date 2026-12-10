//! The token gate: every request needs the per-launch token, as `Authorization: Bearer <token>`
//! or as the cookie the browser got from `/?token=<token>`.

use std::fs::File;
use std::io::{self, Read};
use std::sync::Arc;

use axum::extract::{Request, State};
use axum::http::{HeaderMap, HeaderValue, Method, StatusCode, header};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};

use crate::error::ApiError;

/// The cookie's name, to which the port the browser used is added: cookies are not kept apart by
/// port, so two servers on this machine would otherwise overwrite each other's.
const COOKIE: &str = "morecode_token";

/// The secret of one launch of the server.
#[derive(Clone, PartialEq, Eq)]
pub struct Token(Arc<str>);

impl Token {
    /// 256 random bits, in hex.
    pub fn generate() -> io::Result<Self> {
        let mut bytes = [0u8; 32];
        File::open("/dev/urandom")?.read_exact(&mut bytes)?;
        let hex: String = bytes.iter().map(|byte| format!("{byte:02x}")).collect();
        Ok(Self(hex.into()))
    }

    /// A token with a known value, for tests.
    pub fn fixed(value: impl Into<Arc<str>>) -> Self {
        Self(value.into())
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }

    /// Whether `given` is the token, in time that does not depend on where they differ.
    fn matches(&self, given: &str) -> bool {
        let (ours, theirs) = (self.0.as_bytes(), given.as_bytes());
        ours.len() == theirs.len()
            && ours
                .iter()
                .zip(theirs)
                .fold(0u8, |differ, (a, b)| differ | (a ^ b))
                == 0
    }
}

impl std::fmt::Debug for Token {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("Token(..)")
    }
}

fn cookie_name(headers: &HeaderMap) -> String {
    let port = headers
        .get(header::HOST)
        .and_then(|host| host.to_str().ok())
        .and_then(|host| host.rsplit_once(':'))
        .map(|(_, port)| port)
        .filter(|port| !port.is_empty() && port.bytes().all(|byte| byte.is_ascii_digit()));
    match port {
        Some(port) => format!("{COOKIE}_{port}"),
        None => COOKIE.to_owned(),
    }
}

fn bearer(headers: &HeaderMap) -> Option<&str> {
    let value = headers.get(header::AUTHORIZATION)?.to_str().ok()?;
    let (scheme, token) = value.split_once(' ')?;
    scheme.eq_ignore_ascii_case("bearer").then(|| token.trim())
}

fn cookie<'h>(headers: &'h HeaderMap, name: &str) -> impl Iterator<Item = &'h str> {
    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(|value| value.split(';'))
        .filter_map(move |pair| {
            let (key, value) = pair.trim().split_once('=')?;
            (key == name).then_some(value)
        })
}

/// A browser sends the cookie with requests that other local pages start (another port is the
/// same site), so a request that changes something and carries only the cookie must also come
/// from this server's own page, or from no page at all.
fn from_elsewhere(request: &Request) -> bool {
    if matches!(*request.method(), Method::GET | Method::HEAD) {
        return false;
    }
    let headers = request.headers();
    let Some(origin) = headers.get(header::ORIGIN) else {
        return false;
    };
    let origin = origin
        .to_str()
        .ok()
        .and_then(|origin| origin.split_once("://"))
        .map(|(_, authority)| authority);
    let host = headers
        .get(header::HOST)
        .and_then(|host| host.to_str().ok());
    match (origin, host) {
        (Some(origin), Some(host)) => !origin.eq_ignore_ascii_case(host),
        _ => true,
    }
}

/// `/?token=…` on a page: set the cookie and go to the same address without the token.
fn handshake(token: &Token, request: &Request) -> Option<Response> {
    let path = request.uri().path();
    if request.method() != Method::GET || path == "/api" || path.starts_with("/api/") {
        return None;
    }
    let pairs: Vec<(String, String)> = serde_html_form::from_str(request.uri().query()?).ok()?;
    let given = pairs.iter().find(|(key, _)| key == "token")?;
    if !token.matches(&given.1) {
        return None;
    }
    let rest: Vec<_> = pairs.iter().filter(|(key, _)| key != "token").collect();
    // One leading slash: `//host` would be another site's address.
    let mut to = format!("/{}", path.trim_start_matches('/'));
    if !rest.is_empty() {
        to.push('?');
        to.push_str(&serde_html_form::to_string(&rest).ok()?);
    }
    let cookie = format!(
        "{}={}; Path=/; HttpOnly; SameSite=Strict",
        cookie_name(request.headers()),
        token.as_str()
    );
    Some(
        (
            StatusCode::SEE_OTHER,
            [
                (header::LOCATION, HeaderValue::from_str(&to).ok()?),
                (header::SET_COOKIE, HeaderValue::from_str(&cookie).ok()?),
                (header::CACHE_CONTROL, HeaderValue::from_static("no-store")),
                (
                    header::REFERRER_POLICY,
                    HeaderValue::from_static("no-referrer"),
                ),
            ],
        )
            .into_response(),
    )
}

pub(crate) async fn gate(State(token): State<Token>, request: Request, next: Next) -> Response {
    if let Some(redirect) = handshake(&token, &request) {
        return redirect;
    }
    let headers = request.headers();
    if bearer(headers).is_some_and(|given| token.matches(given)) {
        return next.run(request).await;
    }
    let name = cookie_name(headers);
    if cookie(headers, &name).any(|given| token.matches(given)) {
        if from_elsewhere(&request) {
            return ApiError::new(
                StatusCode::FORBIDDEN,
                "cross_origin",
                "this request came from another page",
            )
            .into_response();
        }
        return next.run(request).await;
    }
    ApiError::new(
        StatusCode::UNAUTHORIZED,
        "unauthorized",
        "this server needs its token: send `Authorization: Bearer <token>`, or open the address \
         that `morecode serve` printed; the token is in server.json in the data directory",
    )
    .into_response()
}
