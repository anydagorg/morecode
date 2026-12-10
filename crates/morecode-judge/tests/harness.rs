//! The harness, run with the bundled Python (`scripts/fetch-runtime.sh`): codecs, the fd 3
//! protocol, captured output, deep recursion and syntax errors.

use std::path::Path;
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
    let dir = tempfile::tempdir().unwrap();
    harness
        .prepare(dir.path(), solution, cases.iter().map(Vec::as_slice))
        .unwrap();
    let options = RunOptions {
        timeout: Some(Duration::from_secs(60)),
        ..RunOptions::default()
    };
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
fn time_ns_counts_only_the_call() {
    let solution = r#"
import time
class Solution:
    def __init__(self):
        time.sleep(0.3)
    def f(self, n):
        time.sleep(n / 1000)
        return n
"#;
    let harness = Harness::new(signature("f", &[("n", "int")], "int"), false);
    let (_, report) = run_harness(&harness, solution, &[vec![json!(0)], vec![json!(50)]]);
    assert!(
        report.cases[0].time_ns < 100_000_000,
        "{}",
        report.cases[0].time_ns
    );
    assert!(report.cases[1].time_ns >= 50_000_000);
    assert!(report.cases[1].time_ns < 300_000_000);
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
        let Outcome::Ok { output, after } = &result.outcome else {
            panic!("{ty}: {:?}", result.outcome);
        };
        assert_eq!(output, &value.encode(), "{ty}");
        assert_eq!(after.as_deref(), Some(&[value.encode()][..]), "{ty}");
        assert_eq!(Value::decode(ty, output).as_ref(), Ok(value), "{ty}");
    }
}

proptest! {
    // Each case starts Python once; the values inside it are many.
    #![proptest_config(ProptestConfig::with_cases(24))]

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
