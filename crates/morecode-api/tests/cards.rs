//! Flashcards: the decks, a deck, card sessions and answers, and what they do to the path.

mod common;

use axum::http::{Method, StatusCode};
use common::{server, server_with_dev_packs};
use serde_json::{Value, json};

fn ids(cards: &Value) -> Vec<&str> {
    cards
        .as_array()
        .unwrap()
        .iter()
        .map(|card| {
            card.as_str()
                .unwrap_or_else(|| card["id"].as_str().unwrap())
        })
        .collect()
}

#[tokio::test]
async fn without_a_pack_with_cards_there_are_no_decks() {
    let Some(server) = server() else {
        return;
    };
    assert_eq!(server.read("/api/decks").await, json!([]));
    assert_eq!(server.read("/api/decks?due=true").await, json!([]));
    let answer = server.get("/api/decks?subject=system-design").await;
    assert_eq!(answer.status, StatusCode::NOT_FOUND);
    assert_eq!(answer.code(), "unknown_subject");
    let answer = server.get("/api/decks/system-design/caching").await;
    assert_eq!(answer.status, StatusCode::NOT_FOUND);
    assert_eq!(answer.code(), "unknown_subject");
    let answer = server.get("/api/decks/algorithms/arrays-and-hashing").await;
    assert_eq!(answer.status, StatusCode::NOT_FOUND);
    assert_eq!(answer.code(), "unknown_deck");
    let answer = server.get("/api/card-sessions/1").await;
    assert_eq!(answer.status, StatusCode::NOT_FOUND);
    assert_eq!(answer.code(), "unknown_session");
    let answer = server
        .post("/api/card-sessions", json!({"subject": "system-design"}))
        .await;
    assert_eq!(answer.status, StatusCode::NOT_FOUND);
    assert_eq!(answer.code(), "unknown_subject");
    // Today and Review are as before: no deck, one area.
    let reviews = server.read("/api/reviews").await;
    assert_eq!(
        (&reviews["queue"], &reviews["due"]),
        (&json!([]), &json!(0))
    );
    let today = server.read("/api/today").await;
    assert_eq!(today["areas"].as_array().unwrap().len(), 1);
    assert_eq!(
        (
            &today["areas"][0]["cards"],
            &today["areas"][0]["cards_known"]
        ),
        (&json!(0), &json!(0))
    );
}

#[tokio::test]
async fn a_session_of_a_deck_brings_a_wrong_card_back_and_the_path_counts_what_is_known() {
    let Some(server) = server_with_dev_packs() else {
        return;
    };
    let decks = server.read("/api/decks").await;
    let topics: Vec<&str> = decks
        .as_array()
        .unwrap()
        .iter()
        .map(|deck| deck["topic"].as_str().unwrap())
        .collect();
    assert_eq!(
        topics,
        [
            "requirements",
            "load-balancing",
            "caching",
            "partitioning-data"
        ]
    );
    assert_eq!(
        decks[1],
        json!({
            "subject": "system-design", "topic": "load-balancing", "name": "Load balancing",
            "group": "Building blocks", "cards": 3, "known": 0, "due": 0, "new": 3,
            "mastered": 0, "answered_at": null, "due_day": null, "due_days": null,
            "parts": [
                {"slug": "load-balancing", "title": "Load balancing", "cards": 2, "known": 0,
                 "due": 0, "new": 2, "mastered": 0},
                {"slug": "balancing-strategies", "title": "Choosing a server", "cards": 1,
                 "known": 0, "due": 0, "new": 1, "mastered": 0},
            ],
        })
    );
    assert_eq!(server.read("/api/decks?subject=system-design").await, decks);
    assert_eq!(
        server.read("/api/decks?subject=algorithms").await,
        json!([])
    );

    let deck = server.read("/api/decks/system-design/load-balancing").await;
    assert_eq!(deck["deck"], decks[1]);
    let card = &deck["cards"][2];
    assert_eq!(card["id"], "least-connections");
    assert_eq!(
        card["part"],
        json!({"slug": "balancing-strategies", "title": "Choosing a server"})
    );
    assert_eq!(card["state"], "new");
    assert_eq!(card["if_right"], json!({"kind": "days", "days": 1}));
    assert!(card["question"].as_str().unwrap().ends_with('?'));

    // Nothing is due yet: a session of the due cards is refused, one of every card is not.
    let route = "/api/decks/system-design/load-balancing/sessions";
    let refused = server.request(Method::POST, route, None).await;
    assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(refused.code(), "nothing_due");
    let started = server.post(route, json!({"every_card": true})).await;
    assert_eq!(started.status, StatusCode::CREATED, "{}", started.text);
    let session = started.json();
    let id = session["id"].as_i64().unwrap();
    assert_eq!(session["next"], "load-balancer");
    assert_eq!(
        ids(&session["left"]),
        ["load-balancer", "health-checks", "least-connections"]
    );
    assert_eq!(session["part"], Value::Null, "a session of the whole deck");
    assert_eq!(
        server.read(&format!("/api/card-sessions/{id}")).await,
        session
    );

    let answers = format!("/api/card-sessions/{id}/answers");
    let wrong = server
        .post(&answers, json!({"card": "load-balancer", "right": false}))
        .await;
    assert_eq!(wrong.status, StatusCode::OK, "{}", wrong.text);
    let wrong = wrong.json();
    assert_eq!(wrong["card"]["state"], "due");
    assert_eq!(wrong["card"]["known"], false);
    assert_eq!(
        ids(&wrong["session"]["left"]),
        ["health-checks", "least-connections", "load-balancer"]
    );
    for card in ["health-checks", "least-connections"] {
        let right = server
            .post(&answers, json!({"card": card, "right": true}))
            .await;
        assert_eq!(right.status, StatusCode::OK);
        assert_eq!(right.json()["card"]["days"], 1);
    }
    let again = server
        .post(&answers, json!({"card": "health-checks", "right": true}))
        .await;
    assert_eq!(again.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(again.code(), "card_not_left");
    let bad = server.post(&answers, json!({"card": "x"})).await;
    assert_eq!(bad.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(bad.code(), "invalid_body");

    // Halfway, the path counts it and the topic is in progress, and current.
    let path = server.read("/api/path?subject=system-design").await;
    let topic = &path["topics"][1];
    assert_eq!(topic["slug"], "load-balancing");
    assert_eq!(
        (
            &topic["cards"],
            &topic["known"],
            &topic["due"],
            &topic["state"]
        ),
        (&json!(3), &json!(2), &json!(1), &json!("in_progress"))
    );
    assert_eq!(path["current"], "load-balancing");
    let due = server.read("/api/decks?due=true").await;
    assert_eq!(due.as_array().unwrap().len(), 1);
    assert_eq!(
        (&due[0]["topic"], &due[0]["due"]),
        (&json!("load-balancing"), &json!(1))
    );
    assert_eq!(due[0]["due_days"], 0);
    // The deck is one row of today's queue, and the badge counts it once (S11, S12).
    let reviews = server.read("/api/reviews").await;
    assert_eq!(reviews["due"], 1);
    assert_eq!(reviews["today"], json!([]));
    assert_eq!(reviews["queue"][0]["kind"], "deck");
    assert_eq!(reviews["queue"][0]["topic"], "load-balancing");
    assert_eq!(reviews["queue"][0]["due"], 1);
    // Today has a System design area with the deck in its review step, and the cards it knows.
    let today = server.read("/api/today").await;
    let areas = today["areas"].as_array().unwrap();
    assert_eq!(areas.len(), 2);
    assert_eq!(areas[0]["id"], "algorithms");
    let design = &areas[1];
    assert_eq!(
        (&design["id"], &design["name"]),
        (&json!("system-design"), &json!("System design"))
    );
    assert_eq!(
        (&design["cards"], &design["cards_known"]),
        (&json!(17), &json!(2))
    );
    assert_eq!(design["steps"][0]["kind"], "review");
    assert_eq!(design["steps"][0]["problems"], json!([]));
    assert_eq!(design["steps"][0]["decks"][0]["topic"], "load-balancing");

    let last = server
        .post(&answers, json!({"card": "load-balancer", "right": true}))
        .await
        .json();
    assert_eq!(last["session"]["over"], true);
    assert_eq!(last["session"]["next"], Value::Null);
    assert_eq!(
        (&last["session"]["right"], &last["session"]["wrong"]),
        (&json!(3), &json!(1))
    );
    let over = server
        .post(&answers, json!({"card": "load-balancer", "right": true}))
        .await;
    assert_eq!(over.code(), "session_over");
    assert_eq!(server.read("/api/decks?due=true").await, json!([]));
    // The day has its three cards, the one that came back once, which make one on the map.
    let activity = server.read("/api/activity?weeks=1").await;
    let day = &activity["days"][6];
    assert_eq!(
        (&day["cards"], &day["quizzes"], &day["amount"]),
        (&json!(3), &json!(0), &json!(1))
    );
    assert_eq!(activity["streak"]["today_done"], true);

    // Every card known and the lesson read: the topic is done.
    for page in ["load-balancing", "balancing-strategies"] {
        let read = server
            .request(Method::PUT, &format!("/api/wiki/{page}/read"), None)
            .await;
        assert_eq!(read.status, StatusCode::OK);
    }
    let path = server.read("/api/path?subject=system-design").await;
    assert_eq!(path["topics"][1]["state"], "done");
    assert_eq!(path["done"], 1);
}

#[tokio::test]
async fn study_the_due_is_one_session_of_every_due_card_of_the_section() {
    let Some(server) = server_with_dev_packs() else {
        return;
    };
    let start = || server.post("/api/card-sessions", json!({"subject": "system-design"}));
    let refused = start().await;
    assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(refused.code(), "nothing_due");
    let bad = server.post("/api/card-sessions", json!({})).await;
    assert_eq!(bad.code(), "invalid_body");

    // 2 cards due in Load balancing and 3 in Caching: answered wrong, they are due.
    for (topic, wrong) in [
        ("caching", &["lru", "time-to-live", "cache-room"][..]),
        ("load-balancing", &["load-balancer", "health-checks"][..]),
    ] {
        let route = format!("/api/decks/system-design/{topic}/sessions");
        let id = server
            .post(&route, json!({"every_card": true}))
            .await
            .json()["id"]
            .as_i64()
            .unwrap();
        for card in wrong {
            let answered = server
                .post(
                    &format!("/api/card-sessions/{id}/answers"),
                    json!({"card": card, "right": false}),
                )
                .await;
            assert_eq!(answered.status, StatusCode::OK);
        }
    }

    let started = start().await;
    assert_eq!(started.status, StatusCode::CREATED, "{}", started.text);
    let session = started.json();
    assert_eq!(session["subject"], "system-design");
    assert_eq!(session["deck"], Value::Null);
    assert_eq!(session["due"], 5);
    assert_eq!(session["every_card"], false);
    assert_eq!(
        ids(&session["left"]),
        [
            "load-balancer",
            "health-checks",
            "time-to-live",
            "lru",
            "cache-room"
        ]
    );
    assert_eq!(session["cards"].as_array().unwrap().len(), 5);
    assert_eq!(
        (
            &session["cards"][0]["topic"],
            &session["cards"][0]["topic_name"]
        ),
        (&json!("load-balancing"), &json!("Load balancing"))
    );
    assert_eq!(session["cards"][4]["topic_name"], "Caching");
    let id = session["id"].as_i64().unwrap();
    assert_eq!(
        server.read(&format!("/api/card-sessions/{id}")).await,
        session
    );

    let answers = format!("/api/card-sessions/{id}/answers");
    let mut last = Value::Null;
    for card in [
        "load-balancer",
        "health-checks",
        "time-to-live",
        "lru",
        "cache-room",
    ] {
        let answered = server
            .post(&answers, json!({"card": card, "right": true}))
            .await;
        assert_eq!(answered.status, StatusCode::OK, "{}", answered.text);
        last = answered.json();
        // Each card's own days: back tomorrow, as in its deck's session.
        assert_eq!(last["card"]["days"], 1);
    }
    assert_eq!(last["session"]["over"], true);
    assert_eq!(last["session"]["due"], 0);
    assert_eq!(server.read("/api/decks?due=true").await, json!([]));
    let deck = server.read("/api/decks/system-design/caching").await;
    let lru = deck["cards"]
        .as_array()
        .unwrap()
        .iter()
        .find(|card| card["id"] == "lru")
        .unwrap();
    assert_eq!(
        (&lru["state"], &lru["known"]),
        (&json!("coming"), &json!(true))
    );
    assert_eq!(start().await.code(), "nothing_due");
}

#[tokio::test]
async fn a_session_of_one_part_has_its_cards_only_and_moves_the_deck_s_counts() {
    let Some(server) = server_with_dev_packs() else {
        return;
    };
    let route = "/api/decks/system-design/caching/sessions";
    let deck = server.read("/api/decks/system-design/caching").await;
    let parts: Vec<&str> = deck["deck"]["parts"]
        .as_array()
        .unwrap()
        .iter()
        .map(|part| part["slug"].as_str().unwrap())
        .collect();
    assert_eq!(parts, ["caching", "cache-invalidation", "cache-eviction"]);

    let unknown = server
        .post(route, json!({"part": "sharding", "every_card": true}))
        .await;
    assert_eq!(unknown.status, StatusCode::NOT_FOUND);
    assert_eq!(unknown.code(), "unknown_part");
    let nothing = server
        .post(route, json!({"part": "cache-invalidation"}))
        .await;
    assert_eq!(nothing.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(nothing.code(), "nothing_due");

    let started = server
        .post(
            route,
            json!({"part": "cache-invalidation", "every_card": true}),
        )
        .await;
    assert_eq!(started.status, StatusCode::CREATED, "{}", started.text);
    let session = started.json();
    assert_eq!(ids(&session["left"]), ["time-to-live", "write-through"]);
    assert_eq!(session["deck"]["topic"], "caching");
    assert_eq!(
        session["part"],
        json!({"slug": "cache-invalidation", "title": "Keeping a cache fresh", "cards": 2,
               "known": 0, "due": 0, "new": 2, "mastered": 0})
    );
    let id = session["id"].as_i64().unwrap();
    assert_eq!(
        server.read(&format!("/api/card-sessions/{id}")).await,
        session
    );

    let answers = format!("/api/card-sessions/{id}/answers");
    let wrong = server
        .post(&answers, json!({"card": "time-to-live", "right": false}))
        .await
        .json();
    assert_eq!(wrong["session"]["due"], 1, "the part's due cards");
    assert_eq!(wrong["session"]["part"]["due"], 1);
    assert_eq!(wrong["session"]["deck"]["due"], 1);
    let deck = server.read("/api/decks/system-design/caching").await;
    assert_eq!(deck["deck"]["parts"][1]["due"], 1);
    assert_eq!(deck["deck"]["parts"][0]["due"], 0);

    // The part's due cards, again.
    let again = server
        .post(route, json!({"part": "cache-invalidation"}))
        .await
        .json();
    assert_eq!(ids(&again["left"]), ["time-to-live"]);
    assert_eq!(again["every_card"], false);
}
