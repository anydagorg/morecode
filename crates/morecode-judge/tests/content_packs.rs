//! Every bundled content pack (each directory of `packs/` but `starter`, which
//! `scripts/check-starter.py` covers until the judge runs packs) is valid, and each of its
//! reference solutions passes every one of its cases through the harness and the checkers.
//!
//! The references are the pack's own, trusted code, so they run without a sandbox, with the
//! bundled Python (`scripts/fetch-runtime.sh`). How the cases are built is in
//! `docs/architecture/content.md`, "Building packs".

use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::Duration;

use morecode_judge::check::{CheckJob, CheckRun, CheckRunner, Observed, Verdict, check};
use morecode_judge::harness::{Harness, Outcome, RunOptions, run};
use morecode_judge::pack::{self, Problem};
use morecode_judge::runtime::Runtime;
use serde_json::Value as Json;

/// The packs under test: every directory of `packs/` except `starter`, by name.
fn content_packs() -> Vec<PathBuf> {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packs");
    let mut packs: Vec<PathBuf> = std::fs::read_dir(&root)
        .expect("the repository's packs/")
        .map(|entry| entry.expect("a packs/ entry").path())
        .filter(|path| path.is_dir() && !path.ends_with("starter"))
        .collect();
    packs.sort();
    packs
}

/// The bundled Python, run directly, for `check.py`.
struct Unsandboxed;

impl CheckRunner for Unsandboxed {
    fn run(&self, job: &CheckJob) -> io::Result<CheckRun> {
        let python = Runtime::resolve().map_err(io::Error::other)?.python();
        let dir = tempfile::tempdir()?;
        for (name, contents) in &job.files {
            std::fs::write(dir.path().join(name), contents)?;
        }
        // The shell makes file descriptor 3 the pipe we read, and sends prints elsewhere.
        let mut child = Command::new("/bin/sh")
            .args(["-c", r#"exec "$@" 3>&1 1>&2"#, "sh"])
            .arg(python)
            .args(&job.args)
            .current_dir(dir.path())
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()?;
        child
            .stdin
            .take()
            .expect("stdin is piped")
            .write_all(&job.stdin)?;
        let output = child.wait_with_output()?;
        Ok(CheckRun {
            results: output.stdout,
            exit: if output.status.success() {
                Ok(())
            } else {
                Err(output.status.to_string())
            },
        })
    }
}

/// What is wrong when `problem`'s reference runs on its cases, one line per finding.
fn run_reference(runtime: &Runtime, problem: &Problem) -> Vec<String> {
    let slug = &problem.slug;
    let harness = Harness::for_problem(&problem.meta);
    let dir = tempfile::tempdir().expect("a temporary directory");
    let args = problem.cases.iter().map(|case| case.args.as_slice());
    harness
        .prepare(dir.path(), &problem.reference, args)
        .expect("the harness's files");
    let options = RunOptions {
        timeout: Some(Duration::from_secs(300)),
        ..RunOptions::default()
    };
    let output = run(Harness::command(runtime, dir.path()), options).expect("the harness runs");
    let report = match output.report() {
        Ok(report) => report,
        Err(error) => return vec![format!("{slug}: {error}: {}", output.stderr.text)],
    };
    if let Some(error) = report.error {
        return vec![format!("{slug}: the run failed: {error:?}")];
    }
    let mut failures = Vec::new();
    if report.cases.len() != problem.cases.len() {
        failures.push(format!(
            "{slug}: {} results for {} cases",
            report.cases.len(),
            problem.cases.len()
        ));
    }
    for (result, case) in report.cases.iter().zip(&problem.cases) {
        let n = result.case + 1;
        let (output, after) = match &result.outcome {
            Outcome::Ok {
                rejected: Some(why),
                ..
            } => {
                failures.push(format!("{slug}: case {n}: the harness rejected it: {why}"));
                continue;
            }
            Outcome::Ok { output, after, .. } => (output, after.as_deref().unwrap_or(&[])),
            Outcome::Exception(error) => {
                failures.push(format!("{slug}: case {n} raised {error:?}"));
                continue;
            }
        };
        match check(problem, case, Observed { output, after }, &Unsandboxed) {
            Ok(Verdict::Pass) => {}
            Ok(Verdict::Fail(why)) => failures.push(format!("{slug}: case {n}: {why}")),
            Err(error) => failures.push(format!("{slug}: case {n}: {error}")),
        }
    }
    failures
}

#[test]
fn every_content_pack_is_valid() {
    for dir in content_packs() {
        let diagnostics = pack::validate(&dir);
        assert!(
            diagnostics.is_empty(),
            "{}: {diagnostics:#?}",
            dir.display()
        );
    }
}

#[test]
fn every_reference_passes_every_case_through_the_harness() {
    let runtime = Runtime::resolve().expect("the bundled runtime: run scripts/fetch-runtime.sh");
    let mut failures = Vec::new();
    let mut cases = 0;
    for dir in content_packs() {
        let pack = pack::load(&dir).unwrap_or_else(|d| panic!("{}: {d:#?}", dir.display()));
        for problem in &pack.problems {
            assert!(!problem.cases.is_empty(), "{}: no cases", problem.slug);
            cases += problem.cases.len();
            failures.extend(run_reference(&runtime, problem));
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
    assert!(cases > 0, "no content pack has a case");
}

/// The test above can fail: a reference that is wrong on one case is caught, by case number.
#[test]
fn a_wrong_expected_value_is_caught() {
    let runtime = Runtime::resolve().expect("the bundled runtime: run scripts/fetch-runtime.sh");
    let dir = content_packs().into_iter().next().expect("a content pack");
    let pack = pack::load(&dir).unwrap_or_else(|d| panic!("{d:#?}"));
    let mut problem = pack.problems[0].clone();
    let wrong = &mut problem.cases[0].expected;
    *wrong = match wrong {
        Json::Bool(b) => Json::Bool(!*b),
        Json::Number(n) => Json::from(n.as_i64().unwrap_or(0) + 1),
        _ => Json::Array(vec![Json::from("not the answer")]),
    };
    let failures = run_reference(&runtime, &problem);
    assert_eq!(failures.len(), 1, "{failures:#?}");
    assert!(failures[0].contains("case 1:"), "{failures:#?}");
}
