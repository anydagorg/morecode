//! Design problems and round trips: the comparisons of [`super::check`] for a class driven by
//! more than one method.

use serde_json::Value as Json;

use crate::pack::{CALLS, Checker, Meta, describe_call};

use super::compare;

/// One call's result against what was expected: `exact`, or `float` within its tolerance.
fn compare(checker: &Checker, expected: &Json, output: &Json) -> Option<String> {
    match checker {
        Checker::Float {
            tolerance,
            relative,
        } => compare::float(expected, output, *tolerance, *relative),
        _ => compare::exact(expected, output),
    }
}

/// A design case: `output` is the list of the calls' results, compared one by one with
/// `expected`. The reason names the first call whose result is wrong:
/// `call 4, getMin(): expected -3, got 0`.
pub(super) fn calls(meta: &Meta, args: &[Json], expected: &Json, output: &Json) -> Option<String> {
    let calls = args.last().and_then(Json::as_array);
    let (Some(expected), Some(results)) = (expected.as_array(), output.as_array()) else {
        return compare::exact(expected, output)
            .map(|why| format!("the results are not one list, one per call: {why}"));
    };
    let wrong = expected
        .iter()
        .zip(results)
        .enumerate()
        .find_map(|(i, (e, o))| compare(&meta.checker, e, o).map(|why| (i, why)));
    if let Some((i, why)) = wrong {
        let call = calls
            .and_then(|calls| calls.get(i))
            .map_or_else(String::new, |call| format!(", {}", describe_call(call)));
        return Some(format!("call {}{call}: {why}", i + 1));
    }
    (expected.len() != results.len()).then(|| {
        format!(
            "{} results for {} calls in `{CALLS}`",
            results.len(),
            expected.len()
        )
    })
}

/// A round trip: `output` is what decoding the encoded argument gave back, compared with the
/// argument (`expected` equals it) by the problem's checker.
pub(super) fn round_trip(meta: &Meta, why: Option<String>) -> Option<String> {
    let decode = meta
        .round_trip
        .as_ref()
        .map_or("decode", |r| r.decode.as_str());
    let encode = &meta.signature.method;
    let name = meta
        .signature
        .params
        .first()
        .map_or("x", |p| p.name.as_str());
    why.map(|why| format!("{decode}({encode}({name})) is not {name}: {why}"))
}
