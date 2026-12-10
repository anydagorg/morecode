//! Calibration over the starter pack with the bundled Python, in the sandbox this machine has.
//!
//! These measure time, so they take a lock and run one at a time (cargo runs test binaries one at
//! a time too). The O(n²) payload runs only through the sandbox, under its CPU limit.

mod pipeline_common;

use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard, OnceLock};
use std::time::Duration;

use morecode_judge::Judge;
use morecode_judge::calibration::{
    CEILING, Calibrated, Calibration, CalibrationError, Progress, Step,
};
use morecode_judge::pack::{self, Problem};
use morecode_judge::pipeline::{Control, Mode, Request, TestCase, Verdict};
use pipeline_common::{judge, run_with, say};

/// How far apart two calibrations of the same idle machine may be.
const AGREEMENT: f64 = 0.15;

fn alone() -> MutexGuard<'static, ()> {
    static LOCK: Mutex<()> = Mutex::new(());
    LOCK.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn starter() -> &'static [Problem] {
    static PACK: OnceLock<Vec<Problem>> = OnceLock::new();
    PACK.get_or_init(|| {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packs/starter");
        pack::load(&dir)
            .unwrap_or_else(|diagnostics| panic!("{diagnostics:#?}"))
            .problems
    })
}

fn trapping_rain_water() -> &'static Problem {
    let problem = starter().iter().find(|p| p.slug == "trapping-rain-water");
    problem.expect("the starter pack has Trapping Rain Water")
}

fn calibrate(judge: &Judge, problems: &[Problem]) -> Calibration {
    let Calibrated {
        calibration,
        failed,
    } = judge
        .calibrate(problems, 1024, &Control::default(), &mut |_| {})
        .unwrap();
    assert!(failed.is_empty(), "{failed:#?}");
    calibration
}

/// Submits `code` to `problem` under the calibrated limits.
fn submit(
    judge: &Judge,
    calibration: &Calibration,
    problem: &Problem,
    code: &str,
) -> (morecode_judge::Summary, Option<f64>) {
    let cases = TestCase::all_of(problem);
    let limits = calibration.limits(problem, cases.len());
    let (_, summary) = run_with(
        judge,
        problem,
        code,
        Mode::Submit,
        &cases,
        limits,
        &Control::default(),
    );
    let request = Request {
        problem,
        code,
        mode: Mode::Submit,
        cases: &cases,
        limits,
    };
    let ratio = calibration.ref_ratio(&request, &summary);
    (summary, ratio)
}

/// How far `b` is from `a`, as a fraction of the smaller.
fn apart(a: f64, b: f64) -> f64 {
    (a - b).abs() / a.min(b)
}

/// What is more than [`AGREEMENT`] apart between two calibrations: the speed factor, any
/// problem's time limit, and the reference time of the one problem whose calls take long enough
/// to time (the others take microseconds and sit at the floor).
fn disagreements(first: &Calibration, second: &Calibration) -> Vec<String> {
    let mut found = Vec::new();
    let mut compare = |what: String, a: f64, b: f64| {
        if apart(a, b) > AGREEMENT {
            found.push(format!(
                "{what}: {a:.3} and {b:.3} ({:.0}% apart)",
                apart(a, b) * 100.0
            ));
        }
    };
    compare(
        "speed factor".to_owned(),
        first.speed_factor,
        second.speed_factor,
    );
    for problem in starter() {
        let cases = problem.cases.len();
        let seconds = |c: &Calibration| c.limits(problem, cases).cpu_time.as_secs_f64();
        compare(
            format!("{}'s time limit", problem.slug),
            seconds(first),
            seconds(second),
        );
    }
    let trapping = |c: &Calibration| {
        c.reference(trapping_rain_water()).unwrap().runtime_ns as f64 / 1_000_000.0
    };
    compare(
        "trapping-rain-water's reference (ms)".to_owned(),
        trapping(first),
        trapping(second),
    );
    found
}

#[test]
fn two_calibrations_of_the_same_machine_agree() {
    let Some(judge) = judge("two_calibrations_of_the_same_machine_agree") else {
        return;
    };
    let _alone = alone();
    // "On an idle machine": a runner that was busy during one calibration gets two more tries.
    let mut previous = calibrate(judge, starter());
    let mut apart = Vec::new();
    for _ in 0..3 {
        let next = calibrate(judge, starter());
        apart = disagreements(&previous, &next);
        say(&format!(
            "speed factors {:.3} and {:.3}; {} things over {:.0}% apart",
            previous.speed_factor,
            next.speed_factor,
            apart.len(),
            AGREEMENT * 100.0
        ));
        if apart.is_empty() {
            return;
        }
        previous = next;
    }
    panic!("no two calibrations in a row agreed: {apart:#?}");
}

const QUADRATIC_TRAP: &str = "\
class Solution:
    def trap(self, height: list[int]) -> int:
        water = 0
        for i, h in enumerate(height):
            water += min(max(height[: i + 1]), max(height[i:])) - h
        return water
";

#[test]
fn a_quadratic_trapping_rain_water_is_a_time_limit_and_the_reference_passes() {
    let test = "a_quadratic_trapping_rain_water_is_a_time_limit_and_the_reference_passes";
    let Some(judge) = judge(test) else {
        return;
    };
    let _alone = alone();
    let problem = trapping_rain_water();
    let calibration = calibrate(judge, std::slice::from_ref(problem));
    // The calibrated limit, not the ceiling an unmeasured problem would get.
    let limit = calibration.limits(problem, problem.cases.len()).cpu_time;
    assert!(limit < CEILING / 2, "{limit:?}");

    let (summary, ratio) = submit(judge, &calibration, problem, &problem.reference);
    assert_eq!(summary.verdict, Verdict::Accepted, "{summary:?}");
    let ratio = ratio.expect("an accepted submit is compared with the reference");
    // The reference against itself; wide enough for a busy runner.
    assert!(ratio > 0.3 && ratio < 3.0, "{ratio}");

    // On the 100,000 heights of the last case it compares some 10¹⁰ numbers: minutes, a hundred
    // times the limit. The cases before it are tiny and pass.
    let (summary, ratio) = submit(judge, &calibration, problem, QUADRATIC_TRAP);
    assert_eq!(summary.verdict, Verdict::TimeLimit, "{summary:?}");
    assert_eq!(summary.failed_case, Some(problem.cases.len() - 1));
    assert_eq!(ratio, None);
}

#[test]
fn every_starter_reference_passes_under_its_own_limit() {
    let Some(judge) = judge("every_starter_reference_passes_under_its_own_limit") else {
        return;
    };
    let _alone = alone();
    let mut steps = Vec::new();
    let started = std::time::Instant::now();
    let Calibrated {
        calibration,
        failed,
    } = judge
        .calibrate(
            starter(),
            1024,
            &Control::default(),
            &mut |Progress { done, total, step }| {
                let name = match step {
                    Step::Benchmark => "benchmark".to_owned(),
                    Step::Reference(slug) => slug.to_owned(),
                };
                steps.push((done, total, name));
            },
        )
        .unwrap();
    say(&format!(
        "calibrated {} problems in {:.1} s: benchmark {:.1} ms, speed factor {:.3}",
        starter().len(),
        started.elapsed().as_secs_f64(),
        calibration.benchmark_ns as f64 / 1e6,
        calibration.speed_factor
    ));
    assert!(failed.is_empty(), "{failed:#?}");
    assert!(calibration.is_current(&judge.environment().unwrap()));
    assert_eq!(calibration.problems.len(), starter().len());
    let expected: Vec<(usize, usize, String)> = std::iter::once("benchmark".to_owned())
        .chain(starter().iter().map(|p| p.slug.clone()))
        .enumerate()
        .map(|(done, name)| (done, starter().len() + 1, name))
        .collect();
    assert_eq!(steps, expected);
    for problem in starter() {
        let (summary, ratio) = submit(judge, &calibration, problem, &problem.reference);
        assert_eq!(
            summary.verdict,
            Verdict::Accepted,
            "{}: {summary:?}",
            problem.slug
        );
        assert!(ratio.is_some(), "{}", problem.slug);
    }
}

#[test]
fn a_reference_that_fails_is_named_and_the_rest_are_timed() {
    let Some(judge) = judge("a_reference_that_fails_is_named_and_the_rest_are_timed") else {
        return;
    };
    let _alone = alone();
    let mut broken = starter()[0].clone();
    broken.slug = "broken".to_owned();
    broken.reference = "class Solution:\n    def twoSum(self, nums, target): 1 / 0\n".to_owned();
    let problems = [broken, starter()[0].clone()];
    let Calibrated {
        calibration,
        failed,
    } = judge
        .calibrate(&problems, 1024, &Control::default(), &mut |_| {})
        .unwrap();
    assert_eq!(failed.len(), 1, "{failed:#?}");
    assert_eq!(failed[0].0, "broken");
    assert!(failed[0].1.contains("ZeroDivisionError"), "{failed:#?}");
    assert!(calibration.reference(&problems[0]).is_none());
    assert!(calibration.reference(&problems[1]).is_some());
    // What has no reference gets the ceiling.
    assert_eq!(calibration.limits(&problems[0], 3).cpu_time, CEILING);
}

#[test]
fn a_calibration_can_be_cancelled() {
    let Some(judge) = judge("a_calibration_can_be_cancelled") else {
        return;
    };
    let _alone = alone();
    let cancel = AtomicBool::new(false);
    let control = Control {
        cancel: &cancel,
        cores: &[],
    };
    let mut slow = trapping_rain_water().clone();
    slow.reference = "class Solution:\n    def trap(self, height):\n        \
                      __import__('time').sleep(30)\n"
        .to_owned();
    let started = std::time::Instant::now();
    let result = std::thread::scope(|scope| {
        let (begun, wait) = std::sync::mpsc::channel();
        let cancel = &cancel;
        scope.spawn(move || {
            // Cancel while the sleeping reference runs.
            wait.recv().unwrap();
            std::thread::sleep(Duration::from_millis(300));
            cancel.store(true, Ordering::SeqCst);
        });
        judge.calibrate(
            std::slice::from_ref(&slow),
            1024,
            &control,
            &mut |progress| {
                if let Step::Reference(_) = progress.step {
                    begun.send(()).unwrap();
                }
            },
        )
    });
    assert_eq!(result, Err(CalibrationError::Cancelled));
    assert!(
        started.elapsed() < Duration::from_secs(8),
        "{:?}",
        started.elapsed()
    );
}
