//! The lines the harness writes to file descriptor 3, and the [`Report`] they make up.
//!
//! Serializing a [`CaseResult`] gives back the line it was read from (field order aside).

use std::fmt;

use serde::{Deserialize, Serialize};
use serde_json::Value as Json;

/// The result of one case: one line on fd 3 whose `case` is a number.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CaseResult {
    /// The case's index in `cases.json`, from 0.
    pub case: usize,
    /// What the call did.
    #[serde(flatten)]
    pub outcome: Outcome,
    /// The CPU time the method call took, in nanoseconds, its own threads included; decoding the
    /// arguments, creating the instance and encoding the result are not counted.
    pub time_ns: u64,
    /// What the case printed to `sys.stdout`, at most 64 KiB of UTF-8.
    pub stdout: String,
    /// Whether `stdout` was cut.
    pub stdout_truncated: bool,
    /// What the case printed to `sys.stderr`, at most 64 KiB of UTF-8.
    pub stderr: String,
    /// Whether `stderr` was cut.
    pub stderr_truncated: bool,
}

/// What a call did: `"status": "ok"` or `"status": "exception"`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum Outcome {
    /// The method returned.
    Ok {
        /// The return value as canonical JSON for the return type (always `null` when that is
        /// `None`, whatever came back). A value of another type is written as it is, so a checker
        /// sees what came back. A float that JSON cannot hold is written `{"float": "NaN"}`,
        /// `{"float": "Infinity"}` or `{"float": "-Infinity"}` ([`read_float`]).
        #[serde(default)]
        output: Json,
        /// The arguments after the call, one per parameter, encoded like `output`; present when
        /// the harness was asked for them (the `in-place` and `custom` checkers).
        #[serde(default, skip_serializing_if = "Option::is_none")]
        after: Option<Vec<Json>>,
        /// Why the harness rejects the answer by itself, whatever a checker would say of
        /// `output`: a returned copy (`RandomListNode`, `GraphNode`) that shares a node with an
        /// argument, or a returned `TreeNode in <param>` that is not a node of that tree. The
        /// case is a wrong answer with this reason. `output` is still written, or `null` when the
        /// shared value cannot be.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        rejected: Option<String>,
    },
    /// The method raised, or its result could not be written as JSON (`type` `OutputError`).
    Exception(UserException),
}

/// An exception the user's code raised.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct UserException {
    /// The exception's class name, e.g. `ZeroDivisionError`.
    #[serde(rename = "type")]
    pub type_name: String,
    /// `str(exception)`.
    pub message: String,
    /// The traceback, trimmed to frames in `solution.py` (at most the innermost 50), followed by
    /// the exception line; for an `OutputError`, only `OutputError: <message>`.
    pub traceback: String,
}

/// A line about the whole run: its `case` is `null`, and no case line follows it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum RunError {
    /// `solution.py` does not compile.
    SyntaxError(SyntaxError),
    /// Running `solution.py`'s top level raised, or it lacks the class or the method.
    LoadError(UserException),
}

/// Where and why `solution.py` does not compile.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SyntaxError {
    /// `SyntaxError`, `IndentationError` or `TabError`; `ValueError` for source Python cannot
    /// read at all, `RecursionError` or `MemoryError` for code too deeply nested to compile.
    #[serde(rename = "type")]
    pub type_name: String,
    /// The line, from 1.
    pub line: Option<u32>,
    /// The column, from 1, as Python counts it (characters).
    pub column: Option<u32>,
    /// Python's message, e.g. `invalid syntax`.
    pub message: String,
    /// The offending line of source, without its newline.
    pub text: Option<String>,
}

/// Everything the harness wrote to fd 3.
#[derive(Debug, Clone, PartialEq, Default, Serialize)]
pub struct Report {
    /// Set when the solution did not compile or load; then `cases` is empty.
    pub error: Option<RunError>,
    /// One result per case that ran, in order. Fewer than the cases given means the process
    /// stopped early (it exited, was killed, or ran out of time).
    pub cases: Vec<CaseResult>,
    /// The last line had no newline: the process was cut off while writing it (killed, or past
    /// an output limit). That line is dropped; every complete line before it is kept. A run whose
    /// report is cut off is not Accepted, whatever its cases say.
    pub cut_off: bool,
}

/// fd 3 output that is not what the harness writes.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProtocolError {
    /// The line, from 1.
    pub line: usize,
    /// What was wrong with it.
    pub reason: String,
}

impl fmt::Display for ProtocolError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "result line {}: {}", self.line, self.reason)
    }
}

impl std::error::Error for ProtocolError {}

impl Report {
    /// Reads the bytes the harness wrote to fd 3.
    ///
    /// Each line is one JSON object. Case lines come in order from 0; a run line comes alone.
    /// A last line without its newline was cut off mid-write: it is dropped and
    /// [`cut_off`](Self::cut_off) is set, and the complete lines before it still count. Any other
    /// line that is not what the harness writes is an error.
    pub fn parse(bytes: &[u8]) -> Result<Report, ProtocolError> {
        let mut report = Report::default();
        let mut lines: Vec<&[u8]> = bytes.split(|&b| b == b'\n').collect();
        report.cut_off = lines.pop().is_some_and(|last| !last.is_empty());
        for (i, line) in lines.into_iter().enumerate() {
            let err = |reason: String| ProtocolError {
                line: i + 1,
                reason,
            };
            let line = Line::parse(line).map_err(err)?;
            if report.error.is_some() {
                return Err(err("a line follows a run error".into()));
            }
            match line {
                Line::Run(error) => {
                    if !report.cases.is_empty() {
                        return Err(err("a run error follows case results".into()));
                    }
                    report.error = Some(error);
                }
                Line::Case(case) => {
                    if case.case != report.cases.len() {
                        return Err(err(format!(
                            "case {} where case {} was due",
                            case.case,
                            report.cases.len()
                        )));
                    }
                    report.cases.push(case);
                }
            }
        }
        Ok(report)
    }
}

/// One line on fd 3, read alone: what [`Report::parse`] reads each line as, for a reader that
/// takes the lines as they arrive. It does not know which line came before, so the order (cases
/// from 0, a run line alone) is the reader's to check.
#[derive(Debug, Clone, PartialEq)]
pub enum Line {
    /// A case's result.
    Case(CaseResult),
    /// A line about the whole run.
    Run(RunError),
}

impl Line {
    /// Reads one line, without its newline. The error says what is wrong with it.
    pub fn parse(line: &[u8]) -> Result<Line, String> {
        let json: Json = serde_json::from_slice(line).map_err(|e| e.to_string())?;
        match json.get("case") {
            Some(Json::Null) => RunError::deserialize(&json)
                .map(Line::Run)
                .map_err(|e| e.to_string()),
            Some(_) => CaseResult::deserialize(&json)
                .map(Line::Case)
                .map_err(|e| e.to_string()),
            None => Err("no `case` field".into()),
        }
    }
}

/// Reads a float as the harness writes it: a JSON number, or `{"float": "NaN"}`,
/// `{"float": "Infinity"}` or `{"float": "-Infinity"}` for what JSON cannot hold.
pub fn read_float(json: &Json) -> Option<f64> {
    if let Some(x) = json.as_f64() {
        return Some(x);
    }
    let object = json.as_object().filter(|o| o.len() == 1)?;
    match object.get("float")?.as_str()? {
        "NaN" => Some(f64::NAN),
        "Infinity" => Some(f64::INFINITY),
        "-Infinity" => Some(f64::NEG_INFINITY),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const OK: &str = r#"{"case":0,"status":"ok","output":[0,1],"after":[[2,7],9],"time_ns":12,"stdout":"hi\n","stdout_truncated":false,"stderr":"","stderr_truncated":false}"#;
    const RAISED: &str = r#"{"case":1,"status":"exception","type":"ZeroDivisionError","message":"division by zero","traceback":"Traceback…","time_ns":3,"stdout":"","stdout_truncated":false,"stderr":"","stderr_truncated":true}"#;

    #[test]
    fn reads_case_lines_in_order() {
        let report = Report::parse(format!("{OK}\n{RAISED}\n").as_bytes()).unwrap();
        assert_eq!(report.error, None);
        assert_eq!(report.cases.len(), 2);
        assert_eq!(
            report.cases[0].outcome,
            Outcome::Ok {
                output: json!([0, 1]),
                after: Some(vec![json!([2, 7]), json!(9)]),
                rejected: None,
            }
        );
        assert_eq!(report.cases[0].stdout, "hi\n");
        let Outcome::Exception(e) = &report.cases[1].outcome else {
            panic!("not an exception");
        };
        assert_eq!(e.type_name, "ZeroDivisionError");
        assert!(report.cases[1].stderr_truncated);
    }

    #[test]
    fn a_case_result_serializes_to_its_line() {
        for line in [OK, RAISED] {
            let case: CaseResult = serde_json::from_str(line).unwrap();
            let again: Json = serde_json::to_value(&case).unwrap();
            assert_eq!(again, serde_json::from_str::<Json>(line).unwrap());
        }
    }

    #[test]
    fn a_null_output_is_a_none_return() {
        let line = OK.replace(r#""output":[0,1]"#, r#""output":null"#);
        let case: CaseResult = serde_json::from_str(&line).unwrap();
        assert!(matches!(
            case.outcome,
            Outcome::Ok {
                output: Json::Null,
                ..
            }
        ));
    }

    #[test]
    fn reads_a_syntax_error() {
        let line = r#"{"case":null,"status":"syntax_error","type":"SyntaxError","line":3,"column":9,"message":"invalid syntax","text":"x ="}"#;
        let report = Report::parse(format!("{line}\n").as_bytes()).unwrap();
        let Some(RunError::SyntaxError(e)) = report.error else {
            panic!("no syntax error");
        };
        assert_eq!((e.line, e.column), (Some(3), Some(9)));
    }

    #[test]
    fn rejects_what_the_harness_does_not_write() {
        let cases = [
            (format!("{RAISED}\n"), "case 1 where case 0 was due"),
            (format!("{OK}\n{OK}\n"), "case 0 where case 1 was due"),
            ("not json\n".to_string(), "expected"),
            ("{}\n".to_string(), "no `case`"),
            (
                format!("{OK}\n{{\"case\":null,\"status\":\"load_error\",\"type\":\"E\",\"message\":\"\",\"traceback\":\"\"}}\n"),
                "follows case results",
            ),
            (
                r#"{"case":0,"status":"done","time_ns":1,"stdout":"","stdout_truncated":false,"stderr":"","stderr_truncated":false}"#.to_string() + "\n",
                "unknown variant",
            ),
        ];
        for (text, reason) in cases {
            let err = Report::parse(text.as_bytes()).unwrap_err();
            assert!(err.reason.contains(reason), "{text:?}: {err}");
        }
    }

    #[test]
    fn a_cut_off_last_line_keeps_the_complete_lines_before_it() {
        let whole = format!("{OK}\n{RAISED}\n");
        let report = Report::parse(whole.as_bytes()).unwrap();
        assert!(!report.cut_off);
        // Cut anywhere inside the second line: the first case stays.
        for end in OK.len() + 2..whole.len() - 1 {
            let report = Report::parse(&whole.as_bytes()[..end]).unwrap();
            assert!(report.cut_off, "{end}");
            assert_eq!(report.cases.len(), 1, "{end}");
            assert_eq!(report.cases[0].case, 0);
        }
        // Cut inside the first line: nothing, but no error either.
        let report = Report::parse(&OK.as_bytes()[..10]).unwrap();
        assert!(report.cut_off);
        assert!(report.cases.is_empty());
        // Cut right after a newline: complete, as far as the report can tell.
        let report = Report::parse(&whole.as_bytes()[..OK.len() + 1]).unwrap();
        assert!(!report.cut_off);
        assert_eq!(report.cases.len(), 1);
    }

    #[test]
    fn reads_tagged_floats() {
        assert_eq!(read_float(&json!(2.5)), Some(2.5));
        assert_eq!(read_float(&json!(2)), Some(2.0));
        assert!(read_float(&json!({"float": "NaN"})).unwrap().is_nan());
        assert_eq!(
            read_float(&json!({"float": "-Infinity"})),
            Some(f64::NEG_INFINITY)
        );
        assert_eq!(read_float(&json!({"float": "nan"})), None);
        assert_eq!(read_float(&json!("NaN")), None);
    }
}
