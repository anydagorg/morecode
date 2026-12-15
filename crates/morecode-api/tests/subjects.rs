//! Subjects: `GET /api/subjects`, and the `subject` filter of the wiki and the roadmaps.

mod common;

use axum::http::StatusCode;
use common::{add_dev_pack, add_example_pack, server, server_with};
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
async fn the_starter_pack_alone_teaches_algorithms() {
    let Some(server) = server() else {
        return;
    };
    assert_eq!(
        server.read("/api/subjects").await,
        json!([{
            "id": "algorithms", "title": "Algorithms", "packs": ["starter"], "roadmaps": [],
            "topics": 0, "pages": 0, "problems": 18, "solved": 0,
        }])
    );
}

#[tokio::test]
async fn subjects_group_the_packs_and_filter_the_wiki_and_the_roadmaps() {
    let Some(server) = server_with(|data| {
        add_example_pack(data);
        add_dev_pack(data);
    }) else {
        return;
    };
    let subjects = server.read("/api/subjects").await;
    assert_eq!(subjects[0]["id"], "algorithms");
    assert_eq!(subjects[0]["packs"], json!(["starter", "example"]));
    assert_eq!(subjects[0]["pages"], 2);
    assert_eq!(
        subjects[1],
        json!({
            "id": "system-design", "title": "System design", "packs": ["system-design"],
            "roadmaps": ["foundations"], "topics": 2, "pages": 2, "problems": 0, "solved": 0,
        })
    );

    let all = server.read("/api/wiki").await;
    let lessons = server.read("/api/wiki?subject=system-design").await;
    assert_eq!(slugs(&lessons), ["requirements", "caching"]);
    assert!(lessons[0]["subject"] == "system-design");
    let algorithms = server.read("/api/wiki?subject=algorithms").await;
    assert_eq!(slugs(&algorithms), ["hash-map-lookup", "two-pointers"]);
    assert_eq!(
        slugs(&all).len(),
        slugs(&lessons).len() + slugs(&algorithms).len()
    );
    let found = server
        .read("/api/wiki?subject=system-design&text=cach")
        .await;
    assert_eq!(slugs(&found), ["caching"]);

    let roadmaps = server.read("/api/roadmaps?subject=system-design").await;
    assert_eq!(roadmaps.as_array().unwrap().len(), 1);
    assert_eq!(roadmaps[0]["id"], "foundations");
    assert_eq!(roadmaps[0]["subject"], "system-design");
    assert_eq!(
        server.read("/api/roadmaps?subject=algorithms").await,
        json!([])
    );
    let roadmap = server.read("/api/roadmaps/foundations").await;
    assert_eq!(roadmap["subject"], "system-design");
    let order: Vec<_> = roadmap["topics"]
        .as_array()
        .unwrap()
        .iter()
        .map(|topic| {
            (
                topic["name"].as_str().unwrap(),
                topic["order"].as_u64().unwrap(),
            )
        })
        .collect();
    assert_eq!(order, [("Requirements", 0), ("Caching", 1)]);

    // A lesson is a wiki page, with its drawing.
    let page = server.read("/api/wiki/caching").await;
    assert_eq!(page["subject"], "system-design");
    assert!(page["visuals"]["visuals/cache-read.json"]["visual"]["columns"].is_array());

    for path in ["/api/wiki?subject=nowhere", "/api/roadmaps?subject=nowhere"] {
        let answer = server.get(path).await;
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{path}");
        assert_eq!(answer.code(), "unknown_subject");
    }
}
