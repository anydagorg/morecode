//! The bundled ruff: diagnostics with their fixes, and formatting. Skipped with the reason on stderr
//! when there is no runtime; `MORECODE_REQUIRE_SANDBOX` turns the skip into a failure, as in the
//! other judge tests.

use morecode_judge::ruff::{self, Diagnostic, Edit, Error};
use morecode_judge::runtime::Runtime;
use proptest::prelude::*;

fn runtime() -> Option<Runtime> {
    match Runtime::resolve() {
        Ok(runtime) => Some(runtime),
        Err(why) => {
            assert!(
                std::env::var_os("MORECODE_REQUIRE_SANDBOX").is_none_or(|v| v.is_empty()),
                "the ruff tests cannot run: {why}"
            );
            eprintln!("skipped: no bundled runtime ({why}); run scripts/fetch-runtime.sh");
            None
        }
    }
}

/// The text between two UTF-16 offsets.
fn slice(source: &str, from: usize, to: usize) -> String {
    let units: Vec<u16> = source.encode_utf16().collect();
    String::from_utf16(&units[from..to]).unwrap()
}

/// `source` with `edits` applied; they are positions in `source`, so they are applied last first.
fn apply(source: &str, edits: &[Edit]) -> String {
    let mut units: Vec<u16> = source.encode_utf16().collect();
    let mut sorted: Vec<&Edit> = edits.iter().collect();
    sorted.sort_by_key(|edit| std::cmp::Reverse(edit.range.from));
    for edit in sorted {
        let insert: Vec<u16> = edit.insert.encode_utf16().collect();
        units.splice(edit.range.from..edit.range.to, insert);
    }
    String::from_utf16(&units).unwrap()
}

fn codes(diagnostics: &[Diagnostic]) -> Vec<&str> {
    diagnostics.iter().map(|d| d.code.as_str()).collect()
}

#[test]
fn an_unused_import_is_f401_with_a_fix_that_removes_it() {
    let Some(runtime) = runtime() else { return };
    let source = "import os\nx = 1\n";

    let diagnostics = ruff::check(&runtime, source).unwrap();
    assert_eq!(codes(&diagnostics), ["F401"], "{diagnostics:#?}");
    let found = &diagnostics[0];
    assert_eq!(slice(source, found.range.from, found.range.to), "os");

    let fix = found.fix.as_ref().expect("F401 has a fix");
    assert_eq!(fix.applicability, "safe");
    assert_eq!(apply(source, &fix.edits), "x = 1\n");
}

#[test]
fn positions_count_utf16_units_after_an_emoji() {
    let Some(runtime) = runtime() else { return };
    // The emoji is two UTF-16 units, so `os` starts at unit 17, not at its character column, 16.
    let source = "s = \"😀\"; import os\n";

    let diagnostics = ruff::check(&runtime, source).unwrap();
    let found = diagnostics
        .iter()
        .find(|d| d.code == "F401")
        .expect("F401 for os");
    assert_eq!(slice(source, found.range.from, found.range.to), "os");
    assert_eq!(found.range.from, 17);
}

/// The one `F401` of `source`: its span covers `os`, and its fix leaves `fixed`.
fn assert_unused_os(runtime: &Runtime, source: &str, fixed: &str) {
    let diagnostics = ruff::check(runtime, source).unwrap();
    let found = diagnostics
        .iter()
        .find(|d| d.code == "F401")
        .unwrap_or_else(|| panic!("no F401 for {source:?}: {diagnostics:#?}"));
    assert_eq!(
        slice(source, found.range.from, found.range.to),
        "os",
        "{source:?}"
    );
    let fix = found.fix.as_ref().expect("F401 has a fix");
    assert_eq!(apply(source, &fix.edits), fixed, "{source:?}");
}

#[test]
fn positions_are_right_after_a_byte_order_mark() {
    let Some(runtime) = runtime() else { return };
    assert_unused_os(&runtime, "\u{feff}import os\n", "\u{feff}");
    assert_unused_os(&runtime, "\u{feff}x = 1\nimport os\n", "\u{feff}x = 1\n");
}

#[test]
fn positions_are_right_with_every_line_ending() {
    let Some(runtime) = runtime() else { return };
    assert_unused_os(&runtime, "x = 1\rimport os\r", "x = 1\r");
    assert_unused_os(&runtime, "x = 1\r\nimport os\r\n", "x = 1\r\n");
    assert_unused_os(&runtime, "x = 1\r\n\rimport os\n", "x = 1\r\n\r");
    assert_unused_os(&runtime, "\u{feff}\rimport os\r", "\u{feff}\r");
}

#[test]
fn the_harness_globals_are_defined_and_other_names_are_not() {
    let Some(runtime) = runtime() else { return };
    let diagnostics =
        ruff::check(&runtime, "x = ListNode, TreeNode, Node\nprint(missing)\n").unwrap();
    assert_eq!(codes(&diagnostics), ["F821"], "{diagnostics:#?}");
    assert!(diagnostics[0].message.contains("missing"));
}

#[test]
fn a_name_the_prelude_provides_is_not_undefined() {
    let Some(runtime) = runtime() else { return };
    // The issue's case: `List` and `heapq` are used without an import, as the harness runs them.
    let source = "import heapq\ndef f(nums: List[int]) -> int:\n    heapq.heappush(nums, 1)\n    return len(nums)\n";
    let diagnostics = ruff::check(&runtime, source).unwrap();
    assert!(!codes(&diagnostics).contains(&"F821"), "{diagnostics:#?}");
}

#[test]
fn every_name_the_prelude_provides_is_defined_for_ruff() {
    let Some(runtime) = runtime() else { return };
    let names = ruff::PRELUDE_NAMES.join(", ");
    let diagnostics = ruff::check(&runtime, &format!("_ = [{names}]\n")).unwrap();
    let undefined: Vec<&str> = diagnostics
        .iter()
        .filter(|d| d.code == "F821")
        .map(|d| d.message.as_str())
        .collect();
    assert!(undefined.is_empty(), "{undefined:#?}");
}

/// The names `harness.py`'s `PRELUDE` defines when the bundled Python runs it, which is what a
/// solution gets. The prelude is read from the harness's source, so the test cannot see a copy.
#[test]
fn the_prelude_names_are_the_ones_the_harness_defines() {
    let Some(runtime) = runtime() else { return };
    let script = r#"
import ast, json, sys
tree = ast.parse(sys.stdin.read())
prelude = next(
    ast.literal_eval(node.value)
    for node in tree.body
    if isinstance(node, ast.Assign)
    and any(isinstance(t, ast.Name) and t.id == "PRELUDE" for t in node.targets)
)
namespace = {}
exec(compile(prelude, "<prelude>", "exec"), namespace)
print(json.dumps(sorted(name for name in namespace if name != "__builtins__")))
"#;
    let mut child = std::process::Command::new(runtime.python())
        .args(["-I", "-c", script])
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .spawn()
        .unwrap();
    {
        use std::io::Write;
        let source = include_str!("../src/harness/harness.py");
        child
            .stdin
            .take()
            .unwrap()
            .write_all(source.as_bytes())
            .unwrap();
    }
    let output = child.wait_with_output().unwrap();
    assert!(output.status.success());
    let defined: Vec<String> = serde_json::from_slice(&output.stdout).unwrap();

    let mut listed: Vec<String> = ruff::PRELUDE_NAMES.iter().map(|s| s.to_string()).collect();
    listed.sort();
    assert_eq!(
        listed, defined,
        "ruff.rs PRELUDE_NAMES and harness.py PRELUDE differ"
    );
}

#[test]
fn the_rules_are_the_configured_ones() {
    let Some(runtime) = runtime() else { return };
    // E702 (a semicolon) is an error; E741 (`l`) is a style nag and off; B006 is a bugbear rule.
    let source = "l = 1; m = 2\ndef f(a=[]):\n    return a\n";
    let mut codes_found: Vec<String> = ruff::check(&runtime, source)
        .unwrap()
        .into_iter()
        .map(|d| d.code)
        .collect();
    codes_found.sort();
    assert_eq!(codes_found, ["B006", "E702"]);
}

#[test]
fn code_that_does_not_parse_is_an_invalid_syntax_diagnostic() {
    let Some(runtime) = runtime() else { return };
    let diagnostics = ruff::check(&runtime, "def f(:\n").unwrap();
    assert!(!diagnostics.is_empty());
    assert!(diagnostics.iter().all(|d| d.code == "invalid-syntax"));
}

#[test]
fn format_puts_the_spacing_right() {
    let Some(runtime) = runtime() else { return };
    assert_eq!(
        ruff::format(&runtime, "x=  [1,2 ,3]\n").unwrap(),
        "x = [1, 2, 3]\n"
    );
}

#[test]
fn format_refuses_code_that_does_not_parse() {
    let Some(runtime) = runtime() else { return };
    match ruff::format(&runtime, "def f(:\n") {
        Err(Error::Syntax(message)) => assert!(message.contains("Failed to parse"), "{message}"),
        other => panic!("expected a syntax error, got {other:?}"),
    }
}

/// Assignments and calls, with spacing that ruff must normalise. Names start with `v`, so no
/// keyword is generated.
fn program() -> impl Strategy<Value = String> {
    let spacing = prop::sample::select(vec!["", " ", "  ", "\t"]);
    let operator = prop::sample::select(vec!["+", "-", "*", "//", "==", "<"]);
    let name = "v[a-z]{0,3}";
    // No leading zero: Python 3 rejects `007`.
    let number = "[1-9][0-9]{0,2}";
    let leaf = prop_oneof![number.prop_map(String::from), name.prop_map(String::from)];
    let expr = leaf.prop_recursive(3, 16, 3, move |inner| {
        prop_oneof![
            (
                inner.clone(),
                spacing.clone(),
                operator.clone(),
                spacing.clone(),
                inner.clone()
            )
                .prop_map(|(a, s, o, t, b)| format!("{a}{s}{o}{t}{b}")),
            prop::collection::vec(inner.clone(), 0..3)
                .prop_map(|items| format!("[{}]", items.join(", "))),
            (name, inner).prop_map(|(f, arg)| format!("{f}({arg})")),
        ]
        .boxed()
    });
    let statement = (
        "v[a-z]{0,3}",
        prop::sample::select(vec![" = ", "=", "  =  "]),
        expr,
    )
        .prop_map(|(target, eq, value)| format!("{target}{eq}{value}\n"));
    prop::collection::vec(statement, 1..5).prop_map(|lines| lines.concat())
}

#[test]
fn format_is_idempotent_on_a_fixed_corpus() {
    let Some(runtime) = runtime() else { return };
    for source in [
        "x=1\n",
        "def f(a,b):\n  return a+b\n",
        "if x :\n    y=[1,2,\n3]\n",
        "class A:\n  def m(self): return 1\n",
        "",
    ] {
        let once = ruff::format(&runtime, source).unwrap();
        let twice = ruff::format(&runtime, &once).unwrap();
        assert_eq!(once, twice, "not idempotent on {source:?}");
    }
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(32))]

    #[test]
    fn format_is_idempotent_on_generated_programs(source in program()) {
        let Some(runtime) = runtime() else { return Ok(()) };
        let once = ruff::format(&runtime, &source)
            .map_err(|error| TestCaseError::fail(format!("{source:?}: {error}")))?;
        let twice = ruff::format(&runtime, &once)
            .map_err(|error| TestCaseError::fail(format!("{once:?}: {error}")))?;
        prop_assert_eq!(once, twice);
    }
}
