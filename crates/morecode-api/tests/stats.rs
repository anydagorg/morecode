//! `GET /api/stats`: an empty history answers zeros, and a solve shows in the totals, the week
//! and its main topic, with the same solved count as `GET /api/progress`.

mod common;

use axum::http::StatusCode;
use common::{TWO_SUM, server};
use serde_json::json;

#[tokio::test]
async fn stats_answer_zeros_at_first_and_count_a_solve() {
    let Some(server) = server() else { return };

    let empty = server.get("/api/stats").await;
    assert_eq!(empty.status, StatusCode::OK, "{}", empty.text);
    let stats = empty.json();
    assert_eq!(stats["solved"], 0);
    assert_eq!(stats["total"], 18);
    let by = &stats["by_difficulty"];
    assert_eq!(
        by["easy"]["total"].as_u64().unwrap()
            + by["medium"]["total"].as_u64().unwrap()
            + by["hard"]["total"].as_u64().unwrap(),
        18
    );
    for difficulty in ["easy", "medium", "hard"] {
        assert_eq!(by[difficulty]["solved"], 0, "{difficulty}");
    }
    let weeks = stats["weeks"].as_array().unwrap();
    assert_eq!(weeks.len(), 12);
    assert!(
        weeks
            .iter()
            .all(|week| week["new"] == 0 && week["reviewed"] == 0)
    );
    assert!(!stats["topics"].as_array().unwrap().is_empty());
    assert!(
        stats["topics"]
            .as_array()
            .unwrap()
            .iter()
            .all(|topic| topic["solved"] == 0
                && topic["right_first_time"] == 0
                && topic["usual_time_seconds"].is_null()
                && topic["ranked"] == false)
    );

    let answer = server
        .post(
            "/api/submissions",
            json!({"slug": "two-sum", "code": TWO_SUM, "elapsed_seconds": 90}),
        )
        .await;
    assert_eq!(answer.status, StatusCode::ACCEPTED, "{}", answer.text);
    let id = answer.json()["id"].as_u64().unwrap();
    let events = server.events(id).await;
    assert_eq!(events.last().unwrap().data["verdict"], "accepted");

    let stats = server.read("/api/stats").await;
    assert_eq!(stats["solved"], 1);
    assert_eq!(stats["total"], 18);
    assert_eq!(stats["by_difficulty"]["easy"]["solved"], 1);
    let weeks = stats["weeks"].as_array().unwrap();
    assert_eq!(weeks.last().unwrap()["new"], 1);
    assert_eq!(weeks.last().unwrap()["reviewed"], 0);
    let arrays = stats["topics"]
        .as_array()
        .unwrap()
        .iter()
        .find(|topic| topic["name"] == "Arrays & Hashing")
        .expect("the main topic of two-sum");
    assert_eq!(arrays["solved"], 1);
    assert_eq!(arrays["right_first_time"], 1);
    assert_eq!(arrays["usual_time_seconds"], 90.0);
    assert_eq!(arrays["ranked"], false);

    let progress = server.read("/api/progress").await;
    assert_eq!(stats["solved"], progress["solved"], "the same as progress");
}
