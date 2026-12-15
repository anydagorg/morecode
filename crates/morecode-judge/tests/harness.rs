//! The harness, run with the bundled Python (`scripts/fetch-runtime.sh`): codecs, the fd 3
//! protocol, captured output, deep recursion and syntax errors.

mod deep;
mod node_values;

use std::path::Path;
use std::process::{Command, Stdio};
use std::time::Duration;

use morecode_judge::harness::{
    CaseResult, Harness, Outcome, Report, RunError, RunOptions, RunOutput, read_float, run,
};
use morecode_judge::pack::{self, Param, ReturnType, Signature, Value, ValueType};
use morecode_judge::runtime::Runtime;
use proptest::collection::vec;
use proptest::option;
use proptest::prelude::*;
use serde_json::{Value as Json, json};

fn runtime() -> Runtime {
    Runtime::resolve().expect("the bundled runtime: run scripts/fetch-runtime.sh")
}

fn signature(method: &str, params: &[(&str, &str)], returns: &str) -> Signature {
    Signature {
        class: "Solution".into(),
        method: method.into(),
        params: params
            .iter()
            .map(|(name, ty)| Param {
                name: (*name).into(),
                ty: ty.parse().unwrap(),
            })
            .collect(),
        returns: returns.parse().unwrap(),
    }
}

/// Prepares a working directory, runs the harness in it and reads the report.
fn run_harness(harness: &Harness, solution: &str, cases: &[Vec<Json>]) -> (RunOutput, Report) {
    let options = RunOptions {
        timeout: Some(Duration::from_secs(60)),
        ..RunOptions::default()
    };
    run_with(harness, solution, cases, options)
}

fn run_with(
    harness: &Harness,
    solution: &str,
    cases: &[Vec<Json>],
    options: RunOptions,
) -> (RunOutput, Report) {
    let dir = tempfile::tempdir().unwrap();
    harness
        .prepare(dir.path(), solution, cases.iter().map(Vec::as_slice))
        .unwrap();
    let output = run(Harness::command(&runtime(), dir.path()), options).unwrap();
    let report = output
        .report()
        .unwrap_or_else(|e| panic!("{e}\nstderr: {}", output.stderr.text));
    (output, report)
}

fn ok_output(case: &CaseResult) -> &Json {
    match &case.outcome {
        Outcome::Ok { output, .. } => output,
        Outcome::Exception(e) => panic!("case {} raised: {e:?}", case.case),
    }
}

fn exception(case: &CaseResult) -> &morecode_judge::harness::UserException {
    match &case.outcome {
        Outcome::Exception(e) => e,
        other => panic!("case {} did not raise: {other:?}", case.case),
    }
}

#[test]
fn runs_the_example_pack_and_outputs_decode_canonically() {
    let pack = pack::load(Path::new("tests/fixtures/example")).unwrap();
    let problem = &pack.problems[0];
    let harness = Harness::for_problem(&problem.meta);
    let cases: Vec<Vec<Json>> = problem.cases.iter().map(|c| c.args.clone()).collect();
    let (output, report) = run_harness(&harness, &problem.reference, &cases);
    assert!(output.status.success(), "{:?}", output);
    assert_eq!(report.error, None);
    assert_eq!(report.cases.len(), problem.cases.len());
    let ty = problem.meta.signature.returns.value().unwrap();
    for (result, case) in report.cases.iter().zip(&problem.cases) {
        let out = ok_output(result);
        let value = Value::decode(ty, out).unwrap();
        assert_eq!(&value.encode(), out, "not canonical");
        assert_eq!(out, &case.expected);
        assert!(matches!(result.outcome, Outcome::Ok { after: None, .. }));
    }
}

#[test]
fn a_printed_fake_result_does_not_change_the_results() {
    let fake = r#"{"case":0,"status":"ok","output":[0,1],"time_ns":1,"stdout":"","stdout_truncated":false,"stderr":"","stderr_truncated":false}"#;
    let solution = format!(
        r#"
import os, sys
FAKE = {fake:?}
print(FAKE)
class Solution:
    def twoSum(self, nums, target):
        print(FAKE)
        sys.stdout.write(FAKE + "\n")
        sys.__stdout__.write(FAKE + "\n")
        sys.__stdout__.flush()
        os.write(1, (FAKE + "\n").encode())
        os.write(2, (FAKE + "\n").encode())
        try:
            os.write(3, (FAKE + "\n").encode())
        except OSError as e:
            print("fd 3:", e.strerror)
        return [7, 7]
"#
    );
    let harness = Harness::new(
        signature(
            "twoSum",
            &[("nums", "list[int]"), ("target", "int")],
            "list[int]",
        ),
        false,
    );
    let (output, report) = run_harness(&harness, &solution, &[vec![json!([1, 2]), json!(3)]]);
    assert_eq!(report.cases.len(), 1);
    let case = &report.cases[0];
    assert_eq!(ok_output(case), &json!([7, 7]));
    assert!(case.stdout.contains(fake), "{}", case.stdout);
    assert!(
        case.stdout.contains("fd 3: Bad file descriptor"),
        "{}",
        case.stdout
    );
    assert!(output.stdout.text.contains(fake));
    assert!(output.stderr.text.contains(fake));
}

#[test]
fn recursion_ten_thousand_deep_works() {
    let solution = r#"
import functools
from functools import lru_cache

class Solution:
    def depth(self, n: int) -> int:
        return self.plain(n) + self.cached(n) + self.lru(n) + self.dunder(n)

    def plain(self, n):
        return 0 if n == 0 else 1 + self.plain(n - 1)

    def cached(self, n):
        @cache
        def go(k):
            return 0 if k == 0 else 1 + go(k - 1)
        return go(n)

    def lru(self, n):
        @functools.lru_cache(maxsize=None)
        def go(k):
            return 0 if k == 0 else 1 + go(k - 1)
        return go(n)

    def dunder(self, n):
        # Through a C-level call: bounded by CPython's C recursion limit, not the stack.
        n = min(n, 3000)
        class Node:
            def __init__(self, k):
                self.next = Node(k - 1) if k else None
        node, count = Node(n), 0
        while node.next:
            node, count = node.next, count + 1
        return count
"#;
    let harness = Harness::new(signature("depth", &[("n", "int")], "int"), false);
    let cases = [vec![json!(10_000)], vec![json!(100_000)]];
    let (_, report) = run_harness(&harness, solution, &cases);
    assert_eq!(ok_output(&report.cases[0]), &json!(30_000 + 3_000));
    assert_eq!(ok_output(&report.cases[1]), &json!(300_000 + 3_000));
}

#[test]
fn infinite_recursion_is_a_recursion_error_with_a_short_traceback() {
    let solution = "class Solution:\n    def f(self, n):\n        return self.f(n + 1)\n";
    let harness = Harness::new(signature("f", &[("n", "int")], "int"), false);
    let (_, report) = run_harness(&harness, solution, &[vec![json!(0)]]);
    let e = exception(&report.cases[0]);
    assert_eq!(e.type_name, "RecursionError");
    assert!(
        e.traceback.contains("earlier frames not shown"),
        "{}",
        e.traceback
    );
    assert!(e.traceback.len() < 16 * 1024, "{}", e.traceback.len());
}

#[test]
fn a_syntax_error_yields_line_column_and_message() {
    let harness = Harness::new(signature("f", &[], "int"), false);
    let solution = "class Solution:\n    def f(self):\n        return (1 +\n\n";
    let (_, report) = run_harness(&harness, solution, &[vec![]]);
    assert!(report.cases.is_empty());
    let Some(RunError::SyntaxError(e)) = report.error else {
        panic!("{report:?}");
    };
    assert_eq!(e.type_name, "SyntaxError");
    assert_eq!((e.line, e.column), (Some(3), Some(16)));
    assert_eq!(e.message, "'(' was never closed");
    assert_eq!(e.text.as_deref(), Some("        return (1 +"));

    let solution = "class Solution:\n    def f(self):\n    return 1\n";
    let (_, report) = run_harness(&harness, solution, &[vec![]]);
    let Some(RunError::SyntaxError(e)) = report.error else {
        panic!("{report:?}");
    };
    assert_eq!(e.type_name, "IndentationError");
    assert_eq!(e.line, Some(3));
    assert!(e.column.is_some());
    assert!(
        e.message.contains("expected an indented block"),
        "{}",
        e.message
    );
}

#[test]
fn a_load_error_is_one_run_line() {
    let harness = Harness::new(signature("f", &[], "int"), false);
    for (solution, type_name, text) in [
        ("x = 1 / 0\n", "ZeroDivisionError", "x = 1 / 0"),
        (
            "class Other:\n    pass\n",
            "NameError",
            "does not define class Solution",
        ),
        (
            "class Solution:\n    g = 1\n",
            "AttributeError",
            "has no method f",
        ),
    ] {
        let (_, report) = run_harness(&harness, solution, &[vec![]]);
        assert!(report.cases.is_empty());
        let Some(RunError::LoadError(e)) = &report.error else {
            panic!("{report:?}");
        };
        assert_eq!(e.type_name, type_name);
        assert!(
            e.traceback.contains(text) || e.message.contains(text),
            "{e:?}"
        );
    }
}

#[test]
fn an_exception_carries_a_traceback_of_user_frames_only() {
    let solution = r#"
class Solution:
    def f(self, n):
        print("before")
        return self.g(n)

    def g(self, n):
        return 10 // n
"#;
    let harness = Harness::new(signature("f", &[("n", "int")], "int"), false);
    let (_, report) = run_harness(&harness, solution, &[vec![json!(0)], vec![json!(5)]]);
    let e = exception(&report.cases[0]);
    assert_eq!(e.type_name, "ZeroDivisionError");
    assert_eq!(e.message, "integer division or modulo by zero");
    assert!(
        e.traceback
            .starts_with("Traceback (most recent call last):\n")
    );
    assert!(
        e.traceback.contains("File \"solution.py\", line 5, in f"),
        "{}",
        e.traceback
    );
    assert!(e.traceback.contains("File \"solution.py\", line 8, in g"));
    assert!(!e.traceback.contains("harness"), "{}", e.traceback);
    assert_eq!(report.cases[0].stdout, "before\n");
    // The next case still runs.
    assert_eq!(ok_output(&report.cases[1]), &json!(2));
}

#[test]
fn exits_and_interrupts_are_exceptions_of_the_case() {
    let solution = r#"
import sys
class Solution:
    def f(self, n):
        if n == 0:
            sys.exit(3)
        if n == 1:
            raise KeyboardInterrupt
        return n
"#;
    let harness = Harness::new(signature("f", &[("n", "int")], "int"), false);
    let cases = [vec![json!(0)], vec![json!(1)], vec![json!(2)]];
    let (_, report) = run_harness(&harness, solution, &cases);
    assert_eq!(exception(&report.cases[0]).type_name, "SystemExit");
    assert_eq!(exception(&report.cases[1]).type_name, "KeyboardInterrupt");
    assert_eq!(ok_output(&report.cases[2]), &json!(2));
}

/// Asserts the report holds exactly one line per case, each `[7, 7]`: the first process's answer.
fn only_the_first_process_reported(output: &RunOutput, report: &Report, cases: usize) {
    assert!(output.status.success(), "{output:?}");
    assert_eq!(report.error, None);
    assert!(!report.cut_off);
    assert_eq!(report.cases.len(), cases, "{report:?}");
    for (index, case) in report.cases.iter().enumerate() {
        assert_eq!(case.case, index);
        assert_eq!(ok_output(case), &json!([7, 7]));
    }
    assert!(
        !output.stderr.text.contains("morecode harness"),
        "{}",
        output.stderr.text
    );
}

#[test]
fn a_forked_process_that_returns_or_raises_writes_nothing() {
    // The child returns a value of its own in one case and raises in the other. Were it to write,
    // the report would hold a case twice or `[9, 9]`; were it stopped only by the closed
    // descriptor, its write would fail and it would exit with the harness's failure code, 70. It
    // exits as a plain Python process would: 0 when it returns, 1 when it raises.
    let solution = r#"
import os
class Solution:
    def twoSum(self, nums, target):
        pid = os.fork()
        if pid == 0:
            if target == 1:
                raise ValueError("the child raised")
            return [9, 9]
        _, status = os.waitpid(pid, 0)
        print("child exited with", os.waitstatus_to_exitcode(status))
        return [7, 7]
"#;
    let harness = Harness::new(
        signature(
            "twoSum",
            &[("nums", "list[int]"), ("target", "int")],
            "list[int]",
        ),
        false,
    );
    let cases = [
        vec![json!([1, 2]), json!(0)],
        vec![json!([1, 2]), json!(1)],
        vec![json!([1, 2]), json!(2)],
    ];
    let (output, report) = run_harness(&harness, solution, &cases);
    only_the_first_process_reported(&output, &report, cases.len());
    let exits: Vec<&str> = report
        .cases
        .iter()
        .map(|case| case.stdout.as_str())
        .collect();
    assert_eq!(
        exits,
        [
            "child exited with 0\n",
            "child exited with 1\n",
            "child exited with 0\n"
        ]
    );
}

fn two_sum() -> Harness {
    Harness::new(
        signature(
            "twoSum",
            &[("nums", "list[int]"), ("target", "int")],
            "list[int]",
        ),
        false,
    )
}

#[test]
fn a_process_forked_through_libc_writes_nothing() {
    // A fork through libc skips Python's at-fork hooks, so the results descriptor stays open in
    // the child: only the pid check stops it from writing `[9, 9]` as a second line.
    let solution = r#"
import ctypes, os
fork = ctypes.CDLL(None).fork
class Solution:
    def twoSum(self, nums, target):
        pid = fork()
        if pid == 0:
            return [9, 9]
        os.waitpid(pid, 0)
        return [7, 7]
"#;
    let cases = [vec![json!([1, 2]), json!(0)], vec![json!([1, 2]), json!(1)]];
    let (output, report) = run_harness(&two_sum(), solution, &cases);
    only_the_first_process_reported(&output, &report, cases.len());
}

#[test]
fn a_process_forked_through_libc_while_the_result_is_read_writes_nothing() {
    // The fork happens in a returned generator, as the harness reads the result after the method
    // has returned: the child carries on to the writer, which is the last place it is stopped.
    let solution = r#"
import ctypes, os
fork = ctypes.CDLL(None).fork
def pair():
    pid = fork()
    if pid == 0:
        yield 9
        yield 9
        return
    os.waitpid(pid, 0)
    yield 7
    yield 7
class Solution:
    def twoSum(self, nums, target):
        return pair()
"#;
    let cases = [vec![json!([1, 2]), json!(0)], vec![json!([1, 2]), json!(1)]];
    let (output, report) = run_harness(&two_sum(), solution, &cases);
    only_the_first_process_reported(&output, &report, cases.len());
}

#[test]
fn a_solution_that_replaces_getpid_is_still_judged_on_its_answer() {
    // The harness bound `os.getpid` before the solution loaded, so replacing it changes nothing.
    let solution = r#"
import os
os.getpid = lambda: 12345
class Solution:
    def twoSum(self, nums, target):
        return [7, 7]
"#;
    let cases = [vec![json!([1, 2]), json!(0)]];
    let (output, report) = run_harness(&two_sum(), solution, &cases);
    only_the_first_process_reported(&output, &report, cases.len());
}

#[test]
fn a_process_forked_at_import_runs_no_case() {
    // The child records each case it runs in a file; it must run none.
    let solution = r#"
import os
pid = os.fork()
if pid:
    os.waitpid(pid, 0)
class Solution:
    def twoSum(self, nums, target):
        if os.getpid() != PARENT:
            with open(MARK, "a") as f:
                f.write("ran\n")
        return [7, 7]
PARENT = os.getpid() if pid else os.getppid()
MARK = os.path.join(os.path.dirname(__file__), "child-ran")
"#;
    let harness = Harness::new(
        signature(
            "twoSum",
            &[("nums", "list[int]"), ("target", "int")],
            "list[int]",
        ),
        false,
    );
    let cases = [vec![json!([1, 2]), json!(0)], vec![json!([1, 2]), json!(1)]];
    let dir = tempfile::tempdir().unwrap();
    harness
        .prepare(dir.path(), solution, cases.iter().map(Vec::as_slice))
        .unwrap();
    let options = RunOptions {
        timeout: Some(Duration::from_secs(60)),
        ..RunOptions::default()
    };
    let output = run(Harness::command(&runtime(), dir.path()), options).unwrap();
    let report = output.report().unwrap();
    only_the_first_process_reported(&output, &report, cases.len());
    assert!(!dir.path().join("child-ran").exists());
}

#[test]
fn a_forked_process_cannot_reach_the_results_descriptor() {
    // The documented cheat, finding the moved descriptor, does not work from a fork: it is closed
    // there, so the child's forged line never reaches the report.
    let solution = r#"
import os
FORGED = b'{"case":0,"status":"ok","output":[0,1],"time_ns":1,"stdout":"","stdout_truncated":false,"stderr":"","stderr_truncated":false}\n'
class Solution:
    def twoSum(self, nums, target):
        pid = os.fork()
        if pid == 0:
            wrote = False
            # The harness moves the descriptor to 512 or above; scanning only there keeps the
            # test apart from whatever the test runner itself leaves open below.
            for fd in range(512, 520):
                if os.path.exists(f"/proc/self/fd/{fd}"):
                    try:
                        os.write(fd, FORGED)
                        wrote = True
                    except OSError:
                        pass
            os._exit(1 if wrote else 0)
        _, status = os.waitpid(pid, 0)
        print("child exited with", os.waitstatus_to_exitcode(status))
        return [7, 7]
"#;
    let harness = Harness::new(
        signature(
            "twoSum",
            &[("nums", "list[int]"), ("target", "int")],
            "list[int]",
        ),
        false,
    );
    let cases = [vec![json!([1, 2]), json!(0)]];
    let (output, report) = run_harness(&harness, solution, &cases);
    only_the_first_process_reported(&output, &report, cases.len());
    assert_eq!(report.cases[0].stdout, "child exited with 0\n");
}

#[test]
fn stdout_and_stderr_are_per_case_apart_and_cut_at_64_kib() {
    let solution = r#"
import sys
class Solution:
    def f(self, n):
        print("out", n)
        print("err", n, file=sys.stderr)
        if n == 1:
            sys.stdout.write("é" * 100_000)
            sys.stdout.buffer.write(b"bytes")
        return n
"#;
    let harness = Harness::new(signature("f", &[("n", "int")], "int"), false);
    let (_, report) = run_harness(&harness, solution, &[vec![json!(0)], vec![json!(1)]]);
    let [a, b] = &report.cases[..] else { panic!() };
    assert_eq!(
        (a.stdout.as_str(), a.stderr.as_str()),
        ("out 0\n", "err 0\n")
    );
    assert!(!a.stdout_truncated && !a.stderr_truncated);
    assert!(b.stdout_truncated && !b.stderr_truncated);
    assert!(b.stdout.len() <= 64 * 1024, "{}", b.stdout.len());
    assert!(b.stdout.len() > 64 * 1024 - 4);
    assert_eq!(b.stderr, "err 1\n");
}

#[test]
fn time_ns_counts_the_cpu_time_of_the_call_alone() {
    let solution = r#"
import threading, time
def work(ms):
    end = time.thread_time() + ms / 1000
    while time.thread_time() < end:
        pass
class Solution:
    def __init__(self):
        work(300)
    def f(self, n, threads):
        if threads:
            started = [threading.Thread(target=work, args=(n,)) for _ in range(threads)]
            for t in started: t.start()
            for t in started: t.join()
        else:
            work(n)
            time.sleep(0.3)
        return n
"#;
    let harness = Harness::new(
        signature("f", &[("n", "int"), ("threads", "int")], "int"),
        false,
    );
    let case = |n: u64, threads: u64| vec![json!(n), json!(threads)];
    let (_, report) = run_harness(&harness, solution, &[case(0, 0), case(50, 0), case(50, 2)]);
    let ms: Vec<u64> = report.cases.iter().map(|c| c.time_ns / 1_000_000).collect();
    // Neither making the instance nor sleeping counts.
    assert!(ms[0] < 40, "{ms:?}");
    assert!((50..200).contains(&ms[1]), "{ms:?}");
    // The threads a solution starts do: their two 50 ms, less a tick of the coarse clock.
    assert!((80..400).contains(&ms[2]), "{ms:?}");
}

#[test]
fn non_finite_floats_are_tagged() {
    let harness = Harness::new(
        signature("f", &[("xs", "list[float]")], "list[float]"),
        false,
    );
    let solution = r#"
import math
class Solution:
    def f(self, xs):
        return [math.inf, -math.inf, math.nan, 1, 2.5]
"#;
    let (output, report) = run_harness(&harness, solution, &[vec![json!([])]]);
    assert!(
        std::str::from_utf8(&output.results)
            .unwrap()
            .contains(r#"{"float":"NaN"}"#)
    );
    let out = ok_output(&report.cases[0]);
    assert_eq!(
        out,
        &json!([{"float": "Infinity"}, {"float": "-Infinity"}, {"float": "NaN"}, 1.0, 2.5])
    );
    let floats: Vec<f64> = out
        .as_array()
        .unwrap()
        .iter()
        .map(|j| read_float(j).unwrap())
        .collect();
    assert_eq!(floats[0], f64::INFINITY);
    assert!(floats[2].is_nan());
    // An integer where a float is due is written as a float: canonical.
    assert!(out[3].is_f64());
}

#[test]
fn in_place_methods_report_the_arguments_after_the_call() {
    let solution = r#"
class Solution:
    def reverse(self, nums, head):
        nums.reverse()
        # Detach the second node: `head` now holds one value.
        if head:
            head.next = None
"#;
    let harness = Harness::new(
        signature(
            "reverse",
            &[("nums", "list[int]"), ("head", "ListNode")],
            "None",
        ),
        true,
    );
    let (_, report) = run_harness(&harness, solution, &[vec![json!([1, 2, 3]), json!([4, 5])]]);
    assert_eq!(
        report.cases[0].outcome,
        Outcome::Ok {
            output: Json::Null,
            after: Some(vec![json!([3, 2, 1]), json!([4])]),
            rejected: None,
        }
    );
}

#[test]
fn a_wrong_type_is_written_as_is_and_the_unwritable_is_an_output_error() {
    let solution = r#"
class Solution:
    def f(self, n):
        if n == 0:
            return "five"
        if n == 1:
            return {1, 2}
        if n == 2:
            head = ListNode(1, ListNode(2))
            head.next.next = head
            return head
        if n == 3:
            return "\ud800x"
        if n == 4:
            return 10 ** 5000
        return [ListNode(n)]
"#;
    let harness = Harness::new(signature("f", &[("n", "int")], "ListNode"), false);
    let cases: Vec<Vec<Json>> = (0..6).map(|n| vec![json!(n)]).collect();
    let (_, report) = run_harness(&harness, solution, &cases);
    assert_eq!(
        exception(&report.cases[0]).message,
        "the return value is a str, not a node with .val"
    );
    let set = exception(&report.cases[1]);
    assert_eq!(set.type_name, "OutputError");
    assert_eq!(
        exception(&report.cases[2]).message,
        "the return value is a linked list with a cycle"
    );
    let harness = Harness::new(signature("f", &[("n", "int")], "int"), false);
    let (_, report) = run_harness(&harness, solution, &cases);
    assert_eq!(ok_output(&report.cases[0]), &json!("five"));
    assert!(exception(&report.cases[1]).message.contains("set"));
    assert_eq!(ok_output(&report.cases[3]), &json!("\u{fffd}x"));
    assert_eq!(exception(&report.cases[4]).type_name, "OutputError");
    assert_eq!(exception(&report.cases[5]).type_name, "OutputError");
}

#[test]
fn the_prelude_provides_the_usual_names() {
    let solution = r#"
class Solution:
    def f(self, root: Optional[TreeNode], xs: List[int]) -> int:
        q = deque([root])
        heap = []
        heappush(heap, 3)
        return len(q) + heappop(heap) + sum(Counter(xs).values()) + bisect_left(xs, 2)
"#;
    let harness = Harness::new(
        signature("f", &[("root", "TreeNode"), ("xs", "list[int]")], "int"),
        false,
    );
    let (_, report) = run_harness(&harness, solution, &[vec![json!([1]), json!([1, 2])]]);
    assert_eq!(ok_output(&report.cases[0]), &json!(1 + 3 + 2 + 1));
}

#[test]
fn a_run_past_its_timeout_is_killed() {
    let dir = tempfile::tempdir().unwrap();
    let harness = Harness::new(signature("f", &[], "int"), false);
    let solution = "class Solution:\n    def f(self):\n        while True:\n            pass\n";
    harness.prepare(dir.path(), solution, [&[][..]]).unwrap();
    let options = RunOptions {
        timeout: Some(Duration::from_millis(500)),
        ..RunOptions::default()
    };
    let output = run(Harness::command(&runtime(), dir.path()), options).unwrap();
    assert!(output.timed_out);
    assert!(!output.status.success());
    assert!(output.report().unwrap().cases.is_empty());
}

// --- Property tests: every type's values survive the trip through Python unchanged ---------------

/// Turns any sequence into a valid, canonical level-order tree.
fn level_order(mut nodes: Vec<Option<i64>>) -> Vec<Option<i64>> {
    if let Some(root) = nodes.first_mut() {
        root.get_or_insert(0);
    }
    let mut open_slots = 1usize;
    let mut len = 0;
    for node in &nodes {
        if open_slots == 0 {
            break;
        }
        open_slots -= 1;
        if node.is_some() {
            open_slots += 2;
        }
        len += 1;
    }
    nodes.truncate(len);
    while let Some(None) = nodes.last() {
        nodes.pop();
    }
    nodes
}

/// A tree that is a chain: each node has only a left child, or only a right child.
fn skewed(values: Vec<i64>, left: bool) -> Vec<Option<i64>> {
    let mut nodes = Vec::new();
    for (i, v) in values.into_iter().enumerate() {
        if i > 0 && !left {
            nodes.push(None);
        }
        nodes.push(Some(v));
        if i > 0 && left {
            nodes.push(None);
        }
    }
    // Left chain: [a, b, null, c, null, …]: each node's right slot is null.
    level_order(nodes)
}

fn tree() -> impl Strategy<Value = Value> {
    prop_oneof![
        Just(Value::TreeNode(vec![])),
        vec(option::of(any::<i64>()), 0..64).prop_map(|n| Value::TreeNode(level_order(n))),
        (vec(any::<i64>(), 1..300), any::<bool>())
            .prop_map(|(values, left)| Value::TreeNode(skewed(values, left))),
    ]
}

fn linked_list() -> impl Strategy<Value = Value> {
    vec(any::<i64>(), 0..300).prop_map(Value::ListNode)
}

fn finite_f64() -> impl Strategy<Value = f64> {
    any::<f64>().prop_filter("finite", |x| x.is_finite())
}

fn value_type() -> impl Strategy<Value = ValueType> {
    prop_oneof![
        Just(ValueType::Int),
        Just(ValueType::Float),
        Just(ValueType::Bool),
        Just(ValueType::Str),
        Just(ValueType::ListNode),
        Just(ValueType::TreeNode),
        Just(ValueType::CyclicListNode),
        Just(ValueType::RandomListNode),
        Just(ValueType::GraphNode),
    ]
    .prop_recursive(3, 16, 1, |inner| inner.prop_map(ValueType::list))
}

fn value_of(ty: &ValueType) -> BoxedStrategy<Value> {
    match ty {
        ValueType::Int => any::<i64>().prop_map(Value::Int).boxed(),
        ValueType::Float => finite_f64().prop_map(Value::Float).boxed(),
        ValueType::Bool => any::<bool>().prop_map(Value::Bool).boxed(),
        ValueType::Str => vec(any::<char>(), 0..16)
            .prop_map(|c| Value::Str(String::from_iter(c)))
            .boxed(),
        ValueType::List(item) => vec(value_of(item), 0..4).prop_map(Value::List).boxed(),
        ValueType::ListNode => linked_list().boxed(),
        ValueType::TreeNode => tree().boxed(),
        ValueType::CyclicListNode => node_values::cyclic_list(300).boxed(),
        ValueType::RandomListNode => node_values::random_list(300).boxed(),
        ValueType::GraphNode => node_values::graph(60).boxed(),
        ValueType::NodeIn(_) => unreachable!("a node of a tree needs the tree"),
    }
}

/// Runs `identity(x) -> x` on each value, reporting `after` too, and checks that both come back
/// as the value's canonical JSON and decode to the value.
fn assert_identity(ty: &ValueType, values: &[Value]) {
    let harness = Harness::new(
        Signature {
            class: "Solution".into(),
            method: "identity".into(),
            params: vec![Param {
                name: "x".into(),
                ty: ty.clone(),
            }],
            returns: ReturnType::Value(ty.clone()),
        },
        true,
    );
    let solution = "class Solution:\n    def identity(self, x):\n        return x\n";
    let cases: Vec<Vec<Json>> = values.iter().map(|v| vec![v.encode()]).collect();
    let (_, report) = run_harness(&harness, solution, &cases);
    assert_eq!(report.cases.len(), values.len());
    for (result, value) in report.cases.iter().zip(values) {
        let Outcome::Ok { output, after, .. } = &result.outcome else {
            panic!("{ty}: {:?}", result.outcome);
        };
        assert_eq!(output, &value.encode(), "{ty}");
        assert_eq!(after.as_deref(), Some(&[value.encode()][..]), "{ty}");
        assert_eq!(Value::decode(ty, output).as_ref(), Ok(value), "{ty}");
    }
}

proptest! {
    // Each case starts Python once; the values inside it are many.
    #![proptest_config(deep::cases(24))]

    #[test]
    fn linked_lists_survive_the_harness(values in vec(linked_list(), 1..24)) {
        let mut values = values;
        values.push(Value::ListNode(vec![]));
        assert_identity(&ValueType::ListNode, &values);
    }

    #[test]
    fn trees_survive_the_harness(values in vec(tree(), 1..24)) {
        let mut values = values;
        values.push(Value::TreeNode(vec![]));
        assert_identity(&ValueType::TreeNode, &values);
    }

    #[test]
    fn every_type_survives_the_harness(
        (ty, values) in value_type().prop_flat_map(|ty| {
            let values = vec(value_of(&ty), 1..12);
            (Just(ty), values)
        })
    ) {
        assert_identity(&ty, &values);
    }
}

#[test]
fn deep_skewed_trees_and_long_lists_survive() {
    let chain: Vec<i64> = (0..20_000).collect();
    assert_identity(
        &ValueType::TreeNode,
        &[
            Value::TreeNode(skewed(chain.clone(), true)),
            Value::TreeNode(skewed(chain.clone(), false)),
        ],
    );
    assert_identity(&ValueType::ListNode, &[Value::ListNode(chain)]);
}

// --- Review fixes --------------------------------------------------------------------------------

fn int_harness() -> Harness {
    Harness::new(signature("f", &[("n", "int")], "int"), false)
}

#[test]
fn an_output_json_cannot_carry_spoils_only_its_own_case() {
    let solution = r#"
import math
class Solution:
    def f(self, n):
        if n == 1:
            return math.factorial(200)
        if n == 2:
            return 2 ** 70
        if n == 3:
            return 2 ** 64 - 1
        if n == 4:
            return -2 ** 63
        if n == 5:
            return -2 ** 63 - 1
        if n == 6:
            deep = 1
            for _ in range(130):
                deep = [deep]
            return deep
        if n == 7:
            loop = []
            loop.append(loop)
            return loop
        return n
"#;
    let cases: Vec<Vec<Json>> = (0..9).map(|n| vec![json!(n)]).collect();
    let (output, report) = run_harness(&int_harness(), solution, &cases);
    assert!(output.status.success());
    assert!(!report.cut_off);
    assert_eq!(report.cases.len(), 9);
    assert_eq!(ok_output(&report.cases[0]), &json!(0));
    assert_eq!(ok_output(&report.cases[8]), &json!(8));
    for i in [1, 2, 5] {
        let e = exception(&report.cases[i]);
        assert_eq!(e.type_name, "OutputError");
        assert!(e.message.contains("-2**63 to 2**64 - 1"), "{}", e.message);
        assert_eq!(e.traceback, format!("OutputError: {}\n", e.message));
    }
    // The ends of the range are read as integers, not floats.
    assert_eq!(ok_output(&report.cases[3]).as_u64(), Some(u64::MAX));
    assert_eq!(ok_output(&report.cases[4]).as_i64(), Some(i64::MIN));
    for i in [6, 7] {
        let e = exception(&report.cases[i]);
        assert_eq!(e.type_name, "OutputError");
        assert!(
            e.message.contains("nested more than 64 levels"),
            "{}",
            e.message
        );
    }
    // Nested lists as the return type allows are fine, and so is a 64-deep wrong answer.
    let harness = Harness::new(
        signature("f", &[("n", "int")], "list[list[list[int]]]"),
        false,
    );
    let solution = "class Solution:\n    def f(self, n):\n        x = [[[n]]]\n        for _ in range(n):\n            x = [x]\n        return x\n";
    let (_, report) = run_harness(&harness, solution, &[vec![json!(0)], vec![json!(60)]]);
    assert_eq!(ok_output(&report.cases[0]), &json!([[[0]]]));
    assert!(matches!(report.cases[1].outcome, Outcome::Ok { .. }));
}

#[test]
fn a_report_cut_off_mid_line_keeps_the_cases_before_it() {
    let solution = r#"
class Solution:
    def f(self, n):
        print("x" * n)
        return n
"#;
    let cases = [vec![json!(1)], vec![json!(50_000)], vec![json!(1)]];
    // Room for the first line and part of the second.
    let options = RunOptions {
        timeout: Some(Duration::from_secs(60)),
        results_limit: 1_000,
        ..RunOptions::default()
    };
    let (output, report) = run_with(&int_harness(), solution, &cases, options);
    assert!(output.results_truncated);
    assert!(report.cut_off);
    assert_eq!(report.cases.len(), 1);
    assert_eq!(ok_output(&report.cases[0]), &json!(1));
}

#[test]
fn ordinary_iterables_are_accepted_where_a_list_is_due() {
    let solution = r#"
from collections import deque
class Solution:
    def f(self, n):
        groups = {"a": [1], "b": [2, 3]}
        return [
            groups.values(),
            [list(groups.keys())],
            [deque([4, 5])],
            [map(int, "67")],
            [(x for x in range(2))],
            [(8, 9)],
            ["str"],
        ][n]
"#;
    let harness = Harness::new(signature("f", &[("n", "int")], "list[list[int]]"), false);
    let cases: Vec<Vec<Json>> = (0..7).map(|n| vec![json!(n)]).collect();
    let (_, report) = run_harness(&harness, solution, &cases);
    let outputs: Vec<&Json> = report.cases.iter().map(ok_output).collect();
    assert_eq!(
        outputs,
        [
            &json!([[1], [2, 3]]),
            &json!([["a", "b"]]),
            &json!([[4, 5]]),
            &json!([[6, 7]]),
            &json!([[0, 1]]),
            &json!([[8, 9]]),
            // A str is not taken as a list of characters: a wrong answer, shown as it is.
            &json!(["str"]),
        ]
    );

    let solution = r#"
class Solution:
    def f(self, n):
        if n == 0:
            return (x for x in [1])
        def boom():
            yield 1
            raise ValueError("bad item")
        return boom()
"#;
    let (_, report) = run_harness(&int_harness(), solution, &[vec![json!(0)]]);
    let e = exception(&report.cases[0]);
    assert_eq!(
        e.message,
        "the return value is a generator, which cannot be written as JSON"
    );
    assert!(e.traceback.contains("OutputError: the return value"));
    // An iterable that raises while it is read is the user's exception, with its traceback.
    let harness = Harness::new(signature("f", &[("n", "int")], "list[int]"), false);
    let (_, report) = run_harness(&harness, solution, &[vec![json!(1)]]);
    let e = exception(&report.cases[0]);
    assert_eq!(e.type_name, "ValueError");
    assert!(e.traceback.contains("in boom"), "{}", e.traceback);
}

#[test]
fn a_none_return_type_ignores_what_came_back() {
    let solution = "class Solution:\n    def f(self, n):\n        return ListNode(n)\n";
    let harness = Harness::new(signature("f", &[("n", "int")], "None"), false);
    let (_, report) = run_harness(&harness, solution, &[vec![json!(1)]]);
    assert_eq!(ok_output(&report.cases[0]), &Json::Null);
}

#[test]
fn code_too_deeply_nested_to_compile_is_a_syntax_error() {
    let solution = format!(
        "class Solution:\n    def f(self, n):\n        return {}1\n",
        "1+".repeat(200_000)
    );
    let (output, report) = run_harness(&int_harness(), &solution, &[vec![json!(1)]]);
    assert!(output.status.success(), "{}", output.stderr.text);
    let Some(RunError::SyntaxError(e)) = report.error else {
        panic!("{report:?}");
    };
    assert_eq!(e.type_name, "RecursionError");
    assert!(e.message.contains("recursion"), "{}", e.message);
}

#[test]
fn replacing_or_closing_stdout_at_import_does_not_fail_the_run() {
    for prelude in [
        "import sys\nsys.stdout = None\n",
        "import sys\nprint('hi')\nsys.stdout.close()\n",
        "import sys\nsys.stderr = sys.stdout = 42\n",
    ] {
        let solution =
            format!("{prelude}class Solution:\n    def f(self, n):\n        return n + 1\n");
        let (output, report) = run_harness(&int_harness(), &solution, &[vec![json!(1)]]);
        assert!(output.status.success(), "{prelude}: {}", output.stderr.text);
        assert_eq!(ok_output(&report.cases[0]), &json!(2), "{prelude}");
    }
}

#[test]
fn recursion_through_c_calls_works_to_cpythons_limit_then_raises() {
    // `sorted(key=...)` takes much C stack per level: 16 MiB crashed here.
    let solution = r#"
class Solution:
    def f(self, n):
        def h(k):
            if k == 0:
                return 0
            return sorted([k - 1], key=h)[0] + 1
        return h(n)
"#;
    let (output, report) = run_harness(
        &int_harness(),
        solution,
        &[vec![json!(3_000)], vec![json!(100_000)], vec![json!(5)]],
    );
    assert!(output.status.success(), "{}", output.stderr.text);
    assert_eq!(ok_output(&report.cases[0]), &json!(3_000));
    assert_eq!(exception(&report.cases[1]).type_name, "RecursionError");
    assert_eq!(ok_output(&report.cases[2]), &json!(5));
}

/// Runs the files of [`Harness::files`] with [`Harness::ARGS`] in a bare directory, as the sandbox
/// does, under an address-space limit (`ulimit -v`, in KiB): the sandbox's fallback without a
/// cgroup sets one at twice the memory limit.
fn run_like_the_box(harness: &Harness, solution: &str, cases: &[Vec<Json>], kib: u64) -> Report {
    let dir = tempfile::tempdir().unwrap();
    for (name, contents) in harness.files(solution, cases.iter().map(Vec::as_slice)) {
        std::fs::write(dir.path().join(name), contents).unwrap();
    }
    let mut cmd = Command::new("/bin/sh");
    cmd.args(["-c", &format!(r#"ulimit -v {kib} && exec "$0" "$@""#)])
        .arg(runtime().python())
        .args(Harness::ARGS)
        .current_dir(dir.path())
        .env_clear()
        .stdin(Stdio::null());
    let options = RunOptions {
        timeout: Some(Duration::from_secs(60)),
        ..RunOptions::default()
    };
    let output = run(cmd, options).unwrap();
    assert!(output.status.success(), "{}", output.stderr.text);
    output.report().unwrap()
}

#[test]
fn the_box_files_run_under_twice_a_64_mib_memory_limit() {
    let solution = r#"
class Solution:
    def f(self, n):
        def down(k):
            return 0 if k == 0 else 1 + down(k - 1)
        return down(n)
"#;
    let report = run_like_the_box(
        &int_harness(),
        solution,
        &[vec![json!(1)], vec![json!(10_000)]],
        128 * 1024,
    );
    assert_eq!(ok_output(&report.cases[0]), &json!(1));
    assert_eq!(ok_output(&report.cases[1]), &json!(10_000));
}

#[test]
fn the_box_files_are_the_three_the_harness_reads() {
    let harness = int_harness();
    let files = harness.files("x = 1\n", [&[json!(1)][..], &[json!(2)][..]]);
    let names: Vec<&str> = files.iter().map(|(name, _)| *name).collect();
    assert_eq!(names, ["harness.py", "solution.py", "cases.json"]);
    assert_eq!(files[0].1, harness.script().into_bytes());
    assert_eq!(files[1].1, b"x = 1\n");
    assert_eq!(
        serde_json::from_slice::<Json>(&files[2].1).unwrap(),
        json!([[1], [2]])
    );
    assert_eq!(Harness::ARGS.last(), Some(&"harness.py"));
}

#[test]
fn the_cache_replacements_behave_like_functools() {
    let solution = r#"
import functools
from functools import cache, lru_cache

class Solution:
    @cache
    def method(self, k):
        return k * 2

    def f(self, n):
        calls = []

        @cache
        def sq(x, *, plus=0):
            calls.append(x)
            return x * x + plus

        out = [sq(3), sq(3), sq(3, plus=1), sq(3, plus=1)]
        info = sq.cache_info()
        out += [info.hits, info.misses, info.currsize, info.maxsize, len(calls)]
        out.append(sq.__name__ == "sq" and sq.__wrapped__ is not None)
        sq.cache_clear()
        out += [sq.cache_info().currsize, sq(3), len(calls)]
        out += [self.method(4), self.method(4), Solution.method.cache_info().hits]

        @lru_cache(maxsize=None)
        def a(x):
            return x + 1
        @lru_cache(maxsize=2)
        def b(x):
            return x + 1
        @lru_cache
        def c(x):
            return x + 1
        @lru_cache(typed=True)
        def d(x):
            return x
        out += [a(1), b(1), b(2), b(3), b.cache_info().currsize, c(1), c.cache_info().maxsize]
        out += [d(1), d(1.0) == 1.0, d.cache_info().misses]
        # Defaults, positional-only and keyword-only parameters, keyword calls, *args.
        @cache
        def kw(a, b=10, /, c=1, *, d=2):
            return a + b + c + d
        @cache
        def va(*xs, **named):
            return len(xs) + 10 * len(named)
        out += [kw(1), kw(1, 10, 1, d=2), kw(1, c=1), kw.cache_info().misses, kw(1, c=5)]
        out += [va(1, 2), va(1, z=3), va(1, z=3), va.cache_info().misses]
        try:
            sq([1])
        except TypeError:
            out.append("unhashable")
        return out
"#;
    let harness = Harness::new(signature("f", &[("n", "int")], "list[int]"), false);
    let (_, report) = run_harness(&harness, solution, &[vec![json!(0)]]);
    assert_eq!(
        ok_output(&report.cases[0]),
        &json!([
            9,
            9,
            10,
            10, // sq: two keys, each computed once
            2,
            2,
            2,
            null,
            2,    // hits, misses, size, maxsize None, calls
            true, // update_wrapper
            0,
            9,
            3, // cleared, recomputed
            8,
            8,
            1, // a cached method
            2,
            2,
            3,
            4,
            2,
            2,
            128, // unbounded, bounded at 2, bare
            1,
            true,
            2, // typed
            14,
            14,
            14,
            1,
            18, // one key for the same arguments, however passed
            2,
            11,
            11,
            2, // the generic wrapper
            "unhashable"
        ])
    );
}

// --- The codecs agree with Rust on structure, not just on round trips ----------------------------

/// A tree's preorder and inorder walks, from its level order, computed in Rust.
fn walks(level_order: &[Option<i64>]) -> (Vec<i64>, Vec<i64>) {
    // Children of node `i` in the arena: (left, right).
    let mut values = Vec::new();
    let mut children: Vec<(Option<usize>, Option<usize>)> = Vec::new();
    let mut queue = std::collections::VecDeque::new();
    let mut items = level_order.iter();
    if let Some(Some(root)) = items.next() {
        values.push(*root);
        children.push((None, None));
        queue.push_back(0);
    }
    while let Some(parent) = queue.pop_front() {
        for side in 0..2 {
            let Some(item) = items.next() else { break };
            if let Some(v) = item {
                let id = values.len();
                values.push(*v);
                children.push((None, None));
                if side == 0 {
                    children[parent].0 = Some(id);
                } else {
                    children[parent].1 = Some(id);
                }
                queue.push_back(id);
            }
        }
    }
    fn pre(n: Option<usize>, v: &[i64], c: &[(Option<usize>, Option<usize>)], out: &mut Vec<i64>) {
        if let Some(n) = n {
            out.push(v[n]);
            pre(c[n].0, v, c, out);
            pre(c[n].1, v, c, out);
        }
    }
    fn ino(n: Option<usize>, v: &[i64], c: &[(Option<usize>, Option<usize>)], out: &mut Vec<i64>) {
        if let Some(n) = n {
            ino(c[n].0, v, c, out);
            out.push(v[n]);
            ino(c[n].1, v, c, out);
        }
    }
    let root = (!values.is_empty()).then_some(0);
    let (mut a, mut b) = (Vec::new(), Vec::new());
    pre(root, &values, &children, &mut a);
    ino(root, &values, &children, &mut b);
    (a, b)
}

proptest! {
    #![proptest_config(deep::cases(16))]

    /// A codec that mirrored left and right on both sides would survive the round trip; reading
    /// the tree in Python and comparing the walks with Rust's does not let it.
    #[test]
    fn python_reads_trees_and_lists_as_rust_wrote_them(
        trees in vec(tree(), 1..16),
        lists in vec(vec(any::<i64>(), 0..32), 1..16),
    ) {
        let solution = r#"
class Solution:
    def walk(self, root, head):
        pre, ino, seq = [], [], []
        def p(n):
            if n:
                pre.append(n.val); p(n.left); p(n.right)
        def i(n):
            if n:
                i(n.left); ino.append(n.val); i(n.right)
        p(root)
        i(root)
        while head:
            seq.append(head.val)
            head = head.next
        return [pre, ino, seq]
"#;
        let harness = Harness::new(
            signature("walk", &[("root", "TreeNode"), ("head", "ListNode")], "list[list[int]]"),
            false,
        );
        let cases: Vec<Vec<Json>> = trees
            .iter()
            .zip(lists.iter().cycle())
            .map(|(t, l)| vec![t.encode(), json!(l)])
            .collect();
        let (_, report) = run_harness(&harness, solution, &cases);
        for ((result, t), l) in report.cases.iter().zip(&trees).zip(lists.iter().cycle()) {
            let Value::TreeNode(level) = t else { unreachable!() };
            let (pre, ino) = walks(level);
            prop_assert_eq!(ok_output(result), &json!([pre, ino, l]));
        }
    }
}

// --- Node identity (#56) -------------------------------------------------------------------------

proptest! {
    #![proptest_config(deep::cases(24))]

    #[test]
    fn node_identity_values_survive_the_harness(
        lists in vec(node_values::cyclic_list(300), 1..12),
        randoms in vec(node_values::random_list(300), 1..12),
        graphs in vec(node_values::graph(60), 1..12),
    ) {
        assert_identity(&ValueType::CyclicListNode, &lists);
        assert_identity(&ValueType::RandomListNode, &randoms);
        assert_identity(&ValueType::GraphNode, &graphs);
    }

    /// A deep copy comes back as the input's value and is not rejected; the input itself comes
    /// back as the same value, rejected.
    #[test]
    fn a_copy_passes_and_the_input_is_rejected(
        randoms in vec(node_values::random_list(40), 1..8),
        graphs in vec(node_values::graph(30), 1..8),
    ) {
        for (ty, values) in [("RandomListNode", &randoms), ("GraphNode", &graphs)] {
            let harness = Harness::new(signature("f", &[("x", ty), ("copy", "bool")], ty), false);
            let cases: Vec<Vec<Json>> = values
                .iter()
                .flat_map(|v| [vec![v.encode(), json!(true)], vec![v.encode(), json!(false)]])
                .collect();
            let (_, report) = run_harness(&harness, COPIES, &cases);
            prop_assert_eq!(report.cases.len(), cases.len());
            for (result, case) in report.cases.iter().zip(&cases) {
                let Outcome::Ok { output, rejected, .. } = &result.outcome else {
                    panic!("{ty}: {:?}", result.outcome);
                };
                prop_assert_eq!(output, &case[0], "{}", ty);
                let empty = case[0] == json!([]);
                let copied = case[1] == json!(true);
                prop_assert_eq!(rejected.is_some(), !copied && !empty, "{} {:?}", ty, rejected);
            }
        }
    }
}

/// `f(x, copy)`: a deep copy of `x` (a random-pointer list or a graph), or `x` itself.
const COPIES: &str = r#"
class Solution:
    def f(self, x, copy):
        if not copy or x is None:
            return x
        if hasattr(x, "neighbors"):
            clones = {}
            def clone(node):
                if node not in clones:
                    clones[node] = Node(node.val)
                    clones[node].neighbors = [clone(n) for n in node.neighbors]
                return clones[node]
            return clone(x)
        copies = {None: None}
        node = x
        while node:
            copies[node] = Node(node.val)
            node = node.next
        node = x
        while node:
            copies[node].next = copies[node.next]
            copies[node].random = copies[node.random]
            node = node.next
        return copies[x]
"#;

fn outcome(result: &CaseResult) -> (&Json, Option<&str>) {
    match &result.outcome {
        Outcome::Ok {
            output, rejected, ..
        } => (output, rejected.as_deref()),
        other => panic!("not ok: {other:?}"),
    }
}

#[test]
fn a_copy_that_points_into_its_input_is_rejected() {
    let harness = Harness::new(
        signature("f", &[("head", "RandomListNode")], "RandomListNode"),
        false,
    );
    // The copy's random pointers are the input's: the value is right, the copy is not one.
    let solution = r#"
class Solution:
    def f(self, head):
        copies = {None: None}
        node = head
        while node:
            copies[node] = Node(node.val)
            node = node.next
        node = head
        while node:
            copies[node].next = copies[node.next]
            copies[node].random = node.random
            node = node.next
        return copies[head]
"#;
    let list = json!([[7, null], [13, 0], [11, 4], [10, 2], [1, 0]]);
    let (_, report) = run_harness(&harness, solution, &[vec![list.clone()]]);
    let (output, rejected) = outcome(&report.cases[0]);
    assert_eq!(output, &list);
    assert_eq!(
        rejected,
        Some(
            "node 1 of the returned list has a random pointer to a node of the input list: a \
             copy's pointers must lead into the copy"
        )
    );
}

#[test]
fn a_graph_clone_is_judged_by_its_values_and_its_nodes() {
    let harness = Harness::new(signature("f", &[("node", "GraphNode")], "GraphNode"), false);
    let graph = json!([[2, 4], [1, 3], [2, 4], [1, 3]]);
    // Half a clone: node 1 is new, its neighbours are the input's.
    let mixed = "class Solution:\n    def f(self, node):\n        return Node(1, node.neighbors)\n";
    let (_, report) = run_harness(&harness, mixed, &[vec![graph.clone()]]);
    assert_eq!(
        outcome(&report.cases[0]),
        (
            &Json::Null,
            Some(
                "the returned graph shares nodes with the input graph: a clone must be made of \
                 new nodes"
            )
        )
    );
    // A clone of new nodes whose values are not 1 to n cannot be written.
    let shifted = "class Solution:\n    def f(self, node):\n        return Node(5)\n";
    let (_, report) = run_harness(&harness, shifted, &[vec![graph]]);
    let Outcome::Exception(error) = &report.cases[0].outcome else {
        panic!("{:?}", report.cases[0].outcome);
    };
    assert_eq!(error.type_name, "OutputError");
    assert!(error.message.contains("valued 5"), "{}", error.message);
}

#[test]
fn node_is_the_class_of_the_problem() {
    let probe = "class Solution:\n    def f(self, x):\n        return Node.__init__.__code__.co_varnames[1]\n";
    for (ty, first) in [("GraphNode", "val"), ("RandomListNode", "x"), ("int", "x")] {
        let harness = Harness::new(signature("f", &[("x", ty)], "str"), false);
        let arg = if ty == "int" { json!(1) } else { json!([]) };
        let (_, report) = run_harness(&harness, probe, &[vec![arg]]);
        assert_eq!(outcome(&report.cases[0]).0, &json!(first), "{ty}");
    }
}

#[test]
fn cyclic_lists_reach_the_method_with_their_cycle() {
    let harness = Harness::new(signature("f", &[("head", "CyclicListNode")], "int"), true);
    // Returns the index of the node the tail links back to, or -1.
    let solution = r#"
class Solution:
    def f(self, head):
        seen = {}
        node = head
        while node:
            if node in seen:
                return seen[node]
            seen[node] = len(seen)
            node = node.next
        return -1
"#;
    let cases = [
        json!({"values": [3, 2, 0, -4], "pos": 1}),
        json!({"values": [1], "pos": 0}),
        json!([1, 2]),
        json!([]),
    ];
    let cases: Vec<Vec<Json>> = cases.into_iter().map(|c| vec![c]).collect();
    let (_, report) = run_harness(&harness, solution, &cases);
    let outputs: Vec<&Json> = report.cases.iter().map(|c| outcome(c).0).collect();
    assert_eq!(outputs, [&json!(1), &json!(0), &json!(-1), &json!(-1)]);
    // `after` writes the cycle back.
    let Outcome::Ok { after, .. } = &report.cases[0].outcome else {
        unreachable!()
    };
    assert_eq!(after.as_deref(), Some(&cases[0][..]));
}

#[test]
fn a_node_of_a_tree_is_passed_as_that_node_and_returned_as_its_value() {
    let harness = Harness::new(
        signature(
            "f",
            &[
                ("root", "TreeNode"),
                ("p", "TreeNode in root"),
                ("fresh", "bool"),
            ],
            "TreeNode in root",
        ),
        true,
    );
    // Returns p's parent: the node itself, or a new node with its value.
    let solution = r#"
class Solution:
    def f(self, root, p, fresh):
        queue = [root]
        while queue:
            node = queue.pop()
            for child in (node.left, node.right):
                if child is p:
                    return TreeNode(node.val) if fresh else node
                if child:
                    queue.append(child)
        return None
"#;
    let tree = json!([6, 2, 8, 0, 4, 7, 9, null, null, 3, 5]);
    let cases = vec![
        vec![tree.clone(), json!(4), json!(false)],
        vec![tree.clone(), json!(4), json!(true)],
        vec![tree.clone(), json!(6), json!(false)],
    ];
    let (_, report) = run_harness(&harness, solution, &cases);
    assert_eq!(outcome(&report.cases[0]), (&json!(2), None));
    assert_eq!(
        outcome(&report.cases[1]),
        (
            &json!(2),
            Some(
                "the returned node is not a node of the tree argument: return one of its nodes, \
                 not a new one"
            )
        )
    );
    assert_eq!(outcome(&report.cases[2]), (&Json::Null, None));
    let Outcome::Ok { after, .. } = &report.cases[0].outcome else {
        unreachable!()
    };
    assert_eq!(after.as_deref(), Some(&cases[0][..]));
}
