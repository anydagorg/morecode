//! The `custom` checker: one run of Python that calls the problem's `check.py` on one case,
//! either `check` to judge it or `expected` to derive its expected value.
//!
//! The run is described by a [`CheckJob`] and carried out by a [`CheckRunner`], so that whoever
//! judges decides how the process is isolated. The answer is one JSON line on file descriptor 3,
//! so nothing `check.py` prints can be read as one.

use std::io;

use serde::{Deserialize, Serialize};
use serde_json::Value as Json;

use super::{CheckError, Observed, Verdict, shorten};
use crate::pack::{CHECK_FILE, Case};

/// The script that imports `check.py`, calls it and writes the answer.
const DRIVER: &str = include_str!("driver.py");
const DRIVER_FILE: &str = "check_driver.py";
/// The driver's argument that makes it call `expected` instead of `check`.
const EXPECTED_MODE: &str = "expected";

/// The longest reason or error message kept from `check.py`, in characters.
const KEPT: usize = 500;

/// One run of the bundled Python that calls `check.py` on one case.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CheckJob {
    /// The files to put in the working directory, as `(name, contents)`; each name is plain.
    pub files: Vec<(&'static str, Vec<u8>)>,
    /// The interpreter's arguments, relative to the working directory.
    pub args: Vec<&'static str>,
    /// What to write on standard input: the request, as JSON.
    pub stdin: Vec<u8>,
}

/// How a [`CheckJob`]'s process ended and what it wrote.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CheckRun {
    /// Everything written on file descriptor 3.
    pub results: Vec<u8>,
    /// `Ok` when the process exited with code 0; otherwise how it ended, such as `exit code 1` or
    /// `time limit`.
    pub exit: Result<(), String>,
}

/// Runs [`CheckJob`]s.
///
/// An implementation writes the files into a directory of their own, runs the bundled Python
/// (never the host's) there with the arguments and the standard input, and returns what it wrote on
/// file descriptor 3. It owns the isolation and the limits.
pub trait CheckRunner {
    /// Runs `job` to its end. An error means it could not be run at all.
    fn run(&self, job: &CheckJob) -> io::Result<CheckRun>;
}

/// What `check` is given, as the driver reads it.
#[derive(Serialize)]
struct Request<'a> {
    args: &'a [Json],
    after: &'a [Json],
    returned: &'a Json,
    expected: &'a Json,
}

/// What `expected` is given, as the driver reads it.
#[derive(Serialize)]
struct Derive<'a> {
    args: &'a [Json],
    after: &'a [Json],
    returned: &'a Json,
}

/// The driver's line on file descriptor 3.
#[derive(Deserialize)]
#[serde(tag = "verdict", rename_all = "lowercase")]
enum Report {
    Pass,
    Fail {
        reason: String,
    },
    Expected {
        // Not an `Option`: `null` is a value, a line with no `value` is unreadable.
        #[serde(deserialize_with = "Json::deserialize")]
        value: Json,
    },
    Error {
        message: String,
    },
}

/// One run of the driver on `request`, in `mode` (none: judging), and the one line it wrote.
fn call(
    script: &str,
    mode: Option<&'static str>,
    request: &impl Serialize,
    runner: &dyn CheckRunner,
) -> Result<Report, CheckError> {
    // Isolated mode, and no `__pycache__` in the working directory.
    let mut args = vec!["-I", "-B", DRIVER_FILE];
    args.extend(mode);
    let job = CheckJob {
        files: vec![
            (DRIVER_FILE, DRIVER.as_bytes().to_vec()),
            (CHECK_FILE, script.as_bytes().to_vec()),
        ],
        args,
        stdin: serde_json::to_vec(request).expect("JSON values always serialise"),
    };
    let done = runner.run(&job).map_err(CheckError::Runner)?;
    if let Err(how) = done.exit {
        return Err(CheckError::Script(format!("it did not finish: {how}")));
    }
    report(&done.results)
}

pub(super) fn run(
    script: &str,
    case: &Case,
    observed: Observed<'_>,
    runner: &dyn CheckRunner,
) -> Result<Verdict, CheckError> {
    let request = Request {
        args: &case.args,
        after: observed.after,
        returned: observed.output,
        expected: &case.expected,
    };
    verdict(call(script, None, &request, runner)?)
}

pub(super) fn derive(
    script: &str,
    args: &[Json],
    observed: Observed<'_>,
    runner: &dyn CheckRunner,
) -> Result<Json, CheckError> {
    let request = Derive {
        args,
        after: observed.after,
        returned: observed.output,
    };
    match call(script, Some(EXPECTED_MODE), &request, runner)? {
        Report::Expected { value } => Ok(value),
        Report::Error { message } => Err(CheckError::Script(shorten(&message, KEPT))),
        Report::Pass | Report::Fail { .. } => Err(unreadable()),
    }
}

fn unreadable() -> CheckError {
    CheckError::Script("its verdict is unreadable".to_owned())
}

/// Reads the one line the driver writes. Anything else, such as a second line `check.py` wrote on
/// file descriptor 3 itself, is an error rather than an answer.
fn report(results: &[u8]) -> Result<Report, CheckError> {
    let mut lines = results
        .split(|&byte| byte == b'\n')
        .filter(|line| !line.is_empty());
    let (Some(line), None) = (lines.next(), lines.next()) else {
        return Err(CheckError::Script(
            "it did not give exactly one verdict".to_owned(),
        ));
    };
    serde_json::from_slice(line).map_err(|_| unreadable())
}

fn verdict(report: Report) -> Result<Verdict, CheckError> {
    match report {
        Report::Pass => Ok(Verdict::Pass),
        Report::Fail { reason } if reason.trim().is_empty() => {
            Ok(Verdict::Fail("check.py rejected the answer".to_owned()))
        }
        Report::Fail { reason } => Ok(Verdict::Fail(shorten(&reason, KEPT))),
        Report::Error { message } => Err(CheckError::Script(shorten(&message, KEPT))),
        Report::Expected { .. } => Err(unreadable()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_one_well_formed_line_is_a_verdict() {
        let read = |results: &[u8]| report(results).and_then(verdict);
        assert!(matches!(
            read(b"{\"verdict\": \"pass\"}\n"),
            Ok(Verdict::Pass)
        ));
        assert!(matches!(
            report(b"{\"verdict\": \"expected\", \"value\": null}\n"),
            Ok(Report::Expected { value: Json::Null })
        ));
        for results in [
            "",
            "ok\n",
            "{\"verdict\": \"maybe\"}\n",
            "{\"verdict\": \"fail\"}\n",
            "{\"verdict\": \"expected\"}\n",
            "{\"verdict\": \"expected\", \"value\": 1}\n",
            "{\"verdict\": \"pass\"}\n{\"verdict\": \"pass\"}\n",
        ] {
            assert!(
                matches!(read(results.as_bytes()), Err(CheckError::Script(_))),
                "{results:?}"
            );
        }
    }
}
