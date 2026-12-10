//! `pack::load` and `pack::validate` against the example pack and broken copies of it.

use std::fs;
use std::path::{Path, PathBuf};

use morecode_judge::pack::{self, Checker, Diagnostic, Difficulty, ValueType};
use tempfile::TempDir;

fn example() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/example")
}

fn copy_dir(from: &Path, to: &Path) {
    fs::create_dir_all(to).unwrap();
    for entry in fs::read_dir(from).unwrap() {
        let entry = entry.unwrap();
        let target = to.join(entry.file_name());
        if entry.file_type().unwrap().is_dir() {
            copy_dir(&entry.path(), &target);
        } else {
            fs::copy(entry.path(), target).unwrap();
        }
    }
}

/// A copy of the example pack, in a directory named `example` as its `pack.toml` says.
fn copy_of_example() -> (TempDir, PathBuf) {
    let tmp = TempDir::new().unwrap();
    let dir = tmp.path().join("example");
    copy_dir(&example(), &dir);
    (tmp, dir)
}

fn edit(path: &Path, from: &str, to: &str) {
    let text = fs::read_to_string(path).unwrap();
    assert!(
        text.contains(from),
        "{} does not contain {from:?}",
        path.display()
    );
    fs::write(path, text.replace(from, to)).unwrap();
}

fn reasons_for<'a>(diagnostics: &'a [Diagnostic], path: &str) -> Vec<&'a str> {
    diagnostics
        .iter()
        .filter(|d| d.path == Path::new(path))
        .map(|d| d.reason.as_str())
        .collect()
}

#[test]
fn the_example_pack_is_valid() {
    let diagnostics = pack::validate(&example());
    assert!(diagnostics.is_empty(), "{diagnostics:#?}");

    let pack = pack::load(&example()).unwrap();
    assert_eq!(pack.manifest.name, "example");
    let [problem] = pack.problems.as_slice() else {
        panic!("one problem expected");
    };
    assert_eq!(problem.slug, "two-sum");
    assert_eq!(problem.meta.difficulty, Difficulty::Easy);
    assert_eq!(problem.meta.checker, Checker::Unordered);
    assert_eq!(
        problem.meta.signature.returns.value(),
        Some(&ValueType::list(ValueType::Int))
    );
    assert_eq!(problem.hints.len(), 2);
    assert!(problem.hints[1].starts_with("For each value"));
    assert_eq!(problem.cases.len(), 3);
    assert_eq!(problem.example_numbers(), vec![1, 2]);
    assert_eq!(problem.check, None);
}

#[test]
fn validation_reports_every_problem_with_its_path() {
    let (_tmp, dir) = copy_of_example();
    let problems = dir.join("problems");
    for slug in ["missing-file", "unknown-type", "wrong-arity"] {
        copy_dir(&problems.join("two-sum"), &problems.join(slug));
    }
    // A missing file.
    fs::remove_file(problems.join("missing-file/hints.md")).unwrap();
    // An unknown type.
    edit(
        &problems.join("unknown-type/meta.toml"),
        r#"type = "int" }"#,
        r#"type = "integer" }"#,
    );
    // A case whose arity does not match the signature.
    fs::write(
        problems.join("wrong-arity/tests/002.json"),
        r#"{"args": [[5, 5]], "expected": [0, 1]}"#,
    )
    .unwrap();

    let diagnostics = pack::validate(&dir);
    assert_eq!(diagnostics.len(), 3, "{diagnostics:#?}");
    assert_eq!(
        reasons_for(&diagnostics, "problems/missing-file/hints.md"),
        ["missing"]
    );
    let unknown = reasons_for(&diagnostics, "problems/unknown-type/meta.toml");
    assert!(
        unknown.len() == 1 && unknown[0].contains("unknown type `integer`"),
        "{unknown:?}"
    );
    assert!(unknown[0].starts_with("line 13, column 29:"), "{unknown:?}");
    assert_eq!(
        reasons_for(&diagnostics, "problems/wrong-arity/tests/002.json"),
        ["has 1 argument but the signature takes 2 (nums, target)"]
    );
    assert!(pack::load(&dir).is_err());
}

#[test]
fn case_values_are_checked_against_their_types() {
    let (_tmp, dir) = copy_of_example();
    let tests = dir.join("problems/two-sum/tests");
    fs::write(
        tests.join("001.json"),
        r#"{"args": [[1, "2"], 3], "expected": [0, 1]}"#,
    )
    .unwrap();
    fs::write(
        tests.join("002.json"),
        r#"{"args": [[1, 2], 3], "expected": 1.5}"#,
    )
    .unwrap();
    fs::write(tests.join("003.json"), r#"{"args": [[1, 2], 3]}"#).unwrap();

    let diagnostics = pack::validate(&dir);
    assert_eq!(
        reasons_for(&diagnostics, "problems/two-sum/tests/001.json"),
        ["args[0] (`nums`, list[int]): at [1]: expected int, found a string"]
    );
    assert_eq!(
        reasons_for(&diagnostics, "problems/two-sum/tests/002.json"),
        ["expected (list[int]): expected list[int], found a float"]
    );
    let missing = reasons_for(&diagnostics, "problems/two-sum/tests/003.json");
    assert!(
        missing[0].contains("missing field `expected`"),
        "{missing:?}"
    );
}

#[test]
fn case_files_are_numbered_from_one_without_gaps() {
    let (_tmp, dir) = copy_of_example();
    let tests = dir.join("problems/two-sum/tests");
    fs::rename(tests.join("002.json"), tests.join("004.json")).unwrap();
    fs::write(tests.join("notes.txt"), "x").unwrap();
    fs::write(tests.join("0005.json"), "{}").unwrap();

    let diagnostics = pack::validate(&dir);
    assert_eq!(
        reasons_for(&diagnostics, "problems/two-sum/tests/002.json"),
        ["missing; cases are numbered from 001 without gaps"]
    );
    assert_eq!(
        reasons_for(&diagnostics, "problems/two-sum/tests/notes.txt").len(),
        1
    );
    assert_eq!(
        reasons_for(&diagnostics, "problems/two-sum/tests/0005.json"),
        ["case 5 should be named 005.json"]
    );
}

#[test]
fn check_py_goes_with_the_custom_checker() {
    let (_tmp, dir) = copy_of_example();
    let problem = dir.join("problems/two-sum");
    fs::write(problem.join("check.py"), "print('ok')\n").unwrap();
    assert_eq!(
        reasons_for(&pack::validate(&dir), "problems/two-sum/check.py"),
        ["present, but the checker is `unordered`; only `custom` uses check.py"]
    );

    edit(
        &problem.join("meta.toml"),
        r#"kind = "unordered""#,
        r#"kind = "custom""#,
    );
    // Under `custom`, `expected` is any JSON.
    fs::write(
        problem.join("tests/001.json"),
        r#"{"args": [[3, 8, 11, 4], 7], "expected": {"any": "shape"}}"#,
    )
    .unwrap();
    assert_eq!(pack::validate(&dir), []);

    fs::remove_file(problem.join("check.py")).unwrap();
    assert_eq!(
        reasons_for(&pack::validate(&dir), "problems/two-sum/check.py"),
        ["missing; the `custom` checker needs it"]
    );
}

#[test]
fn pack_level_problems_are_reported() {
    let tmp = TempDir::new().unwrap();
    let dir = tmp.path().join("other");
    copy_dir(&example(), &dir);
    edit(&dir.join("pack.toml"), "format = 1", "format = 2");
    fs::write(dir.join("problems/README.md"), "x").unwrap();
    copy_dir(&dir.join("problems/two-sum"), &dir.join("problems/Two_Sum"));

    let diagnostics = pack::validate(&dir);
    let manifest = reasons_for(&diagnostics, "pack.toml");
    assert_eq!(manifest.len(), 2, "{manifest:?}");
    assert!(manifest.iter().any(|r| r.contains("format 2")));
    assert!(
        manifest
            .iter()
            .any(|r| r.contains("directory name `other`"))
    );
    assert_eq!(reasons_for(&diagnostics, "problems/README.md").len(), 1);
    assert_eq!(reasons_for(&diagnostics, "problems/Two_Sum").len(), 1);

    let empty = TempDir::new().unwrap();
    let diagnostics = pack::validate(empty.path());
    assert_eq!(
        diagnostics
            .iter()
            .map(|d| d.to_string())
            .collect::<Vec<_>>(),
        ["pack.toml: missing", "problems: missing"]
    );
}

#[test]
fn statements_hints_and_sources_are_checked() {
    let (_tmp, dir) = copy_of_example();
    let problem = dir.join("problems/two-sum");
    fs::write(
        problem.join("problem.md"),
        "# Two Sum\n\nFind two numbers.\n",
    )
    .unwrap();
    edit(&problem.join("hints.md"), "## Hint 2", "## Hint 3");
    edit(&problem.join("starter.py"), "def twoSum(", "def two_sum(");
    edit(
        &problem.join("meta.toml"),
        "examples = [1, 2]",
        "examples = [1, 9]",
    );

    let diagnostics = pack::validate(&dir);
    assert_eq!(diagnostics.len(), 4, "{diagnostics:#?}");
    assert_eq!(
        reasons_for(&diagnostics, "problems/two-sum/problem.md"),
        ["line 1: a level-1 heading; the title comes from meta.toml"]
    );
    assert_eq!(
        reasons_for(&diagnostics, "problems/two-sum/hints.md"),
        ["line 6: `## Hint 3` should be `## Hint 2`"]
    );
    assert_eq!(
        reasons_for(&diagnostics, "problems/two-sum/starter.py"),
        ["does not define `def twoSum(`"]
    );
    assert_eq!(
        reasons_for(&diagnostics, "problems/two-sum/meta.toml"),
        ["examples lists case 9, but there are 3 cases"]
    );
}
