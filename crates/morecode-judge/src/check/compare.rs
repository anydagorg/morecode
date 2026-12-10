//! The fixed comparisons. Each returns `None` for a match, or why the output does not match.

use std::borrow::Cow;
use std::cmp::Ordering;

use serde_json::{Number, Value as Json};

/// The longest value quoted in a reason, in characters.
const SHOWN: usize = 60;

/// Equal JSON.
pub(super) fn exact(expected: &Json, output: &Json) -> Option<String> {
    first_difference(expected, output, None, &mut Vec::new())
}

/// Equal JSON, except that a float may differ by the tolerance.
pub(super) fn float(
    expected: &Json,
    output: &Json,
    tolerance: f64,
    relative: bool,
) -> Option<String> {
    let tolerance = Tolerance {
        value: tolerance,
        relative,
    };
    first_difference(expected, output, Some(tolerance), &mut Vec::new())
}

/// The same multiset of top-level items.
pub(super) fn unordered(expected: &Json, output: &Json) -> Option<String> {
    match (expected, output) {
        (Json::Array(expected), Json::Array(output)) => multiset(expected, output, itself),
        _ => exact(expected, output),
    }
}

/// The same multiset of top-level items, where the order inside each inner list does not count.
pub(super) fn unordered_nested(expected: &Json, output: &Json) -> Option<String> {
    match (expected, output) {
        (Json::Array(expected), Json::Array(output)) => {
            multiset(expected, output, with_sorted_items)
        }
        _ => exact(expected, output),
    }
}

fn itself(item: &Json) -> Cow<'_, Json> {
    Cow::Borrowed(item)
}

/// A list with its items sorted; anything else as it is.
fn with_sorted_items(item: &Json) -> Cow<'_, Json> {
    match item {
        Json::Array(inner) => {
            let mut inner = inner.clone();
            inner.sort_by(order);
            Cow::Owned(Json::Array(inner))
        }
        other => Cow::Borrowed(other),
    }
}

#[derive(Clone, Copy)]
struct Tolerance {
    value: f64,
    relative: bool,
}

impl Tolerance {
    fn allows(self, expected: f64, output: f64) -> bool {
        let allowed = if self.relative {
            self.value * expected.abs()
        } else {
            self.value
        };
        (output - expected).abs() <= allowed
    }
}

/// The first place, in reading order, where `output` differs from `expected`. `path` holds the
/// indexes leading to the two values.
///
/// With a tolerance, a number the expected value writes as a float may differ by it; everything
/// else, integers included, must be equal. JSON has no `NaN` or infinity, so whatever the harness
/// writes for one is not a number here and only equals the same JSON.
fn first_difference(
    expected: &Json,
    output: &Json,
    tolerance: Option<Tolerance>,
    path: &mut Vec<usize>,
) -> Option<String> {
    if let (Json::Array(expected), Json::Array(output)) = (expected, output) {
        let lengths = (expected.len() != output.len()).then(|| {
            format!(
                "{}expected {}, got {}",
                at(path),
                items(expected.len()),
                output.len()
            )
        });
        let inside = expected
            .iter()
            .zip(output)
            .enumerate()
            .find_map(|(i, (e, o))| {
                path.push(i);
                let difference = first_difference(e, o, tolerance, path);
                path.pop();
                difference
            });
        return match (lengths, inside) {
            (Some(lengths), Some(inside)) => Some(format!("{lengths}; first difference {inside}")),
            (lengths, inside) => lengths.or(inside),
        };
    }
    if expected == output {
        return None;
    }
    let mut note = String::new();
    if let Some(tolerance) = tolerance
        && let Some(e) = expected.as_number().filter(|n| n.is_f64())
        && let Some(o) = output.as_number()
        && let (Some(e), Some(o)) = (e.as_f64(), o.as_f64())
    {
        if tolerance.allows(e, o) {
            return None;
        }
        let kind = if tolerance.relative {
            "relative tolerance"
        } else {
            "tolerance"
        };
        note = format!(" ({kind} {:?})", tolerance.value);
    }
    Some(format!(
        "{}expected {}, got {}{note}",
        at(path),
        show(expected),
        show(output)
    ))
}

/// Compares two lists as multisets, two items being the same when their `key`s are equal.
fn multiset(expected: &[Json], output: &[Json], key: fn(&Json) -> Cow<'_, Json>) -> Option<String> {
    let sorted = |list| sorted_by_key(list, key);
    let (wanted, got) = (sorted(expected), sorted(output));

    // One walk over both sorted lists finds an item on one side only.
    let (mut i, mut j) = (0, 0);
    let (mut missing, mut unexpected) = (None, None);
    while i < wanted.len() || j < got.len() {
        let side = match (wanted.get(i), got.get(j)) {
            (Some(w), Some(g)) => order(&w.0, &g.0),
            (Some(_), None) => Ordering::Less,
            _ => Ordering::Greater,
        };
        match side {
            Ordering::Less => {
                missing.get_or_insert(wanted[i].1);
                i += 1;
            }
            Ordering::Greater => {
                unexpected.get_or_insert(got[j].1);
                j += 1;
            }
            Ordering::Equal => {
                i += 1;
                j += 1;
            }
        }
    }
    if missing.is_none() && unexpected.is_none() {
        return None;
    }
    let mut parts = Vec::new();
    if expected.len() != output.len() {
        parts.push(format!(
            "expected {}, got {}",
            items(expected.len()),
            output.len()
        ));
    }
    parts.extend(missing.map(|item| format!("missing {}", show(item))));
    parts.extend(unexpected.map(|item| format!("unexpected {}", show(item))));
    Some(parts.join("; "))
}

/// The items of `list` with their keys, in the order of the keys.
fn sorted_by_key(list: &[Json], key: fn(&Json) -> Cow<'_, Json>) -> Vec<(Cow<'_, Json>, &Json)> {
    let mut keyed: Vec<_> = list.iter().map(|item| (key(item), item)).collect();
    keyed.sort_by(|a, b| order(&a.0, &b.0));
    keyed
}

/// A total order on JSON in which two values are equal exactly when `==` says so.
fn order(a: &Json, b: &Json) -> Ordering {
    fn rank(json: &Json) -> u8 {
        match json {
            Json::Null => 0,
            Json::Bool(_) => 1,
            Json::Number(n) if !n.is_f64() => 2,
            Json::Number(_) => 3,
            Json::String(_) => 4,
            Json::Array(_) => 5,
            Json::Object(_) => 6,
        }
    }
    fn integer(n: &Number) -> Option<i128> {
        n.as_i64()
            .map(i128::from)
            .or_else(|| n.as_u64().map(i128::from))
    }
    match (a, b) {
        (Json::Bool(a), Json::Bool(b)) => a.cmp(b),
        (Json::Number(a), Json::Number(b)) if a.is_f64() && b.is_f64() => {
            // JSON numbers are finite, so two floats always compare, and `-0.0` equals `0.0`.
            a.as_f64()
                .partial_cmp(&b.as_f64())
                .unwrap_or(Ordering::Equal)
        }
        (Json::Number(a), Json::Number(b)) if !a.is_f64() && !b.is_f64() => {
            integer(a).cmp(&integer(b))
        }
        (Json::String(a), Json::String(b)) => a.cmp(b),
        (Json::Array(a), Json::Array(b)) => a
            .iter()
            .zip(b)
            .map(|(a, b)| order(a, b))
            .find(|o| o.is_ne())
            .unwrap_or_else(|| a.len().cmp(&b.len())),
        (Json::Object(a), Json::Object(b)) => {
            let sorted = |map: &'_ serde_json::Map<String, Json>| {
                let mut entries: Vec<_> = map.clone().into_iter().collect();
                entries.sort_by(|a, b| a.0.cmp(&b.0));
                entries
            };
            let (a, b) = (sorted(a), sorted(b));
            a.iter()
                .zip(&b)
                .map(|(a, b)| a.0.cmp(&b.0).then_with(|| order(&a.1, &b.1)))
                .find(|o| o.is_ne())
                .unwrap_or_else(|| a.len().cmp(&b.len()))
        }
        _ => rank(a).cmp(&rank(b)),
    }
}

/// `at [1][0]: `, or nothing for the value itself.
fn at(path: &[usize]) -> String {
    if path.is_empty() {
        return String::new();
    }
    let indexes: String = path.iter().map(|i| format!("[{i}]")).collect();
    format!("at {indexes}: ")
}

fn items(n: usize) -> String {
    format!("{n} item{}", if n == 1 { "" } else { "s" })
}

/// A value as JSON, cut short when long.
fn show(json: &Json) -> String {
    super::shorten(&json.to_string(), SHOWN)
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;
    use serde_json::json;

    /// Small JSON values, so that two of them are often equal.
    fn small_json() -> impl Strategy<Value = Json> {
        prop_oneof![
            Just(Json::Null),
            any::<bool>().prop_map(Json::from),
            (-2i64..3).prop_map(Json::from),
            prop_oneof![Just(-0.0f64), Just(0.0), Just(1.0), Just(0.5)].prop_map(Json::from),
            "[ab]{0,2}".prop_map(Json::from),
        ]
        .prop_recursive(3, 12, 3, |inner| {
            prop_oneof![
                proptest::collection::vec(inner.clone(), 0..3).prop_map(Json::from),
                proptest::collection::btree_map("[ab]", inner, 0..3)
                    .prop_map(|map| Json::Object(map.into_iter().collect())),
            ]
        })
    }

    proptest! {
        #[test]
        fn the_order_agrees_with_equality(a in small_json(), b in small_json()) {
            prop_assert_eq!(order(&a, &b).is_eq(), a == b);
            prop_assert_eq!(order(&a, &b), order(&b, &a).reverse());
        }
    }

    #[test]
    fn integers_and_floats_are_different_values() {
        assert_ne!(order(&json!(1), &json!(1.0)), Ordering::Equal);
        assert!(exact(&json!(1), &json!(1.0)).is_some());
        assert!(exact(&json!(1), &json!(true)).is_some());
        assert_eq!(exact(&json!(0.0), &json!(-0.0)), None);
    }
}
