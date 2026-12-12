//! The acceptance tests of progress, drafts, stars, custom cases and time spent. Every test works
//! in its own temporary directory.

mod catalog_common;
mod deep;

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::{Arc, Barrier};
use std::thread;

use catalog_common::{spec, write, write_pack};
use morecode_core::catalog::{Catalog, PackDirs};
use morecode_core::progress::{self, CaseError, CaseSource, EditorCode, RunCases};
use morecode_core::store::{
    CaseOrigin, CaseResult, Clock, DataDir, ManualClock, Mode, NewSubmission, Progress, Status,
    Store,
};
use morecode_judge::pack::Problem;
use proptest::prelude::*;
use serde_json::{Value as Json, json};
use tempfile::TempDir;

const START_MS: i64 = 1_796_860_800_000;

/// A data directory with the user pack `local`: `double` and `triple`, both `double(n: int)` with
/// the cases `n -> 2n` for 1 to 4.
struct World {
    tmp: TempDir,
    clock: Arc<ManualClock>,
    store: Store,
    catalog: Catalog,
}

fn open(root: &Path, clock: &Arc<ManualClock>) -> Store {
    Store::open_with_clock(DataDir::new(root), clock.clone()).unwrap()
}

fn user_catalog(store: &Store) -> Catalog {
    let dirs = PackDirs {
        bundled: None,
        user: store.data_dir().packs_dir(),
    };
    Catalog::load(dirs, store).unwrap()
}

impl World {
    fn new() -> Self {
        let tmp = TempDir::new().unwrap();
        let clock = Arc::new(ManualClock::new(START_MS));
        let store = open(tmp.path(), &clock);
        write_pack(
            &store.data_dir().packs_dir(),
            "local",
            &[spec("double", "Double"), spec("triple", "Triple")],
        );
        let catalog = user_catalog(&store);
        Self {
            tmp,
            clock,
            store,
            catalog,
        }
    }

    /// Close the store and open it again, as a restart does.
    fn reopen(&mut self) {
        // A stand-in, so that the old connection is closed before the new one opens.
        let elsewhere = open(&self.tmp.path().join("elsewhere"), &self.clock);
        drop(std::mem::replace(&mut self.store, elsewhere));
        self.store = open(self.tmp.path(), &self.clock);
        self.catalog = user_catalog(&self.store);
    }

    fn problem(&self, slug: &str) -> Problem {
        self.catalog.problem(slug).unwrap().unwrap()
    }
}

/// The bundled starter pack, for its variety of signatures and checkers.
fn starter(slug: &str) -> Problem {
    let pack = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packs/starter");
    morecode_judge::pack::load_problem(&pack, slug).unwrap()
}

fn submission(slug: &str, mode: Mode, verdict: &str, runtime_ns: Option<u64>) -> NewSubmission {
    NewSubmission {
        slug: slug.into(),
        language: progress::LANGUAGE.into(),
        mode,
        code: format!("# {slug} {verdict}"),
        verdict: verdict.into(),
        passed: 1,
        total: 1,
        runtime_ns,
        memory_kb: Some(9_000),
        ref_ratio: None,
        error: None,
        elapsed_seconds: None,
    }
}

fn accepted(slug: &str, runtime_ns: Option<u64>) -> NewSubmission {
    submission(slug, Mode::Submit, progress::ACCEPTED, runtime_ns)
}

fn record(store: &Store, new: &NewSubmission) -> progress::Recorded {
    progress::record_submission(store, new, &[]).unwrap()
}

fn case(verdict: &str, input: Option<&str>, expected: Option<&str>) -> CaseResult {
    CaseResult {
        name: "pack:1".into(),
        verdict: verdict.into(),
        input: input.map(str::to_owned),
        expected: expected.map(str::to_owned),
        output: Some("5".into()),
        ..CaseResult::default()
    }
}

#[test]
fn status_goes_from_not_started_to_attempted_to_solved_and_stays() {
    let world = World::new();
    let store = &world.store;
    assert_eq!(
        progress::of(store, "double").unwrap(),
        Progress::new("double")
    );

    let run = submission("double", Mode::Run, progress::ACCEPTED, Some(5));
    let after = record(store, &run).progress;
    assert_eq!(
        (after.status, after.best_submission, after.solved_at),
        (Status::Attempted, None, None),
        "an accepted Run does not solve"
    );

    world.clock.advance(10);
    let solved = record(store, &accepted("double", Some(7)));
    assert_eq!(solved.progress.status, Status::Solved);
    assert_eq!(solved.progress.solved_at, Some(START_MS + 10));
    assert_eq!(solved.progress.best_submission, Some(solved.id));

    world.clock.advance(10);
    for new in [
        submission("double", Mode::Submit, "wrong_answer", Some(1)),
        submission("double", Mode::Run, "runtime_error", None),
        accepted("double", Some(100)),
    ] {
        assert_eq!(record(store, &new).progress, solved.progress);
    }
}

#[test]
fn the_best_submission_is_the_fastest_accepted_submit_and_the_earlier_wins_a_tie() {
    let world = World::new();
    let store = &world.store;
    let best = |new: &NewSubmission| record(store, new).progress.best_submission;

    let untimed = record(store, &accepted("double", None)).id;
    assert_eq!(best(&accepted("double", None)), Some(untimed), "a tie");
    let first = record(store, &accepted("double", Some(50)));
    assert_eq!(
        first.progress.best_submission,
        Some(first.id),
        "timed beats untimed"
    );
    assert_eq!(best(&accepted("double", Some(50))), Some(first.id), "a tie");
    assert_eq!(best(&accepted("double", Some(51))), Some(first.id));
    assert_eq!(best(&accepted("double", None)), Some(first.id));
    assert_eq!(
        best(&submission("double", Mode::Submit, "wrong_answer", Some(1))),
        Some(first.id)
    );
    assert_eq!(
        best(&submission(
            "double",
            Mode::Run,
            progress::ACCEPTED,
            Some(1)
        )),
        Some(first.id)
    );
    let faster = record(store, &accepted("double", Some(49)));
    assert_eq!(faster.progress.best_submission, Some(faster.id));
}

#[test]
fn a_submission_that_cannot_be_stored_changes_no_progress() {
    let world = World::new();
    let too_big = CaseResult {
        time_ns: Some(u64::MAX),
        ..CaseResult::default()
    };
    assert!(
        progress::record_submission(&world.store, &accepted("double", Some(1)), &[too_big])
            .is_err()
    );
    assert_eq!(world.store.progress("double").unwrap(), None);
    assert_eq!(progress::history(&world.store, None, None).unwrap(), []);
}

#[test]
fn starring_while_another_connection_records_loses_neither_change() {
    const ROUNDS: usize = 150;
    let tmp = TempDir::new().unwrap();
    let clock = Arc::new(ManualClock::new(START_MS));
    // Open both before the threads start, so the rounds race only on the rows.
    let starring = open(tmp.path(), &clock);
    let recording = open(tmp.path(), &clock);
    let ready = Arc::new(Barrier::new(2));
    let slug = |round: usize| format!("p{round}");

    let other = {
        let ready = ready.clone();
        thread::spawn(move || {
            for round in 0..ROUNDS {
                let slug = slug(round);
                ready.wait();
                progress::set_star(&starring, &slug, true).unwrap();
                progress::add_time_spent(&starring, &slug, 3).unwrap();
                progress::save_draft(&starring, &slug, "x = 1").unwrap();
            }
        })
    };
    for round in 0..ROUNDS {
        let slug = slug(round);
        ready.wait();
        record(&recording, &accepted(&slug, Some(10)));
        record(&recording, &accepted(&slug, Some(5)));
    }
    other.join().unwrap();

    for round in 0..ROUNDS {
        let got = progress::of(&recording, &slug(round)).unwrap();
        assert!(got.starred, "round {round}: the star was lost");
        assert_eq!(got.time_spent_ms, 3_000, "round {round}");
        assert_eq!(got.status, Status::Solved, "round {round}");
        assert!(got.solved_at.is_some() && got.best_submission.is_some());
    }
}

#[test]
fn stars_are_listed_and_change_nothing_else() {
    let world = World::new();
    let store = &world.store;
    let solved = record(store, &accepted("double", Some(1))).progress;
    for slug in ["triple", "double", "gone"] {
        progress::set_star(store, slug, true).unwrap();
    }
    progress::set_star(store, "gone", false).unwrap();
    assert_eq!(progress::starred(store).unwrap(), ["double", "triple"]);
    assert_eq!(
        progress::of(store, "double").unwrap(),
        Progress {
            starred: true,
            ..solved
        }
    );
    assert_eq!(
        progress::of(store, "triple").unwrap().status,
        Status::Todo,
        "a star is not an attempt"
    );
}

#[test]
fn solve_times_keep_only_an_accepted_submits_elapsed_time_oldest_first() {
    let world = World::new();
    let store = &world.store;
    let timed = |mode, verdict, seconds| NewSubmission {
        elapsed_seconds: Some(seconds),
        ..submission("double", mode, verdict, Some(1))
    };

    // A Run, a failed Submit and an accepted Submit without a time all store none.
    record(store, &timed(Mode::Run, progress::ACCEPTED, 300));
    record(store, &timed(Mode::Submit, "wrong_answer", 300));
    record(store, &accepted("double", Some(1)));
    let found = progress::solve_times(store, "double").unwrap();
    assert_eq!(found.times, []);
    assert_eq!(found.best, None);

    world.clock.advance(10);
    let slow = record(store, &timed(Mode::Submit, progress::ACCEPTED, 300)).id;
    world.clock.advance(10);
    let fast = record(store, &timed(Mode::Submit, progress::ACCEPTED, 120)).id;
    world.clock.advance(10);
    let same = record(store, &timed(Mode::Submit, progress::ACCEPTED, 120)).id;

    let found = progress::solve_times(store, "double").unwrap();
    assert_eq!(
        found
            .times
            .iter()
            .map(|time| (time.submission, time.seconds, time.created_at))
            .collect::<Vec<_>>(),
        [
            (slow, 300, START_MS + 10),
            (fast, 120, START_MS + 20),
            (same, 120, START_MS + 30),
        ]
    );
    assert_eq!(
        found.best.map(|time| time.submission),
        Some(fast),
        "the smallest, and the earliest on a tie"
    );
    assert_eq!(
        store.submission(fast).unwrap().unwrap().solve_time_seconds,
        Some(120),
        "the history answers it too"
    );
}

#[test]
fn an_absurd_solve_time_is_refused_and_stores_nothing() {
    let world = World::new();
    let too_long = NewSubmission {
        elapsed_seconds: Some(morecode_core::store::MAX_SOLVE_TIME_SECONDS + 1),
        ..accepted("double", Some(1))
    };
    assert!(matches!(
        progress::record_submission(&world.store, &too_long, &[]),
        Err(morecode_core::store::StoreError::Invalid {
            field: "elapsed_seconds",
            ..
        })
    ));
    assert_eq!(progress::history(&world.store, None, None).unwrap(), []);
}

#[test]
fn time_spent_adds_up_and_saturates() {
    let world = World::new();
    let store = &world.store;
    assert_eq!(progress::time_spent(store, "double").unwrap(), 0);
    assert_eq!(progress::add_time_spent(store, "double", 30).unwrap(), 30);
    assert_eq!(progress::add_time_spent(store, "double", 0).unwrap(), 30);
    assert_eq!(progress::add_time_spent(store, "double", 12).unwrap(), 42);
    assert_eq!(progress::time_spent(store, "double").unwrap(), 42);
    assert_eq!(
        progress::of(store, "double").unwrap().status,
        Status::Todo,
        "the timer is not an attempt"
    );

    let most = i64::MAX as u64 / 1_000;
    assert_eq!(
        progress::add_time_spent(store, "double", u64::MAX).unwrap(),
        most
    );
    assert_eq!(
        progress::add_time_spent(store, "double", u64::MAX).unwrap(),
        most
    );
    assert_eq!(progress::add_time_spent(store, "double", 1).unwrap(), most);
}

#[test]
fn drafts_fall_back_to_the_starter_and_reset_to_it() {
    let world = World::new();
    let (store, catalog) = (&world.store, &world.catalog);
    let starter = EditorCode {
        code: world.problem("double").starter,
        saved_at: None,
    };
    let load = || progress::load_draft(store, catalog, "double").unwrap();
    assert_eq!(load(), Some(starter.clone()));

    progress::save_draft(store, "double", "mine").unwrap();
    assert_eq!(
        load(),
        Some(EditorCode {
            code: "mine".into(),
            saved_at: Some(START_MS),
        })
    );
    assert_eq!(
        store.progress("double").unwrap(),
        None,
        "a draft is not an attempt"
    );

    let reset = progress::reset_draft(store, catalog, "double").unwrap();
    assert_eq!(reset.as_deref(), Some(starter.code.as_str()));
    assert_eq!(load(), Some(starter));

    assert_eq!(progress::load_draft(store, catalog, "gone").unwrap(), None);
    progress::save_draft(store, "gone", "kept").unwrap();
    assert_eq!(progress::reset_draft(store, catalog, "gone").unwrap(), None);
    let gone = progress::load_draft(store, catalog, "gone")
        .unwrap()
        .unwrap();
    assert_eq!(gone.code, "kept");
}

#[test]
fn history_lists_newest_first_and_a_submission_comes_with_its_code_and_cases() {
    let world = World::new();
    let store = &world.store;
    let cases = [case("wrong_answer", Some("[1]"), Some("2"))];
    let first = progress::record_submission(
        store,
        &submission("double", Mode::Run, "wrong_answer", None),
        &cases,
    )
    .unwrap()
    .id;
    let second = record(store, &accepted("triple", Some(1))).id;

    let ids = |slug, limit| -> Vec<i64> {
        progress::history(store, slug, limit)
            .unwrap()
            .iter()
            .map(|s| s.id)
            .collect()
    };
    assert_eq!(ids(None, None), [second, first]);
    assert_eq!(ids(None, Some(1)), [second]);
    assert_eq!(ids(Some("double"), None), [first]);

    let detail = progress::submission(store, first).unwrap().unwrap();
    assert_eq!(detail.submission.code, "# double wrong_answer");
    assert_eq!(detail.cases, cases);
    assert_eq!(progress::submission(store, second + 1).unwrap(), None);
}

fn sources(run: &RunCases) -> Vec<CaseSource> {
    run.cases.iter().map(|c| c.source).collect()
}

#[test]
fn a_kept_case_is_used_by_the_next_run() {
    let mut world = World::new();
    let problem = world.problem("double");
    let before = progress::run_cases(&world.store, &problem).unwrap();
    assert_eq!(
        sources(&before),
        [
            CaseSource::Pack(1),
            CaseSource::Pack(2),
            CaseSource::Pack(3)
        ]
    );
    assert_eq!(before.cases[1].args, [json!(2)]);
    assert_eq!(before.cases[1].expected, Some(json!(4)));

    // A Submit that stopped at a case the examples do not have.
    let run = progress::record_submission(
        &world.store,
        &submission("double", Mode::Submit, "wrong_answer", None),
        &[
            case(progress::ACCEPTED, Some("[1]"), Some("2")),
            case("wrong_answer", Some("[4]"), Some("8")),
        ],
    )
    .unwrap();
    let kept = progress::keep_case(&world.store, &problem, run.id, 1).unwrap();
    let typed = progress::add_case(&world.store, &problem, &[json!(9)], None).unwrap();

    world.reopen();
    let next = progress::run_cases(&world.store, &world.problem("double")).unwrap();
    assert_eq!(
        sources(&next),
        [
            CaseSource::Pack(1),
            CaseSource::Pack(2),
            CaseSource::Pack(3),
            CaseSource::Custom(kept),
            CaseSource::Custom(typed),
        ]
    );
    assert_eq!(next.cases[3].args, [json!(4)]);
    assert_eq!(next.cases[3].expected, Some(json!(8)));
    assert_eq!(next.cases[4].expected, None);
    assert_eq!(next.skipped, []);

    let listed = progress::custom_cases(&world.store, "double").unwrap();
    assert_eq!(listed[0].origin, CaseOrigin::Kept);
    assert_eq!(listed[0].source_submission, Some(run.id));
    assert_eq!(listed[0].input, "[4]");
    assert_eq!(listed[1].origin, CaseOrigin::Typed);

    assert!(!progress::delete_case(&world.store, "triple", kept).unwrap());
    assert!(progress::delete_case(&world.store, "double", kept).unwrap());
    let last = progress::run_cases(&world.store, &world.problem("double")).unwrap();
    assert_eq!(last.cases.len(), 4);
    assert_eq!(CaseSource::Pack(1).name(), "pack:1");
    assert_eq!(CaseSource::Custom(7).name(), "custom:7");
}

#[test]
fn only_a_failing_case_with_its_input_can_be_kept() {
    let world = World::new();
    let problem = world.problem("double");
    let id = progress::record_submission(
        &world.store,
        &submission("double", Mode::Run, "wrong_answer", None),
        &[
            case(progress::ACCEPTED, Some("[1]"), Some("2")),
            case("wrong_answer", None, None),
            case("wrong_answer", Some("not json"), None),
            case("wrong_answer", Some("[\"a\"]"), Some("2")),
            // The run computed no expected value: keep the input alone.
            case("runtime_error", Some("[5]"), None),
        ],
    )
    .unwrap()
    .id;
    let keep = |problem: &Problem, submission, index| {
        progress::keep_case(&world.store, problem, submission, index)
    };

    assert!(matches!(
        keep(&problem, id, 0),
        Err(CaseError::Passed { .. })
    ));
    assert!(matches!(
        keep(&problem, id, 1),
        Err(CaseError::NoInput { .. })
    ));
    assert!(matches!(keep(&problem, id, 2), Err(CaseError::Invalid(_))));
    assert!(matches!(keep(&problem, id, 3), Err(CaseError::Invalid(_))));
    assert!(matches!(
        keep(&problem, id, 5),
        Err(CaseError::NoCase { .. })
    ));
    assert!(matches!(
        keep(&problem, id + 1, 0),
        Err(CaseError::NoSubmission { .. })
    ));
    assert!(matches!(
        keep(&world.problem("triple"), id, 4),
        Err(CaseError::NoSubmission { .. })
    ));
    assert_eq!(progress::custom_cases(&world.store, "double").unwrap(), []);

    keep(&problem, id, 4).unwrap();
    let listed = progress::custom_cases(&world.store, "double").unwrap();
    assert_eq!(listed[0].input, "[5]");
    assert_eq!(listed[0].expected, None);
}

#[test]
fn a_case_that_does_not_fit_the_signature_is_refused_at_the_door() {
    let world = World::new();
    let two_sum = starter("two-sum");
    let refused = |args: &[Json], expected: Option<Json>| -> Vec<String> {
        match progress::add_case(&world.store, &two_sum, args, expected.as_ref()) {
            Err(CaseError::Invalid(reasons)) => reasons,
            other => panic!("not refused: {other:?}"),
        }
    };
    assert_eq!(
        refused(&[json!([1, 2])], None),
        ["has 1 argument but the signature takes 2 (nums, target)"]
    );
    assert_eq!(
        refused(&[json!([1, "2"]), json!(3.5)], Some(json!("x"))),
        [
            "args[0] (`nums`, list[int]): at [1]: expected int, found a string",
            "args[1] (`target`, int): expected int, found a float",
            "expected (list[int]): expected list[int], found a string",
        ]
    );
    assert_eq!(refused(&[json!([1]), json!(1)], Some(Json::Null)).len(), 1);
    assert_eq!(progress::custom_cases(&world.store, "two-sum").unwrap(), []);
}

#[test]
fn an_expected_node_must_name_one_node_of_its_tree() {
    let world = World::new();
    let pack = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../morecode-judge/tests/fixtures/node-identity");
    let ancestor = morecode_judge::pack::load_problem(&pack, "bst-ancestor").unwrap();
    let tree = json!([6, 2, 8, 0, 4, 7, 9]);
    let add = |expected: Json| {
        progress::add_case(
            &world.store,
            &ancestor,
            &[tree.clone(), json!(2), json!(8)],
            Some(&expected),
        )
    };
    match add(json!(99)) {
        Err(CaseError::Invalid(reasons)) => assert_eq!(
            reasons,
            ["expected (TreeNode in root): 99 is not the value of a node of `root`"]
        ),
        other => panic!("not refused: {other:?}"),
    }
    add(json!(6)).unwrap();
}

#[test]
fn a_custom_checker_without_expected_refuses_a_case_without_one() {
    let world = World::new();
    let slug = "remove-duplicates-from-sorted-array";
    let args = [json!([1, 1])];

    // The starter's check.py derives it, so the case is taken and run without one.
    let derives = starter(slug);
    let id = progress::add_case(&world.store, &derives, &args, None).unwrap();

    let mut cannot = derives.clone();
    cannot.check = Some("def check(args, after, returned, expected):\n    return None\n".into());
    let reason = format!(
        "expected: the custom checker of `{slug}` needs one, as its check.py has no `expected` \
         to derive it"
    );
    let refused = |result: Result<i64, CaseError>| match result {
        Err(CaseError::Invalid(reasons)) => assert_eq!(reasons, [reason.as_str()]),
        other => panic!("not refused: {other:?}"),
    };
    refused(progress::add_case(&world.store, &cannot, &args, None));

    // A failing case recorded without an expected value cannot be kept either.
    let recorded = progress::record_submission(
        &world.store,
        &submission(slug, Mode::Run, "internal_error", None),
        &[case("internal_error", Some("[[1,1]]"), None)],
    )
    .unwrap();
    refused(progress::keep_case(&world.store, &cannot, recorded.id, 0));

    // The case added while the pack could derive one is not run once it cannot.
    let run = progress::run_cases(&world.store, &cannot).unwrap();
    assert_eq!(run.skipped.len(), 1);
    assert_eq!((run.skipped[0].id, &run.skipped[0].reason), (id, &reason));
    assert_eq!(progress::custom_cases(&world.store, slug).unwrap().len(), 1);

    // With a value of its own, it is taken.
    progress::add_case(&world.store, &cannot, &args, Some(&json!([1]))).unwrap();
}

#[test]
fn cases_are_stored_in_canonical_form() {
    let world = World::new();
    let stored = |slug: &str, args: &[Json], expected: Json| -> (String, Option<String>) {
        let problem = starter(slug);
        let id = progress::add_case(&world.store, &problem, args, Some(&expected)).unwrap();
        let case = progress::custom_cases(&world.store, slug)
            .unwrap()
            .into_iter()
            .find(|c| c.id == id)
            .unwrap();
        (case.input, case.expected)
    };
    let text = |input: &str, expected: &str| (input.to_owned(), Some(expected.to_owned()));

    assert_eq!(
        stored(
            "maximum-depth-of-binary-tree",
            &[json!([1, 2, null])],
            json!(2)
        ),
        text("[[1,2]]", "2")
    );
    assert_eq!(
        stored(
            "median-of-two-sorted-arrays",
            &[json!([1]), json!([3])],
            json!(2)
        ),
        text("[[1],[3]]", "2.0")
    );
    // In place: `expected` is the argument after the call.
    assert_eq!(
        stored("sort-colors", &[json!([2, 0])], json!([0, 2])),
        text("[[2,0]]", "[0,2]")
    );
    // The custom checker's `expected` is any JSON, kept as given.
    assert_eq!(
        stored(
            "remove-duplicates-from-sorted-array",
            &[json!([1, 1])],
            json!({"k": 1})
        ),
        text("[[1,1]]", r#"{"k":1}"#)
    );
}

#[test]
fn a_case_the_problem_outgrew_is_skipped_by_a_run() {
    let world = World::new();
    let id = progress::add_case(&world.store, &world.problem("double"), &[json!(9)], None).unwrap();
    let meta = world.store.data_dir().packs_dir();
    let meta = meta.join("local/problems/double/meta.toml");
    let text = std::fs::read_to_string(&meta).unwrap();
    write(
        meta,
        &text.replace(r#"type = "int""#, r#"type = "list[int]""#),
    );
    for n in 1..=4 {
        write(
            world
                .store
                .data_dir()
                .packs_dir()
                .join(format!("local/problems/double/tests/{n:03}.json")),
            "{\"args\": [[1]], \"expected\": 2}",
        );
    }

    let run = progress::run_cases(&world.store, &world.problem("double")).unwrap();
    assert_eq!(run.cases.len(), 3, "the examples still run");
    assert_eq!(run.skipped.len(), 1);
    assert_eq!(run.skipped[0].id, id);
    assert!(run.skipped[0].reason.contains("expected list[int]"));
    assert_eq!(
        progress::custom_cases(&world.store, "double")
            .unwrap()
            .len(),
        1,
        "it is not deleted"
    );
}

// The state machine: what is recorded for a problem against a model of the rules.

const SLUGS: [&str; 2] = ["double", "triple"];

#[derive(Debug, Clone)]
enum Op {
    Record {
        slug: usize,
        submit: bool,
        verdict: &'static str,
        runtime_ns: Option<u64>,
    },
    Star(usize, bool),
    SaveDraft(usize, String),
    ResetDraft(usize),
    AddTime(usize, u64),
    AddCase(usize, i64),
    KeepCase(usize),
    DeleteCase(usize),
    Reopen,
}

fn ops() -> impl Strategy<Value = Vec<Op>> {
    let slug = 0..SLUGS.len();
    let verdict = prop_oneof![
        3 => Just(progress::ACCEPTED),
        1 => Just("wrong_answer"),
        1 => Just("time_limit_exceeded"),
        1 => Just("cancelled"),
    ];
    let record = (
        slug.clone(),
        any::<bool>(),
        verdict,
        proptest::option::of(0u64..5),
    )
        .prop_map(|(slug, submit, verdict, runtime_ns)| Op::Record {
            slug,
            submit,
            verdict,
            runtime_ns,
        });
    let seconds = prop_oneof![4 => 0u64..1_000, 1 => Just(u64::MAX)];
    let op = prop_oneof![
        5 => record,
        2 => (slug.clone(), any::<bool>()).prop_map(|(s, on)| Op::Star(s, on)),
        1 => (slug.clone(), "[a-z]{0,8}").prop_map(|(s, code)| Op::SaveDraft(s, code)),
        1 => slug.clone().prop_map(Op::ResetDraft),
        2 => (slug.clone(), seconds).prop_map(|(s, n)| Op::AddTime(s, n)),
        1 => (slug.clone(), any::<i64>()).prop_map(|(s, n)| Op::AddCase(s, n)),
        1 => slug.clone().prop_map(Op::KeepCase),
        1 => slug.prop_map(Op::DeleteCase),
        1 => Just(Op::Reopen),
    ];
    proptest::collection::vec(op, 1..40)
}

#[derive(Debug, Default)]
struct Model {
    attempted: bool,
    solved_at: Option<i64>,
    /// The id and runtime of every accepted Submit, in order.
    accepted: Vec<(i64, Option<u64>)>,
    starred: bool,
    time_ms: u64,
    draft: Option<String>,
    history: Vec<i64>,
    /// Custom cases: id and input.
    cases: BTreeMap<i64, String>,
}

impl Model {
    fn status(&self) -> Status {
        match (self.solved_at, self.attempted) {
            (Some(_), _) => Status::Solved,
            (None, true) => Status::Attempted,
            (None, false) => Status::Todo,
        }
    }

    fn best(&self) -> Option<i64> {
        self.accepted
            .iter()
            .min_by_key(|&&(id, runtime)| (runtime.unwrap_or(u64::MAX), id))
            .map(|&(id, _)| id)
    }
}

fn check(world: &World, models: &[Model]) -> Result<(), TestCaseError> {
    let store = &world.store;
    let mut starred = Vec::new();
    for (slug, model) in SLUGS.into_iter().zip(models) {
        let got = progress::of(store, slug).unwrap();
        prop_assert_eq!(got.status, model.status(), "{}", slug);
        prop_assert_eq!(got.solved_at, model.solved_at, "{}", slug);
        prop_assert_eq!(got.best_submission, model.best(), "{}", slug);
        prop_assert_eq!(got.starred, model.starred, "{}", slug);
        prop_assert_eq!(got.time_spent_ms, model.time_ms, "{}", slug);

        let draft = progress::load_draft(store, &world.catalog, slug)
            .unwrap()
            .unwrap();
        match &model.draft {
            Some(code) => prop_assert_eq!(&draft.code, code),
            None => prop_assert_eq!(draft.saved_at, None),
        }
        let history: Vec<i64> = progress::history(store, Some(slug), None)
            .unwrap()
            .iter()
            .rev()
            .map(|s| s.id)
            .collect();
        prop_assert_eq!(&history, &model.history);
        let cases: BTreeMap<i64, String> = progress::custom_cases(store, slug)
            .unwrap()
            .into_iter()
            .map(|c| (c.id, c.input))
            .collect();
        prop_assert_eq!(&cases, &model.cases);
        if model.starred {
            starred.push(slug.to_owned());
        }
    }
    prop_assert_eq!(progress::starred(store).unwrap(), starred);
    Ok(())
}

fn apply(world: &mut World, models: &mut [Model], op: Op) {
    match op {
        Op::Record {
            slug,
            submit,
            verdict,
            runtime_ns,
        } => {
            let mode = if submit { Mode::Submit } else { Mode::Run };
            let new = submission(SLUGS[slug], mode, verdict, runtime_ns);
            // A failing case, so that `KeepCase` has something to keep.
            let failing = case("wrong_answer", Some("[7]"), Some("14"));
            let id = progress::record_submission(&world.store, &new, &[failing])
                .unwrap()
                .id;
            let model = &mut models[slug];
            model.attempted = true;
            model.history.push(id);
            if submit && verdict == progress::ACCEPTED {
                model.solved_at.get_or_insert(world.clock.now_ms());
                model.accepted.push((id, runtime_ns));
            }
        }
        Op::Star(slug, on) => {
            progress::set_star(&world.store, SLUGS[slug], on).unwrap();
            models[slug].starred = on;
        }
        Op::SaveDraft(slug, code) => {
            progress::save_draft(&world.store, SLUGS[slug], &code).unwrap();
            models[slug].draft = Some(code);
        }
        Op::ResetDraft(slug) => {
            progress::reset_draft(&world.store, &world.catalog, SLUGS[slug]).unwrap();
            models[slug].draft = None;
        }
        Op::AddTime(slug, seconds) => {
            progress::add_time_spent(&world.store, SLUGS[slug], seconds).unwrap();
            let max = i64::MAX as u64;
            let model = &mut models[slug];
            model.time_ms = (model.time_ms + seconds.saturating_mul(1_000).min(max)).min(max);
        }
        Op::AddCase(slug, n) => {
            let problem = world.problem(SLUGS[slug]);
            let id = progress::add_case(&world.store, &problem, &[json!(n)], None).unwrap();
            models[slug].cases.insert(id, format!("[{n}]"));
        }
        Op::KeepCase(slug) => {
            if let Some(&submission) = models[slug].history.last() {
                let problem = world.problem(SLUGS[slug]);
                let id = progress::keep_case(&world.store, &problem, submission, 0).unwrap();
                models[slug].cases.insert(id, "[7]".to_owned());
            }
        }
        Op::DeleteCase(slug) => {
            if let Some((id, _)) = models[slug].cases.pop_first() {
                assert!(progress::delete_case(&world.store, SLUGS[slug], id).unwrap());
            }
        }
        Op::Reopen => world.reopen(),
    }
}

proptest! {
    #![proptest_config(deep::cases(48))]

    #[test]
    fn any_sequence_keeps_the_rules_and_survives_reopening(ops in ops()) {
        let mut world = World::new();
        let mut models = [Model::default(), Model::default()];
        for op in ops {
            let before: Vec<Status> = models.iter().map(Model::status).collect();
            world.clock.advance(1);
            apply(&mut world, &mut models, op);
            check(&world, &models)?;
            for (slug, was) in SLUGS.into_iter().zip(before) {
                let now = progress::of(&world.store, slug).unwrap().status;
                if was == Status::Solved {
                    prop_assert_eq!(now, Status::Solved, "{} moved back", slug);
                }
                if was == Status::Attempted {
                    prop_assert_ne!(now, Status::Todo, "{} moved back", slug);
                }
            }
        }
        world.reopen();
        check(&world, &models)?;
    }
}

proptest! {
    #![proptest_config(deep::cases(64))]

    /// The best solve time is the smallest one, and the earliest of its ties.
    #[test]
    fn the_best_solve_time_is_the_smallest_and_the_earliest_of_its_ties(
        seconds in proptest::collection::vec(0u64..86_400, 0..50)
    ) {
        let world = World::new();
        let store = &world.store;
        let mut ids = Vec::new();
        for (at, seconds) in seconds.iter().enumerate() {
            let new = NewSubmission {
                elapsed_seconds: Some(*seconds),
                ..accepted("double", Some(at as u64))
            };
            ids.push(record(store, &new).id);
        }

        let found = progress::solve_times(store, "double").unwrap();
        let recorded: Vec<(i64, u64)> = found
            .times
            .iter()
            .map(|time| (time.submission, time.seconds))
            .collect();
        let expected: Vec<(i64, u64)> = ids.iter().copied().zip(seconds.iter().copied()).collect();
        prop_assert_eq!(&recorded, &expected, "oldest first");

        let best = seconds
            .iter()
            .copied()
            .enumerate()
            .min_by_key(|&(at, seconds)| (seconds, at))
            .map(|(at, seconds)| (ids[at], seconds));
        prop_assert_eq!(
            found.best.as_ref().map(|time| (time.submission, time.seconds)),
            best
        );
        if let Some((_, smallest)) = best {
            prop_assert!(recorded.iter().all(|&(_, time)| time >= smallest));
        }
    }
}
