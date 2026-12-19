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
