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

## Harness

`morecode_judge::harness` calls the user's method once per case with typed arguments, times only
that call, and reports on **file descriptor 3**, never stdout, so a `print` cannot forge a result.
The judge runs it in the sandbox; tests and trusted code run it directly.

### A run's working directory

```
<dir>/
  harness.py     generated per run from the signature (Harness::script)
  solution.py    the user's code
  cases.json     [[arg, arg, …], …]: each case's arguments, canonical JSON, one per parameter
```

**In the sandbox** (#9). The sandbox spawns the process itself from a `Job`, in a box that is
its working directory, so the harness gives what goes in the box and the arguments relative to it:

```rust
let harness = Harness::for_problem(&problem.meta);       // or Harness::new(signature, report_after)
let mut job = Job::new(runtime.python())                 // the bundled Python, absolute
    .read_only(runtime.root())
    .args(Harness::ARGS)                                 // -I -B -X utf8=1 harness.py
    .limits(limits);                                     // Limits::output set on purpose
for (name, contents) in harness.files(&solution, cases.iter().map(|c| c.args.as_slice())) {
    job = job.file(BoxFile::new(name, contents)?);       // harness.py, solution.py, cases.json
}
let outcome = sandbox.run(job)?;
let report = Report::parse(&outcome.results.bytes)?;    // Report { error, cases, cut_off }
```

`Harness::files(solution, cases)` is `Vec<(&'static str, Vec<u8>)>`: the three files by name. The
harness reads them from its own directory and writes nothing there. For a run to be **Accepted**,
#9 must see all of: exit code 0, no `error`, `cut_off` false, exactly one case line per case, and
every case passing its checker. `Limits::output` caps fd 3 as well as stdout and stderr; set it
deliberately, large enough for the problem's outputs, because past it the report is `cut_off`.

**Directly**, without the sandbox (the crate's tests):

```rust
harness.prepare(dir, &solution, cases)?;                 // writes Harness::files into dir
let output = harness::run(Harness::command(&runtime, dir), RunOptions { timeout, ..Default::default() })?;
let report = output.report()?;
```

`Harness::command` is the bundled Python with `Harness::ARGS`, an empty environment, stdin from
`/dev/null` and `dir` as the working directory. `harness::run(cmd, options)` makes a pipe the
child's fd 3, captures the process's stdout and stderr apart (64 KiB each, `Captured { text,
truncated }`), keeps up to 256 MiB of fd 3, kills the process past `timeout`, and returns
`RunOutput { status, timed_out, wall, results, results_truncated, stdout, stderr }`. It does not
isolate anything: never use it for user code outside tests. The arguments are trusted: they come
from `pack::load` or `Case::decode`, already checked and canonical.

### What the harness does

1. Moves the result pipe from fd 3 to a close-on-exec descriptor at 512 or above and closes 3, so
   `os.write(3, …)` fails and child processes do not inherit it. Code in the process that goes
   looking for the result channel can still forge a result: finding the moved descriptor, writing a
   line to it and calling `os._exit`, or patching the harness's own objects through `__main__`.
   That takes deliberate code, and for an offline practice app it only cheats the person who wrote
   it, so it is accepted; the sandbox keeps such code from reaching anything else.
2. Raises the recursion limit to 250,000 and runs everything in a thread with a **64 MiB stack**.
   The stack is virtual memory, which an address-space rlimit counts, and the sandbox without a
   cgroup sets `RLIMIT_AS` to twice the memory limit: 64 MiB leaves room under the smallest one
   (an empty run and a 10,000-deep recursion pass under 128 MiB of address space), where 256 MiB
   could not even start the thread. It is also enough: 32 MiB already ran every recursion probe,
   while 16 MiB crashed on recursion through `sorted(key=…)`. Plain Python recursion 100,000 deep
   works.
   - **`functools.cache` and `lru_cache(maxsize=None)`** are replaced by a lean wrapper written in
     Python: a dict keyed on the arguments, with `cache_info`, `cache_clear` and
     `cache_parameters`, usable on methods; it is generated with the cached function's own
     parameters (keyword calls work), or takes `*args, **kwds` for a function that has them. The C
     version recurses through C, which CPython 3.12 caps at about 3,300 levels; the wrapper only
     meets the recursion limit, so a `@cache` recursion 100,000 deep works. Each cached call costs
     one Python frame that the C version does not have: a top-down DP doing little else per state
     takes 1.4 to 1.7 times the C version's time, with the same memory (1,000,000 states: 0.7 s
     against 0.5 s, 175 MB both), where the standard library's pure-Python one took 4.4 times.
     `tests/harness_speed.rs` holds it under twice. A bounded or `typed` `lru_cache` is the standard library's
     pure-Python one: deep too, but about four times slower per call than C.
   - **Recursion through a C-level call** stays capped by CPython 3.12's C recursion limit, whatever
     the recursion limit and the stack: through `__init__` or other dunders, `sorted(key=…)` or
     `any(dfs(c) for c in …)` at about 3,300 levels, through `sum(map(dfs, …))` at about 5,000
     (the figures move with the shape of the call). Past it the case raises `RecursionError`; it
     does not crash. An explicit stack or a plain loop has no such cap.
3. Compiles `solution.py` (what `py_compile` does). A syntax error is one `syntax_error` line and the
   run ends; so is code nested too deeply for the compiler (a 200,000-term `1+1+…`), as a
   `RecursionError`.
4. Runs `solution.py` as the module `solution`, after a prelude: `ListNode`, `TreeNode`,
   `from typing import *`, the modules `bisect collections functools heapq itertools math operator
   random re string`, and `bisect_left bisect_right insort Counter OrderedDict defaultdict deque
   cache cmp_to_key lru_cache reduce heapify heappop heappush heappushpop heapreplace nlargest
   nsmallest accumulate combinations permutations product ceil floor gcd inf isqrt sqrt`. If its top
   level raises, or it lacks the class or the method, that is one `load_error` line and the run ends.
5. For each case: decodes the arguments (`ListNode` from its values, `TreeNode` from level order),
   creates a new instance of the class, calls the method between two `time.perf_counter_ns()`
   reads, encodes the return value and, if asked, the arguments after the call, and writes the line.
   While the case runs, `sys.stdout` and `sys.stderr` are per-case buffers.
6. Flushes the process's stdout and stderr (ignoring a stream the user replaced or closed) and exits
   with `os._exit(0)`, so threads and `atexit` hooks of the user's do not outlive the cases.

**Inside the sandbox** the user's code also meets these, which the harness does not change:
`/dev/shm` is read-only, so `multiprocessing` locks and queues fail to create their semaphores; and
Python ignores `SIGXFSZ`, so writing past the file-size limit is an `OSError` (`[Errno 27] File too
large`) in the user's code rather than a killed process.

### The fd 3 protocol

UTF-8, one JSON object per line, each ending in `\n`; strict JSON (no `NaN`), no lone surrogates.
`harness::Report::parse` reads it; serializing a `CaseResult` gives back its line.

**A case line** (`case` is the index in `cases.json`, from 0; lines come in order):

```json
{"case":0,"status":"ok","output":[0,3],"after":[[3,8,11,4],7],"time_ns":2140,"stdout":"","stdout_truncated":false,"stderr":"","stderr_truncated":false}
{"case":1,"status":"exception","type":"ZeroDivisionError","message":"division by zero","traceback":"Traceback (most recent call last):\n  File \"solution.py\", line 5, in f\n    return 1 / 0\nZeroDivisionError: division by zero\n","time_ns":3051,"stdout":"","stdout_truncated":false,"stderr":"","stderr_truncated":false}
```

| Field | When | What |
|---|---|---|
| `case` | always | the case's index |
| `status` | always | `ok` or `exception` |
| `output` | `ok` | the return value, canonical JSON for the return type; always `null` when the return type is `None` (whatever came back is ignored) |
| `after` | `ok`, when asked | the arguments after the call, one per parameter, encoded like `output`; asked for by `Harness::for_problem` when the checker is `in-place` or `custom` |
| `type`, `message`, `traceback` | `exception` | the class name, `str(exc)`, and the traceback trimmed to frames in `solution.py` (the innermost 50, with a count of the rest) and the exception line, cut at 64 KiB; for an `OutputError`, just `OutputError: <message>` |
| `time_ns` | always | the call alone, in ns; for an exception, until it raised |
| `stdout`, `stderr` | always | what the case wrote to `sys.stdout` / `sys.stderr` (including `.buffer`), the first 64 KiB of UTF-8 each |
| `stdout_truncated`, `stderr_truncated` | always | whether that was cut |

Anything written outside a case (at import) or straight to fds 1 and 2 is in the process's own
stdout and stderr (`RunOutput::stdout`, `stderr`). `SystemExit` and `KeyboardInterrupt` raised by
the method are exceptions of the case like any other.

**Encoding.** `output` and `after` are canonical, so they compare with a stored `expected` as JSON
values (`Value::decode(ty, output)` succeeds and `encode()` gives `output` back; a test checks it
for every type). The text may differ from `Value::encode`'s (`1e-05` against `1e-5`); compare parsed
values. An `int` where a `float` is due becomes a float. Where a list is due, any iterable is taken
except a `str`, `bytes` and a mapping: a tuple, `dict.values()` (`return groups.values()` in Group
Anagrams), a `deque`, `map`, a generator. A value of the wrong type (a `str` for an `int`, a dict
for a list) is written as plain JSON as it is, so the checker reports a wrong answer showing it.
What a result cannot carry is that case's `"status":"exception"` with `"type":"OutputError"`, a
message saying what was wrong and the traceback `OutputError: <message>`; the other cases are not
affected. That is a `set` or another object where no list is due, a linked list with a cycle, a tree
with a cycle or a shared node, a node without `.val`, an `int` outside `-2**63 ..= 2**64 - 1` (so
every integer reads back as an integer, never a float), and lists or dicts nested more than 64
deep (a list that contains itself among them). A `str` with lone surrogates has them replaced by
U+FFFD.

**Non-finite floats** are written as a tagged object, which no case value can be:
`{"float":"NaN"}`, `{"float":"Infinity"}`, `{"float":"-Infinity"}`, wherever a float appears
(`output`, `after`, nested in lists). `harness::read_float(&json)` reads a number or the tagged form.
Such an output never equals a stored `expected` (which is finite), and `Value::decode` refuses it.

**A run line** (`case` is `null`; nothing follows it):

```json
{"case":null,"status":"syntax_error","type":"SyntaxError","line":3,"column":16,"message":"'(' was never closed","text":"        return (1 +"}
{"case":null,"status":"load_error","type":"NameError","message":"solution.py does not define class Solution","traceback":"NameError: solution.py does not define class Solution\n"}
```

`syntax_error` carries `type` (`SyntaxError`, `IndentationError`, `TabError`; `ValueError` for
source Python cannot read, `RecursionError` or `MemoryError` for code too deeply nested to compile),
`line` and `column` (from 1, Python's count; `null` when Python gives none), `message` and the
offending `text`.
`load_error` carries `type`, `message` and `traceback` like an exception.

**Fewer case lines than cases** means the process stopped: it called `os._exit`, crashed, was
killed or timed out; `RunOutput::status` and `timed_out` say which. A harness bug exits with code
70 and a traceback on stderr.

**A last line without its newline** was cut off mid-write (the process was killed, or fd 3 went past
its limit): `Report::parse` drops it and sets `Report::cut_off`, and keeps every complete line
before it. `RunOutput::report` also sets `cut_off` when fd 3 went past `results_limit` at a line's
end. Any other line that is not this format is a `ProtocolError`.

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
tolerance, and only equals the same JSON. `check.py` is the exception: the driver turns the tagged
form back into a Python `float` before calling `check`, so a NaN answer is a wrong answer there too
rather than a checker that crashed on a dict.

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
