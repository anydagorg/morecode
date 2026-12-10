//! The `custom` checker: one run of Python that calls the problem's `check.py` on one case.
//!
//! The run is described by a [`CheckJob`] and carried out by a [`CheckRunner`], so that whoever
//! judges decides how the process is isolated. The verdict is one JSON line on file descriptor 3,
//! so nothing `check.py` prints can be read as one.

use std::io;

use serde::{Deserialize, Serialize};
use serde_json::Value as Json;

use super::{CheckError, Observed, Verdict, shorten};
use crate::pack::{CHECK_FILE, Case};

/// The script that imports `check.py`, calls it and writes the verdict.
const DRIVER: &str = include_str!("driver.py");
const DRIVER_FILE: &str = "check_driver.py";

/// The longest reason or error message kept from `check.py`, in characters.
const KEPT: usize = 500;

/// One run of the bundled Python that judges one case.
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

/// What `check.py` is given, as the driver reads it.
#[derive(Serialize)]
struct Request<'a> {
    args: &'a [Json],
    after: &'a [Json],
    returned: &'a Json,
    expected: &'a Json,
}

/// The driver's line on file descriptor 3.
#[derive(Deserialize)]
#[serde(tag = "verdict", rename_all = "lowercase")]
enum Report {
    Pass,
    Fail { reason: String },
    Error { message: String },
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
    let job = CheckJob {
        files: vec![
            (DRIVER_FILE, DRIVER.as_bytes().to_vec()),
            (CHECK_FILE, script.as_bytes().to_vec()),
        ],
        // Isolated mode, and no `__pycache__` in the working directory.
        args: vec!["-I", "-B", DRIVER_FILE],
        stdin: serde_json::to_vec(&request).expect("JSON values always serialise"),
    };
    let done = runner.run(&job).map_err(CheckError::Runner)?;
    if let Err(how) = done.exit {
        return Err(CheckError::Script(format!("it did not finish: {how}")));
    }
    verdict(&done.results)
}

/// Reads the one line the driver writes. Anything else, such as a second line `check.py` wrote on
/// file descriptor 3 itself, is an error rather than a verdict.
fn verdict(results: &[u8]) -> Result<Verdict, CheckError> {
    let mut lines = results
        .split(|&byte| byte == b'\n')
        .filter(|line| !line.is_empty());
    let (Some(line), None) = (lines.next(), lines.next()) else {
        return Err(CheckError::Script(
            "it did not give exactly one verdict".to_owned(),
        ));
    };
    match serde_json::from_slice(line) {
        Ok(Report::Pass) => Ok(Verdict::Pass),
        Ok(Report::Fail { reason }) if reason.trim().is_empty() => {
            Ok(Verdict::Fail("check.py rejected the answer".to_owned()))
        }
        Ok(Report::Fail { reason }) => Ok(Verdict::Fail(shorten(&reason, KEPT))),
        Ok(Report::Error { message }) => Err(CheckError::Script(shorten(&message, KEPT))),
        Err(_) => Err(CheckError::Script("its verdict is unreadable".to_owned())),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_one_well_formed_line_is_a_verdict() {
        assert!(matches!(
            verdict(b"{\"verdict\": \"pass\"}\n"),
            Ok(Verdict::Pass)
        ));
        for results in [
            "",
            "ok\n",
            "{\"verdict\": \"maybe\"}\n",
            "{\"verdict\": \"fail\"}\n",
            "{\"verdict\": \"pass\"}\n{\"verdict\": \"pass\"}\n",
        ] {
            assert!(
                matches!(verdict(results.as_bytes()), Err(CheckError::Script(_))),
                "{results:?}"
            );
        }
    }
}
