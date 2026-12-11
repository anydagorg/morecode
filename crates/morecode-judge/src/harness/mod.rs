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
//! A design problem's harness ([`Harness::for_design`]) constructs the class with a case's first
//! arguments and makes the calls of its last one on that instance, and its output is the list of
//! results; a round trip's ([`Harness::for_round_trip`]) encodes the argument with one instance,
//! decodes it with another, and its output is what decoding returned.
//!
//! In the sandbox, [`Harness::files`] gives those files by name and [`Harness::ARGS`] the bundled
//! Python's arguments, relative to the box. Without one, [`Harness::prepare`] writes them to a
//! directory and [`Harness::command`] runs them there. The harness writes one JSON line per case
//! to file descriptor 3, never to stdout, so the user's `print`s cannot forge a result: [`run`]
//! hands the child a pipe as fd 3, captures stdout and stderr apart, and returns what came back;
//! [`RunOutput::report`] reads the lines into a [`Report`]. The protocol is described in
//! `docs/architecture/judge.md`, "Harness".

mod protocol;
mod run;

use std::fs;
use std::io;
use std::path::Path;
use std::process::{Command, Stdio};

use serde_json::{Value as Json, json};

use crate::pack::{Checker, Design, Meta, ReturnType, RoundTrip, Signature, ValueType};
use crate::runtime::Runtime;

pub use protocol::{
    CaseResult, Line, Outcome, ProtocolError, Report, RunError, SyntaxError, UserException,
    read_float,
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
/// arguments after the call; for a design problem its methods, and for a round trip its decoding
/// method.
#[derive(Debug, Clone, PartialEq)]
pub struct Harness {
    signature: Signature,
    report_after: bool,
    design: Option<Design>,
    round_trip: Option<RoundTrip>,
}

impl Harness {
    /// The harness for a problem. It reports the arguments after the call (`after`) when the
    /// checker reads them: `in-place` and `custom`.
    pub fn for_problem(meta: &Meta) -> Self {
        let report_after = matches!(meta.checker, Checker::InPlace { .. } | Checker::Custom);
        let mut harness = Self::new(meta.signature.clone(), report_after);
        harness.design = meta.design.clone();
        harness.round_trip = meta.round_trip.clone();
        harness
    }

    /// The harness for a design problem: `constructor` builds the instance (its `method` is
    /// `__init__`), and each case's last argument is the calls to make on it, each
    /// `[method, arg, …]`; the output is the list of their results.
    pub fn for_design(constructor: Signature, design: Design) -> Self {
        Self {
            design: Some(design),
            ..Self::new(constructor, false)
        }
    }

    /// The harness for a round trip: `encode` takes the case's one argument, `decode` what it
    /// returned; the output is what `decode` returned.
    pub fn for_round_trip(encode: Signature, decode: RoundTrip) -> Self {
        Self {
            round_trip: Some(decode),
            ..Self::new(encode, false)
        }
    }

    /// The harness for a signature; `report_after` adds the arguments after the call to each
    /// result.
    pub fn new(signature: Signature, report_after: bool) -> Self {
        Self {
            signature,
            report_after,
            design: None,
            round_trip: None,
        }
    }

    /// The text of `harness.py`.
    pub fn script(&self) -> String {
        let sig = &self.signature;
        let spec = json!({
            "class": sig.class,
            "method": sig.method,
            "params": sig.params.iter().map(|p| type_spec(&p.ty, sig)).collect::<Vec<_>>(),
            "returns": return_spec(&sig.returns, sig),
            "after": self.report_after,
            "design": self.design.as_ref().map(|design| {
                design
                    .methods
                    .iter()
                    .map(|m| {
                        let spec = json!({
                            "params": m.params.iter().map(|p| type_spec(&p.ty, sig)).collect::<Vec<_>>(),
                            "returns": return_spec(&m.returns, sig),
                        });
                        (m.name.clone(), spec)
                    })
                    .collect::<serde_json::Map<_, _>>()
            }),
            "decode": self.round_trip.as_ref().map(|r| r.decode.clone()),
        });
        // A JSON string literal is also a valid Python string literal.
        let literal = Json::String(spec.to_string()).to_string();
        TEMPLATE.replacen(PLACEHOLDER, &literal, 1)
    }

    /// The bundled Python's arguments, after the program: isolated mode, no bytecode files,
    /// UTF-8, and `harness.py` relative to the working directory, which must hold [`files`].
    ///
    /// [`files`]: Self::files
    pub const ARGS: [&'static str; 5] = ["-I", "-B", "-X", "utf8=1", HARNESS_FILE];

    /// The run's files, by name: `harness.py`, `solution.py` and `cases.json`. They go side by
    /// side in the working directory (the sandbox's box), where [`Self::ARGS`] finds them.
    ///
    /// Each case is its arguments, one per parameter, already checked against the signature and
    /// canonical (as [`crate::pack::load`] and [`crate::pack::Case::canonical`] give them); the
    /// harness does not check them again.
    pub fn files<'a>(
        &self,
        solution: &str,
        cases: impl IntoIterator<Item = &'a [Json]>,
    ) -> Vec<(&'static str, Vec<u8>)> {
        let cases: Vec<&[Json]> = cases.into_iter().collect();
        vec![
            (HARNESS_FILE, self.script().into_bytes()),
            (SOLUTION_FILE, solution.as_bytes().to_vec()),
            (
                CASES_FILE,
                serde_json::to_vec(&cases).expect("JSON values always serialize"),
            ),
        ]
    }

    /// Writes [`Self::files`] into `dir`, which must exist, for a run outside the sandbox.
    pub fn prepare<'a>(
        &self,
        dir: &Path,
        solution: &str,
        cases: impl IntoIterator<Item = &'a [Json]>,
    ) -> io::Result<()> {
        for (name, contents) in self.files(solution, cases) {
            fs::write(dir.join(name), contents)?;
        }
        Ok(())
    }

    /// The command that runs the harness prepared in `dir` with the bundled Python, unsandboxed:
    /// [`Self::ARGS`], no environment, stdin from `/dev/null`, `dir` as the working directory.
    /// Run it with [`run`], which supplies file descriptor 3. It is for tests and trusted code;
    /// the judge builds a sandbox job from [`Self::files`] and [`Self::ARGS`] instead.
    pub fn command(runtime: &Runtime, dir: &Path) -> Command {
        let mut cmd = Command::new(runtime.python());
        cmd.args(Self::ARGS)
            .current_dir(dir)
            .env_clear()
            .stdin(Stdio::null());
        cmd
    }
}

/// A return type as the harness reads it: a type, or `null` for `None`.
fn return_spec(returns: &ReturnType, signature: &Signature) -> Json {
    match returns {
        ReturnType::None => Json::Null,
        ReturnType::Value(ty) => type_spec(ty, signature),
    }
}

/// A type as the harness reads it: `"int"`, …, `"GraphNode"`, `{"list": <type>}`, or
/// `{"node_in": <index>}` for `TreeNode in <param>`, `<index>` being the parameter's position.
fn type_spec(ty: &ValueType, signature: &Signature) -> Json {
    match ty {
        ValueType::List(item) => json!({ "list": type_spec(item, signature) }),
        ValueType::NodeIn(tree) => {
            json!({ "node_in": signature.params.iter().position(|p| p.name == *tree) })
        }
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
                "design": null,
                "decode": null,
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
