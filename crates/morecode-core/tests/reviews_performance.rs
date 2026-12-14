//! What is due reads the whole history and stays quick: 152 solved problems and 10,000 submissions
//! with long code. In a binary of its own, so that no other test competes with it for the
//! processor; a debug build's budget is only a guard against reading the code or the cases.

mod catalog_common;

use std::time::{Duration, Instant};

use catalog_common::{Spec, World, spec, write_pack};
use morecode_core::store::{CaseResult, Mode, NewSubmission};
use morecode_core::{progress, reviews};

#[test]
fn the_queue_over_10_000_submissions_takes_under_20_ms() {
    const BUDGET: Duration = if cfg!(debug_assertions) {
        Duration::from_millis(200)
    } else {
        Duration::from_millis(20)
    };
    const PROBLEMS: usize = 152;
    let world = World::new_for_timing();
    let specs: Vec<Spec> = (0..PROBLEMS)
        .map(|at| spec(&format!("problem-{at:03}"), &format!("Problem {at}")))
        .collect();
    write_pack(&world.user(), "bulk", &specs);
    let catalog = world.load();
    // Longer than a page of the database, so a read of it would show.
    let code = "x = 1\n".repeat(2000);
    let case = CaseResult {
        name: "pack:1".into(),
        verdict: "accepted".into(),
        input: Some("[1]".repeat(1000)),
        ..CaseResult::default()
    };
    for at in 0..10_000 {
        let solved = at >= 10_000 - PROBLEMS;
        let new = NewSubmission {
            slug: specs[at % PROBLEMS].slug.clone(),
            language: progress::LANGUAGE.into(),
            mode: if solved || at % 3 > 0 {
                Mode::Submit
            } else {
                Mode::Run
            },
            code: code.clone(),
            verdict: if solved {
                progress::ACCEPTED
            } else {
                "wrong_answer"
            }
            .into(),
            passed: 1,
            total: 1,
            runtime_ns: Some(1),
            memory_kb: None,
            ref_ratio: None,
            error: None,
            elapsed_seconds: None,
        };
        progress::record_submission(&world.store, &new, std::slice::from_ref(&case)).unwrap();
    }
    let mut times: Vec<Duration> = (0..21)
        .map(|_| {
            let started = Instant::now();
            let queue = reviews::queue(&world.store, &catalog).unwrap();
            assert_eq!(queue.today.len() + queue.coming.len(), PROBLEMS);
            started.elapsed()
        })
        .collect();
    times.sort();
    let median = times[times.len() / 2];
    println!("152 solved, 10,000 submissions: median {median:?}");
    assert!(median < BUDGET, "median {median:?}");
}
