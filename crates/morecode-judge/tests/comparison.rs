//! A Submit judged next to the reference solution, in the sandbox this machine has: what is
//! accepted, and what works but costs too much.

mod pipeline_common;

use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};

use morecode_judge::Judge;
use morecode_judge::comparison::{TIME_FACTOR, submit_limits};
use morecode_judge::pack::{self, Problem};
use morecode_judge::pipeline::{
    CancelFn, Control, Event, Limits, Mode, Request, Step, Summary, TestCase, Verdict,
};
use pipeline_common::{TWO_SUM, has_cgroup, judge, two_sum};

fn bundled(pack: &str, slug: &str) -> Problem {
    let pack = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packs")
        .join(pack);
    pack::load_problem(&pack, slug).unwrap_or_else(|errors| panic!("{errors:#?}"))
}

/// Submits `code` as the server does: every case, next to the reference.
fn submit_within(judge: &Judge, problem: &Problem, code: &str, limits: Limits) -> Summary {
    let cases = TestCase::all_of(problem);
    let request = Request {
        problem,
        code,
        mode: Mode::Submit,
        cases: &cases,
        limits,
        compare: true,
    };
    judge
        .run(&request, &Control::default(), &mut |_| {})
        .expect("there are cases")
}

fn submit(judge: &Judge, problem: &Problem, code: &str) -> Summary {
    submit_within(judge, problem, code, submit_limits(problem))
}

/// Two Sum that first does `what`.
fn two_sum_after(what: &str) -> String {
    TWO_SUM.replace(
        "        seen = {}\n",
        &format!("        {what}\n        seen = {{}}\n"),
    )
}

#[test]
fn the_reference_itself_is_accepted_at_about_one() {
    let Some(judge) = judge("the_reference_itself_is_accepted_at_about_one") else {
        return;
    };
    let problem = bundled("neetcode-150", "container-with-most-water");
    let summary = submit(judge, &problem, &problem.reference);
    assert_eq!(summary.verdict, Verdict::Accepted, "{summary:?}");
    assert_eq!(summary.not_compared, None);
    let compared = summary.comparison.expect("compared");
    assert!((0.4..2.5).contains(&compared.ratio), "{compared:?}");
    assert!(!compared.faster_approach, "{compared:?}");
    assert_eq!(
        compared.reference_memory_bytes.is_some(),
        has_cgroup(judge),
        "{compared:?}"
    );
}

/// The bug of #300: it was Accepted, as its time limit was 100 ms for each of 48 cases.
#[test]
fn comparing_every_pair_works_but_is_too_slow() {
    let Some(judge) = judge("comparing_every_pair_works_but_is_too_slow") else {
        return;
    };
    let problem = bundled("neetcode-150", "contains-duplicate");
    let code = "\
class Solution:
    def containsDuplicate(self, nums):
        for i in range(len(nums)):
            for j in range(i + 1, len(nums)):
                if nums[i] == nums[j]:
                    return True
        return False
";
    let summary = submit(judge, &problem, code);
    assert_eq!(summary.verdict, Verdict::TooSlow, "{summary:?}");
    assert_eq!(summary.passed, summary.total, "every case was right");
    assert_eq!((summary.failed_case, &summary.error), (None, &None));
    let compared = summary.comparison.expect("compared");
    assert!(compared.ratio > TIME_FACTOR, "{compared:?}");
    assert!(compared.too_slow && !compared.too_much_memory && !compared.faster_approach);
}

#[test]
fn keeping_far_more_than_the_reference_is_too_much_memory() {
    let Some(judge) = judge("keeping_far_more_than_the_reference_is_too_much_memory") else {
        return;
    };
    if !has_cgroup(judge) {
        return pipeline_common::skip("memory", "nothing measures it without the cgroup");
    }
    let problem = two_sum();
    // Written to, or the kernel gives it no page; once, as that takes time of its own.
    let heavy = format!("kept = bytearray(b'x') * (150 << 20)\n{TWO_SUM}");
    let summary = submit(judge, &problem, &heavy);
    assert_eq!(summary.verdict, Verdict::TooMuchMemory, "{summary:?}");
    assert_eq!(summary.passed, summary.total);

    let roomy = {
        let mut problem = problem.clone();
        problem.meta.limits.extra_memory_mb = 200;
        problem
    };
    let summary = submit(judge, &roomy, &heavy);
    assert_eq!(summary.verdict, Verdict::Accepted, "{summary:?}");

    let both = heavy.replace("seen = {}", "seen = {}; sum(range(40_000_000))");
    let summary = submit(judge, &problem, &both);
    assert_eq!(
        summary.verdict,
        Verdict::TooSlowAndTooMuchMemory,
        "{summary:?}"
    );
}

#[test]
fn a_run_and_a_wrong_submit_are_not_compared_and_a_stopped_one_only_in_time() {
    let Some(judge) =
        judge("a_run_and_a_wrong_submit_are_not_compared_and_a_stopped_one_only_in_time")
    else {
        return;
    };
    let problem = two_sum();
    let wrong = "class Solution:\n    def twoSum(self, nums, target): return [0, 0]\n";
    let summary = submit(judge, &problem, wrong);
    assert_eq!(summary.verdict, Verdict::WrongAnswer, "{summary:?}");
    assert_eq!(summary.comparison, None);

    // Stopped before it had answered everything: nobody can say that it works.
    let endless = two_sum_after("while True: pass");
    let limits = Limits::new(std::time::Duration::from_secs(1), 256);
    let summary = submit_within(judge, &problem, &endless, limits);
    assert_eq!(summary.verdict, Verdict::TimeLimit, "{summary:?}");
    let reached = summary.comparison.expect("the reference is known");
    assert!(reached.stopped && reached.too_slow, "{reached:?}");
    assert!(!reached.too_much_memory && !reached.faster_approach);

    let cases = TestCase::all_of(&problem);
    let request = Request {
        problem: &problem,
        code: TWO_SUM,
        mode: Mode::Run,
        cases: &cases,
        limits: submit_limits(&problem),
        compare: true,
    };
    let summary = judge
        .run(&request, &Control::default(), &mut |_| {})
        .unwrap();
    assert_eq!(summary.verdict, Verdict::Accepted, "{summary:?}");
    assert_eq!(summary.comparison, None);
}

#[test]
fn a_broken_reference_does_not_fail_the_solution() {
    let Some(judge) = judge("a_broken_reference_does_not_fail_the_solution") else {
        return;
    };
    let mut problem = two_sum();
    problem.reference =
        "class Solution:\n    def twoSum(self, nums, target): return 1 / 0\n".into();
    let summary = submit(judge, &problem, TWO_SUM);
    assert_eq!(summary.verdict, Verdict::Accepted, "{summary:?}");
    assert_eq!(summary.comparison, None);
    let why = summary.not_compared.expect("a reason");
    assert!(why.contains("ZeroDivisionError"), "{why}");
}

#[test]
fn a_cancel_while_the_reference_runs_ends_the_submit() {
    let Some(judge) = judge("a_cancel_while_the_reference_runs_ends_the_submit") else {
        return;
    };
    let mut problem = two_sum();
    problem.reference = two_sum_after("while True: pass");
    let cases = TestCase::all_of(&problem);
    let request = Request {
        problem: &problem,
        code: TWO_SUM,
        mode: Mode::Submit,
        cases: &cases,
        limits: submit_limits(&problem),
        compare: true,
    };
    // Asked every few milliseconds, so the reference is running by the twentieth time.
    let asked = AtomicUsize::new(0);
    let cancel = CancelFn(|| asked.fetch_add(1, Ordering::SeqCst) > 20);
    let control = Control {
        cancel: &cancel,
        cores: &[],
    };
    let mut events = Vec::new();
    let summary = judge
        .run(&request, &control, &mut |event| events.push(event))
        .unwrap();
    assert_eq!(summary.verdict, Verdict::Cancelled, "{summary:?}");
    assert!(
        matches!(
            events[..],
            [
                Event::Started { .. },
                Event::Step {
                    step: Step::Reference
                },
                Event::Finished(_)
            ]
        ),
        "{events:#?}"
    );
}

#[test]
fn a_submit_says_which_step_it_is_on() {
    let Some(judge) = judge("a_submit_says_which_step_it_is_on") else {
        return;
    };
    let problem = two_sum();
    let cases = TestCase::all_of(&problem);
    let steps = |compare, code: &str| {
        let request = Request {
            problem: &problem,
            code,
            mode: Mode::Submit,
            cases: &cases,
            limits: submit_limits(&problem),
            compare,
        };
        let mut seen = Vec::new();
        judge
            .run(&request, &Control::default(), &mut |event| {
                seen.push(match event {
                    Event::Started { .. } => "started",
                    Event::Step { step } => match step {
                        Step::Reference => "reference",
                        Step::Solution => "solution",
                        Step::Comparing => "comparing",
                    },
                    Event::Case(_) => "case",
                    Event::Finished(_) => "finished",
                });
            })
            .unwrap();
        seen
    };
    assert_eq!(
        steps(true, TWO_SUM),
        [
            "started",
            "reference",
            "solution",
            "case",
            "case",
            "case",
            "comparing",
            "finished"
        ]
    );
    assert_eq!(
        steps(false, TWO_SUM),
        ["started", "case", "case", "case", "finished"]
    );
    // One that fails is not compared, so it never gets that far.
    let wrong = "class Solution:\n    def twoSum(self, nums, target): return [0, 0]\n";
    assert_eq!(
        steps(true, wrong),
        ["started", "reference", "solution", "case", "finished"]
    );
}
