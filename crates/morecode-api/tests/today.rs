//! `GET /api/today`: the steps of the one area, over the starter pack's problems and the NeetCode
//! roadmap, with a clock that the tests move.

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

/// A user pack with the NeetCode roadmap and one wiki page for its first topic.
fn learn(data: &Path) {
    let pack = DataDir::new(data).packs_dir().join("learn");
    fs::create_dir_all(pack.join("problems")).unwrap();
    fs::create_dir_all(pack.join("roadmaps")).unwrap();
    fs::create_dir_all(pack.join("wiki")).unwrap();
    fs::write(
        pack.join("pack.toml"),
        "format = 1\nname = \"learn\"\nversion = \"0.1.0\"\nlicence = \"MIT\"\n",
    )
    .unwrap();
    let shipped = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packs/neetcode-150/roadmaps/neetcode.toml");
    fs::copy(shipped, pack.join("roadmaps/neetcode.toml")).unwrap();
    fs::write(
        pack.join("wiki/hashing.md"),
        "+++\ntitle = \"Hashing\"\ntopics = [\"Arrays & Hashing\"]\noverview = \"A key goes to \
         its cell\"\n+++\n\nText.\n",
    )
    .unwrap();
}

fn world() -> Option<(Server, Arc<ManualClock>)> {
    let clock = Arc::new(ManualClock::new(START));
    let server = server_by_with(clock.clone(), learn)?;
    Some((server, clock))
}

fn kinds(area: &Value) -> Vec<&str> {
    area["steps"]
        .as_array()
        .unwrap()
        .iter()
        .map(|step| step["kind"].as_str().unwrap())
        .collect()
}

#[tokio::test]
async fn a_new_data_directory_has_the_first_topic_and_nothing_else() {
    let Some((server, _)) = world() else { return };
    let today = server.read("/api/today").await;
    let areas = today["areas"].as_array().unwrap();
    assert_eq!(areas.len(), 1);
    let area = &areas[0];
    assert_eq!(area["id"], "algorithms");
    assert_eq!(area["name"], "Algorithms");
    assert_eq!(
        (&area["solved"], &area["total"], &area["solved_this_week"]),
        (&json!(0), &json!(18), &json!(0))
    );
    assert_eq!(kinds(area), ["next_topic"]);
    let next = &area["steps"][0];
    assert_eq!(next["roadmap"], "neetcode");
    assert_eq!(next["topic"], "Arrays & Hashing");
    assert_eq!((&next["solved"], &next["total"]), (&json!(0), &json!(3)));
    assert_eq!(next["lesson"]["slug"], "hashing");
    assert_eq!(next["lesson"]["overview"], "A key goes to its cell");
}

#[tokio::test]
async fn a_draft_is_the_step_to_continue_until_the_problem_is_solved() {
    let Some((server, clock)) = world() else {
        return;
    };
    clock.advance(1000);
    let saved = server
        .request(
            Method::PUT,
            "/api/drafts/two-sum",
            Some(json!({"code": "half an idea"})),
        )
        .await;
    assert_eq!(saved.status, 200, "{}", saved.text);

    let today = server.read("/api/today").await;
    let area = &today["areas"][0];
    assert_eq!(kinds(area), ["continue", "next_topic"]);
    let step = &area["steps"][0];
    let listed = server.read("/api/problems/two-sum").await;
    assert_eq!(step["problem"]["slug"], "two-sum");
    assert_eq!(step["problem"]["difficulty"], listed["difficulty"]);
    assert_eq!(step["draft_saved_at"], START + 1000);
    assert_eq!(step["last_worked_at"], START + 1000);
    // No solve has been timed, so the field is left out rather than made up.
    assert!(step.get("usual_seconds").is_none(), "{step}");

    clock.advance(1000);
    let finished = server.finish("/api/submissions", "two-sum", TWO_SUM).await;
    assert_eq!(finished["verdict"], "accepted", "{finished}");
    let area = &server.read("/api/today").await["areas"][0];
    assert_eq!(kinds(area), ["next_topic"]);
    assert_eq!(
        (&area["solved"], &area["solved_this_week"]),
        (&json!(1), &json!(1))
    );
    assert_eq!(area["steps"][0]["solved"], 1);
}

#[tokio::test]
async fn the_review_step_lists_what_the_review_queue_says_is_due() {
    let Some((server, clock)) = world() else {
        return;
    };
    clock.advance(1000);
    let finished = server.finish("/api/submissions", "two-sum", TWO_SUM).await;
    assert_eq!(finished["verdict"], "accepted", "{finished}");
    assert_eq!(
        kinds(&server.read("/api/today").await["areas"][0]),
        ["next_topic"]
    );

    // A first solve comes back the next day.
    clock.advance(DAY);
    let reviews = server.read("/api/reviews").await;
    assert_eq!(reviews["today"].as_array().unwrap().len(), 1);
    let area = &server.read("/api/today").await["areas"][0];
    assert_eq!(kinds(area), ["review", "next_topic"]);
    assert_eq!(area["steps"][0]["problems"], reviews["today"]);
    // Each says its step and what a pass gives, as the review routes do.
    let first = &area["steps"][0]["problems"][0];
    assert_eq!(first["step"], 0);
    assert_eq!(first["if_passed"], json!({"kind": "next_step", "days": 3}));
    // The solve carried no time, so there is no estimate.
    assert!(area["steps"][0].get("estimate_seconds").is_none());
}
