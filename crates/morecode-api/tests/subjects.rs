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
    // No installed pack teaches System design, Data engineering or Machine learning.
    for route in [
        "/api/path?subject=system-design",
        "/api/wiki?subject=system-design",
        "/api/path?subject=data-engineering",
        "/api/wiki?subject=data-engineering",
        "/api/decks?subject=data-engineering",
        "/api/decks/data-engineering/foundations",
        "/api/quizzes?subject=data-engineering",
        "/api/path?subject=machine-learning",
        "/api/wiki?subject=machine-learning",
        "/api/decks?subject=machine-learning",
        "/api/decks/machine-learning/foundations",
        "/api/quizzes?subject=machine-learning",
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

/// A subject whose small pack of the same topics is installed, with what its routes answer.
struct Small {
    id: &'static str,
    name: &'static str,
    pack: &'static str,
    /// The prefix of its slugs and card ids.
    prefix: &'static str,
    /// The second part of its Foundations lesson, which a test marks read.
    second: &'static str,
    /// The cards of its Foundations deck, in order.
    cards: &'static [&'static str],
}

const SMALL: [Small; 3] = [
    Small {
        id: "system-design",
        name: "System design",
        pack: "system-design-small",
        prefix: "sd",
        second: "estimates",
        cards: &["sd-ask-first", "sd-day"],
    },
    Small {
        id: "data-engineering",
        name: "Data engineering",
        pack: "data-engineering-small",
        prefix: "de",
        second: "columns",
        cards: &["de-source", "de-column", "de-row"],
    },
    Small {
        id: "machine-learning",
        name: "Machine learning",
        pack: "machine-learning-small",
        prefix: "ml",
        second: "features",
        cards: &["ml-example", "ml-split", "ml-leak", "ml-scale"],
    },
];

/// Everything there is to see of `subject`, route by route.
fn routes_of(subject: &str) -> [String; 5] {
    [
        format!("/api/path?subject={subject}"),
        format!("/api/wiki?subject={subject}"),
        format!("/api/decks?subject={subject}"),
        format!("/api/decks/{subject}/foundations"),
        format!("/api/quizzes?subject={subject}"),
    ]
}

#[tokio::test]
async fn every_subject_answers_on_every_route_apart_from_the_topics_of_the_same_name() {
    let Some(server) = server_with(add_packs_of_the_same_topics) else {
        return;
    };
    let subjects = server.read("/api/subjects").await;
    assert_eq!(
        all(&subjects, "id"),
        [
            "algorithms",
            "system-design",
            "data-engineering",
            "machine-learning"
        ]
    );
    for (at, small) in SMALL.iter().enumerate() {
        assert_eq!(
            subjects[at + 1],
            json!({
                "id": small.id, "name": small.name, "packs": [small.pack],
                "topics": 2, "topics_done": 0, "pages": 3, "pages_read": 0,
                "problems": 0, "solved": 0,
            })
        );
    }
    assert_eq!(server.read("/api/decks").await.as_array().unwrap().len(), 6);
}

#[tokio::test]
async fn work_in_a_subject_never_shows_in_the_others_of_the_same_topics() {
    for small in &SMALL {
        let Some(server) = server_with(add_packs_of_the_same_topics) else {
            return;
        };
        let id = small.id;
        let prefix = small.prefix;
        let first = format!("{prefix}-foundations");
        let second = format!("{prefix}-{}", small.second);

        let path = server.read(&format!("/api/path?subject={id}")).await;
        assert_eq!(path["subject"], id);
        assert_eq!(
            all(&path["topics"], "name"),
            ["Foundations", "Case studies"]
        );
        assert_eq!(
            all(&path["topics"][0]["lesson"]["parts"], "slug"),
            [first.as_str(), second.as_str()]
        );
        let pages = server.read(&format!("/api/wiki?subject={id}")).await;
        let case_studies = format!("{prefix}-case-studies");
        assert_eq!(
            slugs(&pages),
            [first.as_str(), second.as_str(), case_studies.as_str()]
        );
        let page = server.read(&format!("/api/wiki/{first}")).await;
        assert_eq!(page["subject"], id);
        assert_eq!(page["previous"], Value::Null);

        let decks = server.read(&format!("/api/decks?subject={id}")).await;
        assert_eq!(all(&decks, "topic"), ["foundations", "case-studies"]);
        let deck = server.read(&format!("/api/decks/{id}/foundations")).await;
        assert_eq!(all(&deck["cards"], "id"), small.cards);
        let quizzes = server
            .read(&format!("/api/quizzes?subject={id}&topic=foundations"))
            .await;
        assert_eq!(slugs(&quizzes), [format!("{prefix}-basics")]);

        // Everything there is to see of the other subjects, before and after work on this one's
        // topic of the same name.
        let others: Vec<String> = SMALL
            .iter()
            .filter(|other| other.id != id)
            .flat_map(|other| routes_of(other.id))
            .collect();
        let mut before = Vec::new();
        for route in &others {
            before.push(server.read(route).await);
        }

        server
            .request(Method::PUT, &format!("/api/wiki/{second}/read"), None)
            .await;
        let session = server
            .post(
                &format!("/api/decks/{id}/foundations/sessions"),
                json!({"every_card": true}),
            )
            .await
            .json();
        assert_eq!(session["subject"], id);
        assert_eq!(session["left"], json!(small.cards));
        let answers = format!("/api/card-sessions/{}/answers", session["id"]);
        let answered = server
            .post(&answers, json!({"card": small.cards[0], "right": false}))
            .await;
        assert_eq!(answered.status, StatusCode::OK, "{}", answered.text);
        let taken = server
            .post(
                &format!("/api/quizzes/{prefix}-basics/attempts"),
                json!({"answers": [0]}),
            )
            .await;
        assert!(taken.status.is_success(), "{}", taken.text);

        for (route, before) in others.iter().zip(before) {
            assert_eq!(server.read(route).await, before, "{route}");
        }
        let due = server.read("/api/decks?due=true").await;
        assert_eq!(all(&due, "subject"), [id]);
        let due = server
            .post("/api/card-sessions", json!({"subject": id}))
            .await
            .json();
        assert_eq!(due["left"], json!([small.cards[0]]));
        for other in SMALL.iter().filter(|other| other.id != id) {
            let none = server
                .post("/api/card-sessions", json!({"subject": other.id}))
                .await;
            assert_eq!(none.code(), "nothing_due", "{}", other.id);
        }

        // Review has the one deck, with its subject, and Today has it in its own area.
        let reviews = server.read("/api/reviews").await;
        assert_eq!(reviews["due"], 1);
        assert_eq!(reviews["queue"][0]["subject"], id);
        let today = server.read("/api/today").await;
        let areas = &today["areas"];
        assert_eq!(
            all(areas, "id"),
            [
                "algorithms",
                "system-design",
                "data-engineering",
                "machine-learning"
            ]
        );
        for area in areas.as_array().unwrap().iter().skip(1) {
            if area["id"] == id {
                assert_eq!(area["steps"][0]["decks"][0]["topic"], "foundations");
            } else {
                assert_eq!(area["steps"], json!([]), "{}", area["id"]);
            }
        }

        // Which decks and topics are open is kept with the subject.
        for key in ["open_decks", "open_topics"] {
            let all_open = json!({key: [
                "system-design/foundations",
                "data-engineering/foundations",
                "machine-learning/foundations"
            ]});
            let kept = server
                .request(Method::PATCH, "/api/settings", Some(all_open.clone()))
                .await;
            assert_eq!(kept.status, StatusCode::OK, "{}", kept.text);
            assert_eq!(server.read("/api/settings").await[key], all_open[key]);
        }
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
