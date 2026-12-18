//! `GET /api/path`: the learning path over the checkout's NeetCode path and its lessons, with
//! the starter pack's problems.

mod common;

use std::fs;
use std::path::Path;

use axum::http::{Method, StatusCode};
use common::{Server, TWO_SUM, server};
use serde_json::{Value, json};

fn copy(from: &Path, to: &Path) {
    fs::create_dir_all(to).unwrap();
    for entry in fs::read_dir(from).unwrap() {
        let entry = entry.unwrap();
        let target = to.join(entry.file_name());
        if entry.file_type().unwrap().is_dir() {
            copy(&entry.path(), &target);
        } else {
            fs::copy(entry.path(), target).unwrap();
        }
    }
}

/// A server that also has the NeetCode path and its lessons, in a user pack with no problems of
/// its own: the problems on its topics are the starter pack's.
fn with_the_neetcode_path() -> Option<Server> {
    let server = server()?;
    let pack = server.data.path().join("packs/learn");
    fs::create_dir_all(pack.join("problems")).unwrap();
    fs::write(
        pack.join("pack.toml"),
        "format = 1\nname = \"learn\"\nversion = \"0.1.0\"\nlicence = \"MIT\"\n",
    )
    .unwrap();
    let shipped = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packs/neetcode-150");
    copy(&shipped.join("roadmaps"), &pack.join("roadmaps"));
    copy(&shipped.join("wiki"), &pack.join("wiki"));
    Some(server.restart())
}

fn topic<'a>(path: &'a Value, slug: &str) -> &'a Value {
    path["topics"]
        .as_array()
        .unwrap()
        .iter()
        .find(|t| t["slug"] == slug)
        .expect(slug)
}

#[tokio::test]
async fn the_path_lists_the_topics_in_their_groups_with_lessons_and_states() {
    let Some(server) = with_the_neetcode_path() else {
        return;
    };
    let path = server.read("/api/path").await;

    assert_eq!(path["total"], 20);
    assert_eq!(path["done"], 0);
    assert_eq!(path["current"], "big-o");
    let topics = path["topics"].as_array().unwrap();
    assert_eq!(topics.len(), 20);
    for (at, topic) in topics.iter().enumerate() {
        assert_eq!(topic["number"], at + 1);
        assert_eq!(topic["state"], "not_started");
    }
    let named: Vec<(&str, &str)> = topics
        .iter()
        .map(|t| (t["group"].as_str().unwrap(), t["slug"].as_str().unwrap()))
        .collect();
    assert_eq!(named[0], ("Foundations", "big-o"));
    assert_eq!(named[2], ("Foundations", "arrays-and-hashing"));
    assert_eq!(named[3], ("Core patterns", "two-pointers"));
    assert_eq!(named[19], ("Extras", "math-and-geometry"));

    // Big-O: a lesson of one page, and no problem.
    let big_o = topic(&path, "big-o");
    assert_eq!(big_o["name"], "Big-O");
    assert_eq!(big_o["builds_on"], json!([]));
    assert_eq!(big_o["problems"], json!([]));
    assert_eq!((&big_o["solved"], &big_o["total"]), (&json!(0), &json!(0)));
    assert_eq!(big_o["lesson"]["read"], false);
    let part = &big_o["lesson"]["parts"][0];
    assert_eq!(part["slug"], "big-o");
    assert_eq!(part["overview"], true);
    assert_eq!(part["read"], false);
    assert_eq!(part["read_at"], json!(null));
    assert!(big_o["lesson"]["minutes"].as_u64().unwrap() >= 1);

    // A topic with several pages: the overview first, then the pages in their order.
    let sliding = topic(&path, "sliding-window");
    let parts: Vec<&str> = sliding["lesson"]["parts"]
        .as_array()
        .unwrap()
        .iter()
        .map(|p| p["slug"].as_str().unwrap())
        .collect();
    assert!(parts.len() > 1, "{parts:?}");
    assert_eq!(sliding["lesson"]["parts"][0]["overview"], true);
    assert_eq!(
        sliding["builds_on"],
        json!([{"number": 4, "slug": "two-pointers", "name": "Two Pointers"}])
    );
    // Its problems are the starter pack's problems of the topic, in pack order.
    assert_eq!(sliding["problems"][0]["slug"], "longest-substring");
    assert_eq!(sliding["problems"][0]["status"], "todo");
    assert_eq!(sliding["problems"][0]["solved"], false);
}

#[tokio::test]
async fn reading_and_solving_move_a_topic_to_done_and_the_current_topic_on() {
    let Some(server) = with_the_neetcode_path() else {
        return;
    };
    // Reading Big-O's one page is all of Big-O.
    let answer = server
        .request(Method::PUT, "/api/wiki/big-o/read", None)
        .await;
    assert_eq!(answer.status, StatusCode::OK, "{}", answer.text);
    let path = server.read("/api/path").await;
    let big_o = topic(&path, "big-o");
    assert_eq!(big_o["state"], "done");
    assert_eq!(big_o["lesson"]["read"], true);
    assert_eq!(big_o["lesson"]["parts"][0]["read"], true);
    assert!(big_o["lesson"]["parts"][0]["read_at"].is_i64());
    assert_eq!(path["done"], 1);
    assert_eq!(path["current"], "python-for-interviews");

    // Solving a problem of Arrays & Hashing starts that topic; the first not started is before it,
    // so the current topic is the one in progress.
    let finished = server.finish("/api/submissions", "two-sum", TWO_SUM).await;
    assert_eq!(finished["verdict"], "accepted", "{finished}");
    let path = server.read("/api/path").await;
    let arrays = topic(&path, "arrays-and-hashing");
    assert_eq!(arrays["state"], "in_progress");
    assert_eq!(arrays["solved"], 1);
    let two_sum = arrays["problems"]
        .as_array()
        .unwrap()
        .iter()
        .find(|p| p["slug"] == "two-sum")
        .unwrap();
    assert_eq!(two_sum["status"], "solved");
    assert_eq!(two_sum["solved"], true);
    assert_eq!(path["current"], "arrays-and-hashing");

    // Taking the mark back.
    server
        .request(Method::DELETE, "/api/wiki/big-o/read", None)
        .await;
    let path = server.read("/api/path").await;
    assert_eq!(topic(&path, "big-o")["state"], "not_started");
    assert_eq!(path["done"], 0);
}

#[tokio::test]
async fn the_current_topic_is_the_one_in_progress_worked_on_last() {
    let Some(server) = with_the_neetcode_path() else {
        return;
    };
    // Times are milliseconds: a pause between steps keeps them apart.
    let pause = || tokio::time::sleep(std::time::Duration::from_millis(5));
    let path = server.read("/api/path").await;
    let parts: Vec<String> = topic(&path, "two-pointers")["lesson"]["parts"]
        .as_array()
        .unwrap()
        .iter()
        .map(|p| p["slug"].as_str().unwrap().to_owned())
        .collect();
    assert!(parts.len() > 1, "{parts:?}");

    // Two Pointers in progress by a lesson part read.
    let read = |slug: &str| format!("/api/wiki/{slug}/read");
    let answer = server.request(Method::PUT, &read(&parts[0]), None).await;
    assert_eq!(answer.status, StatusCode::OK, "{}", answer.text);
    assert_eq!(server.read("/api/path").await["current"], "two-pointers");

    // A Submit to a Trees problem, wrong as it is: Trees is current, though it comes later.
    pause().await;
    let finished = server
        .finish("/api/submissions", "maximum-depth-of-binary-tree", TWO_SUM)
        .await;
    assert_ne!(finished["verdict"], "accepted", "{finished}");
    let path = server.read("/api/path").await;
    assert_eq!(topic(&path, "trees")["state"], "in_progress");
    assert_eq!(topic(&path, "two-pointers")["state"], "in_progress");
    assert_eq!(path["current"], "trees");

    // A part of Two Pointers read afterwards makes it current again.
    pause().await;
    let answer = server.request(Method::PUT, &read(&parts[1]), None).await;
    assert_eq!(answer.status, StatusCode::OK, "{}", answer.text);
    assert_eq!(server.read("/api/path").await["current"], "two-pointers");

    // And a draft saved on the Trees problem, Trees again.
    pause().await;
    let saved = server
        .request(
            Method::PUT,
            "/api/drafts/maximum-depth-of-binary-tree",
            Some(json!({"code": "class Solution: pass"})),
        )
        .await;
    assert!(saved.status.is_success(), "{}", saved.text);
    assert_eq!(server.read("/api/path").await["current"], "trees");
}

#[tokio::test]
async fn without_a_path_file_the_path_is_empty() {
    let Some(server) = server() else {
        return;
    };
    let path = server.read("/api/path").await;
    assert_eq!(
        path,
        json!({"subject": "algorithms", "topics": [], "current": null, "done": 0, "total": 0})
    );
}

#[tokio::test]
async fn problems_can_be_listed_in_path_order() {
    let Some(server) = with_the_neetcode_path() else {
        return;
    };
    let path = server.read("/api/path").await;
    let on_the_path: Vec<&str> = path["topics"]
        .as_array()
        .unwrap()
        .iter()
        .flat_map(|t| t["problems"].as_array().unwrap())
        .map(|p| p["slug"].as_str().unwrap())
        .collect();
    let listed = server.read("/api/problems?sort=path").await;
    let listed: Vec<&str> = listed
        .as_array()
        .unwrap()
        .iter()
        .map(|p| p["slug"].as_str().unwrap())
        .collect();
    assert_eq!(listed, on_the_path);
}

#[tokio::test]
async fn while_topics_are_hidden_a_problem_not_solved_says_so_on_the_path() {
    let Some(server) = with_the_neetcode_path() else {
        return;
    };
    let hidden = |path: &Value, slug: &str| -> Value {
        let problems = path["topics"].as_array().unwrap().iter();
        let mut problems = problems.flat_map(|t| t["problems"].as_array().unwrap());
        problems.find(|p| p["slug"] == slug).expect(slug)["topics_hidden"].clone()
    };
    let path = server.read("/api/path").await;
    assert_eq!(hidden(&path, "two-sum"), false);

    let answer = server
        .request(Method::PATCH, "/api/settings", Some(json!({"blind": true})))
        .await;
    assert_eq!(answer.status, StatusCode::OK, "{}", answer.text);
    let path = server.read("/api/path").await;
    // The same rule as `GET /api/problems`: hidden until it is solved.
    let listed = server.read("/api/problems").await;
    for problem in listed.as_array().unwrap() {
        let slug = problem["slug"].as_str().unwrap();
        let on_a_topic = path["topics"].as_array().unwrap().iter().any(|t| {
            t["problems"]
                .as_array()
                .unwrap()
                .iter()
                .any(|p| p["slug"] == slug)
        });
        if on_a_topic {
            assert_eq!(hidden(&path, slug), problem["topics_hidden"], "{slug}");
        }
    }
    assert_eq!(hidden(&path, "two-sum"), true);

    let finished = server.finish("/api/submissions", "two-sum", TWO_SUM).await;
    assert_eq!(finished["verdict"], "accepted", "{finished}");
    let path = server.read("/api/path").await;
    assert_eq!(hidden(&path, "two-sum"), false);
}
