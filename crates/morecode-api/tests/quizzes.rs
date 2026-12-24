//! Quizzes: `GET /api/quizzes`, `GET /api/quizzes/{slug}`, `POST /api/quizzes/{slug}/check` and
//! `POST /api/quizzes/{slug}/attempts`, against the sample pack's quiz.

mod common;

use axum::http::StatusCode;
use common::{server, server_with_dev_packs};
use serde_json::{Value, json};

/// The right choice of each question of `choosing-a-cache`, from 0.
const RIGHT: [u32; 10] = [0, 1, 2, 0, 1, 2, 1, 0, 2, 1];

/// The right answers, but the first `wrong`, each one choice off.
fn answers(wrong: usize) -> Value {
    let answers: Vec<u32> = RIGHT
        .iter()
        .enumerate()
        .map(|(at, &right)| if at < wrong { (right + 1) % 3 } else { right })
        .collect();
    json!({ "answers": answers })
}

#[tokio::test]
async fn a_quiz_is_listed_read_checked_and_taken_and_its_best_score_kept() {
    let Some(server) = server_with_dev_packs() else {
        return;
    };
    let listed = server.read("/api/quizzes?subject=system-design").await;
    assert_eq!(
        listed,
        json!([{
            "slug": "choosing-a-cache", "pack": "system-design", "subject": "system-design",
            "title": "Choosing a cache", "topic": "Caching", "question_count": 10, "attempts": 0,
            "best": null, "passed": false, "pass_percent": 80, "part": null,
        }])
    );
    assert_eq!(server.read("/api/quizzes?topic=caching").await, listed);
    assert_eq!(server.read("/api/quizzes").await, listed);
    assert_eq!(
        server.read("/api/quizzes?subject=algorithms").await,
        json!([])
    );

    // The questions come without their answers.
    let quiz = server.read("/api/quizzes/choosing-a-cache").await;
    assert_eq!(quiz["title"], "Choosing a cache");
    assert_eq!(quiz["question_count"], 10);
    let questions = quiz["questions"].as_array().unwrap();
    assert_eq!(questions.len(), 10);
    assert_eq!(questions[0]["number"], 1);
    assert_eq!(questions[0]["question"], "What does a cache keep?");
    assert_eq!(questions[0]["choices"].as_array().unwrap().len(), 4);
    assert!(questions[0].get("why").is_none() && questions[0].get("answer").is_none());

    // One answer is checked at once, and nothing is kept.
    let checked = server
        .post(
            "/api/quizzes/choosing-a-cache/check",
            json!({"number": 2, "choice": 0}),
        )
        .await;
    assert_eq!(checked.status, StatusCode::OK, "{}", checked.text);
    assert_eq!(
        checked.json(),
        json!({
            "number": 2, "choice": 0, "answer": 1, "right": false,
            "why": "A copy pays for itself when it is read many times before the original changes.",
            "part": "caching#when-it-helps",
        })
    );
    assert_eq!(server.read("/api/quizzes").await[0]["attempts"], 0);

    // 7 of 10 does not pass.
    let seven = server
        .post("/api/quizzes/choosing-a-cache/attempts", answers(3))
        .await;
    assert_eq!(seven.status, StatusCode::CREATED, "{}", seven.text);
    let seven = seven.json();
    assert_eq!(seven["attempt"]["score"], 7);
    assert_eq!(seven["attempt"]["questions"], 10);
    assert_eq!(seven["attempt"]["passed"], false);
    assert_eq!(seven["new_best"], false);
    assert_eq!(seven["quiz"]["passed"], false);
    assert_eq!(seven["quiz"]["best"]["score"], 7);
    let results = seven["results"].as_array().unwrap();
    assert_eq!(results.len(), 10);
    assert_eq!(results[0]["right"], false);
    assert_eq!(results[3]["right"], true);
    assert_eq!(results[9]["number"], 10);
    assert_eq!(results[9]["part"], "cache-eviction#least-recently-used");

    // 8 of 10 passes and is the best; a worse one after it changes neither.
    let eight = server
        .post("/api/quizzes/choosing-a-cache/attempts", answers(2))
        .await
        .json();
    assert_eq!(eight["attempt"]["passed"], true);
    assert_eq!(eight["new_best"], true);
    let worse = server
        .post("/api/quizzes/choosing-a-cache/attempts", answers(5))
        .await
        .json();
    assert_eq!(worse["attempt"]["score"], 5);
    assert_eq!(worse["new_best"], false);
    let listed = server.read("/api/quizzes").await;
    assert_eq!(listed[0]["attempts"], 3);
    assert_eq!(listed[0]["best"]["score"], 8);
    assert_eq!(listed[0]["best"]["taken_at"], eight["attempt"]["taken_at"]);
    assert_eq!(listed[0]["passed"], true);
    assert_eq!(
        server.read("/api/quizzes/choosing-a-cache").await["best"]["score"],
        8
    );

    // A quiz moves no topic: Caching has not started.
    let path = server.read("/api/path?subject=system-design").await;
    let caching = path["topics"]
        .as_array()
        .unwrap()
        .iter()
        .find(|topic| topic["name"] == "Caching")
        .unwrap();
    assert_eq!(caching["state"], "not_started");

    // Taken three times in a day, it counts once in the day's activity.
    let activity = server.read("/api/activity?weeks=1").await;
    let day = &activity["days"][6];
    assert_eq!(
        (&day["cards"], &day["quizzes"], &day["amount"]),
        (&json!(0), &json!(1), &json!(1))
    );
}

#[tokio::test]
async fn answers_that_do_not_fit_are_refused_and_an_unknown_quiz_is_not_found() {
    let Some(server) = server_with_dev_packs() else {
        return;
    };
    let route = "/api/quizzes/choosing-a-cache/attempts";
    for (body, message) in [
        (
            json!({"answers": [0, 1]}),
            "the quiz has 10 questions, and 2 answers were given: answer each once",
        ),
        (
            json!({"answers": [0, 1, 2, 0, 1, 2, 1, 0, 2, 9]}),
            "question 10 has 4 choices, from 0 to 3; there is no choice 9",
        ),
    ] {
        let answer = server.post(route, body).await;
        assert_eq!(
            answer.status,
            StatusCode::UNPROCESSABLE_ENTITY,
            "{}",
            answer.text
        );
        assert_eq!(answer.code(), "invalid_answers");
        assert_eq!(answer.json()["message"], message);
    }
    let answer = server
        .post(
            "/api/quizzes/choosing-a-cache/check",
            json!({"number": 0, "choice": 0}),
        )
        .await;
    assert_eq!(answer.code(), "invalid_answers");
    assert_eq!(server.read("/api/quizzes").await[0]["attempts"], 0);

    for answer in [
        server.get("/api/quizzes/nope").await,
        server
            .post("/api/quizzes/nope/attempts", json!({"answers": []}))
            .await,
        server
            .post("/api/quizzes/nope/check", json!({"number": 1, "choice": 0}))
            .await,
    ] {
        assert_eq!(answer.status, StatusCode::NOT_FOUND);
        assert_eq!(answer.code(), "unknown_quiz");
    }
}

#[tokio::test]
async fn without_a_system_design_pack_there_is_no_quiz() {
    let Some(server) = server() else {
        return;
    };
    assert_eq!(server.read("/api/quizzes").await, json!([]));
    let answer = server.get("/api/quizzes?subject=system-design").await;
    assert_eq!(answer.status, StatusCode::NOT_FOUND);
    assert_eq!(answer.code(), "unknown_subject");
}
