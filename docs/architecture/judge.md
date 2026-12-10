# Judge

`crates/morecode-judge`: pack-format types, case codecs, the harness, checkers, the sandbox, runtime
resolution and calibration. It knows nothing of HTTP or SQLite.

## Decisions

- **D4.** CPython 3.12 (python-build-standalone) and ruff are bundled, pinned with checksums. The
  host's Python is never used.
- **D6.** The sandbox is bubblewrap (new user, PID and network namespaces; read-only system; only
  `/box` writable), cgroup v2 limits delegated with `systemd-run --user --scope`, and rlimits. It is
  detected at start-up and falls back to rlimits with a visible warning. In Docker the container is
  the sandbox and each run gets its own uid.
- **D7.** A time limit is a multiple of the reference solution's time on this machine, which a
  calibration run measures. Submit reports the median of three timed runs.
- Results travel on file descriptor 3, never stdout, so user `print`s cannot forge them.

## The bundled runtime

MoreCode ships its own CPython 3.12 and ruff and never uses the host's (D4).

[`runtime.lock`](../../runtime.lock) pins them, one line per component and architecture:
`component arch version sha256 url`. CPython is a python-build-standalone `install_only` build
(glibc); ruff is the static musl build. Each checksum is copied from the publisher's own checksum
file for that release (`SHA256SUMS`, `sha256.sum`).

`scripts/fetch-runtime.sh` downloads, checks and unpacks them, then precompiles the Python standard
library. It is a build and development step; nothing at run time uses the network. Running it again
changes nothing, an archive whose checksum is wrong is never unpacked, and nothing is compiled until
every checksum has held. `--arch x86_64|aarch64` fetches the other architecture into
`runtime-<arch>/`; `--dest` chooses the directory. CI caches `runtime/`, keyed on `runtime.lock` and
the script.

```
runtime/
  python/bin/python3
  ruff/ruff
```

To move to a new release, change the version, checksum and URL of all the component's lines. Both
`python` lines name the same version.

### Precompiled standard library

A run is `python -B` in a read-only sandbox, so it never writes a `.pyc`: whatever `fetch-runtime.sh`
did not compile is compiled from source on every run. Precompiling took an empty harness run from
about 125 ms to 30 ms (median, i5-8300H) and adds 10 MB to the runtime. Only optimisation level 0 is
compiled, the one the judge runs Python at (no `-O`).

The `.pyc` files are **`unchecked-hash`** ones (PEP 552). The default kind records the source's mtime
and is ignored when it differs, and the runtime is copied into the AppImage and the Docker image,
which need not keep mtimes. `checked-hash` would survive that too, but reads and hashes each source on
every import to catch edits, and these sources never change: a new release replaces `python/`
whole. So editing a standard library `.py` in `runtime/` has no effect until it is compiled again
(delete `runtime/python/.morecode-pyc` and run the script).

`pip` (`site-packages`), `ensurepip`, `idlelib`, `lib2to3`, `pydoc_data`, `tkinter` and `turtledemo`
are not compiled, which saves 8 MB; they still import, from source. For another architecture, the
script downloads this machine's pinned Python as well and compiles with it, as bytecode does not
depend on the architecture.

### Resolution

`morecode_judge::runtime::Runtime::resolve()` returns the first of these that holds both
`python/bin/python3` and `ruff/ruff`, each executable:

1. `$MORECODE_RUNTIME`
2. `runtime/` next to the binary, which is how an installed app ships it
3. `runtime/` of the checkout the binary was built from, in debug builds only, so a release binary
   never looks in or names the build machine's paths

A place that lacks either program is passed over, except `$MORECODE_RUNTIME`: when it is set and
names no runtime, resolution fails there rather than quietly using another Python. `source()` says which one
won. If none does, the error names each place and what was wrong with it. `root()` is absolute with
symlinks resolved, so it can be bind-mounted as it is. `Locations` holds what resolution reads
(variable, binary path, checkout), so tests pass their own instead of changing the process's.

## Checkers

`morecode_judge::check::check(problem, case, observed, runner)` judges one case. `observed` is what
the harness saw: `output`, the return value (`null` for none), and `after`, the arguments after the
call. It returns `Verdict::Pass`, `Verdict::Fail(reason)` or a `CheckError`; an error means the case
could not be judged and says nothing about the answer. Checkers run no user code.

Values are compared as canonical JSON (`content.md`), so the case and the output must both be in that
form. `pack::load` puts the cases in it; a case from anywhere else goes through `Case::canonical`.

| `kind` | Passes when |
|---|---|
| `exact` | `output` equals `expected` as JSON: `1`, `1.0` and `true` are three values |
| `unordered` | both are lists with the same items the same number of times; each item is compared exactly |
| `unordered-nested` | as `unordered`, after sorting the items of each inner list; only that one level |
| `float` | as `exact`, except that where `expected` holds a float, `output` may be any number within `tolerance` of it, or within `tolerance × abs(expected)` when `relative` (so an expected `0.0` then accepts only zero) |
| `in-place` | `after[i]` equals `expected` as JSON, `i` being the named parameter's position; `output` is ignored |
| `custom` | `check.py` returns `None` |

**NaN and infinity.** JSON has neither, and a pack cannot expect them. Whatever the harness writes in
an `output` for a non-finite float is therefore not a number to any checker: it is never within a
tolerance, and only equals the same JSON.

### Reasons

One line, naming the first thing wrong. Values are written as JSON and cut at 60 characters.

| Checker | Reason |
|---|---|
| `exact`, `float` | `expected 2, got 3` |
| | `at [1][0]: expected 2, got 3` |
| | `expected 3 items, got 2` |
| | `expected 3 items, got 2; first difference at [0]: expected 1, got 4` |
| `float` | `at [1]: expected 3.0, got 3.5 (tolerance 1e-5)`; `(relative tolerance 0.01)` when `relative` |
| `unordered`, `unordered-nested` | `missing 2; unexpected 4` |
| | `expected 3 items, got 2; missing 3` |
| `in-place` | `` `nums` after the call: at [1]: expected 2, got 3 `` |
| `custom` | the string `check.py` returned, or `check.py rejected the answer` when it is empty |

An item quoted by `unordered-nested` is as it was written, not as sorted.

### Running `check.py`

The `custom` checker does not start processes itself. It builds a `CheckJob` and hands it to the
caller's `CheckRunner`, which owns the isolation and the limits: the judge runs it in the sandbox
(D6), and the crate's tests run it with the bundled Python directly, on trusted fixtures.

| `CheckJob` | What the runner does |
|---|---|
| `files` | writes `check_driver.py` and `check.py`, by name, into a directory of their own |
| `args` | runs the bundled Python there with `-I -B check_driver.py` |
| `stdin` | writes the request to standard input |

It returns a `CheckRun`: `results`, everything written on file descriptor 3, and `exit`, which is
`Ok` only for exit code 0 and otherwise says how the process ended.

The request is one JSON object, `{"args": [...], "after": [...], "returned": ..., "expected": ...}`.
The driver imports `check.py`, calls `check` (`content.md` has the contract) and writes one JSON line
on **file descriptor 3**, so nothing printed can pass for a verdict:

```
{"verdict": "pass"}
{"verdict": "fail", "reason": "..."}
{"verdict": "error", "message": "ValueError: boom (check.py line 2)"}
```

`fail` is a wrong answer. `error` is a `CheckError::Script`, and so is a process that did not exit
with code 0, or a file descriptor 3 holding anything but exactly one such line.
