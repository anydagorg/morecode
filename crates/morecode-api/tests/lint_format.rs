//! `POST /api/lint` and `POST /api/format`: ruff from the bundled runtime, over HTTP.

mod common;

use axum::http::StatusCode;
use common::server;
use serde_json::json;

#[tokio::test]
async fn lint_reports_an_unused_import_with_a_fix_that_removes_it() {
    let Some(server) = server() else { return };
    let answer = server
        .post("/api/lint", json!({"code": "import os\nx = 1\n"}))
        .await;
    assert_eq!(answer.status, StatusCode::OK, "{}", answer.text);

    let diagnostics = &answer.json()["diagnostics"];
    assert_eq!(diagnostics.as_array().unwrap().len(), 1, "{diagnostics}");
    let found = &diagnostics[0];
    assert_eq!(found["code"], "F401");
    assert_eq!(found["span"], json!({"from": 7, "to": 9}));

    let fix = &found["fix"];
    assert_eq!(fix["applicability"], "safe");
    assert_eq!(
        fix["edits"],
        json!([{"span": {"from": 0, "to": 10}, "insert": ""}])
    );
}

#[tokio::test]
async fn lint_of_clean_code_is_empty() {
    let Some(server) = server() else { return };
    let answer = server.post("/api/lint", json!({"code": "x = 1\n"})).await;
    assert_eq!(answer.status, StatusCode::OK, "{}", answer.text);
    assert_eq!(answer.json(), json!({"diagnostics": []}));
}

#[tokio::test]
async fn lint_of_code_that_does_not_parse_is_an_invalid_syntax_diagnostic() {
    let Some(server) = server() else { return };
    let answer = server.post("/api/lint", json!({"code": "def f(:\n"})).await;
    assert_eq!(answer.status, StatusCode::OK, "{}", answer.text);

    let diagnostics = answer.json()["diagnostics"].clone();
    assert!(!diagnostics.as_array().unwrap().is_empty());
    assert!(
        diagnostics
            .as_array()
            .unwrap()
            .iter()
            .all(|d| d["code"] == "invalid-syntax"),
        "{diagnostics}"
    );
}

#[tokio::test]
async fn format_returns_the_code_as_ruff_leaves_it() {
    let Some(server) = server() else { return };
    let answer = server
        .post("/api/format", json!({"code": "x=  [1,2 ,3]\n"}))
        .await;
    assert_eq!(answer.status, StatusCode::OK, "{}", answer.text);
    assert_eq!(answer.json(), json!({"code": "x = [1, 2, 3]\n"}));
}

#[tokio::test]
async fn format_refuses_code_that_does_not_parse() {
    let Some(server) = server() else { return };
    let answer = server
        .post("/api/format", json!({"code": "def f(:\n"}))
        .await;
    assert_eq!(
        answer.status,
        StatusCode::UNPROCESSABLE_ENTITY,
        "{}",
        answer.text
    );
    assert_eq!(answer.code(), "syntax_error");
}

#[tokio::test]
async fn lint_and_format_take_only_a_code_field() {
    let Some(server) = server() else { return };
    for path in ["/api/lint", "/api/format"] {
        let answer = server.post(path, json!({"source": "x = 1\n"})).await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{path}");
        assert_eq!(answer.code(), "invalid_body", "{path}");
    }
}
