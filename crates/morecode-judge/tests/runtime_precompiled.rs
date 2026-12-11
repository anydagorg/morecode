//! The bundled standard library is precompiled by `scripts/fetch-runtime.sh`, so that a run, which
//! is `python -B` and so never writes a `.pyc`, does not compile it from source every time.

use std::process::Command;

use morecode_judge::runtime::Runtime;

/// What the harness, the solution's prelude and the checker driver import.
const MODULES: &str = "bisect, collections, fcntl, functools, heapq, importlib.util, io, \
                       itertools, json, math, operator, os, random, re, string, sys, threading, \
                       time, traceback, types, typing";

/// Imports [`MODULES`], then prints each module loaded from the standard library's source tree
/// with the flags word of its `.pyc` header. One with no `.pyc` is left to the compile log.
const REPORT: &str = r#"
for module in list(sys.modules.values()):
    cached = getattr(module, "__cached__", None)
    if cached and os.path.exists(cached):
        with open(cached, "rb") as f:
            print(module.__name__, int.from_bytes(f.read(8)[4:], "little"))
"#;

/// Runs `script` the way a run starts Python, plus `extra` options. Returns what it printed and
/// the files `python -v` says were compiled from source.
fn python(extra: &[&str], script: &str) -> (String, Vec<String>) {
    let python = Runtime::resolve().unwrap().python();
    let output = Command::new(python)
        .args(["-v", "-I", "-B", "-X", "utf8=1"])
        .args(extra)
        .args(["-c", script])
        .env_clear()
        .output()
        .unwrap();
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(output.status.success(), "{stderr}");
    let compiled = stderr
        .lines()
        .filter_map(|line| line.strip_prefix("# code object from "))
        .map(|path| path.trim_matches('\'').to_owned())
        .filter(|path| path.ends_with(".py"))
        .collect();
    (String::from_utf8(output.stdout).unwrap(), compiled)
}

#[test]
fn a_run_compiles_none_of_the_standard_library() {
    let (report, compiled) = python(&[], &format!("import {MODULES}\n{REPORT}"));

    assert!(
        compiled.is_empty(),
        "compiled from source; run scripts/fetch-runtime.sh: {compiled:#?}"
    );
    // 1 is "unchecked hash": still valid after a copy of the runtime changes every mtime.
    for line in report.lines() {
        assert!(line.ends_with(" 1"), "not an unchecked-hash .pyc: {line}");
    }
    for module in ["collections", "json", "re", "traceback", "typing"] {
        assert!(report.contains(&format!("{module} 1\n")), "{report}");
    }
}

/// The test above would pass for the wrong reason if `-v` stopped naming what it compiles.
#[test]
fn a_hidden_cache_shows_as_compiled_from_source() {
    let nowhere = tempfile::tempdir().unwrap();
    let prefix = format!("pycache_prefix={}", nowhere.path().display());

    let (_, compiled) = python(&["-X", &prefix], "import typing");

    assert!(
        compiled.iter().any(|path| path.ends_with("/typing.py")),
        "{compiled:#?}"
    );
}
