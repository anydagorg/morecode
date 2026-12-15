//! The roadmap routes, over the checkout's NeetCode roadmap and the starter pack's problems.

mod common;

use std::fs;
use std::path::Path;

use axum::http::StatusCode;
use common::{Server, TWO_SUM, server};
use serde_json::{Value, json};

/// A server that also has the NeetCode roadmap, in a user pack with no problems of its own.
fn with_the_neetcode_roadmap() -> Option<Server> {
    let server = server()?;
    let pack = server.data.path().join("packs/learn");
    fs::create_dir_all(pack.join("problems")).unwrap();
    fs::create_dir_all(pack.join("roadmaps")).unwrap();
    fs::write(
        pack.join("pack.toml"),
        "format = 1\nname = \"learn\"\nversion = \"0.1.0\"\nlicence = \"MIT\"\nsubject = \"algorithms\"\n",
    )
    .unwrap();
    let shipped = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packs/neetcode-150/roadmaps/neetcode.toml");
    fs::copy(shipped, pack.join("roadmaps/neetcode.toml")).unwrap();
    Some(server.restart())
}

fn topic<'a>(roadmap: &'a Value, name: &str) -> &'a Value {
    roadmap["topics"]
        .as_array()
        .unwrap()
        .iter()
        .find(|t| t["name"] == name)
        .expect(name)
}

#[tokio::test]
async fn roadmaps_are_listed_and_read_and_an_unknown_one_is_404() {
    let Some(server) = with_the_neetcode_roadmap() else {
        return;
    };
    let listed = server.read("/api/roadmaps").await;
    assert_eq!(listed.as_array().unwrap().len(), 1);
    assert_eq!(listed[0]["id"], "neetcode");
    assert_eq!(listed[0]["pack"], "learn");
    assert_eq!(listed[0]["title"], "NeetCode Roadmap");
    assert_eq!(listed[0]["topics"], 18);

    let roadmap = server.read("/api/roadmaps/neetcode").await;
    assert_eq!(roadmap["topics"].as_array().unwrap().len(), 18);
    assert_eq!(roadmap["edges"].as_array().unwrap().len(), 21);
    assert_eq!(
        roadmap["edges"][0],
        json!({"from": "Arrays & Hashing", "to": "Two Pointers"})
    );

    let answer = server.get("/api/roadmaps/nowhere").await;
    assert_eq!(answer.status, StatusCode::NOT_FOUND);
    assert_eq!(answer.code(), "unknown_roadmap");
}

#[tokio::test]
async fn a_problem_of_two_topics_is_found_under_both_and_counted_once() {
    let Some(server) = with_the_neetcode_roadmap() else {
        return;
    };
    let new = json!({"slug": "two-ways", "topics": ["Trees", "Arrays & Hashing"]});
    let answer = server.post("/api/problems", new).await;
    assert_eq!(answer.status, StatusCode::CREATED, "{}", answer.text);

    // The file's order, in the list and on the page.
    let order = json!(["Trees", "Arrays & Hashing"]);
    for topic in ["Trees", "Arrays%20%26%20Hashing"] {
        let path = format!("/api/problems?text=two-ways&topic={topic}");
        let found = server.read(&path).await;
        assert_eq!(found.as_array().unwrap().len(), 1, "{topic}");
        assert_eq!(found[0]["topics"], order);
    }
    assert_eq!(server.read("/api/problems/two-ways").await["topics"], order);

    let roadmap = server.read("/api/roadmaps/neetcode").await;
    let under: Vec<&Value> = roadmap["topics"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|t| {
            let problems = t["problems"].as_array().unwrap();
            problems.iter().any(|p| p["slug"] == "two-ways")
        })
        .map(|t| &t["name"])
        .collect();
    assert_eq!(under, ["Trees"]);
    assert_eq!(topic(&roadmap, "Arrays & Hashing")["total"], 3);
}

#[tokio::test]
async fn an_accepted_submission_counts_for_its_topic() {
    let Some(server) = with_the_neetcode_roadmap() else {
        return;
    };
    let before = server.read("/api/roadmaps/neetcode").await;
    let arrays = topic(&before, "Arrays & Hashing");
    assert_eq!(
        (&arrays["layer"], &arrays["position"]),
        (&json!(0), &json!(0))
    );
    assert_eq!(arrays["total"], 3);
    assert_eq!(arrays["solved"], 0);

    let finished = server.finish("/api/submissions", "two-sum", TWO_SUM).await;
    assert_eq!(finished["verdict"], "accepted", "{finished}");

    let after = server.read("/api/roadmaps/neetcode").await;
    let arrays = topic(&after, "Arrays & Hashing");
    assert_eq!(arrays["solved"], 1);
    assert_eq!(arrays["attempted"], 0);
    assert_eq!(arrays["done"], false);
    assert_eq!(
        arrays["by_difficulty"]["easy"],
        json!({"total": 1, "solved": 1})
    );
    let two_sum = arrays["problems"]
        .as_array()
        .unwrap()
        .iter()
        .find(|p| p["slug"] == "two-sum")
        .unwrap();
    assert_eq!(
        *two_sum,
        json!({"slug": "two-sum", "title": "Two Sum", "difficulty": "easy", "status": "solved"})
    );
}
