//! Run and Submit through the real judge: events, the history, kept cases, the queue and cancel.

mod common;

use std::fs;
use std::time::{Duration, Instant};

use axum::body::Body;
use axum::http::{Method, Request, StatusCode, header};
use common::{ASLEEP, FIRST_TWO, Server, TOKEN, TWO_SUM, parse_events, server, server_on};
use morecode_core::resources::Machine;
use serde_json::{Value, json};

#[tokio::test]
async fn a_submitted_two_sum_streams_its_cases_then_finished_and_is_solved() {
    let Some(server) = server() else { return };
    let id = server.queue("/api/submissions", "two-sum", TWO_SUM).await;
    let events = server.events(id).await;
    let names: Vec<&str> = events
        .iter()
        .map(|e| e.name.as_str())
        .filter(|name| *name != "queued")
        .collect();
    let cases = names.iter().filter(|name| **name == "case").count();
    assert_eq!(cases, 15, "every case of the pack: {names:?}");
    assert_eq!(names.first(), Some(&"started"));
    assert_eq!(names.last(), Some(&"finished"));
    for (index, event) in events.iter().enumerate() {
        assert_eq!(event.id, index);
        assert_eq!(event.data["event"], event.name.as_str());
    }
    let first = &events.iter().find(|e| e.name == "case").unwrap().data;
    assert_eq!(first["index"], 0);
    assert_eq!(first["name"], "pack:1");
    assert_eq!(first["verdict"], "accepted");
    assert_eq!(first["input"], json!([[3, 7, 11, 25], 10]));
    assert_eq!(first["expected"], json!([0, 1]));

    let finished = &events.last().unwrap().data;
    assert_eq!(finished["verdict"], "accepted", "{finished}");
    assert_eq!(
        (&finished["passed"], &finished["total"]),
        (&json!(15), &json!(15))
    );
    let submission = finished["submission"].as_i64().expect("recorded");

    // Reading again gives the same events; resuming gives what follows.
    let again = server.events(id).await;
    assert_eq!(again.len(), events.len());
    let resume = Request::builder()
        .uri(format!("/api/runs/{id}/events"))
        .header(header::AUTHORIZATION, format!("Bearer {TOKEN}"))
        .header("last-event-id", (events.len() - 2).to_string())
        .body(Body::empty())
        .unwrap();
    let rest = parse_events(&server.send(resume).await.text);
    assert_eq!(rest.len(), 1);
    assert_eq!(rest[0].name, "finished");

    let detail = server.read(&format!("/api/submissions/{submission}")).await;
    assert_eq!(detail["mode"], "submit");
    assert_eq!(detail["verdict"], "accepted");
    assert_eq!(detail["code"], TWO_SUM);
    assert_eq!(detail["cases"].as_array().unwrap().len(), 15);
    assert_eq!(detail["cases"][0]["input"], json!([[3, 7, 11, 25], 10]));
    assert_eq!(detail["cases"][0]["message"], Value::Null, "it passed");
    assert_eq!(detail["runtime_ns"], finished["runtime_ns"]);

    let problem = server.read("/api/problems/two-sum").await;
    assert_eq!(problem["status"], "solved");
    assert_eq!(problem["best_runtime_ns"], finished["runtime_ns"]);
    let progress = server.read("/api/progress").await;
    assert_eq!(progress["solved"], 1);
    assert_eq!(progress["problems"][0]["best_submission"], submission);
}

#[tokio::test]
async fn a_failing_case_is_kept_and_a_run_uses_it() {
    let Some(server) = server() else { return };
    let finished = server
        .finish("/api/submissions", "two-sum", FIRST_TWO)
        .await;
    assert_eq!(finished["verdict"], "wrong_answer", "{finished}");
    let failed = finished["failed_case"].as_u64().unwrap();
    let submission = finished["submission"].as_i64().unwrap();
    assert_eq!(
        server.read("/api/problems/two-sum").await["status"],
        "attempted"
    );

    let cases = "/api/problems/two-sum/cases";
    let keep = server
        .post(cases, json!({"submission": submission, "index": failed}))
        .await;
    assert_eq!(keep.status, StatusCode::CREATED, "{}", keep.text);
    let kept = keep.json();
    assert_eq!(kept["origin"], "kept");
    assert_eq!(kept["source_submission"], submission);

    // One typed with no expected value: the reference answers for it.
    let typed = server.post(cases, json!({"input": [[1, 2, 3], 5]})).await;
    assert_eq!(typed.status, StatusCode::CREATED, "{}", typed.text);
    assert_eq!(typed.json()["expected"], Value::Null);
    assert_eq!(server.read(cases).await.as_array().unwrap().len(), 2);

    let queued = server
        .post("/api/runs", json!({"slug": "two-sum", "code": TWO_SUM}))
        .await
        .json();
    assert_eq!(queued["total"], 5, "three examples and two of ours");
    assert_eq!(queued["skipped"], json!([]));
    let events = server.events(queued["id"].as_u64().unwrap()).await;
    let named: Vec<&str> = events
        .iter()
        .filter(|e| e.name == "case")
        .map(|e| e.data["name"].as_str().unwrap())
        .collect();
    let ids = [&kept["id"], &typed.json()["id"]].map(|id| format!("custom:{id}"));
    assert_eq!(named, ["pack:1", "pack:2", "pack:3", &ids[0], &ids[1]]);
    let last_case = &events[events.len() - 2].data;
    assert_eq!(last_case["expected"], json!([1, 2]), "{last_case}");
    assert_eq!(events.last().unwrap().data["verdict"], "accepted");

    // A Run solves nothing.
    assert_eq!(
        server.read("/api/problems/two-sum").await["status"],
        "attempted"
    );
    let history = server.read("/api/submissions?slug=two-sum").await;
    assert_eq!(history[0]["mode"], "run");
    assert_eq!(history[1]["mode"], "submit");
    let newest = server.read("/api/submissions?limit=1").await;
    assert_eq!(newest.as_array().unwrap().len(), 1);

    let delete = format!("{cases}/{}", kept["id"]);
    let answer = server.request(Method::DELETE, &delete, None).await;
    assert_eq!(answer.status, StatusCode::NO_CONTENT);
    let answer = server.request(Method::DELETE, &delete, None).await;
    assert_eq!(answer.status, StatusCode::NOT_FOUND);
    assert_eq!(answer.code(), "unknown_case");
}

#[tokio::test]
async fn cases_and_submissions_that_do_not_fit_are_refused() {
    let Some(server) = server() else { return };
    let cases = "/api/problems/two-sum/cases";
    for (body, status, code) in [
        (json!({"input": [1]}), 422, "invalid_case"),
        (json!({"input": [[1], "x"]}), 422, "invalid_case"),
        (json!({}), 422, "invalid_case"),
        (json!({"submission": 1}), 422, "invalid_case"),
        (
            json!({"input": [[1], 1], "submission": 1, "index": 0}),
            422,
            "invalid_case",
        ),
        (
            json!({"submission": 99, "index": 0}),
            404,
            "unknown_submission",
        ),
    ] {
        let answer = server.post(cases, body.clone()).await;
        assert_eq!(answer.status.as_u16(), status, "{body}: {}", answer.text);
        assert_eq!(answer.code(), code, "{body}");
    }
    assert_eq!(server.read(cases).await, json!([]));

    for id in ["99", "x"] {
        let answer = server.get(&format!("/api/submissions/{id}")).await;
        assert_eq!(answer.status, StatusCode::NOT_FOUND);
        assert_eq!(answer.code(), "unknown_submission");
    }
    for (method, path) in [
        (Method::GET, "/api/runs/99/events"),
        (Method::GET, "/api/runs/x/events"),
        (Method::DELETE, "/api/runs/99"),
    ] {
        let answer = server.request(method, path, None).await;
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{path}");
        assert_eq!(answer.code(), "unknown_run");
    }
}

#[tokio::test]
async fn the_history_says_why_a_case_failed() {
    let Some(server) = server() else { return };
    let raises = "class Solution:
    def twoSum(self, nums, target):
        return nums[100]
";
    // The checker rejects it: every list in the pack's first case has values to keep.
    let keeps_nothing = "class Solution:
    def removeDuplicates(self, nums):
        return 0
";
    for (slug, code, verdict, why) in [
        (
            "two-sum",
            raises,
            "runtime_error",
            "IndexError: list index out of range",
        ),
        (
            "remove-duplicates-from-sorted-array",
            keeps_nothing,
            "wrong_answer",
            "returned k = 0, expected ",
        ),
    ] {
        let id = server.queue("/api/submissions", slug, code).await;
        let events = server.events(id).await;
        let live = &events.iter().find(|e| e.name == "case").unwrap().data;
        let finished = &events.last().unwrap().data;
        assert_eq!(finished["verdict"], verdict, "{finished}");
        let submission = finished["submission"].as_i64().expect("recorded");

        let detail = server.read(&format!("/api/submissions/{submission}")).await;
        let case = &detail["cases"][0];
        assert_eq!(case["verdict"], verdict, "{case}");
        let message = case["message"].as_str().expect("a message");
        assert!(message.contains(why), "{message}");
        assert_eq!(case["message"], live["message"], "as the run said it");
    }
}

#[tokio::test]
async fn a_syntax_error_says_where() {
    let Some(server) = server() else { return };
    let finished = server.finish("/api/runs", "two-sum", "def (:\n").await;
    assert_eq!(finished["verdict"], "syntax_error", "{finished}");
    assert_eq!(finished["syntax_error"]["line"], 1);
    let id = finished["submission"].as_i64().unwrap();
    let detail = server.read(&format!("/api/submissions/{id}")).await;
    assert_eq!(detail["cases"], json!([]));
    assert!(detail["error"].is_string());
}

async fn wait_for_load(server: &Server, running: u64, queued: u64) {
    let deadline = Instant::now() + Duration::from_secs(20);
    loop {
        let load = server.read("/api/machine").await["load"].clone();
        if load["running"] == running && load["queued"] == queued {
            return;
        }
        assert!(Instant::now() < deadline, "{load}");
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
}

#[tokio::test]
async fn with_one_worker_the_second_run_waits_and_both_can_be_cancelled() {
    let Some(server) = server() else { return };
    // The defaults of this two-core machine: one worker.
    let first = server.queue("/api/submissions", "two-sum", ASLEEP).await;
    let second = server.queue("/api/submissions", "two-sum", TWO_SUM).await;
    wait_for_load(&server, 1, 1).await;

    let started = Instant::now();
    let cancel = |id: u64| {
        let server = &server;
        async move {
            let path = format!("/api/runs/{id}");
            server.request(Method::DELETE, &path, None).await
        }
    };
    assert_eq!(cancel(second).await.status, StatusCode::NO_CONTENT);
    let events = server.events(second).await;
    assert!(
        events.iter().all(|e| e.name != "started"),
        "it never ran: {events:?}"
    );
    assert!(events.iter().any(|e| e.name == "queued"), "{events:?}");
    let finished = &events.last().unwrap().data;
    assert_eq!(finished["verdict"], "cancelled");
    assert_eq!(finished["submission"], Value::Null);
    assert_eq!(finished["total"], 15);

    assert_eq!(cancel(first).await.status, StatusCode::NO_CONTENT);
    let finished = server.events(first).await.pop().unwrap().data;
    assert_eq!(finished["verdict"], "cancelled", "{finished}");
    assert!(started.elapsed() < Duration::from_secs(10));
    wait_for_load(&server, 0, 0).await;

    // Cancelled runs are not kept.
    assert_eq!(server.read("/api/submissions").await, json!([]));
    let answer = cancel(first).await;
    assert_eq!(answer.status, StatusCode::CONFLICT);
    assert_eq!(answer.code(), "run_finished");
}

#[tokio::test]
async fn a_submit_runs_alone_and_runs_go_together() {
    let Some(server) = server_on(Machine::new(0..4, 8192)) else {
        return;
    };
    let queue = |path| server.queue(path, "two-sum", ASLEEP);
    let run = queue("/api/runs").await;
    let beside = queue("/api/runs").await;
    wait_for_load(&server, 2, 0).await;
    let submit = queue("/api/submissions").await;
    let cancel = |id: u64| {
        let server = &server;
        async move {
            let path = format!("/api/runs/{id}");
            let answer = server.request(Method::DELETE, &path, None).await;
            assert_eq!(answer.status, StatusCode::NO_CONTENT);
        }
    };

    // One worker is free, but the Submit waits for both, and the Run after it for the Submit.
    cancel(run).await;
    wait_for_load(&server, 1, 1).await;
    cancel(beside).await;
    let after = queue("/api/runs").await;
    wait_for_load(&server, 1, 1).await;
    cancel(submit).await;
    wait_for_load(&server, 1, 0).await;
    cancel(after).await;
    wait_for_load(&server, 0, 0).await;
}

#[tokio::test]
async fn a_run_above_the_memory_budget_runs_and_one_above_the_machine_is_refused() {
    let Some(server) = server() else { return };
    let created = server
        .post("/api/problems", json!({"slug": "greedy"}))
        .await
        .json();
    let meta = std::path::Path::new(created["path"].as_str().unwrap()).join("meta.toml");
    let text = fs::read_to_string(&meta).unwrap();
    assert!(text.contains("memory_mb = 256"), "{text}");
    let needs = |mb: u32| {
        let text = text.replace("memory_mb = 256", &format!("memory_mb = {mb}"));
        fs::write(&meta, text).unwrap();
        server.post("/api/runs", json!({"slug": "greedy", "code": ""}))
    };

    // This 8 GB machine budgets 2 GB for runs, and keeps 2 GB for itself.
    let answer = needs(6144).await;
    assert_eq!(answer.status, StatusCode::ACCEPTED, "{}", answer.text);
    let answer = needs(6145).await;
    assert_eq!(
        answer.status,
        StatusCode::UNPROCESSABLE_ENTITY,
        "{}",
        answer.text
    );
    assert_eq!(answer.code(), "run_too_big");
}

/// Runs or submits `code` with an optional elapsed time and returns its `finished` event.
async fn finish_with(
    server: &Server,
    path: &str,
    slug: &str,
    code: &str,
    elapsed_seconds: Option<u64>,
) -> Value {
    let mut body = json!({"slug": slug, "code": code});
    if let Some(seconds) = elapsed_seconds {
        body["elapsed_seconds"] = json!(seconds);
    }
    let answer = server.post(path, body).await;
    assert_eq!(answer.status, StatusCode::ACCEPTED, "{}", answer.text);
    let id = answer.json()["id"].as_u64().unwrap();
    server.events(id).await.pop().unwrap().data
}

#[tokio::test]
async fn a_solve_time_is_kept_for_an_accepted_submit_alone() {
    let Some(server) = server() else { return };
    let times = "/api/problems/two-sum/solve-times";

    // A negative time, and one a timer left running for more than a week, are refused before a
    // run is queued.
    for elapsed in [
        json!(-1),
        json!(morecode_core::store::MAX_SOLVE_TIME_SECONDS + 1),
    ] {
        let answer = server
            .post(
                "/api/submissions",
                json!({"slug": "two-sum", "code": TWO_SUM, "elapsed_seconds": elapsed}),
            )
            .await;
        assert_eq!(
            answer.status,
            StatusCode::UNPROCESSABLE_ENTITY,
            "{elapsed}: {}",
            answer.text
        );
        assert_eq!(answer.code(), "invalid_body", "{elapsed}");
    }
    assert_eq!(server.read("/api/submissions").await, json!([]));

    // An accepted Submit without a time adds no solve time, as before.
    let plain = finish_with(&server, "/api/submissions", "two-sum", TWO_SUM, None).await;
    assert_eq!(plain["verdict"], "accepted");
    assert_eq!(server.read(times).await, json!({"times": [], "best": null}));

    // A failed Submit with one, and an accepted Run with one, keep none.
    let failed = finish_with(&server, "/api/submissions", "two-sum", FIRST_TWO, Some(300)).await;
    assert_eq!(failed["verdict"], "wrong_answer");
    let ran = finish_with(&server, "/api/runs", "two-sum", TWO_SUM, Some(300)).await;
    assert_eq!(ran["verdict"], "accepted");
    assert_eq!(server.read(times).await, json!({"times": [], "best": null}));
    let failed_id = failed["submission"].as_i64().unwrap();
    assert_eq!(
        server.read(&format!("/api/submissions/{failed_id}")).await["solve_time_seconds"],
        Value::Null
    );

    // Accepted ones store it, oldest first; the best is the smallest, the earliest on a tie.
    let slow = finish_with(&server, "/api/submissions", "two-sum", TWO_SUM, Some(300)).await;
    let fast = finish_with(&server, "/api/submissions", "two-sum", TWO_SUM, Some(120)).await;
    let same = finish_with(&server, "/api/submissions", "two-sum", TWO_SUM, Some(120)).await;
    let ids: Vec<i64> = [&slow, &fast, &same]
        .iter()
        .map(|finished| finished["submission"].as_i64().unwrap())
        .collect();
    let found = server.read(times).await;
    let recorded: Vec<(i64, u64)> = found["times"]
        .as_array()
        .unwrap()
        .iter()
        .map(|time| {
            (
                time["submission"].as_i64().unwrap(),
                time["seconds"].as_u64().unwrap(),
            )
        })
        .collect();
    assert_eq!(recorded, [(ids[0], 300), (ids[1], 120), (ids[2], 120)]);
    let dates: Vec<i64> = found["times"]
        .as_array()
        .unwrap()
        .iter()
        .map(|time| time["created_at"].as_i64().unwrap())
        .collect();
    assert!(dates.is_sorted(), "oldest first: {dates:?}");
    assert_eq!(found["best"]["submission"], ids[1]);
    assert_eq!(found["best"]["seconds"], 120);
    assert_eq!(found["best"]["created_at"], dates[1]);
    assert_eq!(
        server.read(&format!("/api/submissions/{}", ids[1])).await["solve_time_seconds"],
        120
    );
}
