//! Subjects: `GET /api/subjects`, and the `subject` filter of the path and the wiki.

mod common;

use axum::http::{Method, StatusCode};
use common::{
    add_fixture_pack, add_packs_of_the_same_topics, server, server_with, server_with_dev_packs,
};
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
    // No installed pack teaches System design or Data engineering.
    for route in [
        "/api/path?subject=system-design",
        "/api/wiki?subject=system-design",
        "/api/path?subject=data-engineering",
        "/api/wiki?subject=data-engineering",
        "/api/decks?subject=data-engineering",
        "/api/decks/data-engineering/foundations",
        "/api/quizzes?subject=data-engineering",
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

/// The `id`s, `slug`s or `key`s of a list.
fn all<'a>(rows: &'a Value, key: &str) -> Vec<&'a str> {
    rows.as_array()
        .unwrap()
        .iter()
        .map(|row| row[key].as_str().unwrap())
        .collect()
}

#[tokio::test]
async fn data_engineering_answers_on_every_route_apart_from_the_topics_of_the_same_name() {
    let Some(server) = server_with(add_packs_of_the_same_topics) else {
        return;
    };
    let subjects = server.read("/api/subjects").await;
    assert_eq!(
        all(&subjects, "id"),
        ["algorithms", "system-design", "data-engineering"]
    );
    assert_eq!(
        subjects[2],
        json!({
            "id": "data-engineering", "name": "Data engineering",
            "packs": ["data-engineering-small"],
            "topics": 2, "topics_done": 0, "pages": 3, "pages_read": 0,
            "problems": 0, "solved": 0,
        })
    );

    let path = server.read("/api/path?subject=data-engineering").await;
    assert_eq!(path["subject"], "data-engineering");
    assert_eq!(
        all(&path["topics"], "name"),
        ["Foundations", "Case studies"]
    );
    assert_eq!(
        all(&path["topics"][0]["lesson"]["parts"], "slug"),
        ["de-foundations", "de-columns"]
    );
    let pages = server.read("/api/wiki?subject=data-engineering").await;
    assert_eq!(
        slugs(&pages),
        ["de-foundations", "de-columns", "de-case-studies"]
    );
    let page = server.read("/api/wiki/de-foundations").await;
    assert_eq!(page["subject"], "data-engineering");
    assert_eq!(page["previous"], Value::Null);

    let decks = server.read("/api/decks?subject=data-engineering").await;
    assert_eq!(all(&decks, "topic"), ["foundations", "case-studies"]);
    assert_eq!(server.read("/api/decks").await.as_array().unwrap().len(), 4);
    let deck = server.read("/api/decks/data-engineering/foundations").await;
    assert_eq!(
        all(&deck["cards"], "id"),
        ["de-source", "de-column", "de-row"]
    );
    let quizzes = server
        .read("/api/quizzes?subject=data-engineering&topic=foundations")
        .await;
    assert_eq!(slugs(&quizzes), ["de-basics"]);

    // Everything there is to see of System design, before and after work on Data engineering's topic
    // of the same name.
    let design = [
        "/api/path?subject=system-design",
        "/api/wiki?subject=system-design",
        "/api/decks?subject=system-design",
        "/api/decks/system-design/foundations",
        "/api/quizzes?subject=system-design",
    ];
    let mut before = Vec::new();
    for route in design {
        before.push(server.read(route).await);
    }

    server
        .request(Method::PUT, "/api/wiki/de-columns/read", None)
        .await;
    let session = server
        .post(
            "/api/decks/data-engineering/foundations/sessions",
            json!({"every_card": true}),
        )
        .await
        .json();
    assert_eq!(session["subject"], "data-engineering");
    assert_eq!(session["left"], json!(["de-source", "de-column", "de-row"]));
    let answers = format!("/api/card-sessions/{}/answers", session["id"]);
    let answered = server
        .post(&answers, json!({"card": "de-source", "right": false}))
        .await;
    assert_eq!(answered.status, StatusCode::OK, "{}", answered.text);
    let taken = server
        .post("/api/quizzes/de-basics/attempts", json!({"answers": [0]}))
        .await;
    assert!(taken.status.is_success(), "{}", taken.text);

    for (route, before) in design.into_iter().zip(before) {
        assert_eq!(server.read(route).await, before, "{route}");
    }
    let due = server.read("/api/decks?due=true").await;
    assert_eq!(all(&due, "subject"), ["data-engineering"]);
    let due = server
        .post("/api/card-sessions", json!({"subject": "data-engineering"}))
        .await
        .json();
    assert_eq!(due["left"], json!(["de-source"]));
    let none = server
        .post("/api/card-sessions", json!({"subject": "system-design"}))
        .await;
    assert_eq!(none.code(), "nothing_due");

    // Review has the one deck, with its subject, and Today has it in its own area.
    let reviews = server.read("/api/reviews").await;
    assert_eq!(reviews["due"], 1);
    assert_eq!(reviews["queue"][0]["subject"], "data-engineering");
    let today = server.read("/api/today").await;
    let areas = &today["areas"];
    assert_eq!(
        all(areas, "id"),
        ["algorithms", "system-design", "data-engineering"]
    );
    assert_eq!(areas[1]["steps"], json!([]));
    assert_eq!(areas[2]["steps"][0]["decks"][0]["topic"], "foundations");

    // Which decks and topics are open is kept with the subject.
    for key in ["open_decks", "open_topics"] {
        let both = json!({key: ["system-design/foundations", "data-engineering/foundations"]});
        let kept = server
            .request(Method::PATCH, "/api/settings", Some(both.clone()))
            .await;
        assert_eq!(kept.status, StatusCode::OK, "{}", kept.text);
        assert_eq!(server.read("/api/settings").await[key], both[key]);
    }
}

#[tokio::test]
async fn the_stats_say_the_subject_of_each_topic() {
    let Some(server) = server_with(|data| add_fixture_pack(data, "example")) else {
        return;
    };
    let stats = server.read("/api/stats").await;
    let topics = stats["topics"].as_array().unwrap();
    assert!(!topics.is_empty());
    assert!(topics.iter().all(|topic| topic["subject"] == "algorithms"));
}
