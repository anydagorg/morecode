//! Checkers: whether what a method did on one case is a right answer.
//!
//! [`check`] takes a problem, one of its cases and what the harness [`Observed`], and applies the
//! problem's [`Checker`]. A wrong answer is a [`Verdict::Fail`] with a short reason for the user; a
//! [`CheckError`] means the case could not be judged, which says nothing about the answer.
//!
//! Values are compared as canonical JSON (see [`Value::encode`](crate::pack::Value::encode)): the
//! case must be in canonical form, as [`pack::load`](crate::pack::load) stores it, and so must the
//! output. A design problem's results are compared call by call, and the reason names the call
//! that went wrong; a round trip's decoded value is compared with its argument. The `custom`
//! checker runs the problem's `check.py` through a [`CheckRunner`], which
//! decides how the process is isolated; nothing here runs user code. The rules are in
//! `docs/architecture/judge.md`.

mod compare;
mod custom;
mod design;

use std::fmt;
use std::io;

use serde_json::Value as Json;

use crate::pack::{Case, Checker, Problem};

pub use custom::{CheckJob, CheckRun, CheckRunner};

/// What the harness saw when it ran the method on one case.
#[derive(Debug, Clone, Copy)]
pub struct Observed<'a> {
    /// The return value; `null` when the method returned nothing.
    pub output: &'a Json,
    /// The arguments after the call, one per parameter, so in-place changes show.
    pub after: &'a [Json],
}

/// Whether an answer is right.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Verdict {
    /// The answer is right.
    Pass,
    /// The answer is wrong, with why in one line.
    Fail(String),
}

/// A case that could not be judged. The fault is the pack's, the harness's or the machine's.
#[derive(Debug)]
pub enum CheckError {
    /// The problem or the report does not fit the checker, such as an `in-place` argument the
    /// harness did not report.
    Unjudgeable(String),
    /// `check.py` raised, returned something its function may not, or did not finish.
    Script(String),
    /// The runner could not run `check.py`.
    Runner(io::Error),
}

impl fmt::Display for CheckError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            CheckError::Unjudgeable(why) => write!(f, "the case cannot be judged: {why}"),
            CheckError::Script(why) => write!(f, "check.py failed: {why}"),
            CheckError::Runner(error) => write!(f, "check.py could not be run: {error}"),
        }
    }
}

impl std::error::Error for CheckError {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            CheckError::Runner(error) => Some(error),
            CheckError::Unjudgeable(_) | CheckError::Script(_) => None,
        }
    }
}

/// `text` cut to at most `max` characters, marking the cut.
fn shorten(text: &str, max: usize) -> String {
    match text.char_indices().nth(max) {
        None => text.to_owned(),
        Some(_) => text.chars().take(max - 1).chain(['…']).collect(),
    }
}

/// Judges what was `observed` on `case` with the problem's checker.
///
/// `runner` is only used by the `custom` checker.
pub fn check(
    problem: &Problem,
    case: &Case,
    observed: Observed<'_>,
    runner: &dyn CheckRunner,
) -> Result<Verdict, CheckError> {
    let expected = &case.expected;
    let output = observed.output;
    if problem.meta.design.is_some() {
        let reason = design::calls(&problem.meta, &case.args, expected, output);
        return Ok(reason.map_or(Verdict::Pass, Verdict::Fail));
    }
    let reason = match &problem.meta.checker {
        Checker::Exact => compare::exact(expected, output),
        Checker::Unordered => compare::unordered(expected, output),
        Checker::UnorderedNested => compare::unordered_nested(expected, output),
        Checker::Float {
            tolerance,
            relative,
        } => compare::float(expected, output, *tolerance, *relative),
        Checker::InPlace { arg } => {
            let params = &problem.meta.signature.params;
            let index = params.iter().position(|p| p.name == *arg).ok_or_else(|| {
                CheckError::Unjudgeable(format!("`{arg}` is not a parameter of the method"))
            })?;
            let after = observed.after.get(index).ok_or_else(|| {
                CheckError::Unjudgeable(format!("`{arg}` after the call was not reported"))
            })?;
            compare::exact(expected, after).map(|why| format!("`{arg}` after the call: {why}"))
        }
        Checker::Custom => {
            let script = problem
                .check
                .as_deref()
                .ok_or_else(|| CheckError::Unjudgeable("the problem has no check.py".to_owned()))?;
            return custom::run(script, case, observed, runner);
        }
    };
    let reason = match problem.meta.round_trip {
        Some(_) => design::round_trip(&problem.meta, reason),
        None => reason,
    };
    Ok(reason.map_or(Verdict::Pass, Verdict::Fail))
}

/// The expected value a `custom` problem's `check.py` derives, with its `expected` function, from
/// a call of the reference solution: `args` before the call, `observed` what the call did.
///
/// [`Problem::derives_expected`] says whether the problem has one; the other checkers compare with
/// the reference's answer itself and need none, so this is [`CheckError::Unjudgeable`] for them.
pub fn derive_expected(
    problem: &Problem,
    args: &[Json],
    observed: Observed<'_>,
    runner: &dyn CheckRunner,
) -> Result<Json, CheckError> {
    match (&problem.meta.checker, problem.check.as_deref()) {
        (Checker::Custom, Some(script)) => custom::derive(script, args, observed, runner),
        _ => Err(CheckError::Unjudgeable(
            "the problem has no check.py to derive it".to_owned(),
        )),
    }
}
