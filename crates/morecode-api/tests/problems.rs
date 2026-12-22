//! Problems, drafts, time, stars, progress, settings, the machine, packs and the stubs.

mod common;

use std::fs;

use axum::body::Body;
use axum::http::{Method, Request, StatusCode, header};
use common::{TOKEN, TWO_SUM, server, server_with, starter_pack};
use morecode_core::store::{DataDir, Store};
use serde_json::{Value, json};

fn slugs(list: &Value) -> Vec<&str> {
    list.as_array()
        .unwrap()
        .iter()
        .map(|p| p["slug"].as_str().unwrap())
        .collect()
}

#[tokio::test]
async fn health_and_the_document() {
    let Some(server) = server() else { return };
    let health = server.read("/api/health").await;
    assert_eq!(health["status"], "ok");
    assert_eq!(health["problems"], 18);

    let answer = server.get("/api/openapi.json").await;
    assert_eq!(answer.status, StatusCode::OK);
    assert_eq!(answer.text, morecode_api::openapi_json());
}

#[tokio::test]
async fn problems_are_listed_searched_and_filtered() {
    let Some(server) = server() else { return };
    let all = server.read("/api/problems").await;
    assert_eq!(all.as_array().unwrap().len(), 18);
    assert_eq!(
        all[0],
        json!({
            "slug": "two-sum", "pack": "starter", "title": "Two Sum", "difficulty": "easy",
            "topics": ["Arrays & Hashing"], "topics_hidden": false, "status": "todo", "starred": false,
            "best_runtime_ns": null,
        })
    );

    let found = server
        .read("/api/problems?topic=Sliding%20Window&difficulty=medium&difficulty=hard&status=todo")
        .await;
    assert_eq!(slugs(&found), ["longest-substring"]);
    let found = server
        .read("/api/problems?text=sum&sort=title&starred=false")
        .await;
    assert_eq!(slugs(&found), ["3sum", "two-sum"]);

    for query in ["difficulty=extreme", "difficulties=easy", "starred=yes"] {
        let answer = server.get(&format!("/api/problems?{query}")).await;
        assert_eq!(answer.status, StatusCode::BAD_REQUEST, "{query}");
        assert_eq!(answer.code(), "invalid_query");
    }
}

#[tokio::test]
async fn a_problem_is_read_whole_and_an_unknown_one_is_404() {
    let Some(server) = server() else { return };
    let problem = server.read("/api/problems/two-sum").await;
    assert_eq!(problem["title"], "Two Sum");
    assert_eq!(problem["status"], "todo");
    assert_eq!(
        problem["signature"],
        json!({
            "class": "Solution", "method": "twoSum", "returns": "list[int]",
            "params": [
                {"name": "nums", "type": "list[int]"},
                {"name": "target", "type": "int"},
            ],
        })
    );
    assert_eq!(problem["checker"], json!({"kind": "unordered"}));
    assert_eq!(problem["limits"]["memory_mb"], 256);
    assert_eq!(problem["hints"].as_array().unwrap().len(), 3);
    assert_eq!(problem["examples"].as_array().unwrap().len(), 3);
    // A Submit checks every case of the pack, the examples among them.
    let cases = fs::read_dir(starter_pack().join("problems/two-sum/tests"))
        .unwrap()
        .filter(|entry| entry.as_ref().unwrap().path().extension() == Some("json".as_ref()))
        .count();
    assert!(cases > 3);
    assert_eq!(problem["case_count"], cases);
    assert!(problem["starter"].as_str().unwrap().contains("twoSum"));
    for field in ["statement", "solution"] {
        assert!(!problem[field].as_str().unwrap().is_empty());
    }
    assert!(problem.get("reference").is_none());

    // Every route that takes a slug.
    for (method, path, body) in [
        (Method::GET, "/api/problems/nope", None),
        (Method::GET, "/api/problems/nope/cases", None),
        (
            Method::POST,
            "/api/problems/nope/cases",
            Some(json!({"input": []})),
        ),
        (Method::DELETE, "/api/problems/nope/cases/1", None),
        (Method::GET, "/api/drafts/nope", None),
        (Method::PUT, "/api/drafts/nope", Some(json!({"code": ""}))),
        (Method::DELETE, "/api/drafts/nope", None),
        (Method::PUT, "/api/stars/nope", None),
        (Method::DELETE, "/api/stars/nope", None),
        (Method::GET, "/api/submissions?slug=nope", None),
        (
            Method::POST,
            "/api/runs",
            Some(json!({"slug": "nope", "code": ""})),
        ),
        (
            Method::POST,
            "/api/submissions",
            Some(json!({"slug": "nope", "code": ""})),
        ),
    ] {
        let answer = server.request(method.clone(), path, body).await;
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{method} {path}");
        assert_eq!(answer.code(), "unknown_problem", "{method} {path}");
    }
}

#[tokio::test]
async fn a_new_problem_comes_from_a_template_and_is_listed_at_once() {
    let Some(server) = server() else { return };
    let answer = server
        .post(
            "/api/problems",
            json!({"slug": "add-them", "difficulty": "hard", "topics": ["Math"]}),
        )
        .await;
    assert_eq!(answer.status, StatusCode::CREATED, "{}", answer.text);
    let created = answer.json();
    assert_eq!(created["pack"], "local");
    let path = server.data.path().join("packs/local/problems/add-them");
    assert_eq!(created["path"], path.display().to_string());
    let problem = server.read("/api/problems/add-them").await;
    assert_eq!(problem["title"], "Add Them");
    assert_eq!(problem["difficulty"], "hard");
    assert_eq!(
        server.read("/api/problems").await.as_array().unwrap().len(),
        19
    );

    // The template solves itself: its starter filled in is accepted.
    let code = "class Solution:\n    def solve(self, nums):\n        return sum(nums)\n";
    let finished = server.finish("/api/submissions", "add-them", code).await;
    assert_eq!(finished["verdict"], "accepted", "{finished}");

    for (body, status, code) in [
        (
            json!({"slug": "add-them"}),
            StatusCode::CONFLICT,
            "slug_taken",
        ),
        (
            json!({"slug": "two-sum"}),
            StatusCode::CONFLICT,
            "slug_taken",
        ),
        (
            json!({"slug": "../up"}),
            StatusCode::UNPROCESSABLE_ENTITY,
            "invalid_slug",
        ),
        (
            json!({"slug": "blank", "title": " "}),
            StatusCode::UNPROCESSABLE_ENTITY,
            "invalid_problem",
        ),
        (
            json!({"slug": "twice", "topics": ["Math", "Math"]}),
            StatusCode::UNPROCESSABLE_ENTITY,
            "invalid_problem",
        ),
    ] {
        let answer = server.post("/api/problems", body.clone()).await;
        assert_eq!(answer.status, status, "{body}: {}", answer.text);
        assert_eq!(answer.code(), code, "{body}");
    }
}

#[tokio::test]
async fn a_problem_comes_with_the_images_of_its_pack() {
    let Some(server) = server() else { return };
    assert_eq!(
        server.read("/api/problems/two-sum").await["images"],
        json!({})
    );
    server.post("/api/problems", json!({"slug": "drawn"})).await;
    let problem = server.data.path().join("packs/local/problems/drawn");
    fs::write(problem.join("tree.png"), b"png").unwrap();
    fs::write(problem.join("walk.svg"), b"<svg/>").unwrap();
    fs::write(problem.join("problem.md"), "A tree: ![tree](tree.png)\n").unwrap();
    fs::write(problem.join("solution.md"), "![walk](./walk.svg)\n").unwrap();

    let read = server.read("/api/problems/drawn").await;
    assert_eq!(read["statement"], "A tree: ![tree](tree.png)\n");
    assert_eq!(
        read["images"],
        json!({
            "tree.png": "data:image/png;base64,cG5n",
            "./walk.svg": "data:image/svg+xml;base64,PHN2Zy8+",
        })
    );

    fs::remove_file(problem.join("tree.png")).unwrap();
    let answer = server.get("/api/problems/drawn").await;
    assert_eq!(answer.code(), "problem_unloadable", "{}", answer.text);
}

#[tokio::test]
async fn a_pack_is_checked() {
    let Some(server) = server() else { return };
    let check = |path: String| server.post("/api/packs/check", json!({"path": path}));
    let answer = check(starter_pack().display().to_string()).await;
    assert_eq!(answer.json(), json!({"valid": true, "diagnostics": []}));

    let broken = server.data.path().join("broken");
    fs::create_dir_all(broken.join("problems")).unwrap();
    let report = check(broken.display().to_string()).await.json();
    assert_eq!(report["valid"], false);
    assert_eq!(report["diagnostics"][0]["path"], "pack.toml");

    let answer = check("packs/starter".to_owned()).await;
    assert_eq!(answer.code(), "relative_path");
    let answer = check("/no/such/pack".to_owned()).await;
    assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(answer.code(), "no_such_directory");
}

#[tokio::test]
async fn drafts_are_saved_read_and_reset() {
    let Some(server) = server() else { return };
    let starter = server.read("/api/drafts/two-sum").await;
    assert_eq!(starter["saved_at"], Value::Null);
    assert!(starter["code"].as_str().unwrap().contains("pass"));

    let saved = server
        .request(
            Method::PUT,
            "/api/drafts/two-sum",
            Some(json!({"code": "x = 1\n"})),
        )
        .await;
    assert_eq!(saved.status, StatusCode::OK);
    assert!(saved.json()["saved_at"].is_i64());
    assert_eq!(server.read("/api/drafts/two-sum").await["code"], "x = 1\n");

    let reset = server
        .request(Method::DELETE, "/api/drafts/two-sum", None)
        .await;
    assert_eq!(reset.json(), starter);
    assert_eq!(server.read("/api/drafts/two-sum").await, starter);
}

#[tokio::test]
async fn stars_show_in_the_list_and_the_progress() {
    let Some(server) = server() else { return };
    let star = server
        .request(Method::PUT, "/api/stars/jump-game", None)
        .await;
    assert_eq!(star.json(), json!({"slug": "jump-game", "starred": true}));
    let found = server.read("/api/problems?starred=true").await;
    assert_eq!(slugs(&found), ["jump-game"]);

    let progress = server.read("/api/progress").await;
    assert_eq!(
        (
            &progress["solved"],
            &progress["attempted"],
            &progress["todo"]
        ),
        (&json!(0), &json!(0), &json!(18))
    );
    assert_eq!(progress["problems"].as_array().unwrap().len(), 18);

    let unstar = server
        .request(Method::DELETE, "/api/stars/jump-game", None)
        .await;
    assert_eq!(
        unstar.json(),
        json!({"slug": "jump-game", "starred": false})
    );
    let found = server.read("/api/problems?starred=true").await;
    assert_eq!(slugs(&found), [] as [&str; 0]);
}

#[tokio::test]
async fn settings_are_kept_and_a_refused_one_changes_nothing() {
    let Some(server) = server() else { return };
    let defaults = json!({
        "theme": "system",
        "primary": "green",
        "code_size_px": 13,
        "app_text_percent": 100,
        "blind": false,
        "remember_place": true,
        "timer_on_typing": true,
        "folded_sections": [],
        "open_decks": [],
        "open_topics": null,
    });
    assert_eq!(server.read("/api/settings").await, defaults);

    for (body, code) in [
        // Refused as a whole: the good half is not kept either.
        (
            json!({"theme": "../x", "code_size_px": 16}),
            "invalid_theme",
        ),
        // A refused primary changes nothing either, and the match is exact.
        (
            json!({"primary": "teal", "code_size_px": 16}),
            "invalid_primary",
        ),
        (json!({"primary": "Blue"}), "invalid_primary"),
        (json!({"primary": ""}), "invalid_primary"),
        (json!({"primary": 3}), "invalid_body"),
        (json!({"code_size_px": 9}), "invalid_code_size_px"),
        (json!({"code_size_px": 29}), "invalid_code_size_px"),
        (
            json!({"code_size_px": 4_294_967_309_u64}),
            "invalid_code_size_px",
        ),
        (
            json!({"app_text_percent": 120, "theme": "paper"}),
            "invalid_app_text_percent",
        ),
        // The server picks the run limits itself.
        (json!({"theme": "paper", "workers": 2}), "invalid_body"),
        (json!({"memory_budget_mb": 1024}), "invalid_body"),
        (json!({"blind": "on"}), "invalid_body"),
        (json!({"remember_place": "no"}), "invalid_body"),
        (json!({"timer_on_typing": "off"}), "invalid_body"),
        (json!({"folded_sections": "system-design"}), "invalid_body"),
        (json!({"folded_sections": ["cooking"]}), "invalid_body"),
        (
            json!({"open_decks": "system-design/caching"}),
            "invalid_body",
        ),
        (json!({"open_decks": ["caching"]}), "invalid_open_decks"),
        (
            json!({"open_decks": ["cooking/caching"]}),
            "invalid_open_decks",
        ),
        (
            json!({"open_decks": ["system-design/Caching"]}),
            "invalid_open_decks",
        ),
        (
            json!({"open_decks": ["system-design/"]}),
            "invalid_open_decks",
        ),
        (
            json!({"open_topics": "system-design/caching"}),
            "invalid_body",
        ),
        (json!({"open_topics": ["caching"]}), "invalid_open_topics"),
        (
            json!({"open_topics": ["system-design/caching", "cooking/caching"]}),
            "invalid_open_topics",
        ),
        (
            json!({"open_topics": ["system-design/caching"], "code_size_px": 9}),
            "invalid_code_size_px",
        ),
        (
            json!({"open_decks": ["system-design/caching"], "code_size_px": 9}),
            "invalid_code_size_px",
        ),
        (
            json!({"folded_sections": ["system-design"], "code_size_px": 9}),
            "invalid_code_size_px",
        ),
        (
            json!({"timer_on_typing": false, "code_size_px": 9}),
            "invalid_code_size_px",
        ),
        (
            json!({"remember_place": false, "code_size_px": 9}),
            "invalid_code_size_px",
        ),
        (
            json!({"blind": true, "code_size_px": 9}),
            "invalid_code_size_px",
        ),
        (json!({"colour": "red"}), "invalid_body"),
    ] {
        let answer = server
            .request(Method::PATCH, "/api/settings", Some(body.clone()))
            .await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{body}");
        assert_eq!(answer.code(), code, "{body}");
    }
    assert_eq!(server.read("/api/settings").await, defaults);

    let wanted = json!({
        "theme": "paper-dark",
        "primary": "graphite",
        "code_size_px": 28,
        "app_text_percent": 125,
        "blind": true,
        "remember_place": false,
        "timer_on_typing": false,
        "folded_sections": ["system-design"],
        "open_decks": ["system-design/foundations"],
        "open_topics": ["system-design/foundations"],
    });
    let answer = server
        .request(Method::PATCH, "/api/settings", Some(wanted.clone()))
        .await;
    assert_eq!(answer.json(), wanted);

    // A list replaces the list, each section once; another setting leaves it alone.
    let answer = server
        .request(
            Method::PATCH,
            "/api/settings",
            Some(json!({"folded_sections": ["algorithms", "system-design", "algorithms"]})),
        )
        .await;
    assert_eq!(
        answer.json()["folded_sections"],
        json!(["algorithms", "system-design"])
    );
    let answer = server
        .request(
            Method::PATCH,
            "/api/settings",
            Some(json!({"blind": false})),
        )
        .await;
    assert_eq!(
        answer.json()["folded_sections"],
        json!(["algorithms", "system-design"])
    );
    let answer = server
        .request(
            Method::PATCH,
            "/api/settings",
            Some(json!({"folded_sections": ["system-design"]})),
        )
        .await;
    assert_eq!(answer.json()["blind"], false);
    assert_eq!(answer.json()["folded_sections"], json!(["system-design"]));
    // Open decks too: each once, and a deck no pack has is kept all the same.
    let answer = server
        .request(
            Method::PATCH,
            "/api/settings",
            Some(json!({"open_decks": ["system-design/caching", "system-design/caching", "algorithms/arrays"]})),
        )
        .await;
    assert_eq!(
        answer.json()["open_decks"],
        json!(["system-design/caching", "algorithms/arrays"])
    );
    let answer = server
        .request(
            Method::PATCH,
            "/api/settings",
            Some(json!({"open_decks": ["system-design/foundations"]})),
        )
        .await;
    assert_eq!(
        answer.json()["open_decks"],
        json!(["system-design/foundations"])
    );
    // Open topics are a list of their own, and an empty one is not the null of never chosen.
    let answer = server
        .request(
            Method::PATCH,
            "/api/settings",
            Some(json!({"open_topics": []})),
        )
        .await;
    assert_eq!(answer.json()["open_topics"], json!([]));
    assert_eq!(
        answer.json()["open_decks"],
        json!(["system-design/foundations"])
    );
    let answer = server
        .request(
            Method::PATCH,
            "/api/settings",
            Some(
                json!({"open_topics": ["system-design/foundations", "system-design/foundations"]}),
            ),
        )
        .await;
    assert_eq!(
        answer.json()["open_topics"],
        json!(["system-design/foundations"])
    );
    let answer = server
        .request(Method::PATCH, "/api/settings", Some(json!({"blind": true})))
        .await;
    assert_eq!(answer.json(), wanted);

    let server = server.restart();
    assert_eq!(server.read("/api/settings").await, wanted);
}

#[tokio::test]
async fn topics_are_hidden_until_solved_and_lists_do_not_give_them_away() {
    let Some(server) = server() else { return };
    server
        .finish("/api/submissions", "jump-game", "class Solution: pass\n")
        .await;
    let as_packed = server.read("/api/problems").await;
    let answer = server
        .request(
            Method::PATCH,
            "/api/settings",
            Some(json!({"blind": true, "theme": "paper"})),
        )
        .await;
    assert_eq!(answer.json()["blind"], true);
    let server = server.restart();

    let all = server.read("/api/problems").await;
    assert_ne!(slugs(&all), slugs(&as_packed));
    let ranks: Vec<(usize, String)> = all
        .as_array()
        .unwrap()
        .iter()
        .map(|p| {
            assert_eq!(p["topics_hidden"], true, "{p}");
            assert!(!p["topics"].as_array().unwrap().is_empty(), "{p}");
            let of = p["difficulty"].as_str().unwrap();
            let rank = ["easy", "medium", "hard"].iter().position(|d| *d == of);
            (rank.unwrap(), p["title"].as_str().unwrap().to_lowercase())
        })
        .collect();
    assert!(ranks.is_sorted(), "{ranks:?}");
    let progress = server.read("/api/progress").await;
    assert_eq!(slugs(&progress["problems"]), slugs(&all));
    let by_difficulty = server.read("/api/problems?sort=difficulty").await;
    assert_eq!(slugs(&by_difficulty), slugs(&all));
    let packed = server.read("/api/problems?sort=pack").await;
    assert_eq!(slugs(&packed), slugs(&as_packed), "asked for");
    let found = server.read("/api/problems?topic=Sliding%20Window").await;
    assert_eq!(slugs(&found), ["longest-substring"], "still a filter");

    assert_eq!(
        server.read("/api/problems/two-sum").await["topics_hidden"],
        true
    );
    let finished = server.finish("/api/submissions", "two-sum", TWO_SUM).await;
    assert_eq!(finished["verdict"], "accepted", "{finished}");
    assert_eq!(
        server.read("/api/problems/two-sum").await["topics_hidden"],
        false
    );
    let solved = server.read("/api/problems?status=solved").await;
    assert_eq!(slugs(&solved), ["two-sum"]);
    assert_eq!(solved[0]["topics_hidden"], false);

    server
        .request(
            Method::PATCH,
            "/api/settings",
            Some(json!({"blind": false})),
        )
        .await;
    let off = server.read("/api/problems").await;
    assert_eq!(slugs(&off), slugs(&as_packed));
}

#[tokio::test]
async fn a_problem_is_picked_from_the_unsolved_ones_that_pass() {
    let Some(server) = server() else { return };
    let finished = server.finish("/api/submissions", "two-sum", TWO_SUM).await;
    assert_eq!(finished["verdict"], "accepted", "{finished}");

    let easy = server
        .read("/api/problems?difficulty=easy&status=todo")
        .await;
    let mut picked = std::collections::BTreeSet::new();
    for _ in 0..200 {
        let one = server.read("/api/pick?difficulty=easy").await;
        assert!(easy.as_array().unwrap().contains(&one), "{one}");
        picked.insert(one["slug"].as_str().unwrap().to_owned());
    }
    // One of these few being missed 200 times in a row does not happen.
    assert_eq!(picked.len(), easy.as_array().unwrap().len());
    assert_eq!(
        server.read("/api/pick?text=sum&difficulty=medium").await["slug"],
        "3sum"
    );

    for query in ["text=two-sum", "status=solved", "starred=true", "text=zzz"] {
        let answer = server.get(&format!("/api/pick?{query}")).await;
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{query}");
        assert_eq!(answer.code(), "nothing_to_pick", "{query}");
    }
    let answer = server.get("/api/pick?set=nope").await;
    assert_eq!(answer.code(), "unknown_set");
    let answer = server.get("/api/pick?sort=title").await;
    assert_eq!(answer.code(), "invalid_query");
}

/// What 0.3.0 kept in the settings, beside what is still read.
#[tokio::test]
async fn the_limits_and_calibration_an_older_version_stored_are_ignored() {
    let Some(server) = server_with(|data| {
        let store = Store::open(DataDir::new(data)).unwrap();
        for (key, value) in [
            ("theme", r#""paper-dark""#),
            // A colour that is not one of the five reads as the default.
            ("primary", r#""teal""#),
            ("workers", "2"),
            ("memory_budget_mb", "512"),
            (
                "calibration",
                r#"{"version":3,"environment":{},"benchmark_ns":1,"speed_factor":1.5}"#,
            ),
            ("reference_time.two-sum", r#"{"runtime_ns":1}"#),
        ] {
            store.set_setting(key, value).unwrap();
        }
    }) else {
        return;
    };
    assert_eq!(
        server.read("/api/settings").await,
        json!({
            "theme": "paper-dark", "primary": "green", "code_size_px": 13,
            "app_text_percent": 100, "blind": false, "remember_place": true, "timer_on_typing": true, "folded_sections": [],
            "open_decks": [], "open_topics": null,
        })
    );
    // Half of the two cores, a quarter of the 8 GB.
    let machine = server.read("/api/machine").await;
    assert_eq!(machine["workers"], 1);
    assert_eq!(machine["memory_budget_mb"], 2048);
    let finished = server.finish("/api/submissions", "two-sum", TWO_SUM).await;
    assert_eq!(finished["verdict"], "accepted", "{finished}");
}

#[tokio::test]
async fn the_machine_says_what_it_has_and_how_runs_are_isolated() {
    let Some(server) = server() else { return };
    let machine = server.read("/api/machine").await;
    assert_eq!(machine["cores"], 2);
    assert_eq!(machine["memory_mb"], 8192);
    assert_eq!(
        machine["load"],
        json!({"used_workers": 0, "reserved_mb": 0, "queued": 0, "running": 0})
    );
    let level = machine["sandbox"]["level"].as_str().unwrap();
    assert!(
        ["full", "container", "degraded"].contains(&level),
        "{level}"
    );
    assert_eq!(machine["sandbox"]["layers"].as_array().unwrap().len(), 4);
    // Where the data lives, for Settings' "Your data" line.
    assert_eq!(
        machine["data_dir"].as_str().map(std::path::Path::new),
        Some(server.data.path())
    );
}

#[tokio::test]
async fn bodies_that_cannot_be_read_are_refused_as_json() {
    let Some(server) = server() else { return };
    let send = |kind: &str, body: String| {
        Request::builder()
            .method(Method::POST)
            .uri("/api/runs")
            .header(header::AUTHORIZATION, format!("Bearer {TOKEN}"))
            .header(header::CONTENT_TYPE, kind)
            .body(Body::from(body))
            .unwrap()
    };
    for (kind, body, status, code) in [
        ("application/json", "{".to_owned(), 400, "invalid_body"),
        ("application/json", "{}".to_owned(), 422, "invalid_body"),
        ("text/plain", "{}".to_owned(), 415, "not_json"),
        (
            "application/json",
            format!("{{\"code\": \"{}\"}}", "x".repeat(3 << 20)),
            413,
            "too_large",
        ),
    ] {
        let answer = server.send(send(kind, body)).await;
        assert_eq!(answer.status.as_u16(), status, "{kind} {code}");
        assert_eq!(answer.code(), code);
    }
}
