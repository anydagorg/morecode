//! The token gate: without the token nothing answers.

mod common;

use axum::body::Body;
use axum::http::{Method, Request, StatusCode, header};
use common::{TOKEN, server};
use serde_json::json;

fn request(method: &Method, path: &str, headers: &[(header::HeaderName, &str)]) -> Request<Body> {
    let mut request = Request::builder().method(method.clone()).uri(path);
    for (name, value) in headers {
        request = request.header(name, *value);
    }
    request.body(Body::empty()).unwrap()
}

/// Every route, the UI and addresses that are neither, with their parameters filled in.
fn everything() -> Vec<(Method, String)> {
    let mut all: Vec<(Method, String)> = morecode_api::routes()
        .iter()
        .map(|route| {
            let (method, path) = route.split_once(' ').unwrap();
            let path = path.replace("{slug}", "two-sum").replace("{id}", "1");
            (method.parse().unwrap(), path)
        })
        .collect();
    for path in ["/", "/index.html", "/problems", "/api", "/api/nothing"] {
        all.push((Method::GET, path.to_owned()));
    }
    all.push((Method::TRACE, "/api/health".to_owned()));
    all
}

#[tokio::test]
async fn without_the_token_every_request_is_401() {
    let Some(server) = server() else { return };
    let wrong = format!("Bearer {TOKEN}x");
    let cookie = format!("morecode_token={TOKEN}x");
    for (method, path) in everything() {
        for headers in [
            vec![],
            vec![(header::AUTHORIZATION, wrong.as_str())],
            vec![(header::AUTHORIZATION, TOKEN)],
            vec![(header::COOKIE, cookie.as_str())],
        ] {
            let answer = server.send(request(&method, &path, &headers)).await;
            assert_eq!(
                answer.status,
                StatusCode::UNAUTHORIZED,
                "{method} {path} {headers:?}"
            );
            assert_eq!(answer.code(), "unauthorized");
        }
    }
    // Neither the token in a query on the API, nor a wrong one on a page, gets in.
    for path in [
        format!("/api/health?token={TOKEN}"),
        "/?token=wrong".to_owned(),
    ] {
        let answer = server.send(request(&Method::GET, &path, &[])).await;
        assert_eq!(answer.status, StatusCode::UNAUTHORIZED, "{path}");
        assert!(!answer.headers.contains_key(header::SET_COOKIE));
    }
}

#[tokio::test]
async fn the_page_trades_the_token_for_a_cookie_that_works() {
    let Some(server) = server() else { return };
    let answer = server
        .send(request(
            &Method::GET,
            &format!("//evil.example/?token={TOKEN}&x=1"),
            &[(header::HOST, "127.0.0.1:4400")],
        ))
        .await;
    assert_eq!(answer.status, StatusCode::SEE_OTHER);
    // The token leaves the address, and the redirect stays on this server.
    assert_eq!(answer.headers[header::LOCATION], "/evil.example/?x=1");
    let cookie = answer.headers[header::SET_COOKIE].to_str().unwrap();
    assert_eq!(
        cookie,
        format!("morecode_token_4400={TOKEN}; Path=/; HttpOnly; SameSite=Strict")
    );

    let cookie = format!("other=1; morecode_token_4400={TOKEN}");
    let host = (header::HOST, "127.0.0.1:4400");
    let sent = [host.clone(), (header::COOKIE, cookie.as_str())];
    let answer = server
        .send(request(&Method::GET, "/api/health", &sent))
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    // A cookie of another server on this machine is not read.
    let other = [
        (header::HOST, "127.0.0.1:4401"),
        (header::COOKIE, cookie.as_str()),
    ];
    let answer = server
        .send(request(&Method::GET, "/api/health", &other))
        .await;
    assert_eq!(answer.status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn a_cookie_does_not_let_another_page_change_anything() {
    let Some(server) = server() else { return };
    let cookie = format!("morecode_token_4400={TOKEN}");
    let star = |origin: Option<&'static str>| {
        let mut headers = vec![
            (header::HOST, "127.0.0.1:4400"),
            (header::COOKIE, cookie.as_str()),
        ];
        if let Some(origin) = origin {
            headers.push((header::ORIGIN, origin));
        }
        request(&Method::PUT, "/api/stars/two-sum", &headers)
    };
    for origin in ["http://127.0.0.1:3000", "http://evil.example", "null"] {
        let answer = server.send(star(Some(origin))).await;
        assert_eq!(answer.status, StatusCode::FORBIDDEN, "{origin}");
        assert_eq!(answer.code(), "cross_origin");
    }
    let progress = server.read("/api/progress").await;
    assert_eq!(progress["problems"][0]["starred"], json!(false));

    for origin in [Some("http://127.0.0.1:4400"), None] {
        let answer = server.send(star(origin)).await;
        assert_eq!(answer.status, StatusCode::OK, "{origin:?}");
    }
}

#[tokio::test]
async fn pages_are_the_ui_and_unknown_api_addresses_are_json() {
    let Some(server) = server() else { return };
    for path in ["/", "/index.html", "/problems"] {
        let answer = server.get(path).await;
        assert_eq!(answer.status, StatusCode::OK, "{path}");
        let kind = answer.headers[header::CONTENT_TYPE].to_str().unwrap();
        assert!(kind.starts_with("text/html"), "{path}: {kind}");
        assert!(answer.text.contains("MoreCode"), "{path}");
    }
    let answer = server.get("/assets/nothing.js").await;
    assert_eq!(answer.status, StatusCode::NOT_FOUND);
    // A debug build reads `ui/dist` from disk: nothing outside it is served.
    for path in ["/../package.json", "/assets/../../package.json"] {
        let answer = server.get(path).await;
        assert!(!answer.text.contains("morecode-ui"), "{path}");
    }

    let answer = server.get("/api/nothing").await;
    assert_eq!(answer.status, StatusCode::NOT_FOUND);
    assert_eq!(answer.code(), "unknown_route");

    let answer = server.request(Method::DELETE, "/api/health", None).await;
    assert_eq!(answer.status, StatusCode::METHOD_NOT_ALLOWED);
    assert_eq!(answer.code(), "method_not_allowed");
}
