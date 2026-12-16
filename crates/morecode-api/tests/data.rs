//! `GET /api/backup` and `POST /api/restore`.

mod common;

use axum::body::Body;
use axum::http::{Method, Request, StatusCode, header};
use common::{ASLEEP, Answer, Server, TOKEN, add_example_pack, server, server_with};
use serde_json::{Value, json};

async fn restore(server: &Server, bytes: Vec<u8>) -> Answer {
    let request = Request::builder()
        .method(Method::POST)
        .uri("/api/restore")
        .header(header::AUTHORIZATION, format!("Bearer {TOKEN}"))
        .header(header::CONTENT_TYPE, "application/vnd.sqlite3")
        .body(Body::from(bytes))
        .unwrap();
    server.send(request).await
}

async fn backup(server: &Server) -> Vec<u8> {
    let answer = server.get("/api/backup").await;
    assert_eq!(answer.status, StatusCode::OK, "{}", answer.text);
    assert_eq!(
        answer.headers[header::CONTENT_TYPE],
        "application/vnd.sqlite3"
    );
    let disposition = answer.headers[header::CONTENT_DISPOSITION]
        .to_str()
        .unwrap();
    assert!(
        disposition.starts_with("attachment; filename=\"morecode-backup-")
            && disposition.ends_with(".db\""),
        "{disposition}"
    );
    assert!(answer.bytes.starts_with(b"SQLite format 3\0"));
    answer.bytes
}

/// What the person sees: stars, settings, the draft and the sets.
async fn seen(server: &Server) -> Value {
    let problems = server.read("/api/problems?starred=true").await;
    let starred: Vec<&str> = problems
        .as_array()
        .unwrap()
        .iter()
        .map(|p| p["slug"].as_str().unwrap())
        .collect();
    let sets = server.read("/api/sets").await;
    let own: Vec<Value> = sets
        .as_array()
        .unwrap()
        .iter()
        .filter(|set| set["pack"].is_null())
        .map(|set| set["title"].clone())
        .collect();
    json!({
        "starred": starred,
        "settings": server.read("/api/settings").await,
        "draft": server.read("/api/drafts/two-sum").await["code"],
        "sets": own,
    })
}

#[tokio::test]
async fn a_backup_restores_over_changes_and_search_still_works() {
    let Some(server) = server() else { return };
    let put = |path: &'static str, body: Option<Value>| server.request(Method::PUT, path, body);
    assert_eq!(put("/api/stars/two-sum", None).await.status, StatusCode::OK);
    put("/api/drafts/two-sum", Some(json!({"code": "first"}))).await;
    server
        .request(
            Method::PATCH,
            "/api/settings",
            Some(json!({"theme": "paper"})),
        )
        .await;
    let at_backup = seen(&server).await;
    let bytes = backup(&server).await;

    server
        .request(Method::DELETE, "/api/stars/two-sum", None)
        .await;
    put("/api/stars/group-anagrams", None).await;
    put("/api/drafts/two-sum", Some(json!({"code": "second"}))).await;
    server
        .request(
            Method::PATCH,
            "/api/settings",
            Some(json!({"theme": "paper-dark"})),
        )
        .await;
    server.post("/api/sets", json!({"title": "After"})).await;
    assert_ne!(seen(&server).await, at_backup);

    let answer = restore(&server, bytes).await;
    assert_eq!(answer.status, StatusCode::OK, "{}", answer.text);
    let body = answer.json();
    assert_eq!(body["from_version"], body["schema_version"]);
    assert_eq!(body["rows"]["drafts"], 1);
    assert!(
        body["before_restore"]
            .as_str()
            .unwrap()
            .contains("/backups/morecode-before-restore-"),
        "{body}"
    );
    assert_eq!(seen(&server).await, at_backup);

    let found = server.read("/api/problems?text=anagram").await;
    let anagram = found
        .as_array()
        .unwrap()
        .iter()
        .find(|p| p["slug"] == "group-anagrams")
        .expect("search still finds it");
    assert_eq!(anagram["starred"], false);
}

#[tokio::test]
async fn a_backup_keeps_the_read_marks_and_a_restore_puts_them_back() {
    let Some(server) = server_with(add_example_pack) else {
        return;
    };
    let mark = async |method: Method, slug: &str| {
        server
            .request(method, &format!("/api/wiki/{slug}/read"), None)
            .await
    };
    let marked = mark(Method::PUT, "two-pointers").await.json()["read_at"].clone();
    let bytes = backup(&server).await;

    mark(Method::DELETE, "two-pointers").await;
    mark(Method::PUT, "hash-map-lookup").await;
    let answer = restore(&server, bytes.clone()).await;
    assert_eq!(answer.status, StatusCode::OK, "{}", answer.text);
    assert_eq!(answer.json()["rows"]["lesson_reads"], 1);
    let pages = server.read("/api/wiki").await;
    assert_eq!(pages[0]["slug"], "hash-map-lookup");
    assert_eq!(pages[0]["read"], false);
    assert_eq!(pages[1]["slug"], "two-pointers");
    assert_eq!(pages[1]["read_at"], marked);

    // The same backup on a new data directory.
    let Some(fresh) = server_with(add_example_pack) else {
        return;
    };
    assert_eq!(fresh.read("/api/wiki").await[1]["read"], false);
    assert_eq!(restore(&fresh, bytes).await.status, StatusCode::OK);
    let pages = fresh.read("/api/wiki").await;
    assert_eq!(pages[0]["read"], false);
    assert_eq!(pages[1]["read_at"], marked);
}

#[tokio::test]
async fn what_is_not_a_backup_is_refused_and_changes_nothing() {
    let Some(server) = server() else { return };
    server
        .request(Method::PUT, "/api/stars/two-sum", None)
        .await;
    let before = seen(&server).await;
    for bytes in [Vec::new(), b"not a database".to_vec()] {
        let answer = restore(&server, bytes).await;
        assert_eq!(
            answer.status,
            StatusCode::UNPROCESSABLE_ENTITY,
            "{}",
            answer.text
        );
        assert_eq!(answer.code(), "not_a_backup");
    }
    assert_eq!(seen(&server).await, before);
}

#[tokio::test]
async fn a_restore_waits_for_no_run() {
    let Some(server) = server() else { return };
    let bytes = backup(&server).await;
    let id = server.queue("/api/runs", "two-sum", ASLEEP).await;
    let answer = restore(&server, bytes.clone()).await;
    assert_eq!(answer.status, StatusCode::CONFLICT, "{}", answer.text);
    assert_eq!(answer.code(), "runs_active");
    server
        .request(Method::DELETE, &format!("/api/runs/{id}"), None)
        .await;
    server.events(id).await;
    for _ in 0..500 {
        if !server.state.is_busy() {
            break;
        }
        tokio::time::sleep(std::time::Duration::from_millis(10)).await;
    }
    assert_eq!(restore(&server, bytes).await.status, StatusCode::OK);
}

#[tokio::test]
async fn both_need_the_token() {
    let Some(server) = server() else { return };
    for (method, path) in [(Method::GET, "/api/backup"), (Method::POST, "/api/restore")] {
        let request = Request::builder()
            .method(method)
            .uri(path)
            .body(Body::empty())
            .unwrap();
        assert_eq!(server.send(request).await.status, StatusCode::UNAUTHORIZED);
    }
}
