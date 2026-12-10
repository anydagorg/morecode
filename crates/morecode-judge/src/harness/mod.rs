//! The Python harness: it calls the user's method once per case and reports on file descriptor 3.
//!
//! A run happens in a working directory holding three files, which [`Harness::prepare`] writes:
//!
//! ```text
//! <dir>/
//!   harness.py      generated from the signature: decodes the arguments, calls the method, encodes
//!   solution.py     the user's code
//!   cases.json      [[arg, arg, …], …]: each case's arguments, canonical JSON
//! ```
//!
//! [`Harness::command`] is the plain `python3 -I … harness.py` command; a sandbox wraps it. The
//! harness writes one JSON line per case to file descriptor 3, never to stdout, so the user's
//! `print`s cannot forge a result: [`run`] hands the child a pipe as fd 3, captures stdout and
//! stderr apart, and returns what came back; [`RunOutput::report`] reads the lines into a
//! [`Report`]. The protocol is described in `docs/architecture/judge.md`, "Harness".

mod protocol;
mod run;

use std::fs;
use std::io;
use std::path::Path;
use std::process::{Command, Stdio};

use serde_json::{Value as Json, json};

use crate::pack::{Checker, Meta, ReturnType, Signature, ValueType};
use crate::runtime::Runtime;

pub use protocol::{
    CaseResult, Outcome, ProtocolError, Report, RunError, SyntaxError, UserException, read_float,
};
pub use run::{CAPTURE_LIMIT, Captured, RESULTS_LIMIT, RunOptions, RunOutput, run};

/// The generated harness, in the working directory.
pub const HARNESS_FILE: &str = "harness.py";
/// The user's code, in the working directory.
pub const SOLUTION_FILE: &str = "solution.py";
/// The cases' arguments, in the working directory.
pub const CASES_FILE: &str = "cases.json";
/// The file descriptor the harness writes its results to.
pub const RESULT_FD: i32 = 3;

const TEMPLATE: &str = include_str!("harness.py");
const PLACEHOLDER: &str = "__MORECODE_SPEC__";

/// What the harness needs to know about a problem: the signature, and whether to report the
/// arguments after the call.
#[derive(Debug, Clone, PartialEq)]
pub struct Harness {
    signature: Signature,
    report_after: bool,
}

impl Harness {
    /// The harness for a problem. It reports the arguments after the call (`after`) when the
    /// checker reads them: `in-place` and `custom`.
    pub fn for_problem(meta: &Meta) -> Self {
        let report_after = matches!(meta.checker, Checker::InPlace { .. } | Checker::Custom);
        Self::new(meta.signature.clone(), report_after)
    }

    /// The harness for a signature; `report_after` adds the arguments after the call to each
    /// result.
    pub fn new(signature: Signature, report_after: bool) -> Self {
        Self {
            signature,
            report_after,
        }
    }

    /// The text of `harness.py`.
    pub fn script(&self) -> String {
        let spec = json!({
            "class": self.signature.class,
            "method": self.signature.method,
            "params": self.signature.params.iter().map(|p| type_spec(&p.ty)).collect::<Vec<_>>(),
            "returns": match &self.signature.returns {
                ReturnType::None => Json::Null,
                ReturnType::Value(ty) => type_spec(ty),
            },
            "after": self.report_after,
        });
        // A JSON string literal is also a valid Python string literal.
        let literal = Json::String(spec.to_string()).to_string();
        TEMPLATE.replacen(PLACEHOLDER, &literal, 1)
    }

    /// Writes `harness.py`, `solution.py` and `cases.json` into `dir`, which must exist.
    ///
    /// Each case is its arguments, one per parameter, already checked against the signature and
    /// canonical (as [`crate::pack::load`] and [`crate::pack::Case::canonical`] give them); the
    /// harness does not check them again.
    pub fn prepare<'a>(
        &self,
        dir: &Path,
        solution: &str,
        cases: impl IntoIterator<Item = &'a [Json]>,
    ) -> io::Result<()> {
        let cases: Vec<&[Json]> = cases.into_iter().collect();
        fs::write(dir.join(HARNESS_FILE), self.script())?;
        fs::write(dir.join(SOLUTION_FILE), solution)?;
        fs::write(dir.join(CASES_FILE), serde_json::to_vec(&cases)?)?;
        Ok(())
    }

    /// The command that runs the harness prepared in `dir` with the bundled Python: no
    /// environment, stdin from `/dev/null`, `dir` as the working directory.
    ///
    /// Run it with [`run`], which supplies file descriptor 3, or wrap it in a sandbox that passes
    /// fd 3 through.
    pub fn command(runtime: &Runtime, dir: &Path) -> Command {
        let mut cmd = Command::new(runtime.python());
        cmd.args(["-I", "-B", "-X", "utf8=1"])
            .arg(dir.join(HARNESS_FILE))
            .current_dir(dir)
            .env_clear()
            .stdin(Stdio::null());
        cmd
    }
}

/// A type as the harness reads it: `"int"`, …, `"TreeNode"`, or `{"list": <type>}`.
fn type_spec(ty: &ValueType) -> Json {
    match ty {
        ValueType::List(item) => json!({ "list": type_spec(item) }),
        other => Json::String(other.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::pack::Param;

    fn signature() -> Signature {
        Signature {
            class: "Solution".into(),
            method: "twoSum".into(),
            params: vec![
                Param {
                    name: "nums".into(),
                    ty: "list[list[int]]".parse().unwrap(),
                },
                Param {
                    name: "root".into(),
                    ty: ValueType::TreeNode,
                },
            ],
            returns: ReturnType::None,
        }
    }

    #[test]
    fn the_script_embeds_the_spec_as_a_string_literal() {
        let script = Harness::new(signature(), true).script();
        assert!(!script.contains(PLACEHOLDER));
        let line = script
            .lines()
            .find(|l| l.starts_with("SPEC = json.loads("))
            .unwrap();
        let code = line.split_once("  #").map_or(line, |(code, _)| code);
        let literal = &code["SPEC = json.loads(".len()..code.len() - 1];
        let spec: Json = serde_json::from_str::<String>(literal)
            .map(|s| serde_json::from_str(&s).unwrap())
            .unwrap();
        assert_eq!(
            spec,
            json!({
                "class": "Solution",
                "method": "twoSum",
                "params": [{"list": {"list": "int"}}, "TreeNode"],
                "returns": null,
                "after": true,
            })
        );
    }

    #[test]
    fn after_is_reported_for_the_checkers_that_read_it() {
        let mut meta = Meta::parse(
            r#"
            title = "T"
            difficulty = "Easy"
            topics = ["x"]
            [signature]
            method = "f"
            returns = "int"
            params = [{ name = "a", type = "int" }]
            "#,
        )
        .unwrap();
        assert!(!Harness::for_problem(&meta).report_after);
        meta.checker = Checker::Custom;
        assert!(Harness::for_problem(&meta).report_after);
    }
}
