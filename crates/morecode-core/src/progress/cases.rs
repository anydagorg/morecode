//! The user's own test cases, and the cases a Run uses.
//!
//! A custom case is checked against the problem's signature before it is stored, and stored in
//! canonical form: `input` is the JSON array of arguments, `expected` one JSON value.

use morecode_judge::pack::{Problem, Value};
use serde_json::Value as Json;

use super::ACCEPTED;
use crate::store::{CaseOrigin, CustomCase, NewCustomCase, Store, StoreError};

/// Why a test case could not be added or kept.
#[derive(Debug, thiserror::Error)]
pub enum CaseError {
    #[error(transparent)]
    Store(#[from] StoreError),

    /// The values do not fit the problem; every reason.
    #[error("invalid test case: {}", .0.join("; "))]
    Invalid(Vec<String>),

    /// No submission of this problem has that id.
    #[error("no submission {submission} of `{slug}`")]
    NoSubmission { slug: String, submission: i64 },

    /// The submission has no case at that position.
    #[error("submission {submission} has no case {index}")]
    NoCase { submission: i64, index: usize },

    /// Only a failing case is kept.
    #[error("case {index} of submission {submission} passed")]
    Passed { submission: i64, index: usize },

    /// The case was recorded without its input.
    #[error("case {index} of submission {submission} was recorded without its input")]
    NoInput { submission: i64, index: usize },
}

/// Where a case of a run comes from.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum CaseSource {
    /// The pack's case of this number (`tests/NNN.json`, from 1).
    Pack(u32),
    /// The user's custom case of this id.
    Custom(i64),
}

impl CaseSource {
    /// The name a result of this case is recorded under: `pack:3`, `custom:7`.
    pub fn name(self) -> String {
        match self {
            Self::Pack(number) => format!("pack:{number}"),
            Self::Custom(id) => format!("custom:{id}"),
        }
    }
}

/// One case to run, in canonical form.
#[derive(Debug, Clone, PartialEq)]
pub struct RunCase {
    pub source: CaseSource,
    /// One JSON value per parameter.
    pub args: Vec<Json>,
    /// `None`: the user gave no expected value.
    pub expected: Option<Json>,
}

/// A custom case left out of a run because it no longer fits the problem, which changed after the
/// case was added.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SkippedCase {
    pub id: i64,
    pub reason: String,
}

/// What a Run of a problem runs.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct RunCases {
    /// The examples in the order the problem names them, then the custom cases, oldest first.
    pub cases: Vec<RunCase>,
    pub skipped: Vec<SkippedCase>,
}

/// Arguments and expected value in canonical form, or every reason they do not fit `problem`.
/// Under the `custom` checker, `expected` is any JSON and stays as given; it may be left out only
/// when the problem's `check.py` can derive it ([`Problem::derives_expected`]).
fn canonical(
    problem: &Problem,
    args: &[Json],
    expected: Option<&Json>,
) -> Result<(Vec<Json>, Option<Json>), Vec<String>> {
    let meta = &problem.meta;
    let (values, mut errors) = match meta.signature.decode_args(args) {
        Ok(values) => (values, Vec::new()),
        Err(errors) => (Vec::new(), errors),
    };
    let args = values.iter().map(Value::encode).collect();
    let expected = match (expected, meta.expected_type()) {
        (None, _) => {
            if !problem.derives_expected() {
                errors.push(format!(
                    "expected: the custom checker of `{}` needs one, as its check.py has no \
                     `expected` to derive it",
                    problem.slug
                ));
            }
            None
        }
        (Some(json), None) => Some(json.clone()),
        (Some(json), Some(ty)) => match Value::decode(ty, json) {
            Ok(value) => {
                // A `TreeNode in <param>` must name exactly one node of that argument's tree.
                if errors.is_empty()
                    && let Err(error) = meta.signature.node_in_args(ty, &value, &values)
                {
                    errors.push(format!("expected ({ty}): {error}"));
                }
                Some(value.encode())
            }
            Err(error) => {
                errors.push(format!("expected ({ty}): {error}"));
                None
            }
        },
    };
    if errors.is_empty() {
        Ok((args, expected))
    } else {
        Err(errors)
    }
}

fn store_case(
    store: &Store,
    problem: &Problem,
    args: &[Json],
    expected: Option<&Json>,
    kept_from: Option<i64>,
) -> Result<i64, CaseError> {
    let (args, expected) = canonical(problem, args, expected).map_err(CaseError::Invalid)?;
    let origin = match kept_from {
        Some(_) => CaseOrigin::Kept,
        None => CaseOrigin::Typed,
    };
    Ok(store.add_custom_case(&NewCustomCase {
        slug: problem.slug.clone(),
        input: Json::Array(args).to_string(),
        expected: expected.map(|json| json.to_string()),
        origin,
        source_submission: kept_from,
    })?)
}

/// Add a case the user typed; returns its id. Refused, storing nothing, when the values do not
/// fit the problem's signature, or when `expected` is left out and the problem's custom checker
/// cannot derive it.
pub fn add_case(
    store: &Store,
    problem: &Problem,
    args: &[Json],
    expected: Option<&Json>,
) -> Result<i64, CaseError> {
    store_case(store, problem, args, expected, None)
}

fn not_json(what: &str, error: serde_json::Error) -> CaseError {
    CaseError::Invalid(vec![format!("{what} is not valid JSON: {error}")])
}

/// Keep the failing case at `index` (run order, from 0) of a recorded submission of `problem` as
/// a custom case, with the expected value the run recorded, if any; returns its id.
pub fn keep_case(
    store: &Store,
    problem: &Problem,
    submission: i64,
    index: usize,
) -> Result<i64, CaseError> {
    if store
        .submission(submission)?
        .is_none_or(|found| found.slug != problem.slug)
    {
        return Err(CaseError::NoSubmission {
            slug: problem.slug.clone(),
            submission,
        });
    }
    let Some(case) = store.submission_cases(submission)?.into_iter().nth(index) else {
        return Err(CaseError::NoCase { submission, index });
    };
    if case.verdict == ACCEPTED {
        return Err(CaseError::Passed { submission, index });
    }
    let Some(input) = case.input else {
        return Err(CaseError::NoInput { submission, index });
    };
    let args: Vec<Json> = serde_json::from_str(&input).map_err(|error| not_json("input", error))?;
    let expected: Option<Json> = case
        .expected
        .map(|text| serde_json::from_str(&text))
        .transpose()
        .map_err(|error| not_json("expected", error))?;
    store_case(store, problem, &args, expected.as_ref(), Some(submission))
}

/// The custom cases of `slug`, oldest first.
pub fn custom_cases(store: &Store, slug: &str) -> Result<Vec<CustomCase>, StoreError> {
    store.custom_cases(slug)
}

/// Delete the custom case `id` of `slug`; returns whether that problem had it.
pub fn delete_case(store: &Store, slug: &str, id: i64) -> Result<bool, StoreError> {
    store.delete_custom_case(slug, id)
}

fn read_custom(problem: &Problem, case: &CustomCase) -> Result<RunCase, String> {
    let args: Vec<Json> =
        serde_json::from_str(&case.input).map_err(|e| format!("input is not valid JSON: {e}"))?;
    let expected: Option<Json> = case
        .expected
        .as_deref()
        .map(serde_json::from_str)
        .transpose()
        .map_err(|e| format!("expected is not valid JSON: {e}"))?;
    let (args, expected) =
        canonical(problem, &args, expected.as_ref()).map_err(|errors| errors.join("; "))?;
    Ok(RunCase {
        source: CaseSource::Custom(case.id),
        args,
        expected,
    })
}

/// The cases a Run of `problem` uses: its examples, then every custom case of the user's.
pub fn run_cases(store: &Store, problem: &Problem) -> Result<RunCases, StoreError> {
    let mut run = RunCases::default();
    for number in problem.example_numbers() {
        // The loader checked that every number names a case.
        let case = &problem.cases[number as usize - 1];
        run.cases.push(RunCase {
            source: CaseSource::Pack(number),
            args: case.args.clone(),
            expected: Some(case.expected.clone()),
        });
    }
    for custom in store.custom_cases(&problem.slug)? {
        match read_custom(problem, &custom) {
            Ok(case) => run.cases.push(case),
            Err(reason) => run.skipped.push(SkippedCase {
                id: custom.id,
                reason,
            }),
        }
    }
    Ok(run)
}
