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
        busy: false,
    }
}

fn calibration(time: ReferenceTime) -> Calibration {
    Calibration {
        environment: environment(),
        benchmark_ns: NOMINAL_NS,
        speed_factor: 1.0,
        problems: BTreeMap::from([("two-sum".to_owned(), time)]),
        other_work: Some(other(0.25, 12.0, 0.65)),
    }
}

fn other(busy_cpus: f64, cpus: f64, own_cpus: f64) -> OtherWork {
    OtherWork {
        busy_cpus,
        cpus,
        own_cpus,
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
        // The median of three executions, and the fastest, which is what the reference's is.
        runtime_ns: Some(13_000_000),
        fastest_runtime_ns: Some(12_000_000),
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

/// Other work, what the runs kept busy and the CPUs, as measured on a 12-thread i5-11400H
/// (docs/architecture/judge.md, "On a busy machine"): the highest counts of an idle machine, and
/// the lowest of one that slowed what was measured.
#[test]
fn busy_is_more_than_the_helpers_and_a_third_of_what_the_runs_left() {
    let idle = [
        (1.36, 12.0, 0.81, "12 CPUs"),
        (3.6, 12.0, 0.75, "three busy loops, 5% slower"),
        (0.92, 4.0, 0.66, "4 CPUs"),
        (0.33, 2.0, 0.65, "2 CPUs"),
        (0.18, 1.0, 0.62, "1 CPU, a short reference"),
        (0.13, 1.0, 0.75, "1 CPU, a longer one"),
        (0.11, 1.0, 0.80, "1 CPU, the benchmark"),
        (
            0.04,
            1.0,
            0.96,
            "a container with 1 CPU, which its runs fill",
        ),
        (0.04, 1.5, 0.97, "a container with a quota of 1.5"),
        (0.23, 2.0, 0.98, "a container with 2 CPUs"),
    ];
    for (busy_cpus, cpus, own_cpus, what) in idle {
        assert!(!other(busy_cpus, cpus, own_cpus).busy(), "{what}");
    }
    let busy = [
        (
            4.45,
            12.0,
            0.75,
            "four busy loops, which can make a reference 2.7 times slower",
        ),
        (5.9, 12.0, 0.75, "five"),
        (11.3, 12.0, 0.65, "twelve"),
        (2.04, 4.0, 0.74, "two busy loops on 4 CPUs"),
        (1.0, 2.0, 0.79, "one busy loop on 2 CPUs"),
        (0.73, 2.0, 0.79, "one in a container with 2 CPUs"),
        (0.17, 1.0, 0.83, "one on 1 CPU, beside the benchmark"),
        (0.26, 1.0, 0.74, "one on 1 CPU, beside a reference"),
        (0.23, 1.0, 0.77, "one in a container with 1 CPU"),
        (0.70, 1.5, 0.65, "one in a container with a quota of 1.5"),
    ];
    for (busy_cpus, cpus, own_cpus, what) in busy {
        assert!(other(busy_cpus, cpus, own_cpus).busy(), "{what}");
    }
    let mut calibration = calibration(reference(10, 30));
    assert!(!calibration.busy());
    calibration.other_work = Some(other(11.3, 12.0, 0.65));
    assert!(calibration.busy());
}

#[test]
fn a_calibration_is_kept_unless_a_better_one_of_this_machine_is_there() {
    let made = |busy_cpus: Option<f64>, runtime: &str| Calibration {
        environment: Environment {
            runtime: runtime.to_owned(),
            ..environment()
        },
        other_work: busy_cpus.map(|busy_cpus| other(busy_cpus, 12.0, 0.65)),
        ..calibration(reference(10, 30))
    };
    let runtime = &environment().runtime;
    let idle = made(Some(0.7), runtime);
    let unknown = made(None, runtime);
    let busy = made(Some(11.3), runtime);
    let elsewhere = made(Some(0.7), "3.11.9 (main)");
    // Made on an idle machine: kept, whatever was there.
    for earlier in [None, Some(&idle), Some(&busy), Some(&elsewhere)] {
        assert!(idle.replaces(earlier));
        assert!(unknown.replaces(earlier));
    }
    // Made on a busy machine: kept unless one of this machine that was not busy is there.
    assert!(!busy.replaces(Some(&idle)));
    assert!(!busy.replaces(Some(&unknown)));
    assert!(busy.replaces(None));
    assert!(busy.replaces(Some(&busy)));
    assert!(busy.replaces(Some(&elsewhere)));
}

#[test]
fn a_reference_timed_again_keeps_the_faster_until_the_machine_is_idle() {
    let busy = |runtime_ms, overhead_ms| ReferenceTime {
        busy: true,
        ..reference(runtime_ms, overhead_ms)
    };
    // Still busy: the faster one, its overhead with it, and still to be timed again.
    assert_eq!(busy(30, 50).or_faster(&busy(35, 40)), busy(30, 50));
    assert_eq!(busy(40, 30).or_faster(&busy(35, 40)), busy(35, 40));
    // On an idle machine what it measured stands, even when slower.
    assert_eq!(
        reference(12, 45).or_faster(&busy(35, 60)),
        reference(12, 45)
    );
    assert_eq!(
        reference(12, 45).or_faster(&busy(11, 40)),
        reference(12, 45)
    );
    // Never from a time of something else.
    let another = ReferenceTime {
        key: "another".to_owned(),
        ..busy(1, 1)
    };
    assert_eq!(busy(30, 50).or_faster(&another), busy(30, 50));
    // Stored before this was recorded, it reads back as not busy, and is written as it was.
    let text = serde_json::to_string(&reference(1, 2)).unwrap();
    assert!(!text.contains("busy"), "{text}");
    assert_eq!(
        serde_json::from_str::<ReferenceTime>(&text).unwrap(),
        reference(1, 2)
    );
    let text = serde_json::to_string(&busy(1, 2)).unwrap();
    assert!(serde_json::from_str::<ReferenceTime>(&text).unwrap().busy);
}

/// `/proc/stat` with `busy` and `idle` ticks on each of four CPUs.
fn stat(busy: u64, idle: u64) -> load::Sample {
    let mut text = format!("cpu  {} 0 0 {} 0 0 0 0 0 0\n", busy * 4, idle * 4);
    for cpu in 0..4 {
        text += &format!("cpu{cpu} {busy} 0 0 {idle} 0 0 0 0 0 0\n");
    }
    load::Sample {
        stat: load::CpuTime::parse(&text, &[]),
        usage: None,
    }
}

fn anywhere() -> load::Usable {
    load::Usable {
        cpus: Vec::new(),
        quota: None,
    }
}

#[test]
fn only_the_cpus_this_process_may_use_are_counted() {
    let text = "cpu  85 2 3 110 5 0 0 0 0 0\n\
                cpu0 10 0 0 40 0 0 0 0 0 0\n\
                cpu1 30 0 0 20 0 0 0 0 0 0\n\
                cpu2 10 0 0 40 0 0 0 0 0 0\n\
                cpu3 30 2 3 10 5 0 0 0 0 0\n\
                intr 12345\n";
    let all = load::CpuTime::parse(text, &[]).unwrap();
    assert_eq!((all.busy, all.total, all.cpus), (85, 200, 4));
    // `taskset -c 1,3`, or `docker run --cpuset-cpus=1,3`.
    let some = load::CpuTime::parse(text, &[1, 3]).unwrap();
    assert_eq!((some.busy, some.total, some.cpus), (65, 100, 2));
    // A CPU that is offline has no line.
    let one = load::CpuTime::parse(text, &[3, 7]).unwrap();
    assert_eq!(one.cpus, 1);
    assert_eq!(load::CpuTime::parse(text, &[7]), None);
    assert_eq!(load::CpuTime::parse("cpu0 1 2 3\n", &[]), None);
}

#[test]
fn a_cpu_quota_is_the_tightest_on_the_way_to_the_root() {
    assert_eq!(load::parse_cpu_max("200000 100000\n"), Some(2.0));
    assert_eq!(load::parse_cpu_max("150000 100000"), Some(1.5));
    assert_eq!(load::parse_cpu_max("max 100000\n"), None);
    assert_eq!(load::parse_cpu_max(""), None);
    assert_eq!(
        load::parse_usage("usage_usec 2500000\nuser_usec 2000000\n"),
        Some(Duration::from_millis(2_500))
    );
    assert_eq!(load::parse_usage("user_usec 1\n"), None);

    let root = tempfile::tempdir().unwrap();
    let dir = |path: &str| {
        let dir = root.path().join(path);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    };
    std::fs::write(dir("").join("cpu.max"), "400000 100000\n").unwrap();
    std::fs::write(dir("a").join("cpu.max"), "150000 100000\n").unwrap();
    std::fs::write(dir("a/b").join("cpu.max"), "max 100000\n").unwrap();
    let quota = load::quota(root.path(), "1:name=systemd:/x\n0::/a/b\n").unwrap();
    assert_eq!(quota.cpus, 1.5);
    assert_eq!(quota.stat, root.path().join("a/cpu.stat"));
    // In a container's own cgroup namespace, its cgroup is the root of the mount.
    let quota = load::quota(root.path(), "0::/\n").unwrap();
    assert_eq!(quota.cpus, 4.0);
    // No quota anywhere, or no cgroup v2.
    std::fs::write(dir("").join("cpu.max"), "max 100000\n").unwrap();
    std::fs::write(dir("a").join("cpu.max"), "max 100000\n").unwrap();
    assert_eq!(load::quota(root.path(), "0::/a/b\n"), None);
    assert_eq!(load::quota(root.path(), "1:cpu:/a\n"), None);
}

#[test]
fn other_work_is_what_kept_the_cpus_busy_beside_the_run() {
    let second = Duration::from_secs(1);
    let mut watch = load::Watch::new(anywhere());
    assert_eq!(watch.other_work(), None, "nothing watched");
    // 400 ticks over four CPUs, 300 busy: three CPUs, of which the run itself kept one. That is
    // two of the three it left, more than half.
    watch.add(stat(0, 0), stat(75, 25), second, Some(second));
    assert_eq!(watch.other_work(), Some(other(2.0, 4.0, 1.0)));
    assert!(watch.other_work().unwrap().busy());
    // A run that had only half of its CPU, three seconds long, beside work that kept all four
    // busy: three and a half CPUs of other work. Averaged over the four seconds watched.
    watch.add(stat(0, 0), stat(100, 0), second * 3, Some(second * 3 / 2));
    let work = watch.other_work().unwrap();
    assert!(
        (work.busy_cpus - (2.0 + 3.5 * 3.0) / 4.0).abs() < 1e-9,
        "{work:?}"
    );
    assert!((work.own_cpus - (1.0 + 0.5 * 3.0) / 4.0).abs() < 1e-9);
    assert!(work.busy());
}

#[test]
fn a_watch_adds_up_what_others_watched() {
    let second = Duration::from_secs(1);
    let mut whole = load::Watch::new(anywhere());
    let mut together = load::Watch::new(anywhere());
    for (busy, seconds) in [(75, 1), (100, 3), (30, 2)] {
        let mut one = load::Watch::new(anywhere());
        for watch in [&mut whole, &mut one] {
            let sample = stat(busy, 100 - busy);
            watch.add(stat(0, 0), sample, second * seconds, Some(second / 2));
        }
        together.absorb(&one);
    }
    together.absorb(&load::Watch::new(anywhere()));
    assert_eq!(together.other_work(), whole.other_work());
    assert!(whole.busy());
}

#[test]
fn a_run_whose_cpu_time_is_unknown_counts_as_one_cpu() {
    let second = Duration::from_secs(1);
    let mut watch = load::Watch::new(anywhere());
    watch.add(stat(0, 0), stat(25, 75), second, None);
    assert_eq!(watch.other_work(), Some(other(0.0, 4.0, 1.0)));
    // Too short a while to count anything says nothing.
    let mut watch = load::Watch::new(anywhere());
    watch.add(stat(5, 5), stat(5, 5), second, None);
    assert_eq!(watch.other_work(), None);
}

#[test]
fn under_a_quota_other_work_in_its_cgroup_counts_against_the_quota() {
    let second = Duration::from_secs(1);
    // `docker run --cpus=2` on four CPUs.
    let usable = load::Usable {
        cpus: Vec::new(),
        quota: Some(load::Quota {
            cpus: 2.0,
            stat: "cpu.stat".into(),
        }),
    };
    let used = |sample: load::Sample, seconds: f64| load::Sample {
        usage: Some(Duration::from_secs_f64(seconds)),
        ..sample
    };
    // Two busy loops in the container share the quota with a run, which gets half a CPU: the
    // cgroup used its two CPUs, one and a half of them by the loops, all of the room the run
    // left. Counted on the four CPUs, the same work is two of three and a half.
    let mut watch = load::Watch::new(usable.clone());
    watch.add(
        used(stat(0, 0), 0.0),
        used(stat(65, 35), 2.0),
        second,
        Some(second / 2),
    );
    let work = watch.other_work().unwrap();
    assert_eq!(work, other(1.5, 2.0, 0.5));
    assert!(work.busy());
    // Work outside the container, on the CPUs it may run on, still counts when it is the busier.
    let mut watch = load::Watch::new(usable);
    watch.add(
        used(stat(0, 0), 0.0),
        used(stat(100, 0), 0.6),
        second,
        Some(second / 2),
    );
    assert_eq!(watch.other_work().unwrap(), other(3.5, 4.0, 0.5));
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
    assert_eq!(fastest(Vec::<u64>::new()), 0);
    // A reference's overhead is its fastest run's. The second run's calls waited for a CPU as long
    // as the rest of the process took, which left no overhead.
    assert_eq!(fastest(vec![(12, 30), (42, 0), (13, 29)]), (12, 30));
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
        let time = ReferenceTime { key: String::new(), runtime_ns, overhead_ns, busy: false };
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
