//! The Run and Submit pipeline with the bundled Python, in the sandbox this machine has, over the
//! Two Sum fixture.
//!
//! The hostile payloads (a loop, a memory hog) run only through the sandbox and its limits: the
//! loop meets the CPU time limit in every mode; the memory hog runs only with the cgroup layer.

mod pipeline_common;

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Once, OnceLock, mpsc};
use std::time::{Duration, Instant};

use morecode_judge::Judge;
use morecode_judge::pack::{self, Problem};
use morecode_judge::pipeline::{
    CancelFn, Control, Event, Limits, Mode, Refused, Request, TestCase, Verdict,
};
use morecode_judge::runtime::{Locations, Runtime};
use morecode_judge::sandbox::{Layer, Sandbox};
use pipeline_common::*;
use serde_json::json;

fn cases() -> Vec<TestCase> {
    TestCase::all_of(&two_sum())
}

#[test]
fn a_correct_solution_is_accepted_in_both_modes() {
    let Some(judge) = judge("a_correct_solution_is_accepted_in_both_modes") else {
        return;
    };
    let problem = two_sum();
    for mode in [Mode::Run, Mode::Submit] {
        let (events, summary) = run(judge, &problem, TWO_SUM, mode, &cases());
        assert_eq!(summary.verdict, Verdict::Accepted, "{mode:?}: {events:#?}");
        assert_eq!((summary.passed, summary.total), (3, 3));
        assert_eq!(verdicts(&events), [Verdict::Accepted; 3]);
        assert_eq!(summary.failed_case, None);
        assert_eq!(summary.error, None);
        // The runtime is the sum of the calls' times; for an accepted Submit, that of the median
        // of three executions, which need not be the one whose cases were sent.
        let sum: u64 = cases_of(&events).iter().filter_map(|c| c.time_ns).sum();
        assert!(sum > 0);
        match mode {
            Mode::Run => assert_eq!(summary.runtime_ns, Some(sum)),
            Mode::Submit => assert!(summary.runtime_ns.is_some_and(|ns| ns > 0)),
        }
        assert_eq!(
            summary.memory_bytes.is_some(),
            has_cgroup(judge),
            "{summary:?}"
        );
        // The whole process's times, for the reference ratio: more than the calls alone.
        let wall = summary.wall_time_ns.expect("the wall time");
        assert!(wall > summary.runtime_ns.unwrap(), "{summary:?}");
        if let Some(cpu) = summary.cpu_time_ns {
            assert!(cpu > 0 && cpu < 5_000_000_000, "{summary:?}");
        }
        let first = cases_of(&events)[0];
        assert_eq!(first.input, [json!([3, 8, 11, 4]), json!(7)]);
        assert_eq!(first.expected, Some(json!([0, 3])));
        assert_eq!(first.output, Some(json!([0, 3])));
    }
}

/// Two Sum after a nap, which takes no CPU: each execution takes at least `seconds`.
fn napping_two_sum(seconds: f64) -> String {
    TWO_SUM.replace(
        "        seen = {}\n",
        &format!("        __import__('time').sleep({seconds})\n        seen = {{}}\n"),
    )
}

#[test]
fn an_accepted_submit_is_timed_three_times_and_a_run_once() {
    let test = "an_accepted_submit_is_timed_three_times_and_a_run_once";
    let Some(judge) = judge(test) else {
        return;
    };
    let problem = two_sum();
    let code = napping_two_sum(0.2);
    let one_case = &cases()[..1];
    let nap = Duration::from_millis(200);
    for (mode, executions) in [(Mode::Run, 1), (Mode::Submit, 3)] {
        let started = Instant::now();
        let (events, summary) = run(judge, &problem, &code, mode, one_case);
        let took = started.elapsed();
        assert_eq!(summary.verdict, Verdict::Accepted, "{mode:?}: {events:#?}");
        assert!(took >= nap * executions, "{mode:?} took {took:?}");
        // The median of the executions, not their sum.
        let runtime = Duration::from_nanos(summary.runtime_ns.unwrap());
        assert!(
            runtime >= nap && runtime < nap * 3,
            "{mode:?}: {runtime:?} of {took:?}"
        );
    }
}

#[test]
fn a_cancel_during_the_repeats_leaves_the_submit_accepted() {
    let test = "a_cancel_during_the_repeats_leaves_the_submit_accepted";
    let Some(judge) = judge(test) else {
        return;
    };
    let problem = two_sum();
    // Each execution naps for a second. The first case's event comes as the first execution ends,
    // so a cancel a little after it lands in the second, however slow the machine is to start one.
    let code = napping_two_sum(1.0);
    let one_case = &cases()[..1];
    let reported = OnceLock::new();
    let cancel = CancelFn(|| {
        reported
            .get()
            .is_some_and(|at: &Instant| at.elapsed() > Duration::from_millis(400))
    });
    let control = Control {
        cancel: &cancel,
        cores: &[],
    };
    let request = Request {
        problem: &problem,
        code: &code,
        mode: Mode::Submit,
        cases: one_case,
        limits: limits(),
    };
    let summary = judge
        .run(&request, &control, &mut |event| {
            if matches!(event, Event::Case(_)) {
                reported.set(Instant::now()).unwrap();
            }
        })
        .unwrap();
    let after = reported.get().expect("the case's event").elapsed();
    assert_eq!(summary.verdict, Verdict::Accepted, "{summary:?}");
    assert!(summary.runtime_ns.unwrap() >= 1_000_000_000, "{summary:?}");
    // Two more naps would take over two seconds.
    assert!(after < Duration::from_millis(1800), "{after:?}");
}

#[test]
fn a_wrong_answer_names_its_case_and_submit_stops_there() {
    let Some(judge) = judge("a_wrong_answer_names_its_case_and_submit_stops_there") else {
        return;
    };
    // Right on the first case only: the second answer is out by one.
    let code = TWO_SUM.replace(
        "return [seen[target - x], i]",
        "return [seen[target - x], i + (target != 7)]",
    );
    let problem = two_sum();
    let (events, summary) = run(judge, &problem, &code, Mode::Submit, &cases());
    assert_eq!(summary.verdict, Verdict::WrongAnswer, "{events:#?}");
    assert_eq!(verdicts(&events), [Verdict::Accepted, Verdict::WrongAnswer]);
    assert_eq!((summary.passed, summary.total), (1, 3));
    assert_eq!(summary.failed_case, Some(1));
    let failed = cases_of(&events)[1];
    assert_eq!(failed.input, [json!([5, 5]), json!(10)]);
    assert_eq!(failed.expected, Some(json!([0, 1])));
    assert_eq!(failed.output, Some(json!([0, 2])));
    assert!(
        failed.message.as_deref().is_some_and(|m| m.contains('2')),
        "{failed:?}"
    );

    // Run goes on past it, and reports every case.
    let (events, summary) = run(judge, &problem, &code, Mode::Run, &cases());
    assert_eq!(summary.verdict, Verdict::WrongAnswer);
    assert_eq!(
        verdicts(&events),
        [
            Verdict::Accepted,
            Verdict::WrongAnswer,
            Verdict::WrongAnswer
        ]
    );
    assert_eq!((summary.passed, summary.failed_case), (1, Some(1)));
}

#[test]
fn submit_stops_the_run_at_the_first_failure() {
    let Some(judge) = judge("submit_stops_the_run_at_the_first_failure") else {
        return;
    };
    // Wrong on the first case, then each later case takes a long time.
    let code = "\
import time
class Solution:
    def twoSum(self, nums, target):
        if target == 7:
            return [9, 9]
        time.sleep(30)
        return []
";
    let problem = two_sum();
    let limits = Limits {
        cpu_time: Duration::from_secs(30),
        wall_time: Duration::from_secs(60),
        memory: 256 << 20,
    };
    let start = Instant::now();
    let (events, summary) = run_with(
        judge,
        &problem,
        code,
        Mode::Submit,
        &cases(),
        limits,
        &Control::default(),
    );
    assert_eq!(summary.verdict, Verdict::WrongAnswer, "{events:#?}");
    assert_eq!(verdicts(&events), [Verdict::WrongAnswer]);
    assert!(
        start.elapsed() < Duration::from_secs(10),
        "{:?}",
        start.elapsed()
    );
}

#[test]
fn an_endless_loop_is_a_time_limit() {
    let Some(judge) = judge("an_endless_loop_is_a_time_limit") else {
        return;
    };
    let code = "\
class Solution:
    def twoSum(self, nums, target):
        while True:
            pass
";
    let problem = two_sum();
    let limits = Limits::new(Duration::from_secs(1), 256);
    for mode in [Mode::Run, Mode::Submit] {
        let (events, summary) = run_with(
            judge,
            &problem,
            code,
            mode,
            &cases(),
            limits,
            &Control::default(),
        );
        assert_eq!(summary.verdict, Verdict::TimeLimit, "{mode:?}: {events:#?}");
        // The case it was stuck on is reported; the rest never ran.
        assert_eq!(verdicts(&events), [Verdict::TimeLimit]);
        assert_eq!(cases_of(&events)[0].time_ns, None);
        assert_eq!(summary.failed_case, Some(0));
    }
}

#[test]
fn a_syntax_error_says_where() {
    let Some(judge) = judge("a_syntax_error_says_where") else {
        return;
    };
    let code = "class Solution:\n    def twoSum(self, nums, target):\n        return (1 +\n";
    let (events, summary) = run(judge, &two_sum(), code, Mode::Submit, &cases());
    assert_eq!(summary.verdict, Verdict::SyntaxError, "{events:#?}");
    assert!(cases_of(&events).is_empty());
    let syntax = summary.syntax_error.expect("where the error is");
    assert_eq!(syntax.line, Some(3));
    assert!(summary.error.is_some_and(|e| e.contains("line 3")));
}

#[test]
fn exceptions_and_load_errors_are_runtime_errors() {
    let Some(judge) = judge("exceptions_and_load_errors_are_runtime_errors") else {
        return;
    };
    let problem = two_sum();
    let raising = "class Solution:\n    def twoSum(self, nums, target):\n        return [1 // 0]\n";
    let (events, summary) = run(judge, &problem, raising, Mode::Run, &cases());
    assert_eq!(summary.verdict, Verdict::RuntimeError, "{events:#?}");
    assert_eq!(verdicts(&events), [Verdict::RuntimeError; 3]);
    let message = cases_of(&events)[0].message.clone().unwrap_or_default();
    assert!(message.contains("ZeroDivisionError"), "{message}");

    let no_class = "class Answer:\n    pass\n";
    let (events, summary) = run(judge, &problem, no_class, Mode::Submit, &cases());
    assert_eq!(summary.verdict, Verdict::RuntimeError, "{events:#?}");
    assert!(cases_of(&events).is_empty());
    assert!(summary.error.is_some_and(|e| e.contains("Solution")));

    let exits =
        "import os\nclass Solution:\n    def twoSum(self, nums, target):\n        os._exit(3)\n";
    let (events, summary) = run(judge, &problem, exits, Mode::Run, &cases());
    assert_eq!(summary.verdict, Verdict::RuntimeError, "{events:#?}");
    assert_eq!(verdicts(&events), [Verdict::RuntimeError]);
}

#[test]
fn exits_that_look_like_a_broken_installation_are_the_users() {
    let Some(judge) = judge("exits_that_look_like_a_broken_installation_are_the_users") else {
        return;
    };
    let problem = two_sum();
    // The harness's failure code, `env`'s "cannot run" codes, and bubblewrap's message: the
    // installation works (the empty harness runs), so each is the solution's runtime error.
    let endings = [
        ("os._exit(70)", "code 70"),
        ("os._exit(126)", "code 126"),
        ("os._exit(127)", "code 127"),
        (
            "os.write(2, b'bwrap: execvp python3: No such file\\n'); os._exit(1)",
            "code 1",
        ),
        (
            "os.write(2, b'morecode harness: internal error\\n'); os._exit(70)",
            "morecode harness: internal error",
        ),
    ];
    for (ending, said) in endings {
        let code = format!(
            "import os\nclass Solution:\n    def twoSum(self, nums, target):\n        {ending}\n"
        );
        for (mode, at_load) in [(Mode::Submit, false), (Mode::Run, true)] {
            // Also from the top level, before any case.
            let code = if at_load {
                format!("import os\n{ending}\n")
            } else {
                code.clone()
            };
            let (events, summary) = run(judge, &problem, &code, mode, &cases());
            assert_eq!(
                summary.verdict,
                Verdict::RuntimeError,
                "{ending} ({mode:?}): {events:#?}"
            );
            let message = summary.error.clone().unwrap_or_default();
            assert!(message.contains(said), "{ending}: {message}");
            assert!(!message.contains("installation"), "{ending}: {message}");
        }
    }
}

/// A copy of the bundled runtime (hard links where it can) in a fresh directory, for damaging.
fn runtime_copy(name: &str, real: &Runtime) -> std::path::PathBuf {
    let dir = std::path::Path::new(env!("CARGO_TARGET_TMPDIR")).join(format!("runtime-{name}"));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let copy = dir.join("runtime");
    let linked = std::process::Command::new("cp")
        .arg("-al")
        .arg(real.root())
        .arg(&copy)
        .status()
        .is_ok_and(|s| s.success());
    if !linked {
        let _ = std::fs::remove_dir_all(&copy);
        let copied = std::process::Command::new("cp")
            .arg("-a")
            .arg(real.root())
            .arg(&copy)
            .status()
            .unwrap();
        assert!(copied.success());
    }
    copy
}

#[test]
fn a_broken_installation_is_an_internal_error_not_the_users() {
    let Some(judge) = judge("a_broken_installation_is_an_internal_error_not_the_users") else {
        return;
    };
    let problem = two_sum();
    let damages: [(&str, &[&str]); 3] = [
        ("encodings", &["python/lib/python3.12/encodings"]),
        (
            "threading",
            &[
                "python/lib/python3.12/threading.py",
                "python/lib/python3.12/__pycache__",
            ],
        ),
        ("lib", &["python/lib"]),
    ];
    for (name, removed) in damages {
        let root = runtime_copy(name, judge.runtime());
        for path in removed {
            let path = root.join(path);
            if path.is_dir() {
                std::fs::remove_dir_all(&path).unwrap();
            } else {
                std::fs::remove_file(&path).unwrap();
            }
        }
        let runtime = Locations {
            env: Some(root.clone().into_os_string()),
            ..Locations::default()
        }
        .resolve()
        .unwrap();
        let broken = Judge::new(judge.sandbox().clone(), runtime);
        let (events, summary) = run(&broken, &problem, TWO_SUM, Mode::Submit, &cases());
        assert_eq!(
            summary.verdict,
            Verdict::InternalError,
            "{name}: {events:#?}"
        );
        let message = summary.error.clone().unwrap_or_default();
        assert!(
            message.contains("installation is broken"),
            "{name}: {message}"
        );
        assert_eq!(summary.memory_bytes, None, "{name}");
        let _ = std::fs::remove_dir_all(root.parent().unwrap());
    }
}

#[test]
fn a_run_without_cases_is_refused() {
    let Some(judge) = judge("a_run_without_cases_is_refused") else {
        return;
    };
    let problem = two_sum();
    let request = Request {
        problem: &problem,
        code: TWO_SUM,
        mode: Mode::Run,
        cases: &[],
        limits: limits(),
    };
    let mut events = Vec::new();
    let refused = judge.run(&request, &Control::default(), &mut |event| {
        events.push(event)
    });
    assert_eq!(refused, Err(Refused::NoCases));
    assert!(events.is_empty(), "{events:#?}");
}

#[test]
fn started_comes_at_once_before_the_reference_runs() {
    let Some(judge) = judge("started_comes_at_once_before_the_reference_runs") else {
        return;
    };
    let mut problem = two_sum();
    problem.reference = format!("import time\ntime.sleep(1)\n{TWO_SUM}");
    let cases = [TestCase {
        args: vec![json!([1, 2, 3]), json!(5)],
        expected: None,
    }];
    let request = Request {
        problem: &problem,
        code: TWO_SUM,
        mode: Mode::Run,
        cases: &cases,
        limits: limits(),
    };
    let start = Instant::now();
    let mut started = None;
    let summary = judge
        .run(&request, &Control::default(), &mut |event| {
            if matches!(event, Event::Started { .. }) {
                started = Some(start.elapsed());
            }
        })
        .unwrap();
    assert_eq!(summary.verdict, Verdict::Accepted, "{summary:?}");
    let started = started.expect("a Started event");
    assert!(started < Duration::from_millis(100), "{started:?}");
    assert!(start.elapsed() > Duration::from_secs(1));
}

/// A solution that returns `'a' * size`, a wrong answer as long as `size` bytes, on `repeat`
/// copies of Two Sum's first case (the output limit grows with the cases).
fn large_answer(size: usize, repeat: usize) -> (String, Vec<TestCase>) {
    let code = format!(
        "class Solution:\n    def twoSum(self, nums, target):\n        return 'a' * {size}\n"
    );
    let cases = vec![cases()[0].clone(); repeat];
    (code, cases)
}

#[test]
fn a_large_result_is_judged_in_bounded_time() {
    let Some(judge) = judge("a_large_result_is_judged_in_bounded_time") else {
        return;
    };
    // 48 MiB in one line: searching the whole buffer for a newline on every chunk took minutes.
    let (code, cases) = large_answer(48 << 20, 48);
    let limits = Limits::new(Duration::from_secs(5), 512);
    let start = Instant::now();
    let (events, summary) = run_with(
        judge,
        &two_sum(),
        &code,
        Mode::Submit,
        &cases,
        limits,
        &Control::default(),
    );
    let took = start.elapsed();
    assert_eq!(summary.verdict, Verdict::WrongAnswer, "{summary:?}");
    let case = cases_of(&events)[0];
    // Judged whole, reported cut.
    assert!(case.output_truncated);
    assert!(case.output.as_ref().unwrap().as_str().unwrap().len() < 100 << 10);
    assert!(took < Duration::from_secs(20), "the run took {took:?}");
    say(&format!("a 48 MiB result was judged in {took:?}"));
}

/// How long a cancel may take to end a run on a machine with a CPU to spare.
const CANCEL_BUDGET: Duration = Duration::from_millis(200);

/// How long a cancel took to end a run, and how much of that the run's own threads spent ready to
/// run but waiting for a CPU.
///
/// The second part is not held against [`CANCEL_BUDGET`]: on an oversubscribed machine (several
/// builds at once) the thread that has to notice the cancel and kill the payload can wait hundreds
/// of milliseconds for its turn. The kernel counts that wait for each thread, so exactly it is
/// taken off. A sleep, a block or work of the judge's own is not a wait for a CPU, so a late kill
/// still fails, and on an idle machine the budget is the plain 200 ms
/// (`a_late_cancel_is_over_the_budget`). A retry would let a cancel that is slow now and then pass,
/// and the load average is a minute's mean that says nothing of these threads.
///
/// What is not taken off, the waits of the threads reading the pipes and of the payload's own
/// processes as they die, has to fit in the budget: with three busy loops a CPU, what was left of
/// a cancel stayed under 100 ms.
#[derive(Debug)]
struct Latency {
    took: Duration,
    waited_for_cpu: Duration,
}

impl Latency {
    fn in_budget(&self) -> bool {
        self.took.saturating_sub(self.waited_for_cpu) < CANCEL_BUDGET
    }
}

/// The calling thread's `schedstat`, which any thread of this process may read while it lives.
fn this_threads_schedstat() -> PathBuf {
    let task = std::fs::read_link("/proc/thread-self").expect("Linux has /proc/thread-self");
    Path::new("/proc").join(task).join("schedstat")
}

/// How long a thread has been runnable and not running since it started: the second number of its
/// `schedstat`. Zero on a kernel that does not count it, which leaves the budget strict.
fn waited_for_cpu(schedstat: &Path) -> Duration {
    let nanos = std::fs::read_to_string(schedstat)
        .ok()
        .and_then(|stat| stat.split_whitespace().nth(1)?.parse().ok());
    Duration::from_nanos(nanos.unwrap_or(0))
}

/// `flag` as a run's cancel, seen only `late` after it is set: zero for the tests of the budget,
/// more to stand for a kill that comes late. The threads that ask meanwhile sleep or block, so
/// none of it counts as waiting for a CPU.
fn seen_late(flag: &AtomicBool, late: Duration) -> CancelFn<impl Fn() -> bool + Sync + '_> {
    let delayed = Once::new();
    CancelFn(move || {
        let set = flag.load(Ordering::SeqCst);
        if set && !late.is_zero() {
            delayed.call_once(|| std::thread::sleep(late));
        }
        set
    })
}

/// Cancels a run whose results are a backlog of 1 MiB lines, as its first case is reported.
fn cancel_a_large_output(judge: &Judge, late: Duration) -> (Verdict, Latency) {
    // 1 MiB a case, 100 cases: the results come faster than they are judged. The cancel comes
    // as the first case is reported, with the rest of the backlog unjudged.
    let (code, cases) = large_answer(1 << 20, 100);
    let limits = Limits::new(Duration::from_secs(5), 512);
    let problem = two_sum();
    let request = Request {
        problem: &problem,
        code: &code,
        mode: Mode::Run,
        cases: &cases,
        limits,
    };
    let flag = AtomicBool::new(false);
    let cancel = seen_late(&flag, late);
    let control = Control {
        cancel: &cancel,
        cores: &[],
    };
    // Two threads end the run: this one, which kills the payload, and the pipeline's reader,
    // which reports the cases and, with a backlog, the end.
    let caller = this_threads_schedstat();
    let mut cancelled = None;
    let mut reader_waited = Duration::ZERO;
    let mut reported = 0;
    let summary = judge
        .run(&request, &control, &mut |event| match event {
            Event::Case(_) => {
                reported += 1;
                if cancelled.is_none() {
                    let reader = this_threads_schedstat();
                    let before = (waited_for_cpu(&caller), waited_for_cpu(&reader));
                    cancelled = Some((Instant::now(), before, reader));
                    flag.store(true, Ordering::SeqCst);
                }
            }
            Event::Finished(_) => {
                if let Some((_, (_, before), reader)) = &cancelled
                    && *reader != caller
                    && *reader == this_threads_schedstat()
                {
                    reader_waited = waited_for_cpu(reader).saturating_sub(*before);
                }
            }
            Event::Started { .. } => {}
        })
        .unwrap();
    let (cancelled_at, (caller_before, _), _) = cancelled.expect("a case was reported");
    let latency = Latency {
        took: cancelled_at.elapsed(),
        waited_for_cpu: waited_for_cpu(&caller).saturating_sub(caller_before) + reader_waited,
    };
    assert_eq!(reported, 1);
    (summary.verdict, latency)
}

#[test]
fn a_cancel_during_a_large_output_ends_the_run_within_200_ms() {
    let Some(judge) = judge("a_cancel_during_a_large_output_ends_the_run_within_200_ms") else {
        return;
    };
    let (verdict, latency) = cancel_a_large_output(judge, Duration::ZERO);
    assert_eq!(verdict, Verdict::Cancelled);
    assert!(latency.in_budget(), "cancelling: {latency:?}");
    say(&format!(
        "a cancel during a large output ended the run: {latency:?}"
    ));
}

/// The judge in each sandbox mode this machine has, cgroup or not.
fn modes(judge: &Judge) -> Vec<(&'static str, Judge)> {
    let full = judge.sandbox();
    let detection = full.detection();
    let mut modes = vec![(
        "detected",
        Judge::new(full.clone(), judge.runtime().clone()),
    )];
    let rlimits: Sandbox = full
        .without(Layer::Bubblewrap)
        .without(Layer::Cgroup)
        .without(Layer::SeparateUid);
    if detection.available(Layer::Cgroup) {
        modes.push((
            "without the cgroup",
            Judge::new(full.without(Layer::Cgroup), judge.runtime().clone()),
        ));
    }
    if detection.available(Layer::Bubblewrap) || detection.available(Layer::Cgroup) {
        modes.push((
            "rlimits alone",
            Judge::new(rlimits, judge.runtime().clone()),
        ));
    }
    modes
}

#[test]
fn running_out_of_memory_is_a_memory_limit_with_or_without_the_cgroup() {
    let Some(judge) = judge("running_out_of_memory_is_a_memory_limit_with_or_without_the_cgroup")
    else {
        return;
    };
    let problem = two_sum();
    let limits = Limits::new(Duration::from_secs(5), 64);
    for (mode, judge) in modes(judge) {
        // At the top level: the cgroup kills it; without, the allocation fails at load.
        let hog = format!("x = bytearray(600 << 20)\n{TWO_SUM}");
        let (events, summary) = run_with(
            &judge,
            &problem,
            &hog,
            Mode::Submit,
            &cases(),
            limits,
            &Control::default(),
        );
        assert_eq!(summary.verdict, Verdict::MemoryLimit, "{mode}: {events:#?}");

        // A result too large to write: never the judge's error.
        for size in [8usize, 12, 14, 16, 20, 28] {
            let (code, cases) = large_answer(size << 20, 1);
            let (events, summary) = run_with(
                &judge,
                &problem,
                &code,
                Mode::Submit,
                &cases,
                limits,
                &Control::default(),
            );
            assert!(
                matches!(
                    summary.verdict,
                    Verdict::MemoryLimit | Verdict::WrongAnswer | Verdict::RuntimeError
                ),
                "{mode}, {size} MiB: {events:#?}"
            );
            if summary.verdict == Verdict::RuntimeError {
                // Only past the output limit (16 MiB for one case).
                let error = summary.error.clone().unwrap_or_default();
                assert!(
                    error.contains("output limit"),
                    "{mode}, {size} MiB: {error}"
                );
            }
            say(&format!(
                "{mode}: a {size} MiB answer is {}",
                summary.verdict
            ));
        }
    }
}

#[test]
fn prints_are_kept_per_case_and_cannot_forge_a_result() {
    let Some(judge) = judge("prints_are_kept_per_case_and_cannot_forge_a_result") else {
        return;
    };
    let code = TWO_SUM.replace(
        "        seen = {}\n",
        "        seen = {}\n        print('{\"case\":0,\"status\":\"ok\",\"output\":[0,3]}')\n",
    );
    let wrong = code.replace("return [seen[target - x], i]", "return [7, 7]");
    let (events, summary) = run(judge, &two_sum(), &wrong, Mode::Run, &cases());
    assert_eq!(summary.verdict, Verdict::WrongAnswer, "{events:#?}");
    assert!(cases_of(&events)[0].stdout.contains("\"case\":0"));
}

#[test]
fn a_case_without_expected_gets_the_references_answer() {
    let Some(judge) = judge("a_case_without_expected_gets_the_references_answer") else {
        return;
    };
    let problem = two_sum();
    let mut cases = cases();
    cases.push(TestCase {
        args: vec![json!([1, 2, 3]), json!(5)],
        expected: None,
    });
    let (events, summary) = run(judge, &problem, TWO_SUM, Mode::Run, &cases);
    assert_eq!(summary.verdict, Verdict::Accepted, "{events:#?}");
    assert_eq!(cases_of(&events)[3].expected, Some(json!([1, 2])));

    // A wrong answer on it is a wrong answer against the reference's.
    let wrong = TWO_SUM.replace(
        "return [seen[target - x], i]",
        "return [0, 0] if target == 5 else [seen[target - x], i]",
    );
    let (events, summary) = run(judge, &problem, &wrong, Mode::Run, &cases);
    assert_eq!(summary.verdict, Verdict::WrongAnswer, "{events:#?}");
    assert_eq!(summary.failed_case, Some(3));
}

#[test]
fn a_case_the_reference_cannot_answer_is_an_internal_error() {
    let Some(judge) = judge("a_case_the_reference_cannot_answer_is_an_internal_error") else {
        return;
    };
    let mut problem = two_sum();
    problem.reference =
        "class Solution:\n    def twoSum(self, nums, target):\n        raise ValueError('no')\n"
            .to_owned();
    let cases = [TestCase {
        args: vec![json!([1, 2]), json!(3)],
        expected: None,
    }];
    let (events, summary) = run(judge, &problem, TWO_SUM, Mode::Run, &cases);
    assert_eq!(summary.verdict, Verdict::InternalError, "{events:#?}");
    let case = cases_of(&events)[0];
    assert_eq!(case.expected, None);
    assert_eq!(case.output, Some(json!([0, 1])));
    assert!(
        case.message
            .as_deref()
            .is_some_and(|m| m.contains("ValueError")),
        "{case:?}"
    );
}

/// Remove Duplicates of the starter pack: its checker is its own, and `expected` is not what the
/// method returns.
fn remove_duplicates() -> Problem {
    let pack = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packs/starter");
    pack::load_problem(&pack, "remove-duplicates-from-sorted-array")
        .unwrap_or_else(|errors| panic!("{errors:#?}"))
}

fn unexpected(nums: serde_json::Value) -> TestCase {
    TestCase {
        args: vec![nums],
        expected: None,
    }
}

#[test]
fn a_custom_checker_derives_the_expected_value_from_the_reference() {
    let Some(judge) = judge("a_custom_checker_derives_the_expected_value_from_the_reference")
    else {
        return;
    };
    let problem = remove_duplicates();
    let given = TestCase::all_of(&problem)[0].clone();
    // Long enough that the derived value is megabytes of JSON.
    let long: Vec<i64> = (0..200_000).map(|i| 1_000_000_000 + i).collect();
    let cases = [
        unexpected(json!([1, 1, 2, 3, 3])),
        given.clone(),
        unexpected(json!(long)),
    ];
    for mode in [Mode::Run, Mode::Submit] {
        let (events, summary) = run(judge, &problem, &problem.reference, mode, &cases);
        assert_eq!(summary.verdict, Verdict::Accepted, "{summary:?}");
        let expected: Vec<_> = cases_of(&events).iter().map(|c| &c.expected).collect();
        assert_eq!(expected[0], &Some(json!([1, 2, 3])));
        assert_eq!(expected[1], &given.expected);
        assert_eq!(expected[2], &Some(json!(long)));
    }
    let code = "class Solution:\n    def removeDuplicates(self, nums):\n        return 3\n";
    let (events, summary) = run(judge, &problem, code, Mode::Run, &cases[..1]);
    assert_eq!(summary.verdict, Verdict::WrongAnswer, "{events:#?}");
    assert_eq!(
        cases_of(&events)[0].message.as_deref(),
        Some("nums[1] is 1, expected 2")
    );
}

#[test]
fn an_expected_that_cannot_be_derived_is_an_internal_error_naming_the_problem() {
    let Some(judge) = judge("an_expected_that_cannot_be_derived_is_an_internal_error") else {
        return;
    };
    let mut problem = remove_duplicates();
    let check = "def check(args, after, returned, expected):\n    return None\n";
    for (expected, wanted) in [
        (
            "def expected(args, after, returned):\n    raise ValueError('boom')\n",
            "ValueError: boom",
        ),
        (
            "def expected(args, after, returned):\n    return {1}\n",
            "a value JSON cannot hold",
        ),
        (
            "def expected(args, after, returned):\n    while True:\n        pass\n",
            "it did not finish",
        ),
        ("", "its check.py has no `expected`"),
    ] {
        problem.check = Some(format!("{check}{expected}"));
        let cases = [unexpected(json!([1, 1]))];
        let (events, summary) = run(judge, &problem, &problem.reference, Mode::Run, &cases);
        assert_eq!(summary.verdict, Verdict::InternalError, "{events:#?}");
        let case = cases_of(&events)[0];
        assert_eq!(case.expected, None);
        let message = case.message.as_deref().unwrap_or_default();
        assert!(
            message.contains(wanted) && message.contains("`remove-duplicates-from-sorted-array`"),
            "{message}"
        );
    }
}

#[test]
fn cancelling_stops_the_expected_values_being_derived() {
    let Some(judge) = judge("cancelling_stops_the_expected_values_being_derived") else {
        return;
    };
    let mut problem = remove_duplicates();
    problem.check = Some(
        "def check(args, after, returned, expected):\n    return None\n\
         def expected(args, after, returned):\n    while True:\n        pass\n"
            .to_owned(),
    );
    let cases = vec![unexpected(json!([1, 1])); 20];
    let cancelled = AtomicBool::new(false);
    let control = Control {
        cancel: &cancelled,
        cores: &[],
    };
    let (summary, took) = std::thread::scope(|scope| {
        let at = scope.spawn(|| {
            std::thread::sleep(Duration::from_millis(500));
            cancelled.store(true, Ordering::SeqCst);
            Instant::now()
        });
        let (_, summary) = run_with(
            judge,
            &problem,
            &problem.reference,
            Mode::Run,
            &cases,
            limits(),
            &control,
        );
        let done = Instant::now();
        (summary, done - at.join().unwrap())
    });
    assert_eq!(summary.verdict, Verdict::Cancelled);
    // Twenty loops at 5 s of CPU each would be far past this.
    assert!(took < Duration::from_secs(1), "{took:?}");
}

#[test]
fn cancelling_kills_the_run_within_200_ms() {
    let Some(judge) = judge("cancelling_kills_the_run_within_200_ms") else {
        return;
    };
    let (verdict, latency) = cancel_a_loop(judge, Duration::ZERO);
    assert_eq!(verdict, Verdict::Cancelled);
    assert!(latency.in_budget(), "cancelling: {latency:?}");

    // Cancelled before it starts: nothing runs.
    let cancel = AtomicBool::new(true);
    let control = Control {
        cancel: &cancel,
        cores: &[],
    };
    let (events, summary) = run_with(
        judge,
        &two_sum(),
        TWO_SUM,
        Mode::Run,
        &cases(),
        limits(),
        &control,
    );
    assert_eq!(summary.verdict, Verdict::Cancelled);
    assert_eq!(events.len(), 2, "{events:#?}");
}

#[test]
fn a_memory_hog_is_a_memory_limit() {
    let Some(judge) = judge("a_memory_hog_is_a_memory_limit") else {
        return;
    };
    if !has_cgroup(judge) {
        skip(
            "a_memory_hog_is_a_memory_limit",
            "the cgroup layer, which bounds the hog, is unavailable",
        );
        return;
    }
    // 512 MiB against a 64 MiB limit.
    let code = "class Solution:\n    def twoSum(self, nums, target):\n        hog = bytearray(512 << 20)\n        return [len(hog)]\n";
    let limits = Limits::new(Duration::from_secs(2), 64);
    let (events, summary) = run_with(
        judge,
        &two_sum(),
        code,
        Mode::Submit,
        &cases(),
        limits,
        &Control::default(),
    );
    assert_eq!(summary.verdict, Verdict::MemoryLimit, "{events:#?}");
    assert_eq!(verdicts(&events), [Verdict::MemoryLimit]);
}

#[test]
fn memory_is_measured_above_the_empty_run() {
    let Some(judge) = judge("memory_is_measured_above_the_empty_run") else {
        return;
    };
    if !has_cgroup(judge) {
        skip(
            "memory_is_measured_above_the_empty_run",
            "the cgroup layer, which measures memory, is unavailable",
        );
        return;
    }
    let baseline = judge.baseline_memory().expect("an empty run's peak");
    assert!(baseline > 1 << 20, "{baseline}");
    // 64 MiB held during the call.
    let code = "class Solution:\n    def twoSum(self, nums, target):\n        held = bytearray(64 << 20)\n        return [0, 3] if target == 7 else [0, 1] if target == 10 else [0, 4]\n";
    let (events, summary) = run(judge, &two_sum(), code, Mode::Submit, &cases());
    assert_eq!(summary.verdict, Verdict::Accepted, "{events:#?}");
    let memory = summary.memory_bytes.unwrap();
    assert!((60 << 20..100 << 20).contains(&memory), "{memory}");
    let (_, small) = run(judge, &two_sum(), TWO_SUM, Mode::Submit, &cases());
    assert!(small.memory_bytes.unwrap() < 16 << 20, "{small:?}");
}

#[test]
fn a_run_can_be_pinned_to_a_core() {
    let Some(judge) = judge("a_run_can_be_pinned_to_a_core") else {
        return;
    };
    let code = TWO_SUM.replace(
        "        seen = {}\n",
        "        import os\n        print(sorted(os.sched_getaffinity(0)))\n        seen = {}\n",
    );
    let control = Control {
        cancel: &morecode_judge::pipeline::Never,
        cores: &[0],
    };
    let (events, summary) = run_with(
        judge,
        &two_sum(),
        &code,
        Mode::Run,
        &cases(),
        limits(),
        &control,
    );
    assert_eq!(summary.verdict, Verdict::Accepted, "{events:#?}");
    assert_eq!(cases_of(&events)[0].stdout, "[0]\n");
}

/// The time a run takes, the median of 20, for the docs:
/// `cargo test --release -p morecode-judge --test pipeline -- --ignored --nocapture overhead`.
#[test]
#[ignore = "a measurement, not a check"]
fn overhead() {
    let Some(judge) = judge("overhead") else {
        return;
    };
    let problem = two_sum();
    let all = cases();
    let examples: Vec<TestCase> = all[..2].to_vec();
    let empty = "class Solution:\n    def twoSum(self, nums, target):\n        return []\n";
    judge.baseline_memory();
    let measure = |code: &str, mode: Mode, cases: &[TestCase]| {
        let mut times: Vec<Duration> = (0..20)
            .map(|_| {
                let start = Instant::now();
                run(judge, &problem, code, mode, cases);
                start.elapsed()
            })
            .collect();
        times.sort();
        times[times.len() / 2]
    };
    say(&format!("{}", judge.sandbox().detection()));
    say(&format!(
        "empty answer (1 case): {:?}",
        measure(empty, Mode::Run, &all[..1])
    ));
    say(&format!(
        "Two Sum, Run (2 examples): {:?}",
        measure(TWO_SUM, Mode::Run, &examples)
    ));
    say(&format!(
        "Two Sum, Submit (3 cases): {:?}",
        measure(TWO_SUM, Mode::Submit, &all)
    ));
}

/// Cancels a run of an endless loop once it is under way; returns the verdict and how long the
/// cancel took to end the run.
fn cancel_a_loop(judge: &Judge, late: Duration) -> (Verdict, Latency) {
    let code = "class Solution:\n    def twoSum(self, nums, target):\n        while True:\n            pass\n";
    let problem = two_sum();
    let cases = cases();
    let limits = Limits {
        cpu_time: Duration::from_secs(30),
        wall_time: Duration::from_secs(60),
        memory: 256 << 20,
    };
    let flag = AtomicBool::new(false);
    let cancel = seen_late(&flag, late);
    let (send_schedstat, schedstat) = mpsc::channel();
    std::thread::scope(|scope| {
        // The thread that runs the judge also watches the payload and kills it; the loop writes
        // no results, so the pipeline's reader has nothing to do.
        let worker = scope.spawn(|| {
            let watcher = this_threads_schedstat();
            send_schedstat.send(watcher.clone()).unwrap();
            let control = Control {
                cancel: &cancel,
                cores: &[],
            };
            let (_, summary) = run_with(
                judge,
                &problem,
                code,
                Mode::Submit,
                &cases,
                limits,
                &control,
            );
            (summary, Instant::now(), waited_for_cpu(&watcher))
        });
        let watcher = schedstat.recv().unwrap();
        std::thread::sleep(Duration::from_millis(700));
        let waited_before = waited_for_cpu(&watcher);
        let cancelled_at = Instant::now();
        flag.store(true, Ordering::SeqCst);
        let (summary, finished_at, waited) = worker.join().unwrap();
        let latency = Latency {
            took: finished_at - cancelled_at,
            waited_for_cpu: waited.saturating_sub(waited_before),
        };
        (summary.verdict, latency)
    })
}

#[test]
fn a_late_cancel_is_over_the_budget() {
    let Some(judge) = judge("a_late_cancel_is_over_the_budget") else {
        return;
    };
    // However loaded the machine, the delay is a sleep, never taken off as a wait for a CPU.
    let late = CANCEL_BUDGET + Duration::from_millis(100);
    for (what, (verdict, latency)) in [
        ("a loop", cancel_a_loop(judge, late)),
        ("a large output", cancel_a_large_output(judge, late)),
    ] {
        assert_eq!(verdict, Verdict::Cancelled, "{what}");
        assert!(!latency.in_budget(), "{what}: {latency:?}");
    }
}

#[test]
fn every_sandbox_mode_judges_alike() {
    use morecode_judge::Judge;
    use morecode_judge::sandbox::Layer;
    let Some(judge) = judge("every_sandbox_mode_judges_alike") else {
        return;
    };
    let full = judge.sandbox();
    let detection = full.detection();
    let mut modes = Vec::new();
    if detection.available(Layer::Bubblewrap) && detection.available(Layer::Cgroup) {
        modes.push(("bubblewrap alone", full.without(Layer::Cgroup)));
        modes.push(("cgroup alone", full.without(Layer::Bubblewrap)));
    }
    modes.push((
        "rlimits alone",
        full.without(Layer::Bubblewrap)
            .without(Layer::Cgroup)
            .without(Layer::SeparateUid),
    ));
    let problem = two_sum();
    let looping = "class Solution:\n    def twoSum(self, nums, target):\n        while True:\n            pass\n";
    for (mode, sandbox) in modes {
        let judge = Judge::new(sandbox, judge.runtime().clone());
        let (events, summary) = run(&judge, &problem, TWO_SUM, Mode::Submit, &cases());
        assert_eq!(summary.verdict, Verdict::Accepted, "{mode}: {events:#?}");
        assert_eq!(summary.memory_bytes.is_some(), has_cgroup(&judge), "{mode}");
        let limits = Limits::new(Duration::from_secs(1), 256);
        let (events, summary) = run_with(
            &judge,
            &problem,
            looping,
            Mode::Run,
            &cases(),
            limits,
            &Control::default(),
        );
        assert_eq!(summary.verdict, Verdict::TimeLimit, "{mode}: {events:#?}");
        let (verdict, latency) = cancel_a_loop(&judge, Duration::ZERO);
        assert_eq!(verdict, Verdict::Cancelled, "{mode}");
        assert!(latency.in_budget(), "{mode}: cancelling: {latency:?}");
        say(&format!("{mode}: a cancel ended the run: {latency:?}"));
    }
}

/// The reviewer's two cases of a large result, for the docs:
/// `cargo test --release -p morecode-judge --test pipeline -- --ignored --nocapture large_result_timings`.
/// A 100 MiB answer on Submit (100 cases, so the output limit holds it), and a cancel at several
/// points of a 150 MiB answer (150 cases); a run already judged when the cancel comes keeps its
/// verdict.
#[test]
#[ignore = "a measurement, not a check"]
fn large_result_timings() {
    let Some(judge) = judge("large_result_timings") else {
        return;
    };
    let problem = two_sum();
    let limits = Limits::new(Duration::from_secs(5), 2048);
    let (code, cases) = large_answer(100 << 20, 100);
    let start = Instant::now();
    let (_, summary) = run_with(
        judge,
        &problem,
        &code,
        Mode::Submit,
        &cases,
        limits,
        &Control::default(),
    );
    say(&format!(
        "Submit, a 100 MiB answer: {} in {:?}",
        summary.verdict,
        start.elapsed()
    ));

    let (code, cases) = large_answer(150 << 20, 150);
    for delay in [300u64, 800, 1500, 3000] {
        let cancel = AtomicBool::new(false);
        let (summary, took) = std::thread::scope(|scope| {
            let worker = scope.spawn(|| {
                let control = Control {
                    cancel: &cancel,
                    cores: &[],
                };
                let (_, summary) = run_with(
                    judge,
                    &problem,
                    &code,
                    Mode::Submit,
                    &cases,
                    limits,
                    &control,
                );
                (summary, Instant::now())
            });
            std::thread::sleep(Duration::from_millis(delay));
            let cancelled_at = Instant::now();
            cancel.store(true, Ordering::SeqCst);
            let (summary, finished_at) = worker.join().unwrap();
            (summary, finished_at - cancelled_at)
        });
        say(&format!(
            "a cancel {delay} ms into a 150 MiB answer: {} after {took:?}",
            summary.verdict
        ));
    }
}
