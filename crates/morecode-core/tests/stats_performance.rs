//! Stats over 152 solved problems and 10,000 submissions stays quick, and reads neither code nor
//! cases. In a binary of its own, so that no other test competes with it for the processor.
//!
//! The store lives in memory when the machine has `/dev/shm`, so that writing the 10,000 rows
//! before the clock starts does not leave the disk busy for the measurement.

use std::time::{Duration, Instant};

use morecode_core::catalog::Subject;
use morecode_core::progress;
use morecode_core::store::{DataDir, Difficulty, IndexProblem, Mode, NewSubmission, Store};
use tempfile::TempDir;

const PROBLEMS: usize = 500;
const SOLVED: usize = 152;
const SUBMISSIONS: usize = 10_000;
const TOPICS: usize = 10;

#[test]
fn stats_over_152_solved_problems_and_10000_submissions_takes_under_the_budget() {
    const BUDGET: Duration = if cfg!(debug_assertions) {
        Duration::from_millis(100)
    } else {
        Duration::from_millis(20)
    };
    let tmp = TempDir::new_in("/dev/shm")
        .or_else(|_| TempDir::new())
        .unwrap();
    let store = Store::open(DataDir::new(tmp.path())).unwrap();
    let problems: Vec<IndexProblem> = (0..PROBLEMS)
        .map(|i| IndexProblem {
            slug: format!("problem-{i:04}"),
            pack: "bulk".into(),
            subject: Subject::Algorithms,
            position: i as u32,
            title: format!("Problem {i}"),
            difficulty: Difficulty::ALL[i % 3],
            limits: "{}".into(),
            hash: "0".into(),
            topics: vec![format!("Topic {}", i % TOPICS)],
        })
        .collect();
    store.replace_index(&problems).unwrap();

    let make = |i: usize, mode: Mode, verdict: &str, elapsed: Option<u64>| NewSubmission {
        slug: format!("problem-{:04}", i),
        language: "python".into(),
        mode,
        code: "class Solution:\n    pass\n".into(),
        verdict: verdict.into(),
        passed: 1,
        total: 1,
        runtime_ns: Some(1_000_000),
        memory_kb: None,
        ref_ratio: None,
        error: None,
        elapsed_seconds: elapsed,
    };
    // 152 solved problems, each with a timed accepted Submit.
    for i in 0..SOLVED {
        store
            .insert_submission(
                &make(i, Mode::Submit, progress::ACCEPTED, Some(60 + i as u64)),
                &[],
            )
            .unwrap();
    }
    // The other 9,848 submissions: Runs, failed Submits, accepted Submits on the solved
    // problems, and no case rows at all (the stats must not read them).
    for i in SOLVED..SUBMISSIONS {
        let slug = i % PROBLEMS;
        let (mode, verdict, elapsed) = match i % 5 {
            0 => (Mode::Run, "wrong_answer", None),
            1 => (Mode::Submit, progress::ACCEPTED, Some(120)),
            2 => (Mode::Submit, "wrong_answer", None),
            3 => (Mode::Submit, "internal_error", None),
            _ => (Mode::Submit, progress::ACCEPTED, None),
        };
        // Only the first 152 problems may be solved.
        let (verdict, elapsed) = if slug < SOLVED {
            (verdict, elapsed)
        } else {
            ("wrong_answer", None)
        };
        store
            .insert_submission(&make(slug, mode, verdict, elapsed), &[])
            .unwrap();
    }

    let stats = progress::stats(&store).unwrap();
    assert_eq!(stats.solved, SOLVED);
    assert_eq!(stats.total, PROBLEMS);
    assert_eq!(stats.weeks.len(), 12);

    let mut times: Vec<Duration> = (0..21)
        .map(|_| {
            let started = Instant::now();
            let stats = progress::stats(&store).unwrap();
            assert_eq!(stats.solved, SOLVED);
            started.elapsed()
        })
        .collect();
    times.sort();
    let median = times[times.len() / 2];
    println!("stats: 152 solved of 500 problems, 10,000 submissions: median {median:?}");
    assert!(median < BUDGET, "median {median:?}");
}
