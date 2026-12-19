//! The review queue's routes, with a clock that the tests move.

mod common;

use std::sync::Arc;

use axum::http::{Method, StatusCode};
use common::{FIRST_TWO, Server, TWO_SUM, server_by};
use morecode_core::store::ManualClock;
use serde_json::{Value, json};

const DAY: i64 = 86_400_000;
/// Thursday 10 December 2026, at noon UTC.
const START: i64 = 1_796_860_800_000 + DAY / 2;

struct World {
    server: Server,
    clock: Arc<ManualClock>,
}

impl World {
    fn new() -> Option<Self> {
        let clock = Arc::new(ManualClock::new(START));
        let server = server_by(clock.clone())?;
        Some(Self { server, clock })
    }

    /// Submits `code` for Two Sum with the real judge, a second later.
    async fn submit(&self, code: &str) -> i64 {
        self.clock.advance(1000);
        let finished = self
            .server
            .finish("/api/submissions", "two-sum", code)
            .await;
        finished["submission"].as_i64().unwrap()
    }

    async fn review(&self) -> Value {
        self.server.read("/api/reviews/two-sum").await
    }

    async fn start(&self) -> Value {
        self.clock.advance(1000);
        let answer = self
            .server
            .request(Method::POST, "/api/reviews/two-sum/start", None)
            .await;
        assert_eq!(answer.status, StatusCode::OK, "{}", answer.text);
        answer.json()
    }

    async fn set(&self, date: &str) -> Value {
        self.clock.advance(1000);
        let body = json!({"date": date});
        let answer = self
            .server
            .request(Method::PUT, "/api/reviews/two-sum", Some(body))
            .await;
        assert_eq!(answer.status, StatusCode::OK, "{}", answer.text);
        answer.json()
    }

    async fn opened(&self, body: Value) -> StatusCode {
        self.clock.advance(1000);
        self.server
            .post("/api/reviews/two-sum/opened", body)
            .await
            .status
    }

    async fn draft(&self, body: Value) {
        let answer = self
            .server
            .request(Method::PUT, "/api/drafts/two-sum", Some(body))
            .await;
        assert_eq!(answer.status, StatusCode::OK, "{}", answer.text);
    }
}

#[tokio::test]
async fn a_solved_problem_comes_back_is_started_once_and_its_code_is_kept() {
    let Some(world) = World::new() else { return };
    let server = &world.server;
    let before = world.review().await;
    assert_eq!(before["state"], "unsolved");
    for field in [
        "day",
        "days",
        "step",
        "if_passed",
        "mastered_on",
        "started_at",
        "solved_at",
    ] {
        assert!(before[field].is_null(), "{field}: {before}");
    }
    assert_eq!(
        server.read("/api/reviews").await,
        json!({"queue": [], "due": 0, "today": [], "coming": [], "mastered": []})
    );

    world.submit(TWO_SUM).await;
    let solved = world.review().await;
    assert_eq!(solved["state"], "coming");
    assert_eq!(solved["day"], "2026-12-11");
    assert_eq!((&solved["days"], &solved["step"]), (&json!(1), &json!(0)));
    assert_eq!(solved["if_passed"], json!({"kind": "next_step", "days": 3}));
    assert!(solved["mastered_on"].is_null());
    assert_eq!(solved["by_hand"], false);
    assert_eq!(solved["struggles"], json!([]));
    assert_eq!(solved["solved_at"], START + 1000);
    assert!(solved["solve_time_seconds"].is_null());
    // The problem as the list gives it.
    let listed = server.read("/api/problems").await;
    let two_sum = listed
        .as_array()
        .unwrap()
        .iter()
        .find(|it| it["slug"] == "two-sum")
        .unwrap();
    assert_eq!(&solved["problem"], two_sum);
    let all = server.read("/api/reviews").await;
    assert_eq!(
        all,
        json!({"queue": [], "due": 0, "today": [], "coming": [solved], "mastered": []})
    );

    world.draft(json!({"code": "half an idea"})).await;
    let early = world.start().await;
    assert_eq!(
        (&early["started"], &early["not_run"]),
        (&json!(false), &Value::Null)
    );
    assert_eq!(early["draft"]["code"], "half an idea");

    world.clock.advance_days(2);
    let late = server.read("/api/reviews").await;
    assert_eq!(late["today"][0]["state"], "due");
    assert_eq!(late["today"][0]["days"], -1);
    // With no deck the queue is `today`, each row a problem, and the badge counts them.
    assert_eq!(late["due"], 1);
    assert_eq!(late["queue"][0]["kind"], "problem");
    assert_eq!(late["queue"][0]["problem"], late["today"][0]["problem"]);
    let started = world.start().await;
    assert_eq!(started["started"], true);
    assert!(started["draft"]["saved_at"].is_null());
    assert!(started["review"]["started_at"].is_i64());
    let starter = server.read("/api/problems/two-sum").await["starter"].clone();
    assert_eq!(started["draft"]["code"], starter);

    let id = started["not_run"].as_i64().unwrap();
    let kept = server.read("/api/not-run?slug=two-sum").await;
    assert_eq!(kept[0]["id"], id);
    assert!(kept[0]["code"].is_null(), "the list has no code");
    let kept = server.read(&format!("/api/not-run/{id}")).await;
    assert_eq!(kept["code"], "half an idea");
    assert_eq!(kept["slug"], "two-sum");
    assert!(kept["created_at"].is_i64());

    world.draft(json!({"code": "new"})).await;
    let again = world.start().await;
    assert_eq!(
        (&again["started"], &again["draft"]["code"]),
        (&json!(false), &json!("new"))
    );
    world.submit(TWO_SUM).await;
    let after = world.review().await;
    assert_eq!((&after["days"], &after["step"]), (&json!(3), &json!(1)));
    assert_eq!(after["if_passed"], json!({"kind": "next_step", "days": 7}));
}

#[tokio::test]
async fn what_was_opened_is_noted_and_a_struggle_says_why() {
    let Some(world) = World::new() else { return };
    assert_eq!(
        world.opened(json!({"what": "hint"})).await,
        StatusCode::NO_CONTENT
    );
    let wrong = world.submit(FIRST_TWO).await;
    world.submit(FIRST_TWO).await;
    world.submit(TWO_SUM).await;
    let solved = world.review().await;
    assert_eq!(solved["struggles"], json!(["hint", "failed_submits"]));
    assert_eq!((&solved["days"], &solved["step"]), (&json!(1), &json!(0)));

    world.clock.advance_days(1);
    world.start().await;
    assert_eq!(
        world
            .opened(json!({"what": "submission", "submission": wrong}))
            .await,
        StatusCode::NO_CONTENT
    );
    world.submit(TWO_SUM).await;
    // After Accepted it changes nothing.
    world.opened(json!({"what": "solution"})).await;
    assert_eq!(world.review().await["struggles"], json!(["older_code"]));

    for (body, status) in [
        (json!({"what": "submission"}), 422),
        (json!({"what": "hint", "submission": wrong}), 422),
        (json!({"what": "run"}), 422),
        (json!({"what": "submission", "submission": 999}), 404),
        (json!({"what": "submission", "not_run": 999}), 404),
    ] {
        assert_eq!(world.opened(body.clone()).await, status, "{body}");
    }
}

#[tokio::test]
async fn clean_reviews_go_day_1_3_7_30_and_then_the_problem_is_mastered_and_listed_so() {
    let Some(world) = World::new() else { return };
    let server = &world.server;
    let mut seen = Vec::new();
    for _ in 0..4 {
        world.submit(TWO_SUM).await;
        let review = world.review().await;
        seen.push((
            review["step"].as_i64().unwrap(),
            review["days"].as_i64().unwrap(),
            review["if_passed"].clone(),
        ));
        world.clock.advance_days(review["days"].as_i64().unwrap());
    }
    assert_eq!(
        seen,
        [
            (0, 1, json!({"kind": "next_step", "days": 3})),
            (1, 3, json!({"kind": "next_step", "days": 7})),
            (2, 7, json!({"kind": "next_step", "days": 30})),
            (3, 30, json!({"kind": "mastered"})),
        ]
    );
    world.submit(TWO_SUM).await;
    let mastered = world.review().await;
    assert_eq!(mastered["state"], "finished");
    assert_eq!(mastered["mastered_on"], "2027-01-20");
    for field in ["step", "if_passed", "day", "days"] {
        assert!(mastered[field].is_null(), "{field}: {mastered}");
    }
    // The list gives it among the mastered, and in neither of the other lists.
    world.clock.advance_days(100);
    let all = server.read("/api/reviews").await;
    assert_eq!(all["mastered"].as_array().unwrap().len(), 1);
    assert_eq!(all["mastered"][0]["mastered_on"], "2027-01-20");
    assert_eq!((&all["today"], &all["coming"]), (&json!([]), &json!([])));
}

#[tokio::test]
async fn a_date_is_set_by_hand_and_taken_back() {
    let Some(world) = World::new() else { return };
    let put = async |slug: &str, date: &str| {
        let body = json!({"date": date});
        let path = format!("/api/reviews/{slug}");
        world.server.request(Method::PUT, &path, Some(body)).await
    };
    let early = put("two-sum", "3d").await;
    assert_eq!(
        (early.status.as_u16(), early.code().as_str()),
        (422, "not_solved")
    );
    world.submit(TWO_SUM).await;
    let set = world.set("3d").await;
    assert_eq!(
        (&set["days"], &set["step"], &set["by_hand"]),
        (&json!(3), &json!(0), &json!(true))
    );
    assert_eq!(world.set("2027-01-04").await["day"], "2027-01-04");
    let never = world.set("never").await;
    assert_eq!(
        (&never["state"], &never["day"]),
        (&json!("never"), &Value::Null)
    );
    assert_eq!(world.set("auto").await["days"], 1);
    let wrong = put("two-sum", "2026-01-01").await;
    assert_eq!(
        (wrong.status.as_u16(), wrong.code().as_str()),
        (422, "invalid_review_date")
    );
}

#[tokio::test]
async fn a_draft_is_replaced_and_kept_when_asked() {
    let Some(world) = World::new() else { return };
    world.draft(json!({"code": "typed"})).await;
    world.draft(json!({"code": "typed on"})).await;
    let kept = world.server.read("/api/not-run").await;
    assert_eq!(kept, json!([]), "only when asked");
    world
        .draft(json!({"code": "old code", "keep_current": true}))
        .await;
    let kept = world.server.read("/api/not-run?limit=5").await;
    assert_eq!(kept.as_array().unwrap().len(), 1);
    let one = format!("/api/not-run/{}", kept[0]["id"]);
    assert_eq!(world.server.read(&one).await["code"], "typed on");
    let history = world.server.read("/api/submissions?slug=two-sum").await;
    assert_eq!(history, json!([]), "it is no submission");
}

#[tokio::test]
async fn what_does_not_exist_is_404() {
    let Some(world) = World::new() else { return };
    let server = &world.server;
    for (method, path, body, code) in [
        (Method::GET, "/api/reviews/nowhere", None, "unknown_problem"),
        (
            Method::PUT,
            "/api/reviews/nowhere",
            Some(json!({"date": "3d"})),
            "unknown_problem",
        ),
        (
            Method::POST,
            "/api/reviews/nowhere/start",
            None,
            "unknown_problem",
        ),
        (
            Method::POST,
            "/api/reviews/nowhere/opened",
            Some(json!({"what": "hint"})),
            "unknown_problem",
        ),
        (
            Method::GET,
            "/api/not-run?slug=nowhere",
            None,
            "unknown_problem",
        ),
        (Method::GET, "/api/not-run/7", None, "unknown_not_run"),
        (Method::GET, "/api/not-run/x", None, "unknown_not_run"),
    ] {
        let answer = server.request(method, path, body).await;
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{path}");
        assert_eq!(answer.code(), code, "{path}");
    }
}
