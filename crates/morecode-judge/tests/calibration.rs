//! Calibration over the starter pack with the bundled Python, in the sandbox this machine has.
//!
//! These measure time, so they take a lock and run one at a time (cargo runs test binaries one at
//! a time too). The O(n²) payload runs only through the sandbox, under its CPU limit.
//!
//! `MORECODE_REQUIRE_AGREEMENT` (CI sets it) makes two calibrations agree however busy the machine
//! looks; without it, a disagreement beside other work does not count.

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

/// The machine was idle during a calibration when other work kept at most this many CPUs busy.
const IDLE: f64 = 1.0;

/// How long other work is watched before each step of a calibration, and after the last.
const GAP: Duration = Duration::from_millis(50);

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

/// The time of all CPUs so far, in `/proc/stat`'s ticks.
#[derive(Debug, Clone, Copy, Default)]
struct CpuTime {
    busy: u64,
    total: u64,
    cpus: u64,
}

impl CpuTime {
    fn parse(stat: &str) -> Option<Self> {
        // user, nice, system, idle, iowait, irq, softirq, steal; the guest times that follow are
        // already in user and nice.
        let fields: Vec<u64> = stat
            .lines()
            .next()?
            .strip_prefix("cpu ")?
            .split_whitespace()
            .take(8)
            .map(str::parse)
            .collect::<Result<_, _>>()
            .ok()?;
        let [_, _, _, idle, iowait, _, _, _] = fields[..] else {
            return None;
        };
        let total: u64 = fields.iter().sum();
        let cpus = stat.lines().skip(1).filter(|l| l.starts_with("cpu"));
        Some(CpuTime {
            busy: total - idle - iowait,
            total,
            cpus: cpus.count() as u64,
        })
    }

    /// Adds what the CPUs did over the next [`GAP`], during which this process does nothing. Adds
    /// nothing where `/proc/stat` cannot say.
    fn watch(&mut self) {
        let now = || CpuTime::parse(&std::fs::read_to_string("/proc/stat").ok()?);
        let Some(start) = now() else { return };
        std::thread::sleep(GAP);
        let Some(end) = now() else { return };
        self.busy += end.busy.saturating_sub(start.busy);
        self.total += end.total.saturating_sub(start.total);
        self.cpus = end.cpus;
    }

    /// How many CPUs were busy, on average, over what was watched; 0 when nothing was, so that the
    /// comparison stays strict.
    fn busy_cpus(self) -> f64 {
        self.busy as f64 / self.total.max(1) as f64 * self.cpus as f64
    }
}

/// A calibration, and how many CPUs other work kept busy while it ran. It is watched between the
/// steps, when the calibration has no process running, so that none of its own work is counted.
fn calibrate_watched(judge: &Judge) -> (Calibration, f64) {
    let mut others = CpuTime::default();
    let calibrated = judge
        .calibrate(starter(), 1024, &Control::default(), &mut |_| {
            others.watch()
        })
        .unwrap();
    others.watch();
    assert!(calibrated.failed.is_empty(), "{:#?}", calibrated.failed);
    (calibrated.calibration, others.busy_cpus())
}

/// Whether `MORECODE_REQUIRE_AGREEMENT` is set: every disagreement counts, so the test cannot end
/// as inconclusive.
fn agreement_required() -> bool {
    std::env::var_os("MORECODE_REQUIRE_AGREEMENT").is_some_and(|value| !value.is_empty())
}

/// What one pair of calibrations in a row says.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Pair {
    Agrees,
    /// They disagree, and that counts against calibration: agreement is required, or nothing but
    /// calibration itself can explain it.
    Disagrees,
    /// They disagree, but other work was running during one of them.
    Excused,
}

impl Pair {
    fn new(agrees: bool, others_before: f64, others_after: f64, required: bool) -> Self {
        if agrees {
            Pair::Agrees
        } else if required || others_before.max(others_after) <= IDLE {
            Pair::Disagrees
        } else {
            Pair::Excused
        }
    }
}

#[test]
fn two_calibrations_of_the_same_machine_agree() {
    let Some(judge) = judge("two_calibrations_of_the_same_machine_agree") else {
        return;
    };
    let _alone = alone();
    // Calibration is repeatable "on an idle machine": it times wall clock, so work beside it moves
    // what it measures, by more than 100% between two runs on a machine that is compiling. Neither
    // a wider bound nor more tries holds against that without also passing a calibration that is
    // unstable by itself. So a pair counts against calibration only when other work, which is
    // measured, left the machine idle during both. A pair that agrees passes however busy the
    // machine was; if every pair that disagreed was measured beside other work, the test can say
    // nothing and passes. CI's runner runs nothing beside the tests and sets
    // `MORECODE_REQUIRE_AGREEMENT`, so that the check cannot quietly stop running there.
    let required = agreement_required();
    let (mut previous, mut others_before) = calibrate_watched(judge);
    let mut failure = None;
    for _ in 0..3 {
        let (next, others_after) = calibrate_watched(judge);
        let apart = disagreements(&previous, &next);
        say(&format!(
            "speed factors {:.3} and {:.3}; {} things over {:.0}% apart; other work kept \
             {others_before:.1} and {others_after:.1} CPUs busy",
            previous.speed_factor,
            next.speed_factor,
            apart.len(),
            AGREEMENT * 100.0
        ));
        match Pair::new(apart.is_empty(), others_before, others_after, required) {
            Pair::Agrees => return,
            Pair::Disagrees => failure = Some(apart),
            Pair::Excused => {}
        }
        (previous, others_before) = (next, others_after);
    }
    if let Some(apart) = failure {
        panic!("calibrations of the same machine disagreed: {apart:#?}");
    }
    say("inconclusive: the machine was never idle for two calibrations in a row");
}

#[test]
fn a_disagreement_counts_when_the_machine_was_idle_or_agreement_is_required() {
    assert_eq!(Pair::new(false, 0.0, IDLE, false), Pair::Disagrees);
    assert_eq!(Pair::new(false, IDLE + 0.1, 0.0, false), Pair::Excused);
    assert_eq!(Pair::new(false, 0.0, IDLE + 0.1, false), Pair::Excused);
    assert_eq!(Pair::new(false, 9.0, 9.0, true), Pair::Disagrees);
    assert_eq!(Pair::new(true, 9.0, 9.0, true), Pair::Agrees);
}

#[test]
fn busy_cpus_are_the_share_of_the_time_that_was_not_idle() {
    // Four CPUs. Of 400 ticks, 150 are idle and 50 wait for I/O; the guest column is not counted
    // again.
    let stat = "cpu  100 20 50 150 50 10 10 10 70 0\ncpu0 1\ncpu1 1\ncpu2 1\ncpu3 1\nintr 1\n";
    let time = CpuTime::parse(stat).unwrap();
    assert_eq!((time.busy, time.total, time.cpus), (200, 400, 4));
    assert!((time.busy_cpus() - 2.0).abs() < 1e-9);
    assert_eq!(CpuTime::default().busy_cpus(), 0.0);
    assert!(CpuTime::parse("cpu  1 2 3\n").is_none());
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
