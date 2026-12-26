//! `GET /api/activity`: what was done on each day and the streak, over the starter pack and a
//! wiki page, with a clock that the tests move.

mod common;

use std::fs;
use std::path::Path;
use std::sync::Arc;

use axum::http::Method;
use common::{Server, TWO_SUM, server_by_with};
use morecode_core::store::{DataDir, ManualClock};
use serde_json::{Value, json};

const DAY: i64 = 86_400_000;
/// Thursday 10 December 2026, at noon UTC.
const START: i64 = 1_796_860_800_000 + DAY / 2;

/// A user pack with one wiki page.
fn learn(data: &Path) {
    let pack = DataDir::new(data).packs_dir().join("learn");
    fs::create_dir_all(pack.join("problems")).unwrap();
    fs::create_dir_all(pack.join("wiki")).unwrap();
    fs::write(
        pack.join("pack.toml"),
        "format = 1\nname = \"learn\"\nversion = \"0.1.0\"\nlicence = \"MIT\"\n",
    )
    .unwrap();
    for (slug, title) in [
        ("hashing", "Hashing"),
        ("sorting", "Sorting"),
        ("heaps", "Heaps"),
    ] {
        fs::write(
            pack.join(format!("wiki/{slug}.md")),
            format!("+++\ntitle = \"{title}\"\ntopics = [\"Arrays & Hashing\"]\n+++\n\nText.\n"),
        )
        .unwrap();
    }
}

fn world() -> Option<(Server, Arc<ManualClock>)> {
    let clock = Arc::new(ManualClock::new(START));
    let server = server_by_with(clock.clone(), learn)?;
    Some((server, clock))
}

/// A day of the answer, as `[solved, reviewed, read]`.
fn counts(day: &Value) -> [u64; 3] {
    ["solved", "reviewed", "read"].map(|key| day[key].as_u64().unwrap())
}

/// How much a day of the answer has, as `[cards, quizzes, amount]`.
fn studied(day: &Value) -> [u64; 3] {
    ["cards", "quizzes", "amount"].map(|key| day[key].as_u64().unwrap())
}

#[tokio::test]
async fn a_new_data_directory_has_sixteen_empty_weeks_and_no_streak() {
    let Some((server, _)) = world() else { return };
    let found = server.read("/api/activity").await;
    let days = found["days"].as_array().unwrap();
    assert_eq!(days.len(), 7 * 16);
    assert!(days.iter().all(|day| counts(day) == [0, 0, 0]));
    assert_eq!(days.last().unwrap()["date"], "2026-12-10");
    assert_eq!(days[0]["date"], "2026-08-21");
    assert_eq!(
        found["streak"],
        json!({"current": 0, "longest": 0, "today_done": false})
    );
}

#[tokio::test]
async fn a_solve_a_review_and_a_lesson_read_are_counted_on_their_day() {
    let Some((server, clock)) = world() else {
        return;
    };
    clock.advance(1000);
    let finished = server.finish("/api/submissions", "two-sum", TWO_SUM).await;
    assert_eq!(finished["verdict"], "accepted", "{finished}");
    let found = server.read("/api/activity?weeks=2").await;
    assert_eq!(found["days"].as_array().unwrap().len(), 14);
    assert_eq!(counts(&found["days"][13]), [1, 0, 0]);

    // A clean first solve comes back after 7 days.
    clock.advance(7 * DAY);
    let finished = server.finish("/api/submissions", "two-sum", TWO_SUM).await;
    assert_eq!(finished["verdict"], "accepted", "{finished}");
    let marked = server
        .request(Method::PUT, "/api/wiki/hashing/read", None)
        .await;
    assert_eq!(marked.status, 200, "{}", marked.text);
    let found = server.read("/api/activity?weeks=2").await;
    let days = found["days"].as_array().unwrap();
    assert_eq!(counts(&days[13]), [0, 1, 1]);
    assert_eq!(studied(&days[13]), [0, 0, 2]);
    assert_eq!(counts(&days[6]), [1, 0, 0]);
    assert_eq!(days[6]["date"], "2026-12-10");
    assert_eq!(days[13]["date"], "2026-12-17");
    // A second accepted Submit of a problem that is not due counts nothing.
    clock.advance(DAY);
    let finished = server.finish("/api/submissions", "two-sum", TWO_SUM).await;
    assert_eq!(finished["verdict"], "accepted", "{finished}");
    let found = server.read("/api/activity?weeks=2").await;
    assert_eq!(counts(&found["days"][13]), [0, 0, 0]);
    // Seven days of it were not all done, and the run that reached yesterday is still alive.
    assert_eq!(
        found["streak"],
        json!({"current": 1, "longest": 1, "today_done": false})
    );
}

#[tokio::test]
async fn the_streak_runs_until_a_day_with_nothing() {
    let Some((server, clock)) = world() else {
        return;
    };
    for (day, slug) in ["hashing", "sorting", "heaps"].into_iter().enumerate() {
        let marked = server
            .request(Method::PUT, &format!("/api/wiki/{slug}/read"), None)
            .await;
        assert_eq!(marked.status, 200, "{}", marked.text);
        if day < 2 {
            clock.advance(DAY);
        }
    }
    let streak = &server.read("/api/activity?weeks=1").await["streak"];
    assert_eq!(
        streak,
        &json!({"current": 3, "longest": 3, "today_done": true})
    );
    clock.advance(DAY);
    let streak = &server.read("/api/activity?weeks=1").await["streak"];
    assert_eq!(
        streak,
        &json!({"current": 3, "longest": 3, "today_done": false})
    );
    clock.advance(DAY);
    let streak = &server.read("/api/activity?weeks=1").await["streak"];
    assert_eq!(
        streak,
        &json!({"current": 0, "longest": 3, "today_done": false})
    );
}
#[tokio::test]
async fn weeks_are_one_to_fifty_three() {
    let Some((server, _)) = world() else { return };
    for (weeks, count) in [(1, 7), (53, 7 * 53)] {
        let found = server.read(&format!("/api/activity?weeks={weeks}")).await;
        assert_eq!(found["days"].as_array().unwrap().len(), count);
    }
    for weeks in ["0", "54", "-1", "many"] {
        let refused = server.get(&format!("/api/activity?weeks={weeks}")).await;
        assert!(
            refused.status == 422 || refused.status == 400,
            "{weeks}: {} {}",
            refused.status,
            refused.text
        );
        assert!(refused.json()["code"].is_string(), "{}", refused.text);
    }
    let refused = server.get("/api/activity?weeks=0").await;
    assert_eq!(refused.status, 422);
    assert_eq!(refused.json()["code"], "invalid_weeks");
}
