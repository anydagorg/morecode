//! A Submit through the server, judged against the reference solution run beside it.

mod common;

use common::{TWO_SUM, server, starter_pack};
use serde_json::{Value, json};

/// Two Sum that answers correctly after `what`.
fn two_sum_after(what: &str) -> String {
    let code = TWO_SUM.replacen("):\n", &format!("):\n        {what}\n"), 1);
    assert_ne!(code, TWO_SUM, "{TWO_SUM}");
    code
}

#[tokio::test]
async fn the_reference_is_accepted_and_its_ratio_kept() {
    let Some(server) = server() else { return };
    let slug = "trapping-rain-water";
    let reference = std::fs::read_to_string(
        starter_pack()
            .join("problems")
            .join(slug)
            .join("reference.py"),
    )
    .unwrap();
    let finished = server.finish("/api/submissions", slug, &reference).await;
    assert_eq!(finished["verdict"], "accepted", "{finished}");
    let compared = &finished["comparison"];
    let ratio = compared["ratio"].as_f64().expect("compared");
    assert!(ratio > 0.2 && ratio < 5.0, "{ratio}");
    assert_eq!(finished["ref_ratio"], compared["ratio"]);
    assert_eq!(compared["time_factor"], 50.0);
    assert_eq!(compared["extra_memory_bytes"], 100 << 20);
    assert_eq!(compared["stopped"], false);
    assert!(compared["reference_runtime_ns"].as_u64().unwrap() > 0);

    let id = finished["submission"].as_i64().unwrap();
    let detail = server.read(&format!("/api/submissions/{id}")).await;
    assert_eq!(detail["ref_ratio"], finished["ref_ratio"], "{detail}");
    let listed = server.read(&format!("/api/submissions?slug={slug}")).await;
    assert_eq!(listed[0]["ref_ratio"], finished["ref_ratio"], "{listed}");

    // A Run is compared with nothing.
    let finished = server.finish("/api/runs", "two-sum", TWO_SUM).await;
    assert_eq!(finished["verdict"], "accepted", "{finished}");
    assert_eq!(finished["comparison"], Value::Null);
    assert_eq!(finished["ref_ratio"], Value::Null);
}

#[tokio::test]
async fn a_solution_that_works_but_is_too_slow_does_not_solve_the_problem() {
    let Some(server) = server() else { return };
    let slow = two_sum_after("sum(range(5_000_000))");
    let body = json!({"slug": "two-sum", "code": slow, "elapsed_seconds": 90});
    let queued = server.post("/api/submissions", body).await.json();
    let events = server.events(queued["id"].as_u64().unwrap()).await;
    let steps: Vec<&Value> = events
        .iter()
        .filter(|event| event.name == "step")
        .map(|event| &event.data["step"])
        .collect();
    assert_eq!(steps, ["reference", "solution", "comparing"]);
    let finished = &events.last().unwrap().data;
    assert_eq!(finished["verdict"], "too_slow", "{finished}");
    assert_eq!(finished["passed"], finished["total"]);
    assert_eq!(finished["failed_case"], Value::Null);
    assert_eq!(finished["comparison"]["too_slow"], true);

    // In the history, with its ratio; but not solved, and with no solve time.
    let id = finished["submission"].as_i64().unwrap();
    let detail = server.read(&format!("/api/submissions/{id}")).await;
    assert_eq!(detail["verdict"], "too_slow", "{detail}");
    assert_eq!(detail["ref_ratio"], finished["ref_ratio"]);
    assert_eq!(detail["elapsed_seconds"], Value::Null);
    let problem = server.read("/api/problems/two-sum").await;
    assert_eq!(problem["status"], "attempted");
    let times = server.read("/api/problems/two-sum/solve-times").await;
    assert_eq!(times["times"], json!([]), "{times}");

    let finished = server.finish("/api/submissions", "two-sum", TWO_SUM).await;
    assert_eq!(finished["verdict"], "accepted", "{finished}");
    let problem = server.read("/api/problems/two-sum").await;
    assert_eq!(problem["status"], "solved");
}

#[tokio::test]
async fn a_solution_stopped_by_the_time_limit_shows_what_it_had_reached() {
    let Some(server) = server() else { return };
    let endless = two_sum_after("while True: pass");
    let finished = server.finish("/api/submissions", "two-sum", &endless).await;
    assert_eq!(finished["verdict"], "time_limit", "{finished}");
    assert_eq!(finished["comparison"]["stopped"], true, "{finished}");
    assert_eq!(finished["comparison"]["too_slow"], true);
    // What it would have taken is not known, so the history keeps no ratio.
    assert_eq!(finished["ref_ratio"], Value::Null);
}
