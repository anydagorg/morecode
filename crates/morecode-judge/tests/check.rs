//! The fixed checkers: what each accepts, and the reason it gives when it does not.

mod check_common;

use std::io;

use check_common::problem;
use morecode_judge::check::{
    CheckError, CheckJob, CheckRun, CheckRunner, Observed, Verdict, check,
};
use morecode_judge::pack::{Case, Problem};
use proptest::collection::vec;
use proptest::prelude::*;
use serde_json::{Value as Json, json};

/// Only the `custom` checker runs anything.
struct NoRunner;

impl CheckRunner for NoRunner {
    fn run(&self, _: &CheckJob) -> io::Result<CheckRun> {
        panic!("a fixed checker ran a script")
    }
}

fn judge(problem: &Problem, expected: &Json, output: &Json) -> Verdict {
    let case = Case {
        args: Vec::new(),
        expected: expected.clone(),
    };
    let observed = Observed { output, after: &[] };
    check(problem, &case, observed, &NoRunner).unwrap()
}

#[track_caller]
fn passes(problem: &Problem, expected: Json, output: Json) {
    assert_eq!(
        judge(problem, &expected, &output),
        Verdict::Pass,
        "{expected} / {output}"
    );
}

#[track_caller]
fn fails(problem: &Problem, expected: Json, output: Json, reason: &str) {
    assert_eq!(
        judge(problem, &expected, &output),
        Verdict::Fail(reason.to_owned()),
        "{expected} / {output}"
    );
}

fn returning(returns: &str, checker: &str) -> Problem {
    problem(&[("n", "int")], returns, checker)
}

fn exact() -> Problem {
    returning("list[int]", "kind = \"exact\"")
}

fn unordered() -> Problem {
    returning("list[int]", "kind = \"unordered\"")
}

fn nested() -> Problem {
    returning("list[list[int]]", "kind = \"unordered-nested\"")
}

fn float(tolerance: f64, relative: bool) -> Problem {
    returning(
        "list[list[float]]",
        &format!("kind = \"float\"\ntolerance = {tolerance:?}\nrelative = {relative}"),
    )
}

#[test]
fn exact_reasons() {
    let p = exact();
    passes(&p, json!([1, 2]), json!([1, 2]));
    passes(&p, json!("ab"), json!("ab"));
    fails(&p, json!(2), json!(3), "expected 2, got 3");
    fails(&p, json!(true), json!(1), "expected true, got 1");
    fails(
        &p,
        json!([1, 2]),
        json!([1, 3]),
        "at [1]: expected 2, got 3",
    );
    fails(
        &p,
        json!([1, 2]),
        json!([2, 1]),
        "at [0]: expected 1, got 2",
    );
    fails(&p, json!([1, 2]), json!(null), "expected [1,2], got null");
    fails(
        &p,
        json!([1, 2, 3]),
        json!([1, 2]),
        "expected 3 items, got 2",
    );
    fails(&p, json!([1]), json!([1, 2]), "expected 1 item, got 2");
    fails(
        &p,
        json!([1, 2, 3]),
        json!([4, 2]),
        "expected 3 items, got 2; first difference at [0]: expected 1, got 4",
    );
    fails(
        &p,
        json!([[0], [1, 2]]),
        json!([[0], [1]]),
        "at [1]: expected 2 items, got 1",
    );
}

#[test]
fn a_long_value_is_cut_short_in_a_reason() {
    let expected = Json::from("é".repeat(200));
    let Verdict::Fail(reason) = judge(&exact(), &expected, &json!(0)) else {
        panic!("passed");
    };
    assert_eq!(reason, format!("expected \"{}…, got 0", "é".repeat(58)));
}

#[test]
fn unordered_reasons() {
    let p = unordered();
    passes(&p, json!([1, 2, 2]), json!([2, 1, 2]));
    passes(&p, json!([]), json!([]));
    fails(
        &p,
        json!([1, 2, 3]),
        json!([3, 4, 1]),
        "missing 2; unexpected 4",
    );
    fails(
        &p,
        json!([1, 2, 3]),
        json!([2, 1]),
        "expected 3 items, got 2; missing 3",
    );
    fails(
        &p,
        json!([1]),
        json!([1, 1]),
        "expected 1 item, got 2; unexpected 1",
    );
    fails(
        &p,
        json!([1, 1, 2]),
        json!([1, 2, 2]),
        "missing 1; unexpected 2",
    );
    fails(&p, json!([1]), json!(null), "expected [1], got null");
}

#[test]
fn unordered_keeps_the_order_inside_an_item() {
    fails(
        &unordered(),
        json!([[1, 2], [3]]),
        json!([[3], [2, 1]]),
        "missing [1,2]; unexpected [2,1]",
    );
}

#[test]
fn unordered_nested_reasons() {
    let p = nested();
    passes(&p, json!([[1, 2], [3, 4], []]), json!([[], [4, 3], [2, 1]]));
    // Items are quoted as they were written, not as sorted for the comparison.
    fails(
        &p,
        json!([[1, 2], [4, 3]]),
        json!([[2, 1], [5, 3]]),
        "missing [4,3]; unexpected [5,3]",
    );
    fails(
        &p,
        json!([[1], [2]]),
        json!([[1]]),
        "expected 2 items, got 1; missing [2]",
    );
    fails(&p, json!([[1]]), json!([1]), "missing [1]; unexpected 1");
    fails(&p, json!([[1]]), json!(null), "expected [[1]], got null");
}

#[test]
fn float_reasons() {
    let p = float(1e-5, false);
    passes(&p, json!(2.5), json!(2.500001));
    passes(&p, json!(2.0), json!(2));
    passes(&p, json!([[1.0], [2.0]]), json!([[1.000001], [1.999999]]));
    fails(
        &p,
        json!(2.5),
        json!(2.6),
        "expected 2.5, got 2.6 (tolerance 1e-5)",
    );
    fails(
        &p,
        json!([[1.0], [2.0, 3.0]]),
        json!([[1.0], [2.0, 3.5]]),
        "at [1][1]: expected 3.0, got 3.5 (tolerance 1e-5)",
    );
    fails(
        &p,
        json!([1.0, 2.0]),
        json!([1.0]),
        "expected 2 items, got 1",
    );
    fails(&p, json!(2.0), json!("2.0"), "expected 2.0, got \"2.0\"");
    fails(&p, json!(2.0), json!(null), "expected 2.0, got null");
    fails(
        &float(0.01, true),
        json!(100.0),
        json!(102.0),
        "expected 100.0, got 102.0 (relative tolerance 0.01)",
    );
}

#[test]
fn float_compares_everything_else_exactly() {
    let p = float(0.5, false);
    // An expected value written as an integer, a string or a bool is not a float.
    fails(
        &p,
        json!([7, 1.0]),
        json!([7.2, 1.2]),
        "at [0]: expected 7, got 7.2",
    );
    fails(
        &p,
        json!(["a", 1.0]),
        json!(["b", 1.0]),
        "at [0]: expected \"a\", got \"b\"",
    );
    fails(&p, json!(true), json!(1), "expected true, got 1");
}

#[test]
fn a_relative_tolerance_of_zero_only_accepts_zero() {
    let p = float(0.5, true);
    passes(&p, json!(0.0), json!(0.0));
    passes(&p, json!(0.0), json!(-0.0));
    fails(
        &p,
        json!(0.0),
        json!(1e-12),
        "expected 0.0, got 1e-12 (relative tolerance 0.5)",
    );
}

/// JSON has no `NaN` or infinity: however the harness writes one, it is not close to any number,
/// and only equals the same JSON.
#[test]
fn a_non_finite_value_only_equals_the_same_one() {
    let p = float(1e9, false);
    for written in [
        json!("NaN"),
        json!("Infinity"),
        json!("-Infinity"),
        json!(null),
    ] {
        assert_ne!(judge(&p, &json!(1.0), &written), Verdict::Pass, "{written}");
        passes(&p, written.clone(), written);
    }
    assert_ne!(
        judge(&p, &json!("Infinity"), &json!("-Infinity")),
        Verdict::Pass
    );
}

#[test]
fn in_place_reads_the_named_argument_after_the_call() {
    let p = problem(
        &[("k", "int"), ("nums", "list[int]")],
        "None",
        "kind = \"in-place\"\narg = \"nums\"",
    );
    let case = Case {
        args: vec![json!(1), json!([2, 1])],
        expected: json!([1, 2]),
    };
    let judge = |after: &[Json]| {
        let observed = Observed {
            output: &Json::Null,
            after,
        };
        check(&p, &case, observed, &NoRunner)
    };
    assert_eq!(judge(&[json!(1), json!([1, 2])]).unwrap(), Verdict::Pass);
    assert_eq!(
        judge(&[json!(1), json!([1, 3])]).unwrap(),
        Verdict::Fail("`nums` after the call: at [1]: expected 2, got 3".to_owned())
    );
    assert_eq!(
        judge(&[json!(1), json!([])]).unwrap(),
        Verdict::Fail("`nums` after the call: expected 2 items, got 0".to_owned())
    );
    let error = judge(&[json!(1)]).unwrap_err();
    assert!(matches!(error, CheckError::Unjudgeable(_)), "{error}");
    assert_eq!(
        error.to_string(),
        "the case cannot be judged: `nums` after the call was not reported"
    );
}

#[test]
fn custom_without_a_script_cannot_be_judged() {
    let p = returning("int", "kind = \"custom\"");
    let case = Case {
        args: vec![json!(1)],
        expected: json!(1),
    };
    let observed = Observed {
        output: &json!(1),
        after: &case.args,
    };
    let error = check(&p, &case, observed, &NoRunner).unwrap_err();
    assert!(matches!(error, CheckError::Unjudgeable(_)), "{error}");
}

/// Every order of `items`.
fn permutations(items: &[Json]) -> Vec<Vec<Json>> {
    if items.is_empty() {
        return vec![Vec::new()];
    }
    let mut all = Vec::new();
    for first in 0..items.len() {
        let mut rest = items.to_vec();
        let head = rest.remove(first);
        for mut tail in permutations(&rest) {
            tail.insert(0, head.clone());
            all.push(tail);
        }
    }
    all
}

/// Items of the kinds a list return can hold, from small domains so that lists have duplicates.
fn item() -> impl Strategy<Value = Json> {
    prop_oneof![
        (-3i64..4).prop_map(Json::from),
        any::<i64>().prop_map(Json::from),
        (-3i32..4).prop_map(|n| Json::from(f64::from(n) / 2.0)),
        any::<bool>().prop_map(Json::from),
        "[ab]{0,2}".prop_map(Json::from),
        vec(-2i64..3, 0..3).prop_map(Json::from),
    ]
}

proptest! {
    #[test]
    fn unordered_accepts_every_permutation(expected in vec(item(), 0..6)) {
        let p = unordered();
        let wanted = Json::from(expected.clone());
        for order in permutations(&expected) {
            prop_assert_eq!(judge(&p, &wanted, &Json::from(order)), Verdict::Pass);
        }
    }

    #[test]
    fn unordered_accepts_a_long_shuffle(
        (expected, shuffled) in vec(item(), 0..40)
            .prop_flat_map(|list| (Just(list.clone()), Just(list).prop_shuffle())),
    ) {
        let verdict = judge(&unordered(), &Json::from(expected), &Json::from(shuffled));
        prop_assert_eq!(verdict, Verdict::Pass);
    }

    #[test]
    fn unordered_rejects_one_changed_item(
        (expected, shuffled, at) in vec(item(), 1..20).prop_flat_map(|list| {
            let len = list.len();
            (Just(list.clone()), Just(list).prop_shuffle(), 0..len)
        }),
        other in item(),
    ) {
        prop_assume!(other != shuffled[at]);
        let mut changed = shuffled;
        changed[at] = other;
        let verdict = judge(&unordered(), &Json::from(expected), &Json::from(changed));
        prop_assert!(matches!(verdict, Verdict::Fail(_)));
    }

    #[test]
    fn unordered_nested_accepts_shuffles_at_both_levels(
        (expected, shuffled) in vec(vec(-3i64..4, 0..5), 0..8).prop_flat_map(|list| {
            let inner: Vec<_> = list.iter().map(|l| Just(l.clone()).prop_shuffle()).collect();
            (Just(list), inner.prop_shuffle())
        }),
    ) {
        let verdict = judge(&nested(), &json!(expected), &json!(shuffled));
        prop_assert_eq!(verdict, Verdict::Pass);
    }

    #[test]
    fn unordered_nested_rejects_one_changed_item(
        (expected, outer, inner) in vec(vec(-3i64..4, 1..5), 1..8).prop_flat_map(|list| {
            let len = list.len();
            (Just(list), 0..len, any::<prop::sample::Index>())
        }),
        other in -3i64..5,
    ) {
        let mut changed = expected.clone();
        let inner = inner.index(changed[outer].len());
        prop_assume!(changed[outer][inner] != other);
        changed[outer][inner] = other;
        let verdict = judge(&nested(), &json!(expected), &json!(changed));
        prop_assert!(matches!(verdict, Verdict::Fail(_)));
    }
}

/// A tolerance, whether it is relative, and expected values each with a perturbation in units of
/// what is allowed for it.
#[allow(clippy::type_complexity)]
fn perturbed(
    factor: std::ops::Range<f64>,
) -> impl Strategy<Value = (f64, bool, Vec<Vec<(f64, f64, bool)>>)> {
    // Away from zero, where a relative tolerance allows nothing, and small enough that the
    // allowed difference is far above one rounding step.
    let expected = prop_oneof![1e-3..1e6f64, -1e6..-1e-3f64];
    let value = (expected, factor, any::<bool>());
    (1e-6..0.1f64, any::<bool>(), vec(vec(value, 1..5), 1..5))
}

fn apply(expected: f64, factor: f64, up: bool, tolerance: f64, relative: bool) -> f64 {
    let allowed = if relative {
        tolerance * expected.abs()
    } else {
        tolerance
    };
    let sign = if up { 1.0 } else { -1.0 };
    expected + sign * factor * allowed
}

fn column(values: &[Vec<(f64, f64, bool)>], pick: impl Fn(&(f64, f64, bool)) -> f64) -> Json {
    let rows: Vec<Vec<f64>> = values
        .iter()
        .map(|row| row.iter().map(&pick).collect())
        .collect();
    json!(rows)
}

proptest! {
    #[test]
    fn float_accepts_perturbations_below_the_tolerance(
        (tolerance, relative, values) in perturbed(0.0..0.99),
    ) {
        let expected = column(&values, |v| v.0);
        let output = column(&values, |v| apply(v.0, v.1, v.2, tolerance, relative));
        let verdict = judge(&float(tolerance, relative), &expected, &output);
        prop_assert_eq!(verdict, Verdict::Pass);
    }

    #[test]
    fn float_rejects_one_perturbation_above_the_tolerance(
        (tolerance, relative, values) in perturbed(1.01..100.0),
        row in any::<prop::sample::Index>(),
        place in any::<prop::sample::Index>(),
    ) {
        let row = row.index(values.len());
        let place = place.index(values[row].len());
        let expected = column(&values, |v| v.0);
        let mut output: Vec<Vec<f64>> = values
            .iter()
            .map(|r| r.iter().map(|v| v.0).collect())
            .collect();
        let (e, factor, up) = values[row][place];
        output[row][place] = apply(e, factor, up, tolerance, relative);
        let verdict = judge(&float(tolerance, relative), &expected, &json!(output));
        let Verdict::Fail(reason) = verdict else {
            return Err(TestCaseError::fail("passed"));
        };
        prop_assert!(reason.starts_with(&format!("at [{row}][{place}]: ")), "{}", reason);
    }
}
