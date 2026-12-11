//! The starter pack (`packs/starter/`) is valid, covers what it is meant to (D9), and every
//! reference solution is Accepted when submitted through the judge, in this machine's sandbox.

mod pipeline_common;

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::time::Duration;

use morecode_judge::pack::{self, Pack};
use morecode_judge::pipeline::{Control, Limits, Mode, TestCase, Verdict};
use pipeline_common::{cases_of, judge, run_with};

fn starter() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packs/starter")
}

fn load() -> Pack {
    pack::load(&starter()).unwrap_or_else(|diagnostics| panic!("{diagnostics:#?}"))
}

#[test]
fn the_starter_pack_is_valid() {
    let diagnostics = pack::validate(&starter());
    assert!(diagnostics.is_empty(), "{diagnostics:#?}");
}

#[test]
fn it_has_18_problems_all_in_its_listed_order() {
    let pack = load();
    assert_eq!(pack.problems.len(), 18);
    let slugs: Vec<&str> = pack.problems.iter().map(|p| p.slug.as_str()).collect();
    assert_eq!(slugs, pack.manifest.problems);
}

#[test]
fn it_exercises_every_checker_and_case_format() {
    let pack = load();
    let checkers: BTreeSet<&str> = pack
        .problems
        .iter()
        .map(|p| p.meta.checker.kind())
        .collect();
    assert_eq!(
        checkers,
        BTreeSet::from([
            "custom",
            "exact",
            "float",
            "in-place",
            "unordered",
            "unordered-nested",
        ])
    );
    let types: BTreeSet<String> = pack
        .problems
        .iter()
        .flat_map(|p| &p.meta.signature.params)
        .map(|param| param.ty.to_string())
        .collect();
    for ty in [
        "int",
        "str",
        "list[int]",
        "list[str]",
        "list[list[int]]",
        "ListNode",
        "TreeNode",
    ] {
        assert!(types.contains(ty), "no parameter of type {ty}: {types:?}");
    }
}

#[test]
fn every_reference_solution_is_accepted_on_submit() {
    let Some(judge) = judge("every_reference_solution_is_accepted_on_submit") else {
        return;
    };
    let pack = load();
    let mut failures = Vec::new();
    for problem in &pack.problems {
        let cases = TestCase::all_of(problem);
        // Roomy: this checks the answers, not the speed.
        let limits = Limits::new(Duration::from_secs(10), problem.meta.limits.memory_mb);
        let (events, summary) = run_with(
            judge,
            problem,
            &problem.reference,
            Mode::Submit,
            &cases,
            limits,
            &Control::default(),
        );
        if summary.verdict != Verdict::Accepted || summary.passed as usize != cases.len() {
            let failed = cases_of(&events)
                .into_iter()
                .find(|c| c.verdict != Verdict::Accepted);
            failures.push(format!("{}: {summary:?}\n  {failed:?}", problem.slug));
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}

/// A custom case on a `custom` problem needs no expected value: every such problem has an
/// `expected`, and what it derives from the reference's call on each case passes `check` against
/// that call and is the case's own.
#[test]
fn every_custom_checker_derives_its_expected_values() {
    let pack = load();
    let custom: Vec<_> = pack
        .problems
        .iter()
        .filter(|p| p.meta.checker.kind() == "custom")
        .collect();
    assert!(!custom.is_empty());
    for problem in &custom {
        assert!(
            problem.derives_expected(),
            "{}: check.py has no `def expected(`",
            problem.slug
        );
    }
    let Some(judge) = judge("every_custom_checker_derives_its_expected_values") else {
        return;
    };
    for problem in custom {
        let without: Vec<TestCase> = TestCase::all_of(problem)
            .into_iter()
            .map(|case| TestCase {
                expected: None,
                ..case
            })
            .collect();
        let limits = Limits::new(Duration::from_secs(10), problem.meta.limits.memory_mb);
        let (events, summary) = run_with(
            judge,
            problem,
            &problem.reference,
            Mode::Submit,
            &without,
            limits,
            &Control::default(),
        );
        assert_eq!(summary.verdict, Verdict::Accepted, "{events:#?}");
        // Equal here, which is stricter than passing under `check`; a future problem whose
        // checker accepts several values may need to compare them through it instead.
        let derived: Vec<_> = cases_of(&events)
            .iter()
            .map(|c| c.expected.clone())
            .collect();
        let stored: Vec<_> = problem
            .cases
            .iter()
            .map(|c| Some(c.expected.clone()))
            .collect();
        assert_eq!(derived, stored, "{}", problem.slug);
    }
}

#[test]
fn wrong_solutions_are_not_accepted() {
    let Some(judge) = judge("wrong_solutions_are_not_accepted") else {
        return;
    };
    let pack = load();
    // One per checker and case format that a wrong answer could slip through.
    let wrong = [
        ("two-sum", "def twoSum(self, nums, target): return [0, 0]"),
        ("sort-colors", "def sortColors(self, nums): pass"),
        (
            "remove-duplicates-from-sorted-array",
            "def removeDuplicates(self, nums): return 1",
        ),
        (
            "remove-duplicates-from-sorted-array",
            "def removeDuplicates(self, nums): return len(set(nums))",
        ),
        (
            "merge-two-sorted-lists",
            "def mergeTwoLists(self, list1, list2): return list1",
        ),
        (
            "median-of-two-sorted-arrays",
            "def findMedianSortedArrays(self, nums1, nums2): return 0.0",
        ),
        (
            "group-anagrams",
            "def groupAnagrams(self, strs): return [[s] for s in strs]",
        ),
    ];
    for (slug, method) in wrong {
        let problem = pack.problems.iter().find(|p| p.slug == slug).unwrap();
        let code = format!("class Solution:\n    {method}\n");
        let cases = TestCase::all_of(problem);
        let limits = Limits::new(Duration::from_secs(10), problem.meta.limits.memory_mb);
        let (events, summary) = run_with(
            judge,
            problem,
            &code,
            Mode::Submit,
            &cases,
            limits,
            &Control::default(),
        );
        assert_eq!(summary.verdict, Verdict::WrongAnswer, "{slug}: {events:#?}");
        let failed = cases_of(&events).pop().unwrap();
        assert!(failed.message.is_some(), "{slug}: {failed:?}");
    }
}
