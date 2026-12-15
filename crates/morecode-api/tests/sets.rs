//! The problem sets through the routes.

mod common;

use std::fs;

use axum::http::{Method, StatusCode};
use common::{Server, TWO_SUM, server};
use serde_json::{Value, json};

/// A pack set `fixture` that names problems of two packs (`starter` and the user's `local`) and
/// one that no pack has. Creating the problem makes the server read the packs again.
async fn with_a_pack_set(server: &Server) {
    let sets = server.data.path().join("packs/local/sets");
    fs::create_dir_all(&sets).unwrap();
    fs::write(
        sets.join("fixture.toml"),
        "title = \"Fixture\"\ndescription = \"Two packs.\"\n\
         [[sections]]\ntitle = \"First\"\nproblems = [\"mine\", \"two-sum\"]\n\
         [[sections]]\ntitle = \"Second\"\nproblems = [\"nope\", \"3sum\"]\n",
    )
    .unwrap();
    let made = server.post("/api/problems", json!({"slug": "mine"})).await;
    assert_eq!(made.status, StatusCode::CREATED, "{}", made.text);
}

/// The set `id` of a list of sets.
fn of<'a>(sets: &'a Value, id: &str) -> Option<&'a Value> {
    sets.as_array().unwrap().iter().find(|set| set["id"] == id)
}

/// The slugs of a set's sections, in order.
fn slugs(set: &Value) -> Vec<&str> {
    set["sections"]
        .as_array()
        .unwrap()
        .iter()
        .flat_map(|section| section["problems"].as_array().unwrap())
        .map(|problem| problem["slug"].as_str().unwrap())
        .collect()
}

fn listed(problems: &Value) -> Vec<&str> {
    problems
        .as_array()
        .unwrap()
        .iter()
        .map(|problem| problem["slug"].as_str().unwrap())
        .collect()
}

#[tokio::test]
async fn a_set_says_whose_topics_are_hidden_and_is_listed_easiest_first() {
    let Some(server) = server() else { return };
    with_a_pack_set(&server).await;
    server.finish("/api/submissions", "two-sum", TWO_SUM).await;
    let hidden = async || {
        let set = server.read("/api/sets/fixture").await;
        assert_eq!(slugs(&set), ["mine", "two-sum", "3sum"], "the set as it is");
        ["/0/problems/0", "/0/problems/1", "/1/problems/0"]
            .map(|at| set["sections"].pointer(at).unwrap()["topics_hidden"] == true)
    };
    assert_eq!(hidden().await, [false, false, false]);
    assert_eq!(
        listed(&server.read("/api/problems?set=fixture").await),
        ["mine", "two-sum", "3sum"]
    );
    server
        .request(Method::PATCH, "/api/settings", Some(json!({"blind": true})))
        .await;
    assert_eq!(hidden().await, [true, false, true]);
    // Two Sum is easy; Mine, from the template, and 3Sum go by title.
    let all = server.read("/api/problems?set=fixture").await;
    let wanted: Vec<(&str, &str)> = all
        .as_array()
        .unwrap()
        .iter()
        .map(|p| {
            (
                p["difficulty"].as_str().unwrap(),
                p["title"].as_str().unwrap(),
            )
        })
        .collect();
    assert_eq!(
        wanted,
        [("easy", "Mine"), ("easy", "Two Sum"), ("medium", "3Sum")]
    );
    for _ in 0..20 {
        let one = server.read("/api/pick?set=fixture").await;
        assert!(
            ["mine", "3sum"].contains(&one["slug"].as_str().unwrap()),
            "{one}"
        );
        assert_eq!(one["topics_hidden"], true);
    }
}

#[tokio::test]
async fn a_packs_set_is_read_with_progress_and_cannot_be_changed() {
    let Some(server) = server() else { return };
    with_a_pack_set(&server).await;
    let finished = server.finish("/api/submissions", "two-sum", TWO_SUM).await;
    assert_eq!(finished["verdict"], "accepted", "{finished}");
    server.request(Method::PUT, "/api/stars/3sum", None).await;

    let set = server.read("/api/sets/fixture").await;
    assert_eq!(set["pack"], "local");
    assert_eq!(set["title"], "Fixture");
    assert_eq!(set["sections"][0]["title"], "First");
    assert_eq!(set["sections"][1]["title"], "Second");
    assert_eq!(slugs(&set), ["mine", "two-sum", "3sum"]);
    let two_sum = &set["sections"][0]["problems"][1];
    assert_eq!(two_sum["position"], 1);
    assert_eq!(two_sum["status"], "solved");
    assert_eq!(two_sum["difficulty"], "easy");
    assert!(two_sum["title"].is_string());
    assert_eq!(set["sections"][1]["problems"][0]["starred"], true);
    assert_eq!(set["missing"], json!([]));
    assert_eq!(set["counts"]["total"], 3);
    assert_eq!(set["counts"]["solved"], 1);
    assert_eq!(set["counts"]["easy"], json!({"total": 2, "solved": 1}));
    assert_eq!(set["counts"]["medium"], json!({"total": 1, "solved": 0}));

    let all = server.read("/api/sets").await;
    let listed_set = of(&all, "fixture").expect("the fixture is listed");
    assert_eq!(listed_set["counts"]["solved"], 1);
    assert!(listed_set.get("sections").is_none());

    // The problem list, filtered by it: in its order unless asked otherwise.
    let found = server.read("/api/problems?set=fixture").await;
    assert_eq!(listed(&found), ["mine", "two-sum", "3sum"]);
    let found = server.read("/api/problems?set=fixture&sort=set").await;
    assert_eq!(listed(&found), ["mine", "two-sum", "3sum"]);
    let found = server.read("/api/problems?set=fixture&sort=pack").await;
    assert_eq!(listed(&found), ["mine", "two-sum", "3sum"]);
    let found = server.read("/api/problems?set=fixture&sort=title").await;
    assert_eq!(listed(&found), ["3sum", "mine", "two-sum"]);
    let found = server.read("/api/problems?set=fixture&status=solved").await;
    assert_eq!(listed(&found), ["two-sum"]);
    let refused = server.get("/api/problems?sort=set").await;
    assert_eq!(refused.status, StatusCode::BAD_REQUEST);
    assert_eq!(refused.code(), "invalid_query");
    for path in ["/api/problems?set=nope", "/api/sets/nope", "/api/sets/my-1"] {
        let refused = server.get(path).await;
        assert_eq!(refused.status, StatusCode::NOT_FOUND, "{path}");
        assert_eq!(refused.code(), "unknown_set", "{path}");
    }

    for (method, path, body) in [
        (
            Method::PATCH,
            "/api/sets/fixture",
            Some(json!({"title": "Mine"})),
        ),
        (Method::DELETE, "/api/sets/fixture", None),
        (
            Method::PUT,
            "/api/sets/fixture/problems/climbing-stairs",
            None,
        ),
        (
            Method::PATCH,
            "/api/sets/fixture/problems/mine",
            Some(json!({"position": 2})),
        ),
        (Method::DELETE, "/api/sets/fixture/problems/mine", None),
    ] {
        let refused = server.request(method.clone(), path, body).await;
        assert_eq!(
            refused.status,
            StatusCode::UNPROCESSABLE_ENTITY,
            "{method} {path}: {}",
            refused.text
        );
        assert_eq!(refused.code(), "set_read_only", "{method} {path}");
        assert!(refused.text.contains("read-only"), "{}", refused.text);
    }
    assert_eq!(server.read("/api/sets/fixture").await, set);
}

#[tokio::test]
async fn your_own_set_is_made_filled_ordered_and_survives_a_restart() {
    let Some(server) = server() else { return };
    let made = server
        .post("/api/sets", json!({"title": "Redo on Friday"}))
        .await;
    assert_eq!(made.status, StatusCode::CREATED, "{}", made.text);
    let made = made.json();
    assert_eq!(made["id"], "my-1");
    assert_eq!(made["pack"], Value::Null);
    assert_eq!(made["description"], "");
    assert_eq!(made["sections"], json!([{"title": null, "problems": []}]));

    for slug in ["two-sum", "3sum", "climbing-stairs", "two-sum"] {
        let added = server
            .request(
                Method::PUT,
                &format!("/api/sets/my-1/problems/{slug}"),
                None,
            )
            .await;
        assert_eq!(added.status, StatusCode::OK, "{}", added.text);
    }
    let moved = server
        .request(
            Method::PATCH,
            "/api/sets/my-1/problems/climbing-stairs",
            Some(json!({"position": 0})),
        )
        .await;
    assert_eq!(slugs(&moved.json()), ["climbing-stairs", "two-sum", "3sum"]);
    let removed = server
        .request(Method::DELETE, "/api/sets/my-1/problems/two-sum", None)
        .await;
    assert_eq!(slugs(&removed.json()), ["climbing-stairs", "3sum"]);
    let renamed = server
        .request(
            Method::PATCH,
            "/api/sets/my-1",
            Some(json!({"title": "Friday", "description": "twice wrong"})),
        )
        .await;
    assert_eq!(renamed.status, StatusCode::OK, "{}", renamed.text);

    for (method, path, body, status, code) in [
        (
            Method::PUT,
            "/api/sets/my-1/problems/nope",
            None,
            StatusCode::NOT_FOUND,
            "unknown_problem",
        ),
        (
            Method::DELETE,
            "/api/sets/my-1/problems/two-sum",
            None,
            StatusCode::NOT_FOUND,
            "not_in_set",
        ),
        (
            Method::POST,
            "/api/sets",
            Some(json!({"title": "  "})),
            StatusCode::UNPROCESSABLE_ENTITY,
            "invalid_set",
        ),
        (
            Method::PUT,
            "/api/sets/my-2/problems/two-sum",
            None,
            StatusCode::NOT_FOUND,
            "unknown_set",
        ),
    ] {
        let refused = server.request(method.clone(), path, body).await;
        assert_eq!(refused.status, status, "{method} {path}: {}", refused.text);
        assert_eq!(refused.code(), code, "{method} {path}");
    }

    let server = server.restart();
    let set = server.read("/api/sets/my-1").await;
    assert_eq!(set["title"], "Friday");
    assert_eq!(set["description"], "twice wrong");
    assert_eq!(slugs(&set), ["climbing-stairs", "3sum"]);
    let found = server.read("/api/problems?set=my-1").await;
    assert_eq!(listed(&found), ["climbing-stairs", "3sum"]);

    let deleted = server.request(Method::DELETE, "/api/sets/my-1", None).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert_eq!(of(&server.read("/api/sets").await, "my-1"), None);
}
