//! Subjects: `GET /api/subjects`, and the `subject` filter of the path and the wiki.

mod common;

use axum::http::StatusCode;
use common::{server, server_with_dev_packs};
use serde_json::{Value, json};

fn slugs(pages: &Value) -> Vec<&str> {
    pages
        .as_array()
        .unwrap()
        .iter()
        .map(|page| page["slug"].as_str().unwrap())
        .collect()
}

#[tokio::test]
async fn the_starter_pack_alone_teaches_algorithms_and_the_routes_answer_as_before() {
    let Some(server) = server() else {
        return;
    };
    assert_eq!(
        server.read("/api/subjects").await,
        json!([{
            "id": "algorithms", "name": "Algorithms", "packs": ["starter"],
            "topics": 0, "topics_done": 0, "pages": 0, "pages_read": 0,
            "problems": 18, "solved": 0,
        }])
    );
    // Left out, the subject is Algorithms; asking for it says the same.
    let path = server.read("/api/path").await;
    assert_eq!(path["subject"], "algorithms");
    assert_eq!(server.read("/api/path?subject=algorithms").await, path);
    assert_eq!(
        server.read("/api/wiki?subject=algorithms").await,
        server.read("/api/wiki").await
    );
    // No installed pack teaches System design.
    for route in [
        "/api/path?subject=system-design",
        "/api/wiki?subject=system-design",
    ] {
        let answer = server.get(route).await;
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{route}");
        assert_eq!(answer.code(), "unknown_subject");
    }
    let answer = server.get("/api/path?subject=cooking").await;
    assert_eq!(answer.status, StatusCode::BAD_REQUEST);
    assert_eq!(answer.code(), "invalid_query");
}

#[tokio::test]
async fn a_debug_build_also_teaches_system_design_from_the_sample_pack() {
    let Some(server) = server_with_dev_packs() else {
        return;
    };
    let subjects = server.read("/api/subjects").await;
    assert_eq!(subjects[0]["id"], "algorithms");
    assert_eq!(
        subjects[1],
        json!({
            "id": "system-design", "name": "System design", "packs": ["system-design"],
            "topics": 4, "topics_done": 0, "pages": 11, "pages_read": 0,
            "problems": 0, "solved": 0,
        })
    );

    // The routes left as they were still answer for Algorithms alone.
    assert_eq!(server.read("/api/wiki").await, json!([]));
    assert_eq!(server.read("/api/path").await["subject"], "algorithms");

    let pages = server.read("/api/wiki?subject=system-design").await;
    assert_eq!(slugs(&pages).len(), 11);
    assert_eq!(pages[0]["subject"], "system-design");
    let found = server
        .read("/api/wiki?subject=system-design&text=cach")
        .await;
    assert_eq!(
        slugs(&found),
        ["caching", "cache-invalidation", "cache-eviction"]
    );

    let path = server.read("/api/path?subject=system-design").await;
    assert_eq!(path["subject"], "system-design");
    assert_eq!(
        (path["total"].clone(), path["done"].clone()),
        (json!(4), json!(0))
    );
    assert_eq!(path["current"], "requirements");
    let caching = &path["topics"][2];
    assert_eq!(caching["name"], "Caching");
    assert_eq!(caching["group"], "Building blocks");
    assert_eq!(caching["lesson"]["parts"].as_array().unwrap().len(), 3);
    assert_eq!(caching["problems"], json!([]));

    // Reading a part moves its topic, its path's current topic and its subject's counts.
    let marked = server
        .request(
            axum::http::Method::PUT,
            "/api/wiki/cache-eviction/read",
            None,
        )
        .await;
    assert_eq!(marked.status, StatusCode::OK);
    let path = server.read("/api/path?subject=system-design").await;
    assert_eq!(path["topics"][2]["state"], "in_progress");
    assert_eq!(path["current"], "caching");
    assert_eq!(server.read("/api/subjects").await[1]["pages_read"], 1);

    // A page of System design reads by its slug, with its subject.
    let page = server.read("/api/wiki/cache-eviction").await;
    assert_eq!(page["subject"], "system-design");
    assert_eq!(page["previous"]["slug"], "cache-invalidation");
    assert_eq!(page["next"], Value::Null);
}
