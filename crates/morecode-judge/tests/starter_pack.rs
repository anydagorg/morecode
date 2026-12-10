//! The starter pack (`packs/starter/`) is valid and covers what it is meant to (D9). That its
//! reference solutions pass their cases is `scripts/check-starter.py`, until the judge runs them.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use morecode_judge::pack::{self, Pack};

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
