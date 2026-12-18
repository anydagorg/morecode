//! The wiki's routes, and the pages a problem names.

mod common;

use std::fs;

use axum::http::{Method, StatusCode};
use std::sync::Arc;

use common::{add_example_pack, add_fixture_pack, server, server_by_with, server_with};
use morecode_core::store::{Clock, Date, ManualClock};
use serde_json::json;

#[tokio::test]
async fn the_index_lists_and_searches_the_pages() {
    let Some(server) = server_with(add_example_pack) else {
        return;
    };
    let lookup = json!({
        "slug": "hash-map-lookup", "pack": "example", "subject": "algorithms",
        "title": "Hash map lookup",
        "topics": ["Arrays & Hashing"], "overview": null, "read": false, "read_at": null,
    });
    let pointers = json!({
        "slug": "two-pointers", "pack": "example", "subject": "algorithms",
        "title": "Two pointers",
        "topics": ["Two Pointers"], "overview": null, "read": false, "read_at": null,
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

const HOUR_MS: i64 = 3_600_000;

#[tokio::test]
async fn a_page_is_marked_read_and_unmarked_and_every_view_says_so() {
    let clock = Arc::new(ManualClock::at(Date::new(2026, 12, 16).unwrap()));
    clock.advance(9 * HOUR_MS);
    let Some(server) = server_by_with(clock.clone(), add_example_pack) else {
        return;
    };
    let marked_at = clock.now_ms();
    let read = |slug: &str| format!("/api/wiki/{slug}/read");

    let answer = server
        .request(Method::PUT, &read("two-pointers"), None)
        .await;
    assert_eq!(answer.status, StatusCode::OK, "{}", answer.text);
    assert_eq!(
        answer.json(),
        json!({"slug": "two-pointers", "read": true, "read_at": marked_at})
    );

    // The list, the page, and the pages beside it say so.
    let list = server.read("/api/wiki").await;
    assert_eq!(list[0]["read"], false);
    assert_eq!(list[0]["read_at"], json!(null));
    assert_eq!(list[1]["read"], true);
    assert_eq!(list[1]["read_at"], marked_at);
    let page = server.read("/api/wiki/two-pointers").await;
    assert_eq!(
        (&page["read"], &page["read_at"]),
        (&json!(true), &json!(marked_at))
    );
    let other = server.read("/api/wiki/hash-map-lookup").await;
    assert_eq!(other["read"], false);
    assert_eq!(other["backlinks"][0]["slug"], "two-pointers");
    assert_eq!(other["backlinks"][0]["read"], true);
    let problem = server.read("/api/problems/two-sum").await;
    let reads: Vec<_> = problem["wiki"]
        .as_array()
        .unwrap()
        .iter()
        .map(|page| (page["slug"].clone(), page["read"].clone()))
        .collect();
    assert_eq!(
        reads,
        [
            (json!("hash-map-lookup"), json!(false)),
            (json!("two-pointers"), json!(true))
        ]
    );

    // Marking it again keeps the day it was first marked.
    clock.advance(24 * HOUR_MS);
    let again = server
        .request(Method::PUT, &read("two-pointers"), None)
        .await;
    assert_eq!(again.json()["read_at"], marked_at);

    let answer = server
        .request(Method::DELETE, &read("two-pointers"), None)
        .await;
    assert_eq!(answer.status, StatusCode::OK, "{}", answer.text);
    assert_eq!(
        answer.json(),
        json!({"slug": "two-pointers", "read": false, "read_at": null})
    );
    let page = server.read("/api/wiki/two-pointers").await;
    assert_eq!(
        (&page["read"], &page["read_at"]),
        (&json!(false), &json!(null))
    );
    // Unmarking one that is not marked is no error.
    let answer = server
        .request(Method::DELETE, &read("two-pointers"), None)
        .await;
    assert_eq!(answer.status, StatusCode::OK);
}

#[tokio::test]
async fn only_a_page_of_a_pack_can_be_marked() {
    let Some(server) = server_with(add_example_pack) else {
        return;
    };
    for method in [Method::PUT, Method::DELETE] {
        // A problem's slug is not a page's.
        for slug in ["nothing", "two-sum"] {
            let answer = server
                .request(method.clone(), &format!("/api/wiki/{slug}/read"), None)
                .await;
            assert_eq!(answer.status, StatusCode::NOT_FOUND, "{method} {slug}");
            assert_eq!(answer.code(), "unknown_page");
        }
    }
    assert_eq!(server.read("/api/wiki/two-pointers").await["read"], false);
}

#[tokio::test]
async fn a_mark_stays_when_its_page_leaves_every_pack_and_comes_back_with_it() {
    let Some(server) = server_with(add_example_pack) else {
        return;
    };
    let answer = server
        .request(Method::PUT, "/api/wiki/two-pointers/read", None)
        .await;
    assert_eq!(answer.status, StatusCode::OK, "{}", answer.text);
    let marked_at = answer.json()["read_at"].clone();

    // The pack goes away: the page is gone, and so is its mark from every view.
    let packs = server.data.path().join("packs");
    let pack = packs.join("example");
    let aside = server.data.path().join("example-aside");
    fs::rename(&pack, &aside).unwrap();
    let server = server.restart();
    assert_eq!(server.read("/api/wiki").await, json!([]));
    assert_eq!(
        server.get("/api/wiki/two-pointers").await.status,
        StatusCode::NOT_FOUND
    );

    // It comes back, and reads as marked.
    fs::rename(&aside, &pack).unwrap();
    let server = server.restart();
    let page = server.read("/api/wiki/two-pointers").await;
    assert_eq!(
        (&page["read"], &page["read_at"]),
        (&json!(true), &marked_at)
    );
}
