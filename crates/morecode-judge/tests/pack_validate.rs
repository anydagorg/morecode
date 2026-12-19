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
    let slugs: Vec<&str> = pack.problems.iter().map(|p| p.slug.as_str()).collect();
    assert_eq!(slugs, ["two-sum", "encode-and-decode-strings", "min-stack"]);
    let problem = &pack.problems[0];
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
    assert_eq!(problem.meta.design, None);
    assert_eq!(problem.meta.round_trip, None);

    // A round trip: the signature encodes, `decode` undoes it.
    let codec = &pack.problems[1];
    assert_eq!(codec.meta.round_trip.as_ref().unwrap().decode, "decode");
    assert_eq!(
        codec.meta.expected_type(),
        Some(&ValueType::list(ValueType::Str))
    );
    assert!(codec.cases.iter().all(|case| case.expected == case.args[0]));

    // A design problem: the signature is the constructor, and a case is a sequence of calls.
    let min_stack = &pack.problems[2];
    let design = min_stack.meta.design.as_ref().unwrap();
    assert_eq!(min_stack.meta.signature.method, "__init__");
    assert_eq!(design.methods.len(), 4);
    let calls = design.decode_calls(&min_stack.cases[0].args[0]).unwrap();
    assert_eq!(calls.len(), 7);
    assert_eq!(calls[3].method, "getMin");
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
        [
            "pack.toml: missing",
            "problems: has no problems, and the pack has no wiki pages"
        ]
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

#[test]
fn case_numbers_sort_as_numbers() {
    let (_tmp, dir) = copy_of_example();
    let tests = dir.join("problems/two-sum/tests");
    let case = fs::read_to_string(tests.join("001.json")).unwrap();
    for n in 4..=1001 {
        fs::write(tests.join(pack::case_file_name(n)), &case).unwrap();
    }
    let pack = pack::load(&dir).unwrap_or_else(|d| panic!("{d:#?}"));
    assert_eq!(pack.problems[0].cases.len(), 1001);
}

#[test]
fn a_broken_case_is_not_also_missing() {
    let (_tmp, dir) = copy_of_example();
    let tests = dir.join("problems/two-sum/tests");
    fs::write(tests.join("001.json"), "{oops").unwrap();
    fs::write(
        tests.join("000.json"),
        r#"{"args": [[1, 2], 3], "expected": [0, 1]}"#,
    )
    .unwrap();
    // Misnamed, but it still claims number 4: no false gap after it either.
    fs::write(tests.join("0004.json"), "{}").unwrap();
    fs::write(
        tests.join("005.json"),
        r#"{"args": [[1, 2], 3], "expected": [0, 1]}"#,
    )
    .unwrap();

    let diagnostics = pack::validate(&dir);
    let broken = reasons_for(&diagnostics, "problems/two-sum/tests/001.json");
    assert!(
        broken.len() == 1 && broken[0].starts_with("not a case"),
        "{diagnostics:#?}"
    );
    assert_eq!(
        reasons_for(&diagnostics, "problems/two-sum/tests/000.json"),
        ["case numbers start at 001"]
    );
    assert_eq!(
        reasons_for(&diagnostics, "problems/two-sum/tests/0004.json"),
        ["case 4 should be named 004.json"]
    );
    assert_eq!(diagnostics.len(), 3, "{diagnostics:#?}");
}

#[test]
fn every_bad_value_in_a_case_is_reported() {
    let (_tmp, dir) = copy_of_example();
    fs::write(
        dir.join("problems/two-sum/tests/001.json"),
        r#"{"args": [[1, "2"], "3"], "expected": 1.5}"#,
    )
    .unwrap();
    assert_eq!(
        reasons_for(&pack::validate(&dir), "problems/two-sum/tests/001.json"),
        [
            "args[0] (`nums`, list[int]): at [1]: expected int, found a string",
            "args[1] (`target`, int): expected int, found a string",
            "expected (list[int]): expected list[int], found a float",
        ]
    );
}

#[test]
fn hidden_files_are_not_part_of_the_pack() {
    let (_tmp, dir) = copy_of_example();
    fs::write(dir.join("problems/.DS_Store"), "x").unwrap();
    fs::create_dir(dir.join("problems/.git")).unwrap();
    fs::write(dir.join("problems/two-sum/tests/.DS_Store"), "x").unwrap();
    fs::write(dir.join("problems/two-sum/tests/.001.json.swp"), "x").unwrap();
    let diagnostics = pack::validate(&dir);
    assert!(diagnostics.is_empty(), "{diagnostics:#?}");
}

#[test]
fn loaded_cases_are_canonical() {
    let (_tmp, dir) = copy_of_example();
    let problem = dir.join("problems/two-sum");
    edit(
        &problem.join("meta.toml"),
        r#"returns = "list[int]""#,
        r#"returns = "list[float]""#,
    );
    edit(
        &problem.join("meta.toml"),
        r#"kind = "unordered""#,
        r#"kind = "float""#,
    );
    edit(
        &problem.join("meta.toml"),
        r#"type = "list[int]""#,
        r#"type = "TreeNode""#,
    );
    fs::write(
        problem.join("tests/001.json"),
        r#"{"args": [[3, 8, null, null, null], 7], "expected": [0, 3]}"#,
    )
    .unwrap();
    let pack = pack::load(&dir).unwrap_or_else(|d| panic!("{d:#?}"));
    let case = &pack.problems[0].cases[0];
    assert_eq!(serde_json::to_string(&case.args).unwrap(), "[[3,8],7]");
    assert_eq!(serde_json::to_string(&case.expected).unwrap(), "[0.0,3.0]");

    // Under `custom`, `expected` stays exactly as written; `args` are still canonical.
    edit(
        &problem.join("meta.toml"),
        r#"kind = "float""#,
        r#"kind = "custom""#,
    );
    fs::write(problem.join("check.py"), "def check(): pass\n").unwrap();
    let pack = pack::load(&dir).unwrap_or_else(|d| panic!("{d:#?}"));
    let case = &pack.problems[0].cases[0];
    assert_eq!(serde_json::to_string(&case.args).unwrap(), "[[3,8],7]");
    assert_eq!(serde_json::to_string(&case.expected).unwrap(), "[0,3]");
}

#[test]
fn pack_toml_orders_the_problems() {
    let (_tmp, dir) = copy_of_example();
    let problems = dir.join("problems");
    for slug in ["alpha", "beta", "zeta"] {
        copy_dir(&problems.join("two-sum"), &problems.join(slug));
    }
    let slugs = |dir: &Path| -> Vec<String> {
        let pack = pack::load(dir).unwrap_or_else(|d| panic!("{d:#?}"));
        pack.problems.into_iter().map(|p| p.slug).collect()
    };
    // Listed first in their order, then the rest by slug.
    edit(
        &dir.join("pack.toml"),
        r#"problems = ["two-sum"]"#,
        r#"problems = ["zeta", "two-sum"]"#,
    );
    assert_eq!(
        slugs(&dir),
        [
            "zeta",
            "two-sum",
            "alpha",
            "beta",
            "encode-and-decode-strings",
            "min-stack"
        ]
    );

    edit(
        &dir.join("pack.toml"),
        r#"problems = ["zeta", "two-sum"]"#,
        r#"problems = ["zeta", "nope", "zeta"]"#,
    );
    assert_eq!(
        reasons_for(&pack::validate(&dir), "pack.toml"),
        [
            "problems lists `nope`, which is not a problem in problems/",
            "problems lists `zeta` twice",
        ]
    );
    // No list: by slug.
    edit(
        &dir.join("pack.toml"),
        "problems = [\"zeta\", \"nope\", \"zeta\"]\n",
        "",
    );
    assert_eq!(
        slugs(&dir),
        [
            "alpha",
            "beta",
            "encode-and-decode-strings",
            "min-stack",
            "two-sum",
            "zeta"
        ]
    );
}

/// A second, broken problem beside the example's `two-sum`.
fn add_broken_problem(dir: &Path, slug: &str) {
    let problem = dir.join("problems").join(slug);
    copy_dir(&dir.join("problems/two-sum"), &problem);
    fs::remove_file(problem.join("hints.md")).unwrap();
}

#[test]
fn a_partial_load_keeps_the_valid_problems_and_says_what_it_left_out() {
    let (_tmp, dir) = copy_of_example();
    add_broken_problem(&dir, "broken");
    fs::write(dir.join("problems/notes.txt"), "stray").unwrap();

    let (pack, diagnostics) = pack::load_partial(&dir).unwrap();

    assert_eq!(
        pack.problems
            .iter()
            .map(|p| p.slug.as_str())
            .collect::<Vec<_>>(),
        ["two-sum", "encode-and-decode-strings", "min-stack"]
    );
    assert_eq!(
        reasons_for(&diagnostics, "problems/broken/hints.md"),
        ["missing"]
    );
    assert_eq!(reasons_for(&diagnostics, "problems/notes.txt").len(), 1);
    assert_eq!(diagnostics.len(), 2);
    assert_eq!(pack::load(&dir).unwrap_err(), diagnostics);
}

#[test]
fn a_partial_load_of_a_valid_pack_is_the_whole_pack() {
    let (pack, diagnostics) = pack::load_partial(&example()).unwrap();
    assert!(diagnostics.is_empty(), "{diagnostics:#?}");
    assert_eq!(pack, pack::load(&example()).unwrap());
}

#[test]
fn a_bad_manifest_or_an_unreadable_problems_directory_leaves_no_pack() {
    let (_tmp, dir) = copy_of_example();
    edit(&dir.join("pack.toml"), "format = 1", "format = 2");
    let diagnostics = pack::load_partial(&dir).unwrap_err();
    assert_eq!(reasons_for(&diagnostics, "pack.toml").len(), 1);

    // A `problems` that cannot be read as a directory leaves no pack; none at all is a pack
    // that teaches from its wiki alone.
    let (_tmp, dir) = copy_of_example();
    fs::remove_dir_all(dir.join("problems")).unwrap();
    fs::write(dir.join("problems"), "").unwrap();
    let diagnostics = pack::load_partial(&dir).unwrap_err();
    assert_eq!(
        reasons_for(&diagnostics, "problems").len(),
        1,
        "{diagnostics:?}"
    );
    fs::remove_file(dir.join("problems")).unwrap();
    let (pack, _) = pack::load_partial(&dir).unwrap();
    assert!(pack.problems.is_empty());
}

#[test]
fn one_problem_loads_on_its_own() {
    let (_tmp, dir) = copy_of_example();
    add_broken_problem(&dir, "broken");

    let problem = pack::load_problem(&dir, "two-sum").unwrap();
    assert_eq!(
        problem,
        pack::load_partial(&dir).unwrap().0.problems.remove(0)
    );

    let diagnostics = pack::load_problem(&dir, "broken").unwrap_err();
    assert_eq!(
        reasons_for(&diagnostics, "problems/broken/hints.md"),
        ["missing"]
    );
    let diagnostics = pack::load_problem(&dir, "absent").unwrap_err();
    assert_eq!(reasons_for(&diagnostics, "problems/absent"), ["missing"]);
    for slug in ["..", "../problems/two-sum", ""] {
        assert!(pack::load_problem(&dir, slug).is_err(), "{slug:?}");
    }
}

#[test]
fn design_problems_and_round_trips_are_validated() {
    let (_tmp, dir) = copy_of_example();
    let min_stack = dir.join("problems/min-stack");
    edit(
        &min_stack.join("reference.py"),
        "    def getMin(self) -> int:",
        "    def get_min(self) -> int:",
    );
    edit(
        &min_stack.join("tests/002.json"),
        r#"["getMin"]"#,
        r#"["peek"]"#,
    );
    edit(
        &min_stack.join("tests/003.json"),
        "[null, null, -2147483648,",
        "[null, null, null,",
    );
    let codec = dir.join("problems/encode-and-decode-strings");
    edit(
        &codec.join("starter.py"),
        "def decode(self",
        "def decoded(self",
    );
    edit(
        &codec.join("tests/002.json"),
        r#""expected": ["we", "say", ":", "yes"]"#,
        r#""expected": ["we", "say"]"#,
    );
    let diagnostics = pack::validate(&dir);
    assert_eq!(
        reasons_for(&diagnostics, "problems/min-stack/reference.py"),
        ["does not define `def getMin(`"]
    );
    assert_eq!(
        reasons_for(&diagnostics, "problems/min-stack/tests/002.json"),
        ["args[0] (`calls`): at [1][0]: unknown method `peek` (expected push, pop, top or getMin)"]
    );
    assert_eq!(
        reasons_for(&diagnostics, "problems/min-stack/tests/003.json"),
        [
            "expected (one result per call): at [2]: the result of getMin (int): expected int, \
             found null"
        ]
    );
    assert_eq!(
        reasons_for(
            &diagnostics,
            "problems/encode-and-decode-strings/starter.py"
        ),
        ["does not define `def decode(`"]
    );
    assert_eq!(
        reasons_for(
            &diagnostics,
            "problems/encode-and-decode-strings/tests/002.json"
        ),
        ["expected: a round trip gives back what it was given, so expected must equal `strs`"]
    );
    assert_eq!(diagnostics.len(), 5, "{diagnostics:#?}");
}

/// A copy of the example pack with `markdown` appended to one of two-sum's files.
fn with_markdown(file: &str, markdown: &str) -> (TempDir, PathBuf, PathBuf) {
    let (tmp, dir) = copy_of_example();
    let problem = dir.join("problems/two-sum");
    let path = problem.join(file);
    let text = fs::read_to_string(&path).unwrap();
    fs::write(&path, format!("{text}\n{markdown}\n")).unwrap();
    (tmp, dir, problem)
}

#[test]
fn images_beside_a_problem_are_valid_and_read() {
    let markdown = "![a](tree.png) ![b](./tree.png) ![c](images/walk-1.SVG)\n\n\
                    ![online](https://example.org/a.png) ![inline](data:image/png;base64,AA==)\n\n\
                    `![code](nowhere.png)`\n\n```\n![fenced](nowhere.png)\n```";
    let (_tmp, dir, problem) = with_markdown("problem.md", markdown);
    fs::create_dir(problem.join("images")).unwrap();
    fs::write(problem.join("tree.png"), b"png").unwrap();
    // Exactly at the limit.
    let largest = vec![0; pack::MAX_IMAGE_BYTES as usize];
    fs::write(problem.join("images/walk-1.SVG"), &largest).unwrap();

    assert_eq!(pack::validate(&dir), []);
    assert_eq!(
        pack::image_references(markdown)
            .into_iter()
            .collect::<Vec<_>>(),
        ["./tree.png", "images/walk-1.SVG", "tree.png"]
    );
    let image = pack::read_image(&problem, "./tree.png").unwrap();
    assert_eq!(
        (image.media_type, image.bytes.as_slice()),
        ("image/png", &b"png"[..])
    );
    let image = pack::read_image(&problem, "images/walk-1.SVG").unwrap();
    assert_eq!((image.media_type, image.bytes), ("image/svg+xml", largest));
}

#[test]
fn a_missing_or_oversized_image_is_a_finding_in_the_file_that_names_it() {
    for (file, markdown) in [
        ("problem.md", "![t](gone.png)"),
        ("hints.md", "![t](gone.png)"),
        ("solution.md", "![t][ref]\n\n[ref]: gone.png"),
    ] {
        let (_tmp, dir, _) = with_markdown(file, markdown);
        let diagnostics = pack::validate(&dir);
        assert_eq!(
            reasons_for(&diagnostics, &format!("problems/two-sum/{file}")),
            ["image `gone.png`: missing"],
            "{diagnostics:#?}"
        );
        assert_eq!(diagnostics.len(), 1);
    }

    let (_tmp, dir, problem) = with_markdown("problem.md", "![t](big.png) ![u](big.png)");
    fs::write(
        problem.join("big.png"),
        vec![0; pack::MAX_IMAGE_BYTES as usize + 1],
    )
    .unwrap();
    assert_eq!(
        reasons_for(&pack::validate(&dir), "problems/two-sum/problem.md"),
        ["image `big.png`: is over the 1048576 byte (1024 KiB) limit"]
    );
    assert!(pack::read_image(&problem, "big.png").is_err());
}

#[test]
fn an_image_path_that_leaves_the_problem_is_refused() {
    let (_tmp, dir, problem) = with_markdown("problem.md", "");
    // A real image outside the problem, which each way out would reach.
    let outside = dir.join("outside.png");
    fs::write(&outside, b"png").unwrap();
    std::os::unix::fs::symlink(&outside, problem.join("link.png")).unwrap();
    std::os::unix::fs::symlink(&dir, problem.join("up")).unwrap();
    let absolute = outside.to_str().unwrap();
    for reference in [
        "../../outside.png",
        "images/../../../outside.png",
        absolute,
        "link.png",
        "up/outside.png",
    ] {
        assert_eq!(
            pack::read_image(&problem, reference),
            Err("leaves its directory".to_owned()),
            "{reference}"
        );
    }
    for reference in [
        "..%2F..%2Foutside.png",
        "..\\..\\outside.png",
        "file:outside.png",
        ".hidden.png",
        "images//a.png",
        "a.png?x",
        "my tree.png",
        "",
    ] {
        let reason = pack::read_image(&problem, reference).unwrap_err();
        assert!(
            reason.starts_with("is not a relative path"),
            "{reference}: {reason}"
        );
    }
    assert_eq!(
        pack::read_image(&problem, "meta.toml"),
        Err("is not a png, jpg, jpeg, gif, webp or svg file".to_owned())
    );
    fs::create_dir(problem.join("folder.png")).unwrap();
    assert_eq!(
        pack::read_image(&problem, "folder.png"),
        Err("is not a file".to_owned())
    );

    // And through the Markdown, as `pack check` sees it.
    let (_tmp, dir, _) = with_markdown("problem.md", "![t](<../two-sum/x.png>)");
    assert_eq!(
        reasons_for(&pack::validate(&dir), "problems/two-sum/problem.md"),
        ["image `../two-sum/x.png`: leaves its directory"]
    );
}

#[test]
fn a_packs_sets_are_checked_and_the_valid_ones_loaded() {
    let (_tmp, dir) = copy_of_example();
    let sets = dir.join("sets");
    fs::create_dir_all(sets.join("nested.toml")).unwrap();
    let head = "title = \"T\"\ndescription = \"d\"\n";
    // `elsewhere` is in no problems/ here: what a set names is the catalog's to resolve.
    let good = format!("{head}problems = [\"two-sum\", \"elsewhere\"]\n");
    fs::write(sets.join("good.toml"), good).unwrap();
    let twice = format!("{head}problems = [\"two-sum\", \"two-sum\"]\n");
    fs::write(sets.join("twice.toml"), twice).unwrap();
    let extra = format!("{head}problems = [\"two-sum\"]\ncolour = 1\n");
    fs::write(sets.join("extra.toml"), extra).unwrap();
    fs::write(sets.join(".hidden"), "not part of the pack").unwrap();

    let diagnostics = pack::validate(&dir);

    assert_eq!(
        reasons_for(&diagnostics, "sets/twice.toml"),
        ["lists `two-sum` twice"]
    );
    let [unknown] = reasons_for(&diagnostics, "sets/extra.toml")[..] else {
        panic!("{diagnostics:#?}");
    };
    assert!(unknown.contains("unknown field `colour`"), "{unknown}");
    assert_eq!(
        reasons_for(&diagnostics, "sets/nested.toml"),
        ["not a set file; sets/ holds files named <id>.toml"]
    );
    assert_eq!(diagnostics.len(), 3, "{diagnostics:#?}");

    let (pack, found) = pack::load_partial(&dir).unwrap();
    assert_eq!(found, diagnostics);
    let ids: Vec<&str> = pack.sets.iter().map(|set| set.id.as_str()).collect();
    assert_eq!(ids, ["good"]);
    // two-sum, min-stack and encode-and-decode-strings.
    assert_eq!(pack.problems.len(), 3);
}

#[test]
fn a_pack_may_teach_from_its_wiki_alone_but_not_from_nothing() {
    let tmp = TempDir::new().unwrap();
    let dir = tmp.path().join("lessons");
    fs::create_dir_all(dir.join("wiki")).unwrap();
    fs::write(
        dir.join("pack.toml"),
        "format = 1\nname = \"lessons\"\nversion = \"0.1.0\"\nlicence = \"MIT\"\n\
         subject = \"system-design\"\n",
    )
    .unwrap();
    fs::write(
        dir.join("wiki/caching.md"),
        "+++\ntitle = \"Caching\"\ntopics = [\"Caching\"]\n+++\n\nKeep a copy near.\n",
    )
    .unwrap();

    assert_eq!(pack::validate(&dir), []);
    let pack = pack::load(&dir).unwrap();
    assert_eq!(pack.manifest.subject, pack::Subject::SystemDesign);
    assert!(pack.problems.is_empty());
    assert_eq!(pack.wiki.len(), 1);

    // An empty `problems/` is no problem either, while there are pages.
    fs::create_dir(dir.join("problems")).unwrap();
    assert_eq!(pack::validate(&dir), []);

    fs::remove_file(dir.join("wiki/caching.md")).unwrap();
    assert_eq!(
        reasons_for(&pack::validate(&dir), "problems"),
        ["has no problems, and the pack has no wiki pages"]
    );
    fs::remove_dir(dir.join("problems")).unwrap();
    assert_eq!(
        reasons_for(&pack::validate(&dir), "problems"),
        ["has no problems, and the pack has no wiki pages"]
    );
}

#[test]
fn a_packs_quizzes_are_checked_and_the_valid_ones_loaded() {
    let (_tmp, dir) = copy_of_example();
    let quizzes = dir.join("quizzes");
    fs::create_dir_all(quizzes.join("nested.toml")).unwrap();
    let question = |choices: &str| {
        format!("[[questions]]\nquestion = \"Which?\"\nwhy = \"Because.\"\nchoices = [{choices}]\n")
    };
    let head = "title = \"Hashing\"\ntopic = \"Arrays & Hashing\"\n";
    // `Arrays & Hashing` and `elsewhere` need not be here: they are the catalog's to resolve.
    let good = format!(
        "{head}{}part = \"elsewhere#a-section\"\n",
        question("{ text = \"a\", right = true }, { text = \"b\" }")
    );
    fs::write(quizzes.join("good.toml"), good).unwrap();
    let none = format!("{head}{}", question("{ text = \"a\" }, { text = \"b\" }"));
    fs::write(quizzes.join("no-right.toml"), none).unwrap();
    let two = format!(
        "{head}{}{}",
        question("{ text = \"a\", right = true }, { text = \"b\" }"),
        question("{ text = \"a\", right = true }, { text = \"b\", right = true }")
    );
    fs::write(quizzes.join("two-right.toml"), two).unwrap();
    let extra = format!("{head}colour = 1\n");
    fs::write(quizzes.join("extra.toml"), extra).unwrap();
    fs::write(quizzes.join(".hidden"), "not part of the pack").unwrap();

    let diagnostics = pack::validate(&dir);

    assert_eq!(
        reasons_for(&diagnostics, "quizzes/no-right.toml"),
        ["question 1: has no right choice; mark the one right choice with `right = true`"]
    );
    assert_eq!(
        reasons_for(&diagnostics, "quizzes/two-right.toml"),
        ["question 2: has 2 right choices (1, 2); a question has exactly one"]
    );
    let [unknown] = reasons_for(&diagnostics, "quizzes/extra.toml")[..] else {
        panic!("{diagnostics:#?}");
    };
    assert!(unknown.contains("unknown field `colour`"), "{unknown}");
    assert_eq!(
        reasons_for(&diagnostics, "quizzes/nested.toml"),
        ["quizzes/ holds one file per quiz, `<slug>.toml`"]
    );
    assert_eq!(diagnostics.len(), 4, "{diagnostics:#?}");

    let (pack, found) = pack::load_partial(&dir).unwrap();
    assert_eq!(found, diagnostics);
    let [quiz] = &pack.quizzes[..] else {
        panic!("{:#?}", pack.quizzes);
    };
    assert_eq!(quiz.slug, "good");
    assert_eq!(quiz.quiz.topic, "Arrays & Hashing");
    assert_eq!(quiz.quiz.questions[0].answer(), Some(0));
    assert_eq!(quiz.quiz.questions[0].part_page(), Some("elsewhere"));
    // The problems are not held back by a bad quiz.
    assert_eq!(pack.problems.len(), 3);
}
