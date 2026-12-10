//! The arithmetic of calibration: no process runs here (`tests/calibration.rs` does).

use std::path::Path;

use proptest::prelude::*;

use super::*;
use crate::pack;
use crate::pipeline::TestCase;

fn problem() -> Problem {
    let pack = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/example");
    pack::load_problem(&pack, "two-sum").unwrap_or_else(|errors| panic!("{errors:#?}"))
}

fn environment() -> Environment {
    Environment {
        format: FORMAT,
        runtime: "3.12.16 (main)".to_owned(),
        cpu: "x86_64 A CPU".to_owned(),
        sandbox: "bubblewrap, cgroup v2, rlimits".to_owned(),
    }
}

fn reference(runtime_ms: u64, overhead_ms: u64) -> ReferenceTime {
    ReferenceTime {
        key: key(&environment(), &problem()),
        runtime_ns: runtime_ms * 1_000_000,
        overhead_ns: overhead_ms * 1_000_000,
    }
}

fn calibration(time: ReferenceTime) -> Calibration {
    Calibration {
        environment: environment(),
        benchmark_ns: NOMINAL_NS,
        speed_factor: 1.0,
        problems: BTreeMap::from([("two-sum".to_owned(), time)]),
        other_work: Some(OtherWork {
            busy_cpus: 0.25,
            cpus: 12,
        }),
    }
}

#[test]
fn the_limit_is_the_factor_times_the_reference_between_the_floor_and_the_ceiling() {
    let problem = problem();
    assert_eq!(problem.meta.limits.time_factor, 3.0);
    let cpu = |runtime_ms, overhead_ms, cases| {
        time_limits(&problem, Some(&reference(runtime_ms, overhead_ms)), cases).cpu_time
    };
    // 3 × 400 ms, above the floor of 3 cases, plus the process's overhead.
    assert_eq!(cpu(400, 50, 3), Duration::from_millis(1_250));
    // A quick reference: 100 ms a case.
    assert_eq!(cpu(1, 50, 3), Duration::from_millis(350));
    assert_eq!(cpu(0, 50, 11), Duration::from_millis(1_150));
    // Never more than 10 s, whatever the reference or the number of cases.
    assert_eq!(cpu(4_000, 50, 3), CEILING);
    assert_eq!(cpu(1, 50, 1_000), CEILING);
    // No reference time: the ceiling.
    let limits = time_limits(&problem, None, 3);
    assert_eq!(limits.cpu_time, CEILING);
    assert_eq!(limits, Limits::new(CEILING, problem.meta.limits.memory_mb));
}

#[test]
fn a_reference_time_is_kept_only_while_the_problem_and_the_machine_stay_the_same() {
    let problem = problem();
    let calibration = calibration(reference(10, 30));
    assert!(calibration.reference(&problem).is_some());
    assert!(calibration.is_current(&environment()));

    let mut other = problem.clone();
    other.reference.push_str("\n# changed\n");
    assert_eq!(calibration.reference(&other), None);
    let mut fewer = problem.clone();
    fewer.cases.pop();
    assert_eq!(calibration.reference(&fewer), None);
    // What does not change the timing keeps it.
    let mut retitled = problem.clone();
    retitled.meta.title.push('!');
    retitled.meta.limits.time_factor = 5.0;
    assert!(calibration.reference(&retitled).is_some());

    // A new runtime, another machine, another sandbox: stale, and its times unused.
    let changes: [fn(&mut Environment); 4] = [
        |e| e.runtime = "3.12.17 (main)".to_owned(),
        |e| e.cpu = "aarch64 another".to_owned(),
        |e| e.sandbox = "rlimits".to_owned(),
        |e| e.format += 1,
    ];
    for change in changes {
        let mut now = environment();
        change(&mut now);
        assert!(!calibration.is_current(&now), "{now:?}");
        assert!(!reference(10, 30).is_for(&now, &problem), "{now:?}");
    }
}

#[test]
fn the_ratio_is_of_an_accepted_submit_of_the_whole_problem() {
    let problem = problem();
    let calibration = calibration(reference(10, 30));
    let cases = TestCase::all_of(&problem);
    let request = Request {
        problem: &problem,
        code: "",
        mode: Mode::Submit,
        cases: &cases,
        limits: calibration.limits(&problem, cases.len()),
    };
    let summary = Summary {
        verdict: Verdict::Accepted,
        passed: 3,
        total: 3,
        runtime_ns: Some(12_000_000),
        memory_bytes: None,
        cpu_time_ns: None,
        wall_time_ns: None,
        failed_case: None,
        error: None,
        syntax_error: None,
        stdout: String::new(),
        stderr: String::new(),
    };
    assert_eq!(calibration.ref_ratio(&request, &summary), Some(1.2));

    let run = Request {
        mode: Mode::Run,
        ..request
    };
    assert_eq!(calibration.ref_ratio(&run, &summary), None);
    let part = Request {
        cases: &cases[..2],
        ..request
    };
    assert_eq!(calibration.ref_ratio(&part, &summary), None);
    let wrong = Summary {
        verdict: Verdict::WrongAnswer,
        ..summary.clone()
    };
    assert_eq!(calibration.ref_ratio(&request, &wrong), None);
    assert_eq!(reference(0, 30).ratio(5), None);
}

#[test]
fn a_calibration_reads_back_from_json() {
    let calibration = calibration(reference(10, 30));
    let text = serde_json::to_string(&calibration).unwrap();
    assert_eq!(
        serde_json::from_str::<Calibration>(&text).unwrap(),
        calibration
    );
}

#[test]
fn a_calibration_of_the_first_format_reads_back_without_other_work() {
    let mut calibration = calibration(reference(10, 30));
    let mut text = serde_json::to_value(&calibration).unwrap();
    text.as_object_mut().unwrap().remove("other_work");
    calibration.other_work = None;
    assert_eq!(
        serde_json::from_value::<Calibration>(text).unwrap(),
        calibration
    );
    assert!(!calibration.busy(), "nothing says it was");
}

#[test]
fn a_machine_is_busy_when_other_work_kept_half_its_cpus_busy() {
    let other = |busy_cpus: f64, cpus: u32| OtherWork { busy_cpus, cpus };
    // Twelve CPUs: six is the line.
    assert!(!other(0.0, 12).busy());
    assert!(!other(6.0, 12).busy());
    assert!(other(6.1, 12).busy());
    assert!(other(11.5, 12).busy());
    // Few CPUs: at least half of one.
    assert!(!other(0.5, 1).busy());
    assert!(other(0.6, 1).busy());
    assert!(!other(1.0, 2).busy());
    assert!(other(2.1, 4).busy());
    let mut calibration = calibration(reference(10, 30));
    assert!(!calibration.busy());
    calibration.other_work = Some(other(11.5, 12));
    assert!(calibration.busy());
}

/// `/proc/stat`'s first lines with `busy` and `idle` ticks over four CPUs.
fn stat(busy: u64, idle: u64) -> load::CpuTime {
    let text = format!("cpu  {busy} 0 0 {idle} 0 0 0 0 0 0\ncpu0 1\ncpu1 1\ncpu2 1\ncpu3 1\n");
    load::CpuTime::parse(&text).unwrap()
}

#[test]
fn other_work_is_what_kept_the_cpus_busy_beside_the_run() {
    let second = Duration::from_secs(1);
    let mut watch = load::Watch::default();
    assert_eq!(watch.other_work(), None, "nothing watched");
    // 400 ticks over four CPUs, 300 busy: three CPUs, of which the run itself kept one. Half the
    // CPUs is not busy yet.
    watch.add(stat(0, 0), stat(300, 100), second, Some(second));
    assert_eq!(
        watch.other_work(),
        Some(OtherWork {
            busy_cpus: 2.0,
            cpus: 4
        })
    );
    assert!(!watch.other_work().unwrap().busy());
    // A run that had only half of its CPU, three seconds long, beside work that kept all four
    // busy: three and a half CPUs of other work. Averaged over the four seconds watched.
    watch.add(stat(0, 0), stat(400, 0), second * 3, Some(second * 3 / 2));
    let other = watch.other_work().unwrap();
    assert!(
        (other.busy_cpus - (2.0 + 3.5 * 3.0) / 4.0).abs() < 1e-9,
        "{other:?}"
    );
    assert!(other.busy());
}

#[test]
fn a_run_whose_cpu_time_is_unknown_counts_as_one_cpu() {
    let second = Duration::from_secs(1);
    let mut watch = load::Watch::default();
    watch.add(stat(0, 0), stat(100, 300), second, None);
    assert_eq!(watch.other_work().unwrap().busy_cpus, 0.0);
    // Too short a while to count anything says nothing.
    let mut watch = load::Watch::default();
    watch.add(stat(5, 5), stat(5, 5), second, None);
    assert_eq!(watch.other_work(), None);
    assert!(load::CpuTime::parse("cpu  1 2 3\n").is_none());
}

#[test]
fn the_cpu_is_named_on_x86_and_arm() {
    let x86 = "processor\t: 0\nmodel name\t: Intel(R) Core(TM) i5-8300H CPU @ 2.30GHz\n";
    assert_eq!(cpu_model(x86), "Intel(R) Core(TM) i5-8300H CPU @ 2.30GHz");
    let arm = "processor\t: 0\nCPU implementer\t: 0x41\nCPU part\t: 0xd0c\n";
    assert_eq!(cpu_model(arm), "implementer 0x41 part 0xd0c");
    assert_eq!(cpu_model(""), "unknown");
}

#[test]
fn the_fastest_run_is_kept() {
    // Two of five runs slowed down by something beside them, as a burst does: the median would be
    // the slower 160, the fastest is what the machine does.
    assert_eq!(fastest(vec![80, 160, 81, 170, 160]), 80);
    assert_eq!(fastest(vec![7]), 7);
    assert_eq!(fastest(Vec::new()), 0);
}

proptest! {
    /// Whatever was measured: the limit is within the ceiling, at least the floor unless the
    /// ceiling is lower, at least the factor times the reference unless the ceiling is lower, and
    /// never smaller for a slower reference or more cases.
    #[test]
    fn limits_stay_between_the_floor_and_the_ceiling(
        runtime_ns in any::<u64>(),
        overhead_ns in any::<u64>(),
        cases in 1_usize..2_000,
        factor in 0.1_f64..100.0,
    ) {
        let mut problem = problem();
        problem.meta.limits.time_factor = factor;
        let time = ReferenceTime { key: String::new(), runtime_ns, overhead_ns };
        let limits = time_limits(&problem, Some(&time), cases);
        let cpu = limits.cpu_time;
        let floor = CASE_FLOOR * cases as u32;
        prop_assert!(cpu <= CEILING);
        prop_assert!(cpu >= floor.min(CEILING));
        let scaled = Duration::from_nanos((runtime_ns as f64 * factor) as u64);
        prop_assert!(cpu >= scaled.min(CEILING));
        prop_assert_eq!(limits.wall_time, cpu * 2 + Duration::from_secs(1));
        let slower = ReferenceTime { runtime_ns: runtime_ns.saturating_mul(2), ..time.clone() };
        prop_assert!(time_limits(&problem, Some(&slower), cases).cpu_time >= cpu);
        prop_assert!(time_limits(&problem, Some(&time), cases + 1).cpu_time >= cpu);
    }
}
