//! The wiki's routes, and the pages a problem names.

mod common;

use std::fs;

use axum::http::{Method, StatusCode};
use common::{add_example_pack, add_fixture_pack, server, server_with};
use serde_json::json;

#[tokio::test]
async fn the_index_lists_and_searches_the_pages() {
    let Some(server) = server_with(add_example_pack) else {
        return;
    };
    let lookup = json!({
        "slug": "hash-map-lookup", "pack": "example", "subject": "algorithms", "title": "Hash map lookup",
        "topics": ["Arrays & Hashing"], "overview": null,
    });
    let pointers = json!({
        "slug": "two-pointers", "pack": "example", "subject": "algorithms", "title": "Two pointers",
        "topics": ["Two Pointers"], "overview": null,
    });
    assert_eq!(server.read("/api/wiki").await, json!([lookup, pointers]));
    assert_eq!(server.read("/api/wiki?text=poi").await, json!([pointers]));
    assert_eq!(server.read("/api/wiki?text=nothing").await, json!([]));
    let answer = server.get("/api/wiki?topic=Math").await;
    assert_eq!(answer.status, StatusCode::BAD_REQUEST);
    assert_eq!(answer.code(), "invalid_query");

    // A problem has the pages of its topics and those that name it.
    let problem = server.read("/api/problems/two-sum").await;
    assert_eq!(problem["wiki"], json!([lookup, pointers]));
    let problem = server.read("/api/problems/group-anagrams").await;
    assert_eq!(problem["wiki"], json!([lookup]));
    let problem = server.read("/api/problems/n-queens").await;
    assert_eq!(problem["wiki"], json!([]));
}

/// The order the CLI, MCP and app tests ask for too.
#[tokio::test]
async fn a_topics_pages_come_in_order_starting_with_its_overview() {
    let Some(server) = server_with(|data| {
        add_example_pack(data);
        add_fixture_pack(data, "wiki-topics");
    }) else {
        return;
    };
    let slugs = |pages: &serde_json::Value| -> Vec<String> {
        let slug = |page: &serde_json::Value| page["slug"].as_str().unwrap().to_owned();
        pages.as_array().unwrap().iter().map(slug).collect()
    };
    let all = server.read("/api/wiki").await;
    assert_eq!(
        slugs(&all),
        [
            "big-o",
            "trees",
            "depth-first",
            "binary-search-trees",
            "two-pointers",
            "hash-map-lookup"
        ]
    );
    assert_eq!(all[1]["overview"], "One root, two children each");
    assert_eq!(all[2]["overview"], json!(null));
    // The text looks at the topic's name too.
    let found = server.read("/api/wiki?text=tree%20first").await;
    assert_eq!(slugs(&found), ["depth-first"]);
    let problem = server
        .read("/api/problems/maximum-depth-of-binary-tree")
        .await;
    assert_eq!(
        slugs(&problem["wiki"]),
        ["trees", "depth-first", "binary-search-trees"]
    );

    let page = server.read("/api/wiki/depth-first").await;
    assert_eq!(page["previous"], all[1]);
    assert_eq!(page["next"], all[3]);
    let page = server.read("/api/wiki/trees").await;
    assert_eq!(page["overview"], "One root, two children each");
    assert_eq!(page["previous"], json!(null));
}

#[tokio::test]
async fn a_page_is_read_with_its_problems_and_backlinks() {
    let Some(server) = server_with(add_example_pack) else {
        return;
    };
    let star = server
        .request(Method::PUT, "/api/stars/two-sum", None)
        .await;
    assert_eq!(star.status, StatusCode::OK);

    let page = server.read("/api/wiki/two-pointers").await;
    assert_eq!(page["title"], "Two pointers");
    assert_eq!(page["topics"], json!(["Two Pointers"]));
    assert!(
        page["markdown"]
            .as_str()
            .unwrap()
            .contains("(wiki:hash-map-lookup)"),
        "{page}"
    );
    assert_eq!(
        page["problems"],
        json!([{
            "slug": "two-sum", "pack": "starter", "title": "Two Sum", "difficulty": "easy",
            "topics": ["Arrays & Hashing"], "topics_hidden": false, "status": "todo", "starred": true,
            "best_runtime_ns": null,
        }])
    );
    assert_eq!(page["backlinks"][0]["slug"], "hash-map-lookup");
    assert_eq!(page["images"], json!({}));

    for slug in ["nothing", "..%2Fpack"] {
        let answer = server.get(&format!("/api/wiki/{slug}")).await;
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{slug}");
        assert_eq!(answer.code(), "unknown_page");
    }
}

#[tokio::test]
async fn a_pages_images_come_with_it() {
    let Some(server) = server_with(|data| {
        add_example_pack(data);
        let wiki = data.join("packs/example/wiki");
        fs::write(wiki.join("window.png"), b"png").unwrap();
        let page = "+++\ntitle = \"Pictures\"\ntopics = []\n+++\n\n![w](window.png)\n";
        fs::write(wiki.join("pictures.md"), page).unwrap();
    }) else {
        return;
    };
    let page = server.read("/api/wiki/pictures").await;
    assert_eq!(
        page["images"],
        json!({"window.png": "data:image/png;base64,cG5n"})
    );
}

#[tokio::test]
async fn a_pages_visuals_come_with_it_and_a_wrong_one_says_why() {
    let Some(server) = server_with(|data| {
        add_example_pack(data);
        let wiki = data.join("packs/example/wiki");
        fs::write(wiki.join("visuals/cut.json"), "{\"steps\": 1}").unwrap();
        let page = "+++\ntitle = \"Broken\"\ntopics = []\n+++\n\n![A](visuals/cut.json)\n\n\
                    ![B](visuals/gone.json)\n\n![C](visuals/two-windows.json)\n";
        fs::write(wiki.join("broken.md"), page).unwrap();
    }) else {
        return;
    };
    let page = server.read("/api/wiki/two-pointers").await;
    let window = &page["visuals"]["visuals/longest-window.json"];
    assert_eq!(window["error"], json!(null));
    let step = &window["visual"]["steps"][4];
    assert_eq!(step["lines"], json!([4, 5]));
    assert_eq!(
        step["picture"],
        json!({
            "kind": "array", "cells": ["a", "b", "c", "b", "a", "d"],
            "window": {"first": 0, "last": 3, "broken": true},
            "pointers": {"left": 0, "right": 3}, "marks": {"1": "bad", "3": "bad"},
        })
    );

    // The page with the wrong ones is listed and read, with the others in it.
    let page = server.read("/api/wiki/broken").await;
    let visuals = &page["visuals"];
    assert_eq!(
        visuals["visuals/gone.json"],
        json!({"visual": null, "error": "missing"})
    );
    let cut = &visuals["visuals/cut.json"];
    assert_eq!(cut["visual"], json!(null));
    assert!(
        cut["error"]
            .as_str()
            .unwrap()
            .contains("expected a sequence"),
        "{cut}"
    );
    assert!(visuals["visuals/two-windows.json"]["visual"]["caption"].is_string());
}

#[tokio::test]
async fn without_pages_the_wiki_is_empty() {
    let Some(server) = server() else { return };
    assert_eq!(server.read("/api/wiki").await, json!([]));
    assert_eq!(
        server.read("/api/problems/two-sum").await["wiki"],
        json!([])
    );
}
