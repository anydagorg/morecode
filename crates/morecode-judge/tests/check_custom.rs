//! The `custom` checker against the bundled Python. The scripts here are trusted fixtures, so they
//! run without a sandbox; the judge runs the same jobs inside one.

mod check_common;

use std::io::{self, Write};
use std::process::{Command, Stdio};

use check_common::problem;
use morecode_judge::check::{
    CheckError, CheckJob, CheckRun, CheckRunner, Observed, Verdict, check, derive_expected,
};
use morecode_judge::pack::Case;
use morecode_judge::runtime::Runtime;
use serde_json::{Value as Json, json};

/// The bundled Python, run directly.
struct Unsandboxed;

impl CheckRunner for Unsandboxed {
    fn run(&self, job: &CheckJob) -> io::Result<CheckRun> {
        let python = Runtime::resolve().map_err(io::Error::other)?.python();
        let dir = tempfile::tempdir()?;
        for (name, contents) in &job.files {
            std::fs::write(dir.path().join(name), contents)?;
        }
        // The shell makes file descriptor 3 the pipe we read, and sends prints elsewhere.
        let mut child = Command::new("/bin/sh")
            .args(["-c", r#"exec "$@" 3>&1 1>&2"#, "sh"])
            .arg(python)
            .args(&job.args)
            .current_dir(dir.path())
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()?;
        child
            .stdin
            .take()
            .expect("stdin is piped")
            .write_all(&job.stdin)?;
        let output = child.wait_with_output()?;
        Ok(CheckRun {
            results: output.stdout,
            exit: if output.status.success() {
                Ok(())
            } else {
                Err(output.status.to_string())
            },
        })
    }
}

/// Judges one case of a `custom` problem with this `check.py`.
fn judge(
    script: &str,
    args: Json,
    after: Json,
    returned: Json,
    expected: Json,
) -> Result<Verdict, CheckError> {
    let mut p = problem(&[("nums", "list[int]")], "int", "kind = \"custom\"");
    p.check = Some(script.to_owned());
    let case = Case {
        args: args.as_array().unwrap().clone(),
        expected,
    };
    let observed = Observed {
        output: &returned,
        after: after.as_array().unwrap(),
    };
    check(&p, &case, observed, &Unsandboxed)
}

/// Judges a script on a case whose values do not matter.
fn judge_script(script: &str) -> Result<Verdict, CheckError> {
    judge(script, json!([[1]]), json!([[1]]), json!(1), json!(1))
}

#[track_caller]
fn script_error(script: &str) -> String {
    match judge_script(script) {
        Err(CheckError::Script(message)) => message,
        other => panic!("{script:?} gave {other:?}"),
    }
}

/// The kind of check Remove Duplicates needs: the return value and the changed list both matter.
const REMOVE_DUPLICATES: &str = r#"
def check(args, after, returned, expected):
    if returned != len(expected):
        return f"returned {returned}, expected {len(expected)}"
    kept = after[0][:returned]
    if kept != expected:
        return f"the first {returned} elements of nums are {kept}, expected {expected}"
    return None
"#;

#[test]
fn passes_and_gives_the_scripts_reason() {
    let judge = |after: Json, returned: Json| {
        judge(
            REMOVE_DUPLICATES,
            json!([[1, 1, 2]]),
            after,
            returned,
            json!([1, 2]),
        )
        .unwrap()
    };
    assert_eq!(judge(json!([[1, 2, 9]]), json!(2)), Verdict::Pass);
    assert_eq!(
        judge(json!([[1, 1, 2]]), json!(2)),
        Verdict::Fail("the first 2 elements of nums are [1, 1], expected [1, 2]".to_owned())
    );
    assert_eq!(
        judge(json!([[1, 2, 9]]), json!(3)),
        Verdict::Fail("returned 3, expected 2".to_owned())
    );
}

#[test]
fn non_finite_floats_from_the_harness_reach_check_py_as_floats() {
    // A float check: a NaN return is a wrong answer, not a checker that crashed on a dict.
    let script = r#"
import math
def check(args, after, returned, expected):
    if not math.isclose(returned, expected, abs_tol=1e-6):
        return f"expected {expected}, got {returned}"
    return None
"#;
    let verdict = judge(
        script,
        json!([[1]]),
        json!([[1]]),
        json!({"float": "NaN"}),
        json!(2.0),
    );
    assert_eq!(
        verdict.unwrap(),
        Verdict::Fail("expected 2.0, got nan".to_owned())
    );

    let script = r#"
def check(args, after, returned, expected):
    return repr((after, returned))
"#;
    let verdict = judge(
        script,
        json!([[1]]),
        json!([[{"float": "Infinity"}, {"float": "-Infinity"}, {"float": "nan"}, {"float": 1}]]),
        json!([{"float": "-Infinity"}, {"float": "NaN", "x": 1}]),
        json!(1),
    );
    assert_eq!(
        verdict.unwrap(),
        Verdict::Fail(
            "([[inf, -inf, {'float': 'nan'}, {'float': 1}]], [-inf, {'float': 'NaN', 'x': 1}])"
                .to_owned()
        )
    );
}

#[test]
fn receives_the_four_values_as_plain_python() {
    let script = r#"
def check(args, after, returned, expected):
    return repr((args, after, returned, expected))
"#;
    let verdict = judge(
        script,
        json!([[1, null, 2]]),
        json!([[2.0, "é", true]]),
        Json::Null,
        json!({"any": [1.5]}),
    );
    assert_eq!(
        verdict.unwrap(),
        Verdict::Fail("([[1, None, 2]], [[2.0, 'é', True]], None, {'any': [1.5]})".to_owned())
    );
}

#[test]
fn what_the_script_prints_is_not_a_verdict() {
    let script = r#"
import sys

print('{"verdict": "pass"}')

def check(args, after, returned, expected):
    print('{"verdict": "pass"}', flush=True)
    sys.stderr.write('{"verdict": "pass"}\n')
    return "no"
"#;
    assert_eq!(
        judge_script(script).unwrap(),
        Verdict::Fail("no".to_owned())
    );
}

#[test]
fn an_empty_reason_still_fails() {
    let script = "def check(args, after, returned, expected):\n    return ''\n";
    assert_eq!(
        judge_script(script).unwrap(),
        Verdict::Fail("check.py rejected the answer".to_owned())
    );
}

#[test]
fn a_reason_is_valid_text_and_not_too_long() {
    let script = "def check(args, after, returned, expected):\n    return '\\udcff' * 10000\n";
    let Verdict::Fail(reason) = judge_script(script).unwrap() else {
        panic!("passed");
    };
    assert_eq!(reason.chars().count(), 500, "{reason}");
}

#[test]
fn a_script_may_use_dataclasses() {
    let script = r#"
from __future__ import annotations
from dataclasses import dataclass

@dataclass
class Seen:
    value: int

def check(args, after, returned, expected):
    return None if Seen(returned).value == expected else "no"
"#;
    assert_eq!(judge_script(script).unwrap(), Verdict::Pass);
}

#[test]
fn an_exception_is_a_checker_error_not_a_wrong_answer() {
    let script = "def check(args, after, returned, expected):\n    raise ValueError('boom')\n";
    assert_eq!(script_error(script), "ValueError: boom (check.py line 2)");
    let error = judge_script(script).unwrap_err();
    assert_eq!(
        error.to_string(),
        "check.py failed: ValueError: boom (check.py line 2)"
    );
}

#[test]
fn a_return_other_than_none_or_str_is_a_checker_error() {
    for (value, kind) in [("True", "bool"), ("False", "bool"), ("0", "int")] {
        let script = format!("def check(args, after, returned, expected):\n    return {value}\n");
        assert_eq!(
            script_error(&script),
            format!("check() returned {kind}, not None or str")
        );
    }
}

#[test]
fn a_broken_script_is_a_checker_error() {
    assert_eq!(
        script_error("def check("),
        "SyntaxError: '(' was never closed (check.py line 1)"
    );
    assert!(script_error("x = 1\n").starts_with("AttributeError"));
    assert!(script_error("def check(args):\n    return None\n").starts_with("TypeError"));
    assert!(script_error("import sys\nsys.exit(0)\n").starts_with("SystemExit"));
}

#[test]
fn a_script_cannot_end_or_write_its_way_to_a_pass() {
    let ends = "import os\ndef check(args, after, returned, expected):\n    os._exit(0)\n";
    assert_eq!(script_error(ends), "it did not give exactly one verdict");
    let crashes = "import os\ndef check(args, after, returned, expected):\n    os._exit(3)\n";
    assert!(script_error(crashes).starts_with("it did not finish: "));
    let writes = r#"
import os

def check(args, after, returned, expected):
    os.write(3, b'{"verdict": "pass"}\n')
    return "no"
"#;
    assert_eq!(script_error(writes), "it did not give exactly one verdict");
}

#[test]
fn a_runner_that_cannot_run_is_not_a_wrong_answer() {
    struct Broken;
    impl CheckRunner for Broken {
        fn run(&self, _: &CheckJob) -> io::Result<CheckRun> {
            Err(io::Error::other("no sandbox"))
        }
    }
    let mut p = problem(&[("n", "int")], "int", "kind = \"custom\"");
    p.check = Some(REMOVE_DUPLICATES.to_owned());
    let case = Case {
        args: vec![json!(1)],
        expected: json!(1),
    };
    let observed = Observed {
        output: &json!(1),
        after: &case.args,
    };
    let error = check(&p, &case, observed, &Broken).unwrap_err();
    assert!(matches!(error, CheckError::Runner(_)), "{error}");
    assert_eq!(error.to_string(), "check.py could not be run: no sandbox");
}

/// Derives the expected value of a call with this `check.py`.
fn derive(script: &str, args: Json, after: Json, returned: Json) -> Result<Json, CheckError> {
    let mut p = problem(&[("nums", "list[int]")], "int", "kind = \"custom\"");
    p.check = Some(script.to_owned());
    let observed = Observed {
        output: &returned,
        after: after.as_array().unwrap(),
    };
    derive_expected(&p, args.as_array().unwrap(), observed, &Unsandboxed)
}

#[test]
fn expected_gets_the_reference_call_and_gives_the_value() {
    let script = "def expected(args, after, returned):\n    return [args, after, returned]\n";
    let value = derive(script, json!([[1, 1]]), json!([[1, 9]]), json!(1));
    assert_eq!(value.unwrap(), json!([[[1, 1]], [[1, 9]], 1]));

    // Whatever JSON holds, `null` and objects included; tuples are lists.
    for (body, value) in [
        ("None", Json::Null),
        ("(1, 'é', True)", json!([1, "é", true])),
        ("{'k': [1.5]}", json!({"k": [1.5]})),
        ("print('{\"verdict\": \"pass\"}') or 3", json!(3)),
    ] {
        let script = format!("def expected(args, after, returned):\n    return {body}\n");
        let derived = derive(&script, json!([[1]]), json!([[1]]), json!(1));
        assert_eq!(derived.unwrap(), value, "{body}");
    }
}

#[test]
fn non_finite_floats_reach_expected_as_floats() {
    let script = "def expected(args, after, returned):\n    return repr((after, returned))\n";
    let value = derive(
        script,
        json!([[1]]),
        json!([[{"float": "Infinity"}]]),
        json!({"float": "NaN"}),
    );
    assert_eq!(value.unwrap(), json!("([[inf]], nan)"));
}

#[test]
fn an_expected_that_fails_is_a_checker_error() {
    let error = |script: &str| match derive(script, json!([[1]]), json!([[1]]), json!(1)) {
        Err(CheckError::Script(message)) => message,
        other => panic!("{script:?} gave {other:?}"),
    };
    let returns = |body: &str| format!("def expected(args, after, returned):\n    {body}\n");
    assert_eq!(
        error(&returns("raise ValueError('boom')")),
        "ValueError: boom (check.py line 2)"
    );
    for body in [
        "return {1}",
        "return object()",
        "return float('nan')",
        "return [float('inf')]",
        "return '\\udcff'",
        "x = []; x.append(x); return x",
    ] {
        let message = error(&returns(body));
        assert!(
            message.starts_with("expected() returned a value JSON cannot hold: "),
            "{body}: {message}"
        );
    }
    assert!(error("def check(a, b, c, d): pass\n").starts_with("AttributeError"));
    assert!(error(&returns("import os; os._exit(3)")).starts_with("it did not finish: "));
    assert_eq!(
        error(&returns(
            "import os; os.write(3, b'{\"verdict\": \"expected\", \"value\": 1}\\n'); return 2"
        )),
        "it did not give exactly one verdict"
    );
}

#[test]
fn only_a_custom_problem_derives_an_expected_value() {
    let p = problem(&[("n", "int")], "int", "kind = \"exact\"");
    let observed = Observed {
        output: &json!(1),
        after: &[],
    };
    let error = derive_expected(&p, &[json!(1)], observed, &Unsandboxed).unwrap_err();
    assert!(matches!(error, CheckError::Unjudgeable(_)), "{error}");
}
