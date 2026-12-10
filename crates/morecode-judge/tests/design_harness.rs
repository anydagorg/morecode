//! Design problems and round trips through the harness (with the bundled Python, directly), the
//! checker and the pipeline (in the sandbox this machine has): the example pack's Min Stack and
//! Encode and Decode Strings, wrong answers to them, and the call sequence's codec through Python.

mod deep;
mod design_common;
mod pipeline_common;

use std::path::Path;
use std::time::Duration;

use design_common::{call, design, params, value_of};
use morecode_judge::check::{self, CheckJob, CheckRun, CheckRunner, Observed, Verdict};
use morecode_judge::harness::{Harness, Outcome, Report, RunOptions, run};
use morecode_judge::pack::{
    self, CONSTRUCTOR, Problem, ReturnType, RoundTrip, Signature, Value, encode_calls,
    encode_results,
};
use morecode_judge::pipeline::{Mode, TestCase, Verdict as RunVerdict};
use morecode_judge::runtime::Runtime;
use pipeline_common::{cases_of, judge, run as run_pipeline};
use proptest::collection::vec;
use proptest::prelude::*;
use serde_json::{Value as Json, json};

fn example(slug: &str) -> Problem {
    let pack = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/example");
    pack::load_problem(&pack, slug).unwrap_or_else(|errors| panic!("{errors:#?}"))
}

fn runtime() -> Runtime {
    Runtime::resolve().expect("the bundled runtime: run scripts/fetch-runtime.sh")
}

fn run_harness(harness: &Harness, solution: &str, cases: &[Vec<Json>]) -> Report {
    let dir = tempfile::tempdir().unwrap();
    harness
        .prepare(dir.path(), solution, cases.iter().map(Vec::as_slice))
        .unwrap();
    let options = RunOptions {
        timeout: Some(Duration::from_secs(60)),
        ..RunOptions::default()
    };
    let output = run(Harness::command(&runtime(), dir.path()), options).unwrap();
    assert!(output.status.success(), "{output:?}");
    output
        .report()
        .unwrap_or_else(|e| panic!("{e}\nstderr: {}", output.stderr.text))
}

/// No problem here has a `custom` checker.
struct NoScripts;

impl CheckRunner for NoScripts {
    fn run(&self, _: &CheckJob) -> std::io::Result<CheckRun> {
        unreachable!("no check.py here")
    }
}

/// Runs `solution` on every case of `problem` and judges each: `None` for a pass, the reason or
/// the exception otherwise.
fn judged(problem: &Problem, solution: &str) -> Vec<Option<String>> {
    let harness = Harness::for_problem(&problem.meta);
    let cases: Vec<Vec<Json>> = problem.cases.iter().map(|c| c.args.clone()).collect();
    let report = run_harness(&harness, solution, &cases);
    assert_eq!(report.error, None);
    assert_eq!(report.cases.len(), problem.cases.len());
    report
        .cases
        .iter()
        .zip(&problem.cases)
        .map(|(result, case)| match &result.outcome {
            Outcome::Ok {
                output,
                after,
                rejected,
            } => {
                assert_eq!(after, &None);
                // Node identity is never checked in a design problem or a round trip.
                assert_eq!(rejected, &None);
                let observed = Observed { output, after: &[] };
                match check::check(problem, case, observed, &NoScripts).unwrap() {
                    Verdict::Pass => None,
                    Verdict::Fail(why) => Some(why),
                }
            }
            Outcome::Exception(e) => {
                Some(format!("{}: {}\n{}", e.type_name, e.message, e.traceback))
            }
        })
        .collect()
}

#[test]
fn the_example_references_pass_through_the_harness() {
    for slug in ["min-stack", "encode-and-decode-strings"] {
        let problem = example(slug);
        let results = judged(&problem, &problem.reference);
        assert!(results.iter().all(Option::is_none), "{slug}: {results:?}");
    }
}

#[test]
fn the_results_of_a_design_case_are_one_per_call() {
    let problem = example("min-stack");
    let harness = Harness::for_problem(&problem.meta);
    let report = run_harness(
        &harness,
        &problem.reference,
        &[problem.cases[0].args.clone()],
    );
    let Outcome::Ok { output, .. } = &report.cases[0].outcome else {
        panic!("{report:?}");
    };
    assert_eq!(output, &json!([null, null, null, -3, null, 0, -2]));
    assert_eq!(output, &problem.cases[0].expected);
}

const WRONG_MIN_STACK: &str = "
class MinStack:
    def __init__(self):
        self.stack = []

    def push(self, val):
        self.stack.append(val)

    def pop(self):
        self.stack.pop()

    def top(self):
        return self.stack[-1]

    def getMin(self):
        return self.stack[0]   # the bottom, not the smallest
";

#[test]
fn a_wrong_design_solution_fails_naming_the_call() {
    let problem = example("min-stack");
    let results = judged(&problem, WRONG_MIN_STACK);
    assert_eq!(
        results[0].as_deref(),
        Some("call 4, getMin(): expected -3, got -2")
    );
    assert_eq!(
        results[2].as_deref(),
        Some("call 3, getMin(): expected -2147483648, got 2147483647")
    );
}

#[test]
fn an_exception_names_the_call_that_raised() {
    let problem = example("min-stack");
    let solution = WRONG_MIN_STACK.replace(
        "        self.stack.pop()",
        "        self.stack.pop()\n        self.stack.pop()",
    );
    let results = judged(&problem, &solution);
    // Case 2 pops its three values in two calls: the second one fails.
    let raised = results[1].as_deref().unwrap();
    assert!(
        raised.starts_with(
            "IndexError: pop from empty list (in call 7, pop())\nIn call 7, pop():\nTraceback"
        ),
        "{raised}"
    );
    assert!(raised.contains("self.stack.pop()"), "{raised}");
}

#[test]
fn a_constructor_takes_the_first_arguments() {
    let design = toml::from_str(
        r#"methods = [{ name = "add", params = [{ name = "val", type = "int" }], returns = "int" }]"#,
    )
    .unwrap();
    let constructor = Signature {
        class: "KthLargest".to_owned(),
        method: CONSTRUCTOR.to_owned(),
        params: params_of(&[("k", "int"), ("nums", "list[int]")]),
        returns: ReturnType::None,
    };
    let harness = Harness::for_design(constructor, design);
    let solution = "
class KthLargest:
    def __init__(self, k, nums):
        self.k, self.nums = k, nums

    def add(self, val):
        self.nums.append(val)
        return sorted(self.nums)[-self.k]
";
    let case = vec![
        json!(3),
        json!([4, 5, 8, 2]),
        json!([["add", 3], ["add", 5], ["add", 10]]),
    ];
    let report = run_harness(&harness, solution, &[case]);
    let Outcome::Ok { output, .. } = &report.cases[0].outcome else {
        panic!("{report:?}");
    };
    assert_eq!(output, &json!([4, 5, 5]));
}

fn params_of(params: &[(&str, &str)]) -> Vec<pack::Param> {
    params
        .iter()
        .map(|(name, ty)| pack::Param {
            name: (*name).to_owned(),
            ty: ty.parse().unwrap(),
        })
        .collect()
}

#[test]
fn a_round_trip_checks_the_encoded_type_and_the_decoded_value() {
    let problem = example("encode-and-decode-strings");
    // The identity "encoding" keeps the list: not a str.
    let identity = "
class Solution:
    def encode(self, strs):
        return strs

    def decode(self, s):
        return s
";
    let results = judged(&problem, identity);
    let first = results[0].as_deref().unwrap();
    assert!(
        first.starts_with("OutputError: encode returned a list, where the signature says str"),
        "{first}"
    );
    // A separator fails on the case whose strings hold it.
    let joined = "
class Solution:
    def encode(self, strs):
        return '#'.join(strs)

    def decode(self, s):
        return s.split('#') if s else []
";
    let results = judged(&problem, joined);
    assert_eq!(results[..3], [None, None, None]);
    let wrong = results[3].as_deref().unwrap();
    assert!(
        wrong.starts_with("decode(encode(strs)) is not strs: expected 5 items, got 7"),
        "{wrong}"
    );
}

#[test]
fn a_round_trip_decodes_with_another_instance() {
    let problem = example("encode-and-decode-strings");
    let remembering = "
class Solution:
    def encode(self, strs):
        self.kept = strs
        return ''

    def decode(self, s):
        return self.kept
";
    let results = judged(&problem, remembering);
    let first = results[0].as_deref().unwrap();
    assert!(
        first.starts_with("AttributeError:")
            && first.contains("(in decode, given what encode returned)"),
        "{first}"
    );
}

#[test]
fn design_problems_run_and_submit_in_the_sandbox() {
    let Some(judge) = judge("design_problems_run_and_submit_in_the_sandbox") else {
        return;
    };
    for slug in ["min-stack", "encode-and-decode-strings"] {
        let problem = example(slug);
        let cases = TestCase::all_of(&problem);
        let (_, summary) = run_pipeline(judge, &problem, &problem.reference, Mode::Submit, &cases);
        assert_eq!(summary.verdict, RunVerdict::Accepted, "{slug}: {summary:?}");
        assert_eq!(summary.passed as usize, cases.len());
    }

    // A wrong answer names the call; a case of the user's with no expected value gets the
    // reference's results.
    let problem = example("min-stack");
    let mut cases = TestCase::all_of(&problem);
    cases.push(TestCase {
        args: vec![json!([["push", 1], ["push", 1], ["pop"], ["getMin"]])],
        expected: None,
    });
    let (events, summary) = run_pipeline(judge, &problem, WRONG_MIN_STACK, Mode::Run, &cases);
    assert_eq!(summary.verdict, RunVerdict::WrongAnswer, "{summary:?}");
    let reports = cases_of(&events);
    assert_eq!(
        reports[0].message.as_deref(),
        Some("call 4, getMin(): expected -3, got -2")
    );
    assert_eq!(reports[3].verdict, RunVerdict::Accepted, "{:?}", reports[3]);
    assert_eq!(reports[3].expected, Some(json!([null, null, null, 1])));
}

proptest! {
    #![proptest_config(deep::cases(8))]

    /// The harness decodes each call's arguments as Python values and encodes what comes back in
    /// canonical form: a class whose every method returns its arguments gives back the calls.
    #[test]
    fn calls_reach_python_and_come_back_canonical(
        (design, init_params, sequences) in (design(), params(0..3)).prop_flat_map(|(design, init)| {
            let init_values: Vec<BoxedStrategy<Value>> = init.iter().map(|p| value_of(&p.ty)).collect();
            let sequence = (init_values, vec(call(&design), 0..6));
            (Just(design), Just(init), vec(sequence, 1..6))
        })
    ) {
        // Every method prints its name and its arguments, encoded back as a case writes them;
        // it returns `None`, so the output is a null per call.
        let mut types = serde_json::Map::new();
        types.insert(CONSTRUCTOR.to_owned(), init_params.iter().map(|p| type_json(&p.ty)).collect());
        let mut methods = String::new();
        for m in &design.methods {
            types.insert(m.name.clone(), m.params.iter().map(|p| type_json(&p.ty)).collect());
            methods.push_str(&format!(
                "    def {}(self, *args):\n        echo('{}', args)\n\n",
                m.name, m.name
            ));
        }
        let solution = format!(
            "{ECHO}\nTYPES = json.loads({:?})\n\n\
             class C:\n    def __init__(self, *args):\n        echo('{CONSTRUCTOR}', args)\n\n{methods}",
            Json::Object(types).to_string()
        );
        let constructor = Signature {
            class: "C".to_owned(),
            method: CONSTRUCTOR.to_owned(),
            params: init_params.clone(),
            returns: ReturnType::None,
        };
        let design_for_python = pack::Design {
            methods: design
                .methods
                .iter()
                .map(|m| pack::Method { returns: ReturnType::None, ..m.clone() })
                .collect(),
        };
        let harness = Harness::for_design(constructor, design_for_python);
        let cases: Vec<Vec<Json>> = sequences
            .iter()
            .map(|(init, calls)| {
                let calls: Vec<_> = calls.iter().map(|(call, _)| call.clone()).collect();
                init.iter().map(Value::encode).chain([encode_calls(&calls)]).collect()
            })
            .collect();
        let report = run_harness(&harness, &solution, &cases);
        prop_assert_eq!(report.cases.len(), cases.len());
        for (result, (init, calls)) in report.cases.iter().zip(&sequences) {
            let Outcome::Ok { output, .. } = &result.outcome else {
                panic!("{result:?}");
            };
            // `None` returns are written as null, one per call.
            let nulls: Vec<Option<Value>> = calls.iter().map(|_| None).collect();
            prop_assert_eq!(output, &encode_results(&nulls));
            let printed: Vec<Json> = result
                .stdout
                .lines()
                .map(|line| serde_json::from_str(line).unwrap())
                .collect();
            let mut wanted = vec![
                std::iter::once(json!("__init__")).chain(init.iter().map(Value::encode)).collect::<Json>(),
            ];
            wanted.extend(calls.iter().map(|(call, _)| call.encode()));
            // Floats print as Python writes them, which JSON reads back as the same numbers.
            prop_assert_eq!(printed.len(), wanted.len());
            for (got, want) in printed.iter().zip(&wanted) {
                prop_assert!(same_numbers(got, want), "{got} != {want}");
            }
        }
    }
}

/// The Python side of the property above: `echo(name, args)` prints the call as a case writes it.
const ECHO: &str = r#"
import json

def enc(ty, v):
    if isinstance(ty, dict):
        return [enc(ty["list"], x) for x in v]
    if ty == "ListNode":
        out = []
        while v is not None:
            out.append(v.val)
            v = v.next
        return out
    if ty == "TreeNode":
        out, queue = [], [v] if v is not None else []
        while queue:
            n = queue.pop(0)
            out.append(None if n is None else n.val)
            if n is not None:
                queue += [n.left, n.right]
        while out and out[-1] is None:
            out.pop()
        return out
    if ty == "float":
        assert type(v) is float, v
    return v

def echo(name, args):
    print(json.dumps([name, *(enc(t, a) for t, a in zip(TYPES[name], args, strict=True))]))
"#;

/// A type as the harness's spec writes it: `"int"`, or `{"list": …}`.
fn type_json(ty: &pack::ValueType) -> Json {
    match ty {
        pack::ValueType::List(item) => json!({ "list": type_json(item) }),
        other => Json::String(other.to_string()),
    }
}

/// Equal JSON, where numbers are compared as integers when both are, and as floats otherwise
/// (Python writes `1e16` as `1e+16`).
fn same_numbers(a: &Json, b: &Json) -> bool {
    match (a, b) {
        (Json::Number(x), Json::Number(y)) => match (x.as_i64(), y.as_i64()) {
            (Some(x), Some(y)) => x == y,
            _ => x.as_f64() == y.as_f64(),
        },
        (Json::Array(x), Json::Array(y)) => {
            x.len() == y.len() && x.iter().zip(y).all(|(x, y)| same_numbers(x, y))
        }
        _ => a == b,
    }
}

#[test]
fn a_round_trip_harness_reports_what_decode_returned() {
    let encode = Signature {
        class: "Codec".to_owned(),
        method: "serialize".to_owned(),
        params: params_of(&[("root", "TreeNode")]),
        returns: "str".parse().unwrap(),
    };
    let harness = Harness::for_round_trip(
        encode,
        RoundTrip {
            decode: "deserialize".to_owned(),
        },
    );
    let solution = "
class Codec:
    def serialize(self, root):
        out = []
        def go(n):
            if n is None:
                out.append('#')
                return
            out.append(str(n.val))
            go(n.left)
            go(n.right)
        go(root)
        return ','.join(out)

    def deserialize(self, data):
        items = iter(data.split(','))
        def go():
            v = next(items)
            if v == '#':
                return None
            return TreeNode(int(v), go(), go())
        return go()
";
    let cases = vec![
        vec![json!([1, 2, 3, null, null, 4, 5])],
        vec![json!([])],
        vec![json!([-1, null, -2])],
    ];
    let report = run_harness(&harness, solution, &cases);
    for (result, case) in report.cases.iter().zip(&cases) {
        let Outcome::Ok { output, .. } = &result.outcome else {
            panic!("{result:?}");
        };
        assert_eq!(output, &case[0]);
    }
}
