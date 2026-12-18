//! The roadmap routes, over the checkout's NeetCode roadmap and the starter pack's problems.

mod common;

use std::fs;
use std::path::Path;

use axum::http::{Method, StatusCode};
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
        "format = 1\nname = \"learn\"\nversion = \"0.1.0\"\nlicence = \"MIT\"\n",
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
    assert_eq!(listed[0]["topics"], 20);

    let roadmap = server.read("/api/roadmaps/neetcode").await;
    assert_eq!(roadmap["topics"].as_array().unwrap().len(), 20);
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
        // After the two lessons of the path's first group.
        (&json!(0), &json!(2))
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

/// Your list `my-1` with `slugs`, in that order.
async fn a_list_of(server: &Server, slugs: &[&str]) {
    let made = server.post("/api/sets", json!({"title": "Six"})).await;
    assert_eq!(made.status, StatusCode::CREATED, "{}", made.text);
    for slug in slugs {
        let path = format!("/api/sets/my-1/problems/{slug}");
        let added = server.request(Method::PUT, &path, None).await;
        assert_eq!(added.status, StatusCode::OK, "{}", added.text);
    }
}

fn slugs_of(topic: &Value) -> Vec<&str> {
    topic["problems"]
        .as_array()
        .unwrap()
        .iter()
        .map(|p| p["slug"].as_str().unwrap())
        .collect()
}

#[tokio::test]
async fn a_set_counts_the_roadmap_within_it_in_the_topics_own_order() {
    let Some(server) = with_the_neetcode_roadmap() else {
        return;
    };
    let stray = json!({"slug": "stray", "topics": ["Not on the roadmap"]});
    assert_eq!(
        server.post("/api/problems", stray).await.status,
        StatusCode::CREATED
    );
    // Not in the pack's order, and one problem that no topic of the roadmap has.
    a_list_of(
        &server,
        &[
            "group-anagrams",
            "two-sum",
            "3sum",
            "stray",
            "climbing-stairs",
        ],
    )
    .await;
    assert_eq!(
        server.finish("/api/submissions", "two-sum", TWO_SUM).await["verdict"],
        "accepted"
    );

    let all = server.read("/api/roadmaps/neetcode").await;
    assert_eq!(all["set"], Value::Null);
    let within = server.read("/api/roadmaps/neetcode?set=my-1").await;
    assert_eq!(
        within["set"],
        json!({"id": "my-1", "title": "Six", "unplaced": 1})
    );
    // The same topics in the same places, with the set's counts.
    let names = |roadmap: &Value| -> Vec<Value> {
        roadmap["topics"]
            .as_array()
            .unwrap()
            .iter()
            .map(|t| json!([t["name"], t["layer"], t["position"]]))
            .collect()
    };
    assert_eq!(names(&within), names(&all));
    assert_eq!(within["edges"], all["edges"]);

    let arrays = topic(&within, "Arrays & Hashing");
    assert_eq!(
        (&arrays["total"], &arrays["solved"]),
        (&json!(2), &json!(1))
    );
    assert_eq!(
        arrays["by_difficulty"]["easy"],
        json!({"total": 1, "solved": 1})
    );
    assert_eq!(
        arrays["by_difficulty"]["medium"],
        json!({"total": 1, "solved": 0})
    );
    // In the topic's own order, not the set's.
    let of_all = slugs_of(topic(&all, "Arrays & Hashing"));
    let wanted: Vec<_> = of_all
        .iter()
        .copied()
        .filter(|slug| ["group-anagrams", "two-sum"].contains(slug))
        .collect();
    assert_eq!(slugs_of(arrays), wanted);
    assert_eq!(slugs_of(topic(&within, "Two Pointers")), ["3sum"]);
    assert_eq!(topic(&within, "1-D Dynamic Programming")["total"], 1);
    // A topic the set has none of stays.
    let stack = topic(&within, "Stack");
    assert_eq!((&stack["total"], &stack["solved"]), (&json!(0), &json!(0)));
    assert_eq!(stack["problems"], json!([]));
    assert_eq!(stack["done"], false);
    let in_the_set: usize = within["topics"]
        .as_array()
        .unwrap()
        .iter()
        .map(|t| t["total"].as_u64().unwrap() as usize)
        .sum();
    assert_eq!(in_the_set, 4);

    // No set, or an empty one, is today's answer; the list's own counts match the sets'.
    assert_eq!(server.read("/api/roadmaps/neetcode?set=").await, all);
    assert_eq!(arrays["total"].as_u64().unwrap(), 2);
}

#[tokio::test]
async fn an_unknown_set_is_404_and_a_pack_set_works() {
    let Some(server) = with_the_neetcode_roadmap() else {
        return;
    };
    let answer = server.get("/api/roadmaps/neetcode?set=nope").await;
    assert_eq!(answer.status, StatusCode::NOT_FOUND);
    assert_eq!(answer.code(), "unknown_set");
    let answer = server.get("/api/roadmaps/nowhere?set=my-1").await;
    assert_eq!(answer.status, StatusCode::NOT_FOUND);

    let sets = server.data.path().join("packs/learn/sets");
    fs::create_dir_all(&sets).unwrap();
    fs::write(
        sets.join("fixture.toml"),
        "title = \"Fixture\"\ndescription = \"Three.\"\n[[sections]]\ntitle = \"One\"\nproblems = [\"two-sum\", \"3sum\"]\n\
         [[sections]]\ntitle = \"Two\"\nproblems = [\"group-anagrams\"]\n",
    )
    .unwrap();
    let server = server.restart();
    let within = server.read("/api/roadmaps/neetcode?set=fixture").await;
    assert_eq!(within["set"]["title"], "Fixture");
    assert_eq!(within["set"]["unplaced"], 0);
    assert_eq!(topic(&within, "Arrays & Hashing")["total"], 2);
    // Every problem of an empty list is on no topic, and a list with none leaves every topic at 0.
    let made = server.post("/api/sets", json!({"title": "Empty"})).await;
    assert_eq!(made.status, StatusCode::CREATED);
    let empty = server.read("/api/roadmaps/neetcode?set=my-1").await;
    assert_eq!(
        empty["set"],
        json!({"id": "my-1", "title": "Empty", "unplaced": 0})
    );
    assert!(
        empty["topics"]
            .as_array()
            .unwrap()
            .iter()
            .all(|t| t["total"] == 0)
    );
}
