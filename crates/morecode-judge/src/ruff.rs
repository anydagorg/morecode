//! Python diagnostics and formatting with the bundled ruff (D4, D5).
//!
//! ruff works on a copy of the code in an empty scratch directory. It runs with `--isolated`, so no
//! configuration file on the machine, or above the scratch directory, is read: the rules are the
//! `options` function, passed as overrides, since `--isolated` forbids a file. ruff never runs the
//! code, so it needs no sandbox, only a time limit and nothing from the network.
//!
//! Positions are UTF-16 code units, which is what CodeMirror counts, so the editor needs no
//! conversion.

use std::fmt;
use std::fs;
use std::io;
use std::path::PathBuf;
use std::process::{Command, ExitStatus, Stdio};
use std::time::Duration;

use serde::Deserialize;

use crate::harness::{RunOptions, RunOutput, run};
use crate::runtime::Runtime;

/// The name ruff is given the code under. A diagnostic mentions it only as the file.
const FILE: &str = "solution.py";

/// How long ruff may run. It is quick; past this something has gone wrong.
pub const TIMEOUT: Duration = Duration::from_secs(10);

/// The most JSON ruff may print for one check, so that a huge file's diagnostics are not cut.
const OUTPUT_LIMIT: usize = 64 * 1024 * 1024;

/// The names the harness's prelude defines before a solution runs: `PRELUDE` in `harness.py`, the
/// `from typing import *` names included (the 99 of `typing.__all__` on the bundled Python 3.12).
/// A solution may use them without importing them, so they are builtins here, and
/// `tests/ruff.rs` fails if this list and what the prelude really defines differ.
pub const PRELUDE_NAMES: &[&str] = &[
    "AbstractSet",
    "Annotated",
    "Any",
    "AnyStr",
    "AsyncContextManager",
    "AsyncGenerator",
    "AsyncIterable",
    "AsyncIterator",
    "Awaitable",
    "BinaryIO",
    "ByteString",
    "Callable",
    "ChainMap",
    "ClassVar",
    "Collection",
    "Concatenate",
    "Container",
    "ContextManager",
    "Coroutine",
    "Counter",
    "DefaultDict",
    "Deque",
    "Dict",
    "Final",
    "ForwardRef",
    "FrozenSet",
    "Generator",
    "Generic",
    "Hashable",
    "IO",
    "ItemsView",
    "Iterable",
    "Iterator",
    "KeysView",
    "List",
    "Literal",
    "LiteralString",
    "Mapping",
    "MappingView",
    "Match",
    "MutableMapping",
    "MutableSequence",
    "MutableSet",
    "NamedTuple",
    "Never",
    "NewType",
    "NoReturn",
    "NotRequired",
    "Optional",
    "OrderedDict",
    "ParamSpec",
    "ParamSpecArgs",
    "ParamSpecKwargs",
    "Pattern",
    "Protocol",
    "Required",
    "Reversible",
    "Self",
    "Sequence",
    "Set",
    "Sized",
    "SupportsAbs",
    "SupportsBytes",
    "SupportsComplex",
    "SupportsFloat",
    "SupportsIndex",
    "SupportsInt",
    "SupportsRound",
    "TYPE_CHECKING",
    "Text",
    "TextIO",
    "Tuple",
    "Type",
    "TypeAlias",
    "TypeAliasType",
    "TypeGuard",
    "TypeVar",
    "TypeVarTuple",
    "TypedDict",
    "Union",
    "Unpack",
    "ValuesView",
    "accumulate",
    "assert_never",
    "assert_type",
    "bisect",
    "bisect_left",
    "bisect_right",
    "cache",
    "cast",
    "ceil",
    "clear_overloads",
    "cmp_to_key",
    "collections",
    "combinations",
    "dataclass_transform",
    "defaultdict",
    "deque",
    "final",
    "floor",
    "functools",
    "gcd",
    "get_args",
    "get_origin",
    "get_overloads",
    "get_type_hints",
    "heapify",
    "heappop",
    "heappush",
    "heappushpop",
    "heapq",
    "heapreplace",
    "inf",
    "insort",
    "is_typeddict",
    "isqrt",
    "itertools",
    "lru_cache",
    "math",
    "nlargest",
    "no_type_check",
    "no_type_check_decorator",
    "nsmallest",
    "operator",
    "overload",
    "override",
    "permutations",
    "product",
    "random",
    "re",
    "reduce",
    "reveal_type",
    "runtime_checkable",
    "sqrt",
    "string",
];

/// The harness's globals that are not in the prelude: `load_solution` sets them on the module (#7).
/// `Node` is the random-pointer list's node, or the graph's in a problem that uses `GraphNode`.
const HARNESS_GLOBALS: &[&str] = &["ListNode", "TreeNode", "Node"];

/// The rules and settings, as `--config` overrides. Pyflakes, the pycodestyle errors (E4, E9 and
/// the statement rules of E7) and a few bugbear rules. E731 and E741 are style nags, so they are
/// left out: this ruff does not honour an ignore of them, so the rules are listed instead. The
/// builtins are the names the harness defines for a solution: [`PRELUDE_NAMES`] and
/// [`HARNESS_GLOBALS`].
fn options() -> Vec<String> {
    let builtins: Vec<String> = PRELUDE_NAMES
        .iter()
        .chain(HARNESS_GLOBALS)
        .map(|name| format!("\"{name}\""))
        .collect();
    vec![
        "target-version = \"py312\"".into(),
        "lint.select = [\"F\", \"E4\", \"E9\", \
            \"E701\", \"E702\", \"E703\", \"E711\", \"E712\", \"E713\", \"E714\", \
            \"E721\", \"E722\", \"E742\", \"E743\", \
            \"B006\", \"B008\", \"B015\", \"B018\"]"
            .into(),
        format!("builtins = [{}]", builtins.join(", ")),
    ]
}

/// A range of the code, in UTF-16 code units; `to` is exclusive.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Range {
    pub from: usize,
    pub to: usize,
}

/// One thing ruff found.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Diagnostic {
    /// The rule, such as `F401`; `invalid-syntax` for code that does not parse.
    pub code: String,
    pub message: String,
    pub range: Range,
    /// The change that fixes it, when ruff has one.
    pub fix: Option<Fix>,
}

/// A fix: edits to apply to the code it was reported for. The edits are positions in that code
/// as it was, so apply them all from the same text, last one first.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Fix {
    pub message: String,
    /// What ruff says of the fix: `safe`, `unsafe` or `display_only`.
    pub applicability: String,
    pub edits: Vec<Edit>,
}

/// Replaces `range` with `insert`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Edit {
    pub range: Range,
    pub insert: String,
}

/// Why ruff could not answer.
#[derive(Debug)]
pub enum Error {
    /// The scratch directory could not be written, or ruff could not be started.
    Io(io::Error),
    /// ruff ran past [`TIMEOUT`] and was killed.
    TimedOut,
    /// ruff failed for a reason that is not the code's: its own message.
    Failed(String),
    /// [`format`] only: the code does not parse. The message is ruff's.
    Syntax(String),
    /// ruff printed something other than the JSON it was asked for.
    Output(serde_json::Error),
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Io(error) => write!(f, "ruff could not run: {error}"),
            Self::TimedOut => write!(f, "ruff did not finish within {} s", TIMEOUT.as_secs()),
            Self::Failed(message) | Self::Syntax(message) => f.write_str(message),
            Self::Output(error) => write!(f, "ruff printed something unexpected: {error}"),
        }
    }
}

impl std::error::Error for Error {}

/// Lints `source` and returns what ruff found, in its order.
pub fn check(runtime: &Runtime, source: &str) -> Result<Vec<Diagnostic>, Error> {
    let scratch = Scratch::new(source)?;
    let output = scratch.run(
        runtime,
        &["check", "--output-format", "json", "--exit-zero"],
    )?;
    let stdout = output_text(&output)?;
    let raw: Vec<RawDiagnostic> = serde_json::from_str(&stdout).map_err(Error::Output)?;
    let index = Index::new(source);
    Ok(raw.into_iter().map(|d| index.diagnostic(d)).collect())
}

/// Formats `source` the way `ruff format` does. Code that does not parse is [`Error::Syntax`].
pub fn format(runtime: &Runtime, source: &str) -> Result<String, Error> {
    let scratch = Scratch::new(source)?;
    let output = scratch.run(runtime, &["format"])?;
    match output.status.code() {
        Some(0) => fs::read_to_string(scratch.path()).map_err(Error::Io),
        // ruff's code for a file it cannot parse.
        Some(2) => Err(Error::Syntax(first_line(&output.stderr.text, "error: "))),
        _ => Err(failed(&output)),
    }
}

/// The code in an empty directory of its own, removed with the value.
struct Scratch {
    dir: tempfile::TempDir,
}

impl Scratch {
    fn new(source: &str) -> Result<Self, Error> {
        let dir = tempfile::tempdir().map_err(Error::Io)?;
        fs::write(dir.path().join(FILE), source).map_err(Error::Io)?;
        Ok(Self { dir })
    }

    fn path(&self) -> PathBuf {
        self.dir.path().join(FILE)
    }

    /// Runs ruff's `subcommand` on the code. Only a run that ends on its own is returned; the
    /// caller reads the status.
    fn run(&self, runtime: &Runtime, subcommand: &[&str]) -> Result<RunOutput, Error> {
        let mut cmd = Command::new(runtime.ruff());
        cmd.env_clear()
            .current_dir(self.dir.path())
            .stdin(Stdio::null())
            .args(subcommand)
            .args(["--isolated", "--no-cache"]);
        for option in options() {
            cmd.args(["--config", &option]);
        }
        cmd.arg(FILE);

        let options = RunOptions {
            timeout: Some(TIMEOUT),
            capture_limit: OUTPUT_LIMIT,
            ..RunOptions::default()
        };
        let output = run(cmd, options).map_err(Error::Io)?;
        if output.timed_out {
            return Err(Error::TimedOut);
        }
        Ok(output)
    }
}

/// The stdout of a run that succeeded, or why it did not.
fn output_text(output: &RunOutput) -> Result<String, Error> {
    if output.status.code() != Some(0) {
        return Err(failed(output));
    }
    if output.stdout.truncated {
        return Err(Error::Failed("ruff's output was too large".into()));
    }
    Ok(output.stdout.text.clone())
}

fn failed(output: &RunOutput) -> Error {
    let message = match first_line(&output.stderr.text, "error: ") {
        message if message.is_empty() => status_text(output.status),
        message => message,
    };
    Error::Failed(message)
}

fn status_text(status: ExitStatus) -> String {
    match status.code() {
        Some(code) => format!("ruff exited with status {code}"),
        None => "ruff was killed".into(),
    }
}

/// The first line of what ruff wrote, without its `error: ` prefix.
fn first_line(text: &str, prefix: &str) -> String {
    let line = text.lines().next().unwrap_or_default().trim();
    line.strip_prefix(prefix).unwrap_or(line).to_owned()
}

/// A 1-based position as ruff counts it: a row, and a column in characters.
#[derive(Debug, Clone, Copy, Deserialize)]
struct Position {
    row: usize,
    column: usize,
}

#[derive(Deserialize)]
struct RawDiagnostic {
    code: String,
    message: String,
    location: Position,
    end_location: Position,
    fix: Option<RawFix>,
}

#[derive(Deserialize)]
struct RawFix {
    applicability: String,
    message: Option<String>,
    edits: Vec<RawEdit>,
}

#[derive(Deserialize)]
struct RawEdit {
    content: Option<String>,
    location: Position,
    end_location: Position,
}

/// Turns ruff's positions into UTF-16 offsets into the code. A row ends at `\n`, `\r\n` or a lone
/// `\r`, and a leading byte order mark is before column 1 of the first: both as ruff counts.
struct Index<'a> {
    lines: Vec<&'a str>,
    /// Where each line starts, in UTF-16 code units.
    starts: Vec<usize>,
    /// The whole code's length, in UTF-16 code units.
    total: usize,
}

impl<'a> Index<'a> {
    fn new(source: &'a str) -> Self {
        let mut lines = Vec::new();
        let mut starts = Vec::new();
        let unmarked = source.strip_prefix('\u{feff}');
        let mut at = usize::from(unmarked.is_some());
        let text = unmarked.unwrap_or(source);
        let bytes = text.as_bytes();
        let mut begin = 0;
        // The `\r` of a `\r\n` ends nothing: it stays the last character of its line.
        let ends = bytes.iter().enumerate().filter(|&(i, &byte)| {
            byte == b'\n' || (byte == b'\r' && bytes.get(i + 1) != Some(&b'\n'))
        });
        for (end, _) in ends {
            let line = &text[begin..end];
            starts.push(at);
            at += line.encode_utf16().count() + 1;
            lines.push(line);
            begin = end + 1;
        }
        starts.push(at);
        lines.push(&text[begin..]);
        Self {
            lines,
            starts,
            total: source.encode_utf16().count(),
        }
    }

    /// The offset of a position. Past the last line, the end of the code.
    fn offset(&self, position: Position) -> usize {
        let row = position.row.saturating_sub(1);
        match (self.lines.get(row), self.starts.get(row)) {
            (Some(line), Some(start)) => {
                let before: usize = line
                    .chars()
                    .take(position.column.saturating_sub(1))
                    .map(char::len_utf16)
                    .sum();
                start + before
            }
            _ => self.total,
        }
    }

    fn range(&self, start: Position, end: Position) -> Range {
        Range {
            from: self.offset(start),
            to: self.offset(end),
        }
    }

    fn diagnostic(&self, raw: RawDiagnostic) -> Diagnostic {
        Diagnostic {
            code: raw.code,
            message: raw.message,
            range: self.range(raw.location, raw.end_location),
            fix: raw.fix.map(|fix| Fix {
                message: fix.message.unwrap_or_default(),
                applicability: fix.applicability,
                edits: fix
                    .edits
                    .into_iter()
                    .map(|edit| Edit {
                        range: self.range(edit.location, edit.end_location),
                        insert: edit.content.unwrap_or_default(),
                    })
                    .collect(),
            }),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(source: &str, row: usize, column: usize) -> usize {
        Index::new(source).offset(Position { row, column })
    }

    #[test]
    fn columns_count_characters_and_offsets_count_utf16_units() {
        // `s = "é😀"; x`: the emoji is one character (ruff's column) but two UTF-16 units.
        let source = "s = \"é😀\"; x\n";
        assert_eq!(at(source, 1, 6), 5, "the `é`, one character and one unit");
        assert_eq!(at(source, 1, 7), 6, "the emoji starts after five units");
        assert_eq!(at(source, 1, 8), 8, "and ends two units later");
        assert_eq!(at(source, 1, 9), 9, "the `;`");
        assert_eq!(at(source, 1, 11), 11, "the `x`");
    }

    #[test]
    fn a_second_line_starts_after_the_newline() {
        let source = "ab\ncd\n";
        assert_eq!(at(source, 2, 1), 3);
        assert_eq!(at(source, 2, 3), 5);
    }

    #[test]
    fn a_lone_carriage_return_starts_a_line_and_a_crlf_starts_only_one() {
        assert_eq!(at("ab\rcd\r", 2, 1), 3);
        assert_eq!(at("ab\r\ncd", 2, 1), 4);
        assert_eq!(at("ab\r\rcd", 3, 1), 4);
    }

    #[test]
    fn a_leading_byte_order_mark_is_before_the_first_column() {
        assert_eq!(at("\u{feff}ab\ncd", 1, 1), 1);
        assert_eq!(at("\u{feff}ab\ncd", 2, 1), 4);
        // Anywhere else it is a character like any other.
        assert_eq!(at("a\n\u{feff}b", 2, 2), 3);
    }

    #[test]
    fn past_the_last_line_is_the_end_of_the_code() {
        assert_eq!(at("ab", 2, 1), 2);
        assert_eq!(at("ab\n", 3, 1), 3);
    }

    #[test]
    fn a_column_past_the_line_stops_at_its_end() {
        assert_eq!(at("ab\ncd", 1, 9), 2);
    }
}
