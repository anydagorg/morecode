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
- **D7.** A Submit runs the problem's reference solution beside the user's, on the same cases, and
  compares their CPU time and memory, so how fast the machine is cancels out. A correct solution
  that costs far more is not accepted: it "works, but is too slow".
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

## Lint and format

`morecode_judge::ruff`: `check(runtime, code)` returns ruff's diagnostics and their fixes, and
`format(runtime, code)` returns the code as `ruff format` leaves it. Both run `runtime.ruff()` on
the code in an empty scratch directory, with `--isolated --no-cache`, so no configuration file on
the machine or above the directory is read. The rules come from the `options` function, passed as
`--config` overrides, because `--isolated` forbids a file. They are pyflakes (F), the pycodestyle
errors (E4, E9 and the statement rules of E7) and a few bugbear rules. The style nags E731 and E741
are left out. Listing the rules is needed: this ruff ignores an `ignore` of E741, so `select` is
explicit.

The builtins, so that a solution's use of a name is not reported as undefined (F821), are the
harness's globals: the names its prelude defines (`PRELUDE_NAMES` in `ruff.rs`, including the 99
names of `from typing import *`), and `ListNode` and `TreeNode`. `PRELUDE_NAMES` is typed out, but
`tests/ruff.rs` runs the prelude of `harness.py` on the bundled Python and fails if the two lists
differ. Any other undefined name is still reported.

ruff never runs the code, so it needs no sandbox, only the 10 s limit (`TIMEOUT`) and the bundled
binary, offline. It runs outside the scheduler: a check is one small process, so the worker limit
does not count it.

- A diagnostic's `range` and each fix edit's `range` are **UTF-16 code units**, `to` exclusive,
  which is what CodeMirror counts. ruff's positions are 1-based rows and character columns;
  `Index` converts them, so a character outside the Basic Multilingual Plane is two units. As ruff
  does, it ends a row at `\n`, `\r\n` or a lone `\r`, and starts column 1 of the first row after a
  leading byte order mark (still one unit of the offset).
- Code that does not parse is a diagnostic with the code `invalid-syntax` from `check`, and
  `Error::Syntax` from `format`, which the API answers as 422 `syntax_error`.
- A fix's edits all refer to the code as it was: apply them last first, from the same text.
- ruff's `applicability` is kept as a string (`safe`, `unsafe`, `display_only`). The editor should
  offer only `safe` ones as quick fixes.

Tests: `tests/ruff.rs` (the positions, the fix of an unused import, the builtins, the rules,
idempotence over a fixed corpus and over generated programs) and the offset unit tests in `ruff.rs`.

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
                 (a design problem's last is its calls)
```

**In the sandbox** (the pipeline, below, does this). The sandbox spawns the process itself from a `Job`, in a box that is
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
   - **Only the process the judge started writes results.** The harness records its pid, and a
     process the solution forks (`os.fork`, at the top level or in the method) carries on in the
     harness's code after the fork. It ends with `os._exit(0)` before writing anything: as the
     method returns or raises, once the solution has loaded, and in the writer itself, so it runs
     no further case and none of the parent's buffered output or `atexit` hooks run twice. An
     at-fork hook also closes the moved descriptor in the child, so a child does not inherit it; a
     fork through libc skips that hook but meets the pid check. The hook closes only the inherited
     descriptor: a child that goes looking can reopen it through `/proc/<parent>/fd` and forge a
     line, the same deliberate cheat as above, which the parent could do itself. A child's exit
     status is what a plain Python process's would be (0 when it returns, 1 when it raises, the
     code of a `SystemExit`), and the harness binds `os.getpid` and `os._exit` before the solution
     loads, so replacing them changes nothing. Forking is not
     prevented, and a solution that forks is
     judged on the first process's answer: Two Sum that forks, waits for its child and returns the
     right pair is `accepted`. A child that forges a line anyway (forked through libc, it finds the
     descriptor still open and writes to it) gives a case a second line, which is
     `internal_error`, as when the process forges a line and then returns: lines are never merged.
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
     `tests/harness_speed.rs` holds it under twice, in CPU time (a wait for a CPU is not the
     cache's): the bound is 3 times on a machine with no CPU to spare, and stays 2 under
     `MORECODE_REQUIRE_TIME_BUDGETS`. A bounded or `typed` `lru_cache` is the standard library's
     pure-Python one: deep too, but about four times slower per call than C.
   - **Recursion through a C-level call** stays capped by CPython 3.12's C recursion limit, whatever
     the recursion limit and the stack: through `__init__` or other dunders, `sorted(key=…)` or
     `any(dfs(c) for c in …)` at about 3,300 levels, through `sum(map(dfs, …))` at about 5,000
     (the figures move with the shape of the call). Past it the case raises `RecursionError`; it
     does not crash. An explicit stack or a plain loop has no such cap.
3. Compiles `solution.py` (what `py_compile` does). A syntax error is one `syntax_error` line and the
   run ends; so is code nested too deeply for the compiler (a 200,000-term `1+1+…`), as a
   `RecursionError`.
4. Runs `solution.py` as the module `solution`, after a prelude: `ListNode`, `TreeNode`, `Node`
   (see [Node identity](#node-identity)), `from typing import *`, the modules `bisect collections functools heapq itertools math operator
   random re string`, and `bisect_left bisect_right insort Counter OrderedDict defaultdict deque
   cache cmp_to_key lru_cache reduce heapify heappop heappush heappushpop heapreplace nlargest
   nsmallest accumulate combinations permutations product ceil floor gcd inf isqrt sqrt`. The lint
   (`ruff.rs`, "Lint and format") treats these names as defined, and a test keeps the two lists equal.
   If its top level raises, or it lacks the class or the method, that is one `load_error` line and
   the run ends.
5. For each case: decodes the arguments (`ListNode` from its values, `TreeNode` from level order,
   the node-identity types as in [Node identity](#node-identity)), creates a new instance of the class, calls the method between two reads of the CPU
   clock (`Stopwatch`, [Metrics](#metrics)), encodes the return value and, if asked, the arguments after the call, and writes the line.
   While the case runs, `sys.stdout` and `sys.stderr` are per-case buffers.
   - **A design problem** (`content.md`, "Design problems and round trips"): decodes the
     constructor's arguments, creates the instance, then makes each call of `calls` on it in order,
     decoding its arguments by the method's parameter types and encoding its result by its return
     type (`null` for `None`, whatever came back). `output` is the list of results. `time_ns` is the
     constructor and the calls alone, each between two reads of the CPU clock. An exception
     names the call it came from: `message` ends with `(in call 6, top())` and the traceback starts
     with `In call 6, top():`; a result that cannot be written is an `OutputError` naming it (`the
     result of call 2, get(1), is a set, …`).
   - **A round trip**: creates two instances, calls the encoding method on one with the decoded
     argument and the decoding method on the other with what came back; `output` is what decoding
     returned, encoded by the argument's type. An encoded value that is not of the signature's
     return type is an `OutputError` (`encode returned a list, where the signature says str`); an
     exception names the method it came from (`(in decode, given what encode returned)`).
6. Flushes the process's stdout and stderr (ignoring a stream the user replaced or closed) and exits
   with `os._exit(0)`, so threads and `atexit` hooks of the user's do not outlive the cases.

**Inside the sandbox** the user's code also meets these, which the harness does not change:
`/dev/shm` is read-only, so `multiprocessing` locks and queues fail to create their semaphores; and
Python ignores `SIGXFSZ`, so writing past the file-size limit is an `OSError` (`[Errno 27] File too
large`) in the user's code rather than a killed process.

### The fd 3 protocol

UTF-8, one JSON object per line, each ending in `\n`; strict JSON (no `NaN`), no lone surrogates.
`harness::Report::parse` reads it; serializing a `CaseResult` gives back its line. `Line::parse`
reads one line alone, for a reader taking them as they arrive (the pipeline); it leaves checking
their order to that reader.

**A case line** (`case` is the index in `cases.json`, from 0; lines come in order):

```json
{"case":0,"status":"ok","output":[0,3],"after":[[3,8,11,4],7],"time_ns":2140,"stdout":"","stdout_truncated":false,"stderr":"","stderr_truncated":false}
{"case":1,"status":"exception","type":"ZeroDivisionError","message":"division by zero","traceback":"Traceback (most recent call last):\n  File \"solution.py\", line 5, in f\n    return 1 / 0\nZeroDivisionError: division by zero\n","time_ns":3051,"stdout":"","stdout_truncated":false,"stderr":"","stderr_truncated":false}
```

| Field | When | What |
|---|---|---|
| `case` | always | the case's index |
| `status` | always | `ok` or `exception` |
| `output` | `ok` | the return value, canonical JSON for the return type; always `null` when the return type is `None` (whatever came back is ignored). For a design problem, the list of the calls' results; for a round trip, what decoding returned |
| `after` | `ok`, when asked | the arguments after the call, one per parameter, encoded like `output`; asked for by `Harness::for_problem` when the checker is `in-place` or `custom` |
| `rejected` | `ok`, when the harness rejects the answer itself | why: a returned copy shares a node with an argument, or a returned `TreeNode in <param>` is not a node of that tree ([Node identity](#node-identity)); `output` is still written, or `null` when it cannot be |
| `type`, `message`, `traceback` | `exception` | the class name, `str(exc)`, and the traceback trimmed to frames in `solution.py` (the innermost 50, with a count of the rest) and the exception line, cut at 64 KiB; for an `OutputError`, just `OutputError: <message>` |
| `time_ns` | always | the call alone, in ns of CPU time; for an exception, until it raised |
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
affected. That is a `set` or another object where no list is due, a linked list with a cycle (but
for a `CyclicListNode`, which writes it), a tree with a cycle or a shared node, a graph whose values
are not 1 to n, a random pointer that leads out of its list, a node without `.val`, an `int` outside `-2**63 ..= 2**64 - 1` (so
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

**A result too large to write.** Writing a case's line takes copies of its output (the JSON text,
its UTF-8 bytes), which an address-space limit can refuse after the method returned. The harness
catches that `MemoryError`, drops the result, and writes the case as an `exception` of type
`MemoryError` ("out of memory while writing the result"), as if the method had raised it.

**A last line without its newline** was cut off mid-write (the process was killed, or fd 3 went past
its limit): `Report::parse` drops it and sets `Report::cut_off`, and keeps every complete line
before it. `RunOutput::report` also sets `cut_off` when fd 3 went past `results_limit` at a line's
end. Any other line that is not this format is a `ProtocolError`.

### Node identity

The types of [`content.md`](content.md#node-identity) that carry which node is which. The harness
builds them for the method and writes them back as their canonical JSON:

| Type | The method gets | Written back |
|---|---|---|
| `CyclicListNode` | a `ListNode` chain whose tail's `next` is the node at `pos` | walking `next` until a node comes back: the object with that node's index as `pos`, or the array when the walk ends |
| `RandomListNode` | `Node(x, next=None, random=None)` nodes, `random` set from the indices | `[[val, random], …]`, `random` as the index of its node in the list; a cycle in `next`, or a `random` that leads to a node of neither the list nor the input, is an `OutputError` |
| `GraphNode` | node 1 of `Node(val=0, neighbors=None)` nodes, `neighbors` a list | the adjacency list of every node reached from the returned one, by its value; values not 1 to n, each once, are an `OutputError` |
| `TreeNode in <param>` | the node of that argument's tree with the value written (found after every other argument is built) | the node's `.val`, `null` for `None` |

`Node` is the graph's class in a problem whose signature uses `GraphNode`, the random-pointer
list's otherwise (a signature cannot use both). A solution that defines its own `class Node` uses
its own: nodes are read by their attributes (`val`, `next`, `random`, `neighbors`).

**What the harness rejects.** Every node it builds for a case's arguments is kept alive until the
case's line is written, so no node the method makes can take the `id` of one of them. While the
**return value** is written (not `after`):

- any `RandomListNode` or `GraphNode` node in it that is a node of the arguments rejects the answer:
  "the returned list shares nodes with the input list", "node 1 of the returned list has a random
  pointer to a node of the input list" (written as that node's index in the input), "the returned
  graph shares nodes with the input graph". These types are only ever returned as copies (Copy List
  with Random Pointer, Clone Graph), so returning the input, or a copy that points into it, fails;
- a returned `TreeNode in <param>` that is not one of the nodes the tree had when the case began
  rejects it: "the returned node is not a node of the tree argument" (a new `TreeNode(6)` where the
  tree's node 6 is due).

A rejected answer is the case line's `rejected` reason, and the pipeline makes it a
`wrong_answer` with that message without asking the checker; a rejected answer of the reference,
deriving an expected value, leaves the case without one (`internal_error`). When the shared value
cannot be written either (half a clone whose values repeat), `output` is `null`.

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

**A design problem** compares each call's result with the expected one, exactly or, with `float`,
within the tolerance; it fails at the first call that differs. **A round trip** applies its checker
to what decoding returned and the case's `expected`, which is its argument.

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
| design | `call 4, getMin(): expected -3, got -2`: the call, from 1, then the reason above for its result |
| round trip | `deserialize(serialize(root)) is not root: expected 3 items, got 2` |

An item quoted by `unordered-nested` is as it was written, not as sorted.

### Running `check.py`

The `custom` checker does not start processes itself. It builds a `CheckJob` and hands it to the
caller's `CheckRunner`, which owns the isolation and the limits: the judge runs it in the sandbox
(D6), and the crate's tests run it with the bundled Python directly, on trusted fixtures.

| `CheckJob` | What the runner does |
|---|---|
| `files` | writes `check_driver.py` and `check.py`, by name, into a directory of their own |
| `args` | runs the bundled Python there with `-I -B check_driver.py` (`… check_driver.py expected` to derive an expected value) |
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

`check::derive_expected(problem, args, observed, runner)` is the driver's other mode, for the
problem's optional `expected(args, after, returned)` (`content.md`): `args` are the case's, and
`observed` what the **reference solution** did with them. The request is
`{"args": [...], "after": [...], "returned": ...}` and the line is
`{"verdict": "expected", "value": ...}`, or `error` when `expected` raised or returned something
strict JSON cannot hold. Non-finite floats arrive as floats, as for `check`.

## Sandbox

`morecode_judge::sandbox` runs one untrusted command and reports how it ended. `Sandbox::detect()`
runs once at start-up: it removes the run folders that dead servers left behind, then tries each
layer for real by running a small job through it (the separate uid included: the job checks it is
not root). `Sandbox::run(&Job)` then uses every layer that worked. `morecode doctor` prints what
`detect()` found, with the reason for each missing layer, and exits non-zero when the sandbox is
degraded.

### Layers

| Layer | What it does |
|---|---|
| bubblewrap | New user, PID, network, IPC, UTS and (when possible) cgroup namespaces; `--disable-userns` where supported; `--die-with-parent`, `--new-session`, `--cap-drop ALL`, `--clearenv`, `--seccomp` (the filter below). `/usr` and the job's `read_only` paths (the bundled runtime) are bound read-only at the same paths; `/bin`, `/lib*` and `/sbin` are recreated as the host's symlinks or bound read-only. `/box` is a fresh tmpfs (`--size`, from bubblewrap 0.10) and the working directory. `/dev` and the root are remounted read-only after every mount, so `/box` is the only writable path. No `$HOME`, no `/tmp`, no `/etc` but `ld.so.cache`. |
| cgroup v2 | A `systemd-run --user --scope -p Delegate=yes` per run, through a keeper (below). The payload's `run` leaf gets `memory.max`, `memory.swap.max = 0`, `memory.oom.group = 1`, `pids.max` (64) and, where `cpu` is delegated, `cpu.max = 100000 100000` (one core; see [Without the cpu controller](#without-the-cpu-controller)). The scope's own properties (`MemoryMax`, `MemorySwapMax=0`, `TasksMax`, `CPUQuota=100%`) are a backstop a little above them. Needs Linux 5.14 for `cgroup.kill`. `memory.peak` is Linux 5.19: before it the peak is sampled ([Without memory.peak](#without-memorypeak)). |
| rlimits | Always: `RLIMIT_CPU` (the CPU limit rounded up to whole seconds, `SIGXCPU`, then `SIGKILL` a second later), `RLIMIT_FSIZE` (16 MiB: a bigger file gets `SIGXFSZ`) and `RLIMIT_CORE = 0`. The kernel fires `RLIMIT_CPU` on its tick-sampled process clock, so on a VM with steal time the precise CPU time `wait4` reports can be well short of the limit (about 0.85 s for 1 s); the verdict is still the CPU limit. Without the cgroup, also `RLIMIT_AS` at twice the memory limit, a backstop that makes allocations fail. |
| system call filter | Always, on x86-64 and AArch64 (`sandbox/seccomp.rs`): `keyctl`, `add_key`, `request_key` and the three `io_uring` calls fail with `ENOSYS`, and a call of another ABI (32-bit, x32) kills the process. bubblewrap loads it just before the payload; without bubblewrap the child loads it in `pre_exec`, after `no_new_privs`. The child also joins a fresh, empty session keyring: the inherited one links the user's own keyring, whose keys a payload could otherwise read. |
| separate uid | Only in a container (`/.dockerenv` or `/run/.containerenv`), for a server that is root or holds `CAP_SETUID`, `CAP_SETGID`, `CAP_CHOWN` and `CAP_KILL` (the [Docker image's](desktop.md#the-docker-image) is the second), when a smoke run proves it can switch uid and there is no cgroup layer (the scope belongs to the server's user manager and keeps its uid). Each run takes a free uid of 60000-60999, held by a lock file in `$TMPDIR/morecode-uids` so two servers never share one, with no supplementary groups, `RLIMIT_NPROC` at the task limit and the death signal set again after the switch (changing uid clears it). Before a uid is used and after every run, every process of that uid is killed (`kill(-1)` from a child holding that uid), so nothing a run started outlives it, `setsid` or not. The run, and the helper that kills, give up every capability after the switch: the kernel keeps them when the server's uid is not 0, and with `CAP_KILL` that `kill(-1)` would reach the server too. After the kill, everything the uid owns in the run folder, `/tmp`, `/var/tmp`, `/dev/shm`, `/dev/mqueue` and `/run/lock` is removed (a `find` run as that uid), so no later run finds it and a folder it locked does not stay. That removal has 30 s, so that a huge or very deep tree does not hold a judge worker: past it the `find` is killed and what remains stays, the run folder included. |

The level follows what `run()` applies: **full** with bubblewrap and the cgroup, **container** with a
separate uid (which never comes with the cgroup), and **degraded** otherwise, which the server must
show as a warning. The warning (`Detection`'s `Display`) says what a degraded run is exposed to. A
degraded run still uses whatever layers work: bubblewrap without the cgroup keeps the filesystem and
network isolation but has no memory counter, no task limit and only per-process CPU limits.

What a run **without bubblewrap** (cgroup alone, or rlimits alone) does not protect, since the payload
runs as the server's own user in the server's namespaces: every file that user can read or write
(the database included), the environment and command line of every process of that user (the
server's too, through `/proc/<pid>/environ`), signals to those processes, the network and the host's
abstract Unix sockets (a session bus, an X server), and, with the cgroup alone, the payload's own
`run` leaf, whose limits it may be able to rewrite since the scope is delegated to its user. With
rlimits alone a process that leaves the session (`setsid`) survives the run.

With the cgroup alone, the payload can also reach the keeper (below) and the rest of its scope. What
that can and cannot do:

- Its wall-clock limit holds and no process is left in the scope, but for what is listed under
  "What remains" below: the server watches the clock itself and, however the run ends, writes
  `cgroup.kill` on the **scope** (not only the `run` leaf) and waits for it to empty before `run()`
  returns, lifting whatever it throttled or locked inside the scope (below) until it has. That takes
  tens of milliseconds, a few hundred on a machine with no CPU to spare. A signal to its own process
  group reaches only the payload, which has a session of its own.
- It can outlive `cgroup.kill` alone: a process whose main thread ended with the `exit` system call
  (not `exit_group`) lives on in its other threads, and the kernel (seen on Linux 7.2) signals only
  the ended leader. So while the scope is populated, the server also `SIGKILL`s every process and
  thread still listed in its `cgroup.procs` and `cgroup.threads`. It signals each through a pidfd,
  and only if the id is still listed once the pidfd is open, so an id that a process outside the
  scope took over is never signalled. It holds 64 pidfds at a time, however many are listed: a
  payload that raised its `pids.max` may list more than the server may open files.
- It can end, stop or confuse its keeper (by signal, or by writing on the keeper's descriptors
  through `/proc`). That ends the run as the payload's own doing, never as `internal_error`: a
  keeper that ends or garbles its reports ends the run as `SIGKILL` would (`runtime_error`), one
  that stops reporting meets the wall-clock limit (`time_limit`). A forged `exit` line ends the run
  with that code, which the payload could have exited with anyway. The server's memory, which no
  cgroup bounds, holds at most the keeper's three reports of at most 8 KiB each, however much the
  payload writes: a line with no end is given up after 8 KiB, and a report that cannot follow the
  ones before it (a second `started`, anything after `exit`) is garbled too. Either ends the
  reader, so the channel it fills (three places) is never full and the reader never waits on the
  server.
- It can `chmod` any file or directory of its scope, which belongs to its user (cgroup v2 refuses
  to rename them). That would refuse every later open, the server's included, so the server opens
  every file it needs once the payload runs (`cgroup.kill`, `cgroup.events` and `cgroup.freeze` on
  the scope, the counters of `run`) before `go`, and reaches them only through those descriptors:
  a mode is checked when a file is opened, not when an open one is read or written. The keeper
  holds the `cgroup.kill` files its cleanup needs the same way. Once the scope is killed, the
  server puts back the modes it saw at `go`, and if it changed any it freezes and thaws the scope,
  so systemd reads `cgroup.events` again and removes the empty scope.
- It can make cgroups in its scope, and a search for its killed processes looks at each of them:
  60,000, made in about 2 s, held a run up to 2.3 s past its wall clock. No solution makes a cgroup, so a run whose scope holds more than 256 is ended on the
  spot, as a `SIGKILL` (`runtime_error`). The server reads the count from the scope's `cgroup.stat`,
  which the payload cannot write, every time it looks at the clocks, so a few hundred more at most
  are made before the kill. The search stops when the server gives up on the scope (10 s), whatever
  is left to look at.
- What it leaves in its scope is removed on a thread of the server's own, once the scope is empty
  and after `run()` has returned: every cgroup below the scope, deepest first, each one unlocked.
  systemd gives up for good on a scope that holds a cgroup it cannot enter (one the payload locked),
  or a chain of a hundred, and its unit goes with the scope's directory left behind. So the server
  removes the directory itself if it is still there 5 s later. Removing it before systemd has seen
  the scope empty would leave its unit active, with no cgroup. A server that stops within those 5 s
  leaves the empty directory.
- It can throttle any cgroup of its scope, or one it makes below it (`cpu.max` at a thousandth of a
  core, `cpu.weight` 1, `cpu.idle`, a low `memory.high`, `io.max`). A killed process acts on its
  `SIGKILL` only when it runs, so the scope would take minutes to empty. Every 20 ms while the
  scope is populated after the kill, the server walks the scope, every cgroup below it that holds a
  process, and the cgroups above those. The walk holds one descriptor at a time, down by name and
  back by `..`, so no depth of nesting runs it out of descriptors. An empty cgroup is never
  entered, and the walk stops once the scope is empty. In each cgroup it visits, it kills what is listed (above), then lifts whatever
  is set of these:
  - `cpu.max`: back to one core (`100000 100000`) on the scope, which bounds every cgroup below
    it, so a process the kill missed never gets more; below the scope, to one core where it
    allows less.
  - `cpu.weight` to 100, `cpu.idle` to 0, `cpu.uclamp.max` and `memory.high` to `max`, and every
    `io.max` device to `max`.

  Only what is set is written: a write of `cpu.max` checks the limits of every cgroup below it, so
  writing every level of a deep chain would cost the square of its depth. The walk gives every
  directory mode 0755 before it enters, lists or leaves it, whatever its mode was: a directory that
  is readable but not searchable (0400, 0600) opens, then refuses everything inside it. It unlocks a
  file the payload `chmod`ed before writing it. A cgroup it cannot enter is skipped, and a parent it
  cannot reach by `..` is reached again from the scope, so one subtree never ends the walk of the
  rest.

  A killed process runs no more of its own code, but it completes the system call it is in,
  so a `chmod` or a write of `cpu.max` in flight at the kill can land after a walk. A process the
  kill missed can do the same until a walk reaches it. Both are why the server puts back the
  modes and walks again every 20 ms, and puts back the modes once more when the scope is empty.
  `cpuset` needs nothing: it can only narrow a cgroup to CPUs the scope may use, which still run;
  nor does `memory.max`, which a dying process may exceed.
- It can turn the controllers off for the scope's leaves (`-memory -pids` in the scope's
  `cgroup.subtree_control`). The `run` leaf's limits and counters then vanish and the scope's
  backstop is the limit; the server holds the scope's `memory.events` and `memory.peak` too
  (`memory.current` [without `memory.peak`](#without-memorypeak)), so an out-of-memory kill there
  still ends the run `MemoryLimit`, with the scope's peak.
- What remains: a process it moves into the scope's `keeper` leaf (or a cgroup of its own below the
  scope) leaves the `run` leaf's memory, task and CPU-time limits, though the scope's backstop and
  the wall-clock limit still hold. It may also raise those limits, the scope's included, and
  thousands of processes then take the kernel a while to end once they are killed: with 6,000 the
  run returned 0.6 to 2.4 s past its wall clock. A process it moves out of the scope altogether (the user owns the
  user manager's whole tree), or a unit it asks the user manager to start, is out of the server's
  reach and survives the run; so does anything it arranges through the user's files. For the same
  reason it can throttle a cgroup above its scope (`app.slice`, or the server's own), which the
  server does not lift: the killed processes then outlive the 10 s the server waits, and the run is
  an `Err`. If the server dies, it can keep the keeper's helper from cleaning up, and its processes
  then survive ([#143](https://github.com/anydagorg/morecode/issues/143); see "When the run ends, or
  the server dies"). Only bubblewrap closes these.

In a container with a separate uid, the container is what stands between the payload and the host,
and **the payload still shares its network**: it can reach whatever the container can, the server's
own port included (which asks for the token). The start-up warning says so. While it runs, what it
puts in a folder anyone may write (`/dev/shm`; `/tmp` too, in an image that leaves it open) can be
seen by a run beside it, and System V shared memory is not cleared.

### Without the cpu controller

The cgroup layer needs the `memory` and `pids` controllers and is refused without either. `cpu` is
used when the scope has it and gone without when it has not, which is the case on a **stock Ubuntu
22.04**: its systemd (249) ships `user@.service` with `Delegate=pids memory`. Nothing has to be set
up there; the sandbox is `full`. What is missing is said on the first line of `morecode doctor`, which
`/api/machine` gives too (`sandbox.report`), and on the cgroup layer's line:

```
sandbox: full; no cpu controller, so the cgroup does not hold a run to one core (its CPU time is still limited)
  cgroup v2     yes  systemd-run --user scope with memory and pids delegated, but not cpu
```

The CPU time limit does not come from that controller: `cpu.stat`'s `usage_usec` is in every cgroup,
so the server still kills the whole payload at the limit, and `RLIMIT_CPU` is still set on each
process. The scope's `CPUQuota=100%` is ignored. What is lost is `cpu.max`'s hold on one core: only
the affinity the caller pins the run to (`Job::cores`) is left, and the code can widen it, so a
payload with several processes or threads can use several cores until its CPU time runs out.

To give a user manager the controller anyway, put `Delegate=cpu memory pids` under `[Service]` in
`/etc/systemd/system/user@.service.d/delegate.conf` and restart the machine; `morecode doctor` then
says `cpu, memory and pids delegated`. CI's runners have the same file.

`detect()` names the setting that blocks bubblewrap: Ubuntu's
`kernel.apparmor_restrict_unprivileged_userns = 1` (24.04 and later), `kernel.unprivileged_userns_clone = 0`
or `user.max_user_namespaces = 0`. With AppArmor's, it also names the server's binary and its
AppArmor label (`/proc/self/attr/apparmor/current`), and adds a `hint:` line after the layers, in
`doctor`, the server's start-up warning and `/api/machine`'s report. AppArmor allows user namespaces
only to a program a profile names by its path, which is sound only for a path no user can write
([the .deb's profiles](desktop.md#the-sandbox-on-ubuntu-2404-and-later)), so the hint is one of:

- the .deb's server, `/opt/MoreCode/resources/morecode`, still `unconfined`: its profile is not
  loaded, and the command that loads it;
- the AppImage's (its binary is under `$APPDIR`): the path is one any user can create, so nothing can
  allow the AppImage alone; use the .deb;
- under another profile: that profile does not allow them;
- any other binary: what a profile would need, and where the .deb's is.

No hint lifts the restriction for the whole machine. bubblewrap before 0.10 (Ubuntu 24.04 ships 0.9) has no `--size`,
so `/box` is then bounded only by memory: with the cgroup, `memory.max` counts the tmpfs pages the
payload writes; without it, nothing does.

### Without memory.peak

`memory.peak` is Linux 5.19. Before it, as on Ubuntu 22.04's original 5.15 kernel, the server reads
`memory.current` while it watches the run, and once more when the run ends, and takes the most it
saw. It then looks every 1 ms instead of every 5 ms, and checks the CPU time, the task count, the
clock and [`Hooks::stop`](#what-the-caller-can-do-during-a-run) at the same rate. The memory limit
is the cgroup's own and is unaffected. Both files are read through descriptors opened before `go`:
the `run` leaf's and, once the payload has turned the memory controller off for it, the scope's.

The sampled figure is a **lower bound**: memory taken and given back between two looks is missed.
On a 5.15 VM, 64 MiB allocated and freed at once read within 1 MiB of it at 1 ms, and as much as
6 MiB short at 5 ms. A run's `memory_bytes` takes the empty harness's peak off, sampled in the same
way, so it can be off in either direction by what a look missed. A run in which nothing was seen has
no peak rather than 0.

### Environment

Nothing of the server's environment reaches the payload, nor any process it can see. Every command
the sandbox starts begins with an empty environment: bubblewrap gets none and sets the payload's
with `--setenv`; `systemd-run` gets only `PATH`, `XDG_RUNTIME_DIR` and `DBUS_SESSION_BUS_ADDRESS`,
which it needs to reach the user manager, and the keeper starts the payload through `env -i`, so
bubblewrap, which is PID 1 in the payload's namespace with a readable `/proc/1/environ`, has none
either. The payload's environment is `PATH=/usr/bin:/bin`, `HOME` and `TMPDIR` (`/box`, or the run
folder without bubblewrap), `LANG=C.UTF-8`, then the job's own variables.

`/proc/1/cmdline` under bubblewrap shows bubblewrap's command line: the run folder's path (which holds
the server's pid), the runtime's path, the box file names, the variables above and the payload's
arguments. None of it is secret.

### The keeper

systemd removes an empty scope at once, which would lose `memory.peak` before the server reads it.
So the scope's first process is a small `sh` script, the keeper, that stays until the server lets
it go:

1. The keeper (given `systemd-run`'s path, its `--expand-environment=no` where it has one, and the
   reaper below as its first three arguments) makes `keeper` and `run` leaves in its scope, moves
   itself into `keeper`, opens the `cgroup.kill` of `run` and of the scope on fds 7 and 8, and
   reports `cgroup <path>` on fd 4.
2. The server checks that `memory` and `pids` are delegated, enables them for the leaves (and `cpu`
   if it is there), writes the limits into `run`, and writes `go` on fd 5. A cgroup file that
   answers `EBUSY` is retried for up to 100 ms: the keeper's `mkdir` still counts in the scope for a
   few milliseconds after it exits, and the kernel will not enable controllers until it is gone.
3. The keeper moves a subshell into `run`, reports `started`, and `exec`s `setsid -w`, `env -i` and
   the payload (bubblewrap) with fds 4, 5, 7 and 8 closed: the payload has a session and a process group
   of its own, so a signal it sends to its group never reaches the keeper. When it ends, the keeper
   reports `exit <status>`.
4. The server reads `memory.peak` (or takes its [samples](#without-memorypeak)), `memory.events`
   (`oom_kill`), `cpu.stat` (`usage_usec`) and `pids.peak`, writes `cgroup.kill` on the whole scope (the keeper, the payload, and whatever either
   left in any of the scope's cgroups), puts back the modes, and `SIGKILL`s the keeper (its own
   child, not yet reaped, in case the payload moved it out of the scope). It waits for the scope's
   `cgroup.events` to say `populated 0` (or for systemd to have removed it). Every 20 ms meanwhile
   it puts back the modes, and kills what is listed and lifts the throttles in every cgroup that
   still holds a process (see "Sandbox"). Then it reaps the keeper. The scope comes first because
   a throttled keeper cannot end until something lifts its throttle. A scope that does not empty
   within 10 s, or a keeper that outlives its `SIGKILL` as long, is a sandbox failure, and `run()`
   then waits at most another 10 s for the keeper before it returns the error.
5. After `run()` returns, a thread of the server's removes the cgroups below the empty scope and
   leaves the scope to systemd, or removes its directory if systemd gave up on it (see "Sandbox").
   A scope still populated then (an error ended the run) is killed and lifted for up to another
   minute first.

While the payload runs, the server checks the wall clock, `cpu.stat` and the number of cgroups in
the scope every 5 ms (1 ms [without `memory.peak`](#without-memorypeak)); at any of their limits, or
when the caller stops the run, it goes straight to step 4. A keeper that ends or garbles its
reports before `exit` also goes to step 4, and the run ends as `SIGKILL` would; under bubblewrap,
where the payload cannot reach its keeper, it is a sandbox failure instead. End of file on fd 5
(the server died) makes the keeper's helper write `cgroup.kill` on `run` (fd 7), then leave the
scope: it runs the reaper through `systemd-run --user --scope` (unit `<scope>-reaper`), which keeps
fd 8. The reaper writes `cgroup.kill` on the old scope first, which ends the helper and everything
else in it but a process whose main thread has ended; then it puts back every mode
(`chmod -R u+rwX`). In every cgroup of the scope, once, it `SIGKILL`s each id in `cgroup.procs`
and `cgroup.threads` with `kill`, by number, and lifts the throttles as the server does (writing
each one). Then it freezes and thaws the scope, so systemd reads `cgroup.events` again and removes
it. If `systemd-run` fails (the user manager is going away), the helper falls back to putting back the modes systemd needs (`u+rwx` on
the scope and its leaves, `u+r` on `cgroup.events`) and then writing `cgroup.kill` on the scope,
which ends the helper too; a process the payload left outside `run` can lock them again in between.

Every file the server reads or writes once the payload runs is opened before `go` and reached only
through its descriptor, so a payload that `chmod`s its scope cannot refuse the server (see
"Sandbox" above). `setsid` is util-linux's, at `/usr/bin/setsid`; the cgroup layer's smoke run at start-up fails
without it.

`systemd-run` is given `--expand-environment=no` where it has the option: since systemd 254 a
scope's command line has `${NAME}` and `$$` expanded by default, which would put the server's
environment into the payload's arguments.

### When the run ends, or the server dies

| Mode | After the run | If the server dies |
|---|---|---|
| cgroup (with or without bubblewrap) | `cgroup.kill` on the scope, then `SIGKILL` to every process and thread still listed in it, and the server waits for it to empty: nothing in the scope survives, or the run is an `Err` (without bubblewrap, a payload that throttled a cgroup above its scope) | fd 5 closes and the keeper's helper kills `run`, then starts the reaper, which from a scope of its own writes `cgroup.kill` on the scope and lets systemd remove it. With bubblewrap nothing survives. Without bubblewrap the payload can stop this, and what it left in the scope (outside `run`, or everything) survives the server: it can kill the keeper's helper, hold fd 5 open through `/proc`, throttle its scope, which starves the helper (it runs in the same scope; nothing was killed four minutes later), or set the scope's `pids.max` so low (1) that the helper cannot fork `systemd-run` and the reaper never starts. Only a reaper started outside the scope before `go` would close this; [#143](https://github.com/anydagorg/morecode/issues/143) tracks it |
| bubblewrap alone | the PID namespace ends with bubblewrap | `--die-with-parent` and the death signal end bubblewrap, and with it the namespace: nothing survives |
| separate uid | every process of the uid is killed | the payload's first process gets `SIGKILL`; a process it moved out of its session lives on until that uid is next taken |
| rlimits alone | its process group is killed; a process that left the session survives | the payload's first process gets `SIGKILL`; nothing else does |

The death signal fires when the thread that called `run()` ends, so that thread must wait for the
run, as `run()` does.

A process that survives can no longer hang `run()`: stdin is written without blocking, and the
writer stops when the payload has ended; the output readers wait at most a second in all for their
end of file once the payload has ended, then stop.

### Run folders

Each run writes its box files (`0444`) into `$TMPDIR/morecode-run-<server pid>-<random>`, `0700`, and
removes it afterwards. bubblewrap binds the files read-only into `/box`; without bubblewrap the
folder is the payload's working directory. With a separate uid the folder stays the server's, given
to the run's group with the sticky bit (`1770`): the payload can add files but can neither replace
nor remove its inputs, and no other run can enter. `detect()` removes the folders of servers that
are no longer running (by pid), and only the current user's.

Without bubblewrap the payload can lock its folder: take the permissions off it, or off a folder it
made in it. Both removals (after each run, and of a dead server's folders) go through
`sandbox/remove.rs`, which gives the owner `rwx` back on each directory before emptying it. The
payload may have planted symbolic links, and in the rlimits-only mode a process that left its
session may still be changing the tree, so every step is relative to a directory descriptor, never a
path:

- a directory is opened `O_PATH | O_NOFOLLOW | O_DIRECTORY`: a link is unlinked, never entered;
- its mode is set through that descriptor's `/proc/self/fd` entry (`fchmod` refuses an `O_PATH`
  descriptor and `fchmodat` follows links), so the change reaches that directory and nothing else;
- the walk climbs back through `..` and stops if that is not the directory it came down from
  (device and inode), so a folder moved out of the tree while it is emptied does not take the walk
  with it. It holds at most three descriptors whatever the depth, and no recursion.

What it removes is in the tree, or something the payload moved out of it, which the payload could
have removed itself. A tree that keeps changing is retried a few times, then left; a later server
removes it at start-up. The whole removal also has a 30 s deadline: without the cgroup, a process of
the payload that outlived it can add full folders under new names as fast as the walk empties them,
which no retry count catches, so past the deadline the folder is left in the same way and the judge
worker goes on. The parent is opened `O_PATH`, so a `TMPDIR` that is searchable but not readable
still has its run folders removed.

### Descriptors

The payload gets exactly four descriptors: 0 (stdin, fed from `Job::stdin`), 1 and 2 (captured, each
capped at `Limits::output`), and 3, the results pipe, captured the same way into
`Outcome::results`. In the child, before `exec`, every other descriptor is marked close-on-exec with
`close_range`, so nothing the server opened without the flag leaks. bubblewrap and the keeper pass
fd 3 through; the keeper closes its own copy once the payload ends. bubblewrap reads the filter from
one more descriptor (6 through the keeper, 4 without) and closes it.

`std` reports a failed `exec` on a close-on-exec pipe it makes just before the fork. It cannot land on
3 to 6, where the child places its descriptors: the three stdio pipes, made first, take any free
number below it.

The child setup (`sandbox/child.rs`) holds the sandbox's unsafe code: a `pre_exec` that sets the
death signal (and checks the server has not died already), a new session, places the descriptors,
joins a new session keyring, sets the rlimits, switches uid in a container and loads the filter; plus
`wait4` and the uid kill.

### How a run ends

`run()` returns `Err` for the sandbox's own failures, never for the payload's: a job that cannot run
(the program is not an executable file, is outside `/usr` and the `read_only` paths under bubblewrap,
contains `=`, or a variable name is invalid), a layer that broke, or, without bubblewrap and the
keeper, a failed `exec`. Through bubblewrap or the keeper, an `exec` that fails after those checks
(a missing interpreter or library) ends as `Exited(1)` with a `bwrap: ` line on stderr, or as
`Exited(126 | 127)` from `env`. User code can end the same way on purpose (`os._exit(127)`, a
`bwrap: ` line written to fd 2), so the pipeline does not read a solution's run by its ending: it
runs the empty harness afresh and calls the installation broken only when that fails too (see
"Pipeline").

`Outcome::ending` is, in this order: `MemoryLimit` when `memory.events` counts an `oom_kill`;
`TimeLimit(Wall | Cpu)` when the server killed it at a limit; `Stopped` when the caller's
`Hooks::stop` had it killed; `TimeLimit(Cpu)` for `SIGXCPU`, or
`SIGKILL` with the CPU limit used; otherwise `Signaled(n)` or `Exited(code)`. A keeper that ended or
garbled its reports once the payload had started reads as `SIGKILL` (so `Signaled(9)`, or
`TimeLimit(Cpu)` with the CPU limit used): without bubblewrap the payload is the likely cause, and
the run is read as its doing. It is not the only one: the OOM killer can end the keeper (the scope's
`memory.events` then counts it, so the run ends `MemoryLimit`), and so can `systemctl --user stop`
of the scope, which then gives the solution `runtime_error` for something it did not do. Under
bubblewrap the payload cannot reach its keeper, so there it is the sandbox's failure (`Err`, then
`internal_error`). Through bubblewrap or the keeper, which report a fatal signal n as exit
code 128 + n, such codes read as signals. The CPU
used comes from `cpu.stat` with the cgroup and from `wait4` without it (the payload and every
descendant that was waited for). bubblewrap alone reports the payload's end before reaping it, so
no CPU count reaches the server; there a `SIGKILL` reads as the CPU limit once the rlimit's hard
limit has passed on the wall clock, the earliest it can fire.

`Outcome::usage` has the wall time, the CPU time (`None` only with bubblewrap alone) and, with the
cgroup, the peak memory (a lower bound [without `memory.peak`](#without-memorypeak)) and the peak
task count. With the keeper the wall clock starts at `go` and is checked every 5 ms; without it, it
starts before the spawn and the server sleeps on a pidfd until the payload ends or the wall limit
comes.

### What the caller can do during a run

`Sandbox::run_with(&job, Hooks { stop, results })` is `run` with two hooks, both optional
(`run(&job)` is `run_with(&job, Hooks::default())`):

- **`stop`**, a `&dyn Fn() -> bool`, is asked on the thread that called `run_with`: every 5 ms with
  the keeper (with the clocks), and at most every 10 ms without it (the pidfd wait is cut short).
  Once it says true, the payload is killed as at a limit (`cgroup.kill`; without the keeper its
  process group, before the payload is reaped, so the pid cannot have been reused) and the run
  ends `Ending::Stopped`. The pipeline uses it for a cancel and for Submit's first failure.
- **`results`**, an `mpsc::Sender<Vec<u8>>`, gets fd 3's bytes as the reader takes them, in
  order: exactly what `Outcome::results` keeps, nothing past `Limits::output`. The sender is
  dropped when that reader ends, shortly after the run, which ends the receiver's loop.

`Job::cores(ids)` pins the payload to those CPU ids: the child calls `sched_setaffinity` before
`exec`, and `systemd-run --scope` (which `exec`s into the keeper), the keeper and bubblewrap keep
the mask. Empty, the default, pins nothing. An id past what a CPU set holds is refused by `run`.

### Tests

`crates/morecode-judge/tests/sandbox.rs` runs `sh` and coreutils payloads, and the bundled Python where
a test needs raw system calls, in every combination of layers the machine has. The hostile ones (a
fork bomb, a 128 MiB memory hog against a 32 MiB limit) run only when the cgroup layer that bounds
them is present; the escape tests use `sleep`, which ends by itself. A test that cannot run is
skipped with the reason on stderr, where `cargo test` shows it. `MORECODE_REQUIRE_SANDBOX` makes
skips failures: `full` for a missing bubblewrap, cgroup or rlimits layer, `container` for a missing
separate uid, and either for a missing tool, home folder, runtime or keyring; any other value is an
error. CI sets `full` after installing bubblewrap, lifting AppArmor's user-namespace restriction and
starting a systemd user manager, so `CI passed` exercises every layer but the separate uid, which the
`package` workflow covers.

A test of the sandbox or the pipeline that bounds a time holds it to `tests/load/mod.rs`'s rule:
the strict bound when at least one CPU was idle on average while it was measured (`/proc/stat`),
and always under `MORECODE_REQUIRE_TIME_BUDGETS`, which CI sets; a looser one, still far below what
a regression takes, only when none was. It passes if one of three tries is in budget. In
`sandbox.rs` these are:

| Measured | CPU to spare | None |
|---|---|---|
| a stop from the caller, from the stop to the end of the run | 1 s | 5 s |
| a run that leaves an escaped process holding its input | 1.5 s | 8 s |
| an escaped process holding the output, where it is killed | 800 ms | 5 s |
| the same in rlimits alone, which gives up on the pipes after 1 s | 2.5 s | 8 s |
| the wall time of a CPU hog that ignores `SIGXCPU` (1 s limit) | 10 s | 40 s |

The tests of a payload that attacks its scope (locks, throttles, an ended main thread) have a wall
clock of 1.5 s and must end within 2.5 s of the payload's own start, or 8 s with no CPU to spare.
They count from the time the payload prints, as systemd may take seconds to start a scope on a busy
machine, and they get one try: an attack that holds a run only now and then is a failure. An attack
that is not undone at all holds it for the 10 s the server waits.

The separate uid runs only in a container. `docker/test-sandbox.sh <image>` runs these tests, the hostile
corpus and the pipeline's inside a built [MoreCode image](desktop.md#the-docker-image), as its user with its
capabilities and as root; the `package` workflow does. To exercise the root case alone, build the
tests and run the binary in a container with a recent glibc, the checkout mounted at the same path:

```sh
bin=$(cargo test -p morecode-judge --test sandbox --no-run 2>&1 | grep -o 'target/[^ )]*sandbox-[0-9a-f]*')
docker run --rm -v "$PWD:$PWD:ro" -w "$PWD" archlinux:latest "$PWD/$bin"
```

Docker's own seccomp profile denies `add_key`, so the keyring test is skipped there unless the
container runs with `--security-opt seccomp=unconfined`.

The per-run overhead, the median of 50 runs of `/usr/bin/true`:
`cargo test --release -p morecode-judge --test sandbox -- --ignored --nocapture overhead`. On the
development machine (Arch, Linux 7.3, 12 cores): full 18 ms, bubblewrap alone 3.3 ms, cgroup alone
7.9 ms, rlimits alone 0.5 ms.

## Pipeline

`morecode_judge::pipeline` (`Judge`, re-exported at the crate root) joins the parts: code in,
events out. A server makes one `Judge::new(sandbox, runtime)` and shares it.

```rust
let judge = Judge::new(Sandbox::detect(), Runtime::resolve()?);
let cases = TestCase::all_of(&problem);                       // Submit; a Run passes its own
let request = Request { problem: &problem, code, mode: Mode::Submit, cases: &cases,
                        limits: Limits::new(cpu_time, problem.meta.limits.memory_mb) };
let cancel = CancelFn(move || token.is_cancelled());              // the scheduler's token
let control = Control { cancel: &cancel, cores: ctx.cores() };     // or Control::default()
let summary = judge.run(&request, &control, &mut |event| { /* send it on */ })?;
```

`run` blocks its thread until the run is over (the sandbox's death signal is tied to it). A
request with no case is refused (`Err(Refused::NoCases)`: nothing runs, no event is sent), since
`accepted` on 0 of 0 would say nothing. Otherwise it:

1. **Sends `Started`** at once, so whoever shows the run sees it begin even while the reference
   solution runs.
2. **Prepares the cases.** A case with `expected: None` (a custom case the user gave none) gets the
   reference solution's answer: `reference.py` runs once, in the sandbox with the same limits, on
   all such cases (under `in-place`, the answer is the named argument after the call). A case the
   reference cannot answer (it raised, did not finish, did not load) runs anyway and is reported
   `internal_error` with the reason.
   Under the `custom` checker the reference's answer is not `expected`, which means whatever
   `check.py` reads: right after the reference run, `check.py`'s `expected(args, after, returned)`
   is run on the reference's call of each such case, one sandboxed process per case
   (`check_limits`), and what it returns is the case's `expected`; the case is then judged with
   `check` as usual, and reported with that value. If `expected` raises, returns a value JSON
   cannot hold or does not finish, the case is `internal_error` and the message names the problem:
   the pack's fault, not the user's. A `check.py` without `expected` cannot judge such a case:
   `progress` never lets one be added ([`core.md`](core.md#test-cases)), and a caller that passes
   one anyway gets `internal_error` without the reference being run.
3. **Runs** `harness.py`, `solution.py` and `cases.json` in a fresh box.
4. **Judges each case as its line arrives** on fd 3 (`Hooks::results` streams it; `Line::parse`
   reads one line), with the problem's checker, and sends a `Case` event at once. `check.py` runs
   in the sandbox too (`check_limits`: 5 s of CPU, 256 MiB, 16 MiB of output), so under the `custom` checker the
   cases are judged after the solution's process ends, so as not to take CPU from it and skew its
   times.
   The reader searches only each chunk's new bytes for a newline, so a 100 MiB result line costs
   one pass, not one per chunk; once the verdict is known or the run is cancelled, it counts the
   backlog without judging it.
5. **Submit stops at the first case that does not pass**: the reader sets the stop flag, the
   sandbox kills the run (`Ending::Stopped`), and that case, with its input, output and expected
   value, is the last one sent. Run judges every case the process reaches: the cases share one
   process, so after a limit, a crash or an exit the case it was on is sent with that verdict and
   the cases after it never run.
6. **Asks whether the installation works** when the process exited with a code but 0 or died of
   a signal (before any verdict was known): it runs the empty harness (below) afresh, with the
   same limits. If that fails too, the installation is broken and the verdict `internal_error`
   ("the installation is broken: an empty solution fails too …"); otherwise the ending is the
   solution's. A damaged runtime (no `encodings`, no `threading.py`, no `lib/`) is caught this way,
   and `os._exit(70)`, `os._exit(127)` or a forged `bwrap: ` line stays the user's
   `runtime_error`.
7. **Times a Submit in which every case passed twice more** (`TIMED_RUNS` is 3): the same job,
   nothing judged, on the same cores. The summary's `runtime_ns`, `memory_bytes`, `cpu_time_ns` and
   `wall_time_ns` are those of the fastest execution. A repeat that fails (a limit, a crash, an
   exception) or is cancelled is left out: every case is known to pass. A Run is timed once. With
   `Request::compare`, the reference runs first and is timed beside it, and the verdict comes from
   the two ([Comparison with the reference](#comparison-with-the-reference)).
8. **Sends `Finished`** with the `Summary`, and returns it.

### Verdicts

Serialized in snake_case (`Verdict::as_str`); the passing one is exactly `accepted`.

| Verdict | When |
|---|---|
| `accepted` | exit code 0, no run line, fd 3 complete (not cut off, not past the output limit), exactly one line per case, and every case passed its checker |
| `too_slow`, `too_much_memory`, `too_slow_and_too_much_memory` | as `accepted`, but a Submit cost far more than the reference ([Comparison with the reference](#comparison-with-the-reference)); never a case's verdict |
| `wrong_answer` | a checker said `Fail` (its reason is the case's `message`), or the harness rejected the answer ([Node identity](#node-identity)) |
| `time_limit` | the sandbox killed the run at its CPU or wall-clock limit, whatever the payload did to its process group or its keeper meanwhile (stopped them, left the `run` leaf) |
| `memory_limit` | the cgroup's out-of-memory kill, or `MemoryError` from a case, from writing its result, or from the solution's top level (without the cgroup, the address-space rlimit makes allocations fail where the cgroup would kill) |
| `runtime_error` | a case raised (the traceback is its `message`); the solution did not load (its top level raised, or it lacks the class or the method); the process crashed, exited (`os._exit`, any code but 0, 70 included: the harness's failure code, with the stderr tail in the message) or ended before every case ran, and the empty harness still runs; the payload killed its own process group, or, without bubblewrap, its keeper, or made more than 256 cgroups (read as `SIGKILL`); the results passed the output limit |
| `syntax_error` | `solution.py` does not compile; `Summary::syntax_error` says where |
| `cancelled` | the caller cancelled before the verdict was known |
| `internal_error` | the judge's fault, never the user's: the sandbox failed (`run` returned `Err`); the installation is broken (the run exited with a code but 0 or died of a signal, and the empty harness, run afresh, fails too); fd 3 held something the harness does not write; a checker failed (`CheckError`); a case had no expected value |

A case's verdict is `accepted`, `wrong_answer`, `time_limit`, `memory_limit`, `runtime_error` or `internal_error`. The run's verdict is the process's
own end when it stopped early (a limit, a crash: that outranks a wrong answer before it), else the
first case that did not pass, else `accepted`. The case the process was on when it stopped is sent
with that verdict and no time; the cases after it never ran and are not sent.

### Events

`Event` serializes with an `event` tag, ready for SSE: `{"event":"started","total":3}`,
`{"event":"case","index":0,"verdict":"accepted","time_ns":2140,"input":[[3,8,11,4],7],"expected":[0,3],"output":[0,3],"output_truncated":false,"message":null,"stdout":"","stderr":""}`,
`{"event":"finished","verdict":"accepted","passed":3,"total":3,"runtime_ns":6420,"comparison":null,"not_compared":null,"memory_bytes":131072,"cpu_time_ns":31000000,"wall_time_ns":44000000,"failed_case":null,"error":null,"syntax_error":null,"stdout":"","stderr":""}`.
A compared Submit also sends `{"event":"step","step":"reference"}`, then `solution` before its first
case and `comparing` once every case has passed, as each begins.
`input` is the whole JSON array of arguments and `expected` one JSON value, neither cut short, as
`progress::record_submission` wants them. Under `in-place`, `output` is the argument after the call.
What is sent on is cut, never what is judged: past `REPORTED_KEPT` (64 KiB) of JSON, `output` is a
string of its JSON text cut there with a note of the whole size, and `output_truncated` is true;
`message` is cut at 64 KiB too; a case's `stdout` and `stderr` already are (by the harness), and so
are the process's in `Summary`.

### The state machine

`pipeline/machine.rs` holds the rules and nothing else: it runs no process and reads no pipe. The
pipeline feeds it inputs and sends on the events it returns.

```
          Start / any input            Case(i == next): send Case
 Ready ─────────────────────▶ Running ◀───────────────────────────┐
         send Started            │  │                             │
                                 │  └─ Run(syntax|load): keep it ─┘
   Submit: a case that fails;    │
   Protocol: unreadable line;    ├─ Cancel ─────────────────▶ Finished(cancelled)
   Case(i != next)               │
            ┌────────────────────┘
            ▼                    └─ End(how) ───────────────▶ Finished(by the rules above;
         Decided ── Cancel / End ─▶ Finished(the decided        the case it stopped on is
   (later lines ignored;           verdict, which stands)       sent first)
    the run is stopped)
                                   Finished: every input ignored, nothing sent
```

The pipeline sends `Started` itself, before the reference runs, and builds the machine with
`Machine::started`, which sends no other; the tests build it with `Machine::new` and feed `Start`.
Whatever the inputs and their order, the events are one `Started`, first; cases in order from 0;
and exactly one `Finished` once an `End` or a `Cancel` has come, last. A proptest-state-machine
test (`pipeline/tests.rs`) feeds random sequences of starts, case lines in order and not, passing
and not, run lines, unreadable lines, timeouts, crashes, the memory limit, a broken sandbox and
cancels, and checks that, that Submit sends nothing after a failing case, that the counts add up,
and that feeding the same inputs again gives the same events.

### Metrics

- **Per case**: `time_ns`, the CPU time of the method call alone, so that other work on the machine
  does not count. It is the thread's clock (`thread_time_ns`), which is exact. The process's clock
  also counts the threads a solution starts, but under a CPU limit, which the sandbox sets, the
  kernel moves it only at its timer's ticks (up to 10 ms), and many solutions take microseconds: it
  is used only when it is more than 20 ms ahead of the thread's. Time asleep counts in neither; the
  wall-clock limit bounds it.
- **Runtime**: `Summary::runtime_ns`, the sum of the cases' call times; `None` when no case
  returned. For a Submit in which every case passed it is the fastest of three executions (step 7), so it need not be
  the sum of the `time_ns` the `Case` events carried, which are the first execution's.
- **Memory**: the cgroup's `memory.peak` for the run (sampled from `memory.current` before Linux
  5.19, see [Without memory.peak](#without-memorypeak)) less `Judge::baseline_memory()`, the peak of
  an empty run (the harness loading a `Solution` whose one method does nothing, with no case),
  measured on first use and kept for the `Judge`'s life once measured (a failed measure is not
  kept, and is tried again on the next run). `None` without the cgroup layer, and `None`, never
  the raw peak, when there is no baseline; never negative.
- **The whole process**: `Summary::cpu_time_ns` and `wall_time_ns`, from the sandbox's outcome:
  what the limits count (Python's start-up, loading, every case). `cpu_time_ns` is `None` with
  bubblewrap alone, which reports no CPU time.

### Limits

`Limits { cpu_time, wall_time, memory }` bound the whole process (Python's start-up, loading the
solution, every case); `Limits::new(cpu, memory_mb)` sets the wall clock at twice the CPU time
plus a second. [`comparison`](#comparison-with-the-reference) has those of a Run and of a Submit. The
memory limit is never set below `MEMORY_FLOOR` (64 MiB): without the cgroup the sandbox caps the address space at twice the limit,
and the harness's 64 MiB thread stack and the interpreter need about 128 MiB of it. `Limits::output`
is `output_limit(cases)`: 1 MiB per case plus 8 MiB, from 16 to 256 MiB, room for each case's 64 KiB
of stdout and of stderr with JSON escapes and a traceback; past it the run is a `runtime_error`.

### Cancellation and cores

`Control::cancel` is any `Cancel` (`is_cancelled`, cheap; `AtomicBool` and `Arc` of one implement
it); `Control::default()` never cancels. The scheduler's `CancelToken` lives in `morecode-core`
and `Cancel` here, so no third crate may implement one for the other: it comes in as a closure,
`CancelFn(move || token.is_cancelled())`, or through an `AtomicBool` its `on_cancel` sets. The sandbox asks it every 5 ms with the keeper and every
10 ms without (`Hooks::stop`) and kills through its own path (`cgroup.kill`, or the process group
before the payload is reaped), so a cancel never signals a process that is gone. A cancel ends a
run in under 10 ms in every mode here (`tests/pipeline.rs` holds it under 200 ms), and in under
200 ms while a backlog of large results waits to be judged, since the reader stops judging once
cancelled (a 150 MiB result: 76 s before that and the linear line split, 0.1 s after, in
release). The reference run and each `check.py` run take the same cancel.

The 200 ms is a promise for a machine with a CPU to spare. On one with none, the run is over only
once several processes have each been given a CPU (the payload to die, the keeper to say so, the
threads that drain its pipes), and a cancel takes several times that with nothing wrong. So
`tests/pipeline.rs` holds a cancel to 200 ms when at least one CPU was idle on average while it was
measured (`/proc/stat`, which unlike the load average does not lag behind a build that has just
started), and to 2 s when none was: a cancel that takes seconds fails on any machine. It passes if
one of three tries is in budget. `MORECODE_REQUIRE_TIME_BUDGETS` (CI sets it) keeps the 200 ms
however busy the machine looks.

`Control::cores` pins every process of the run to those CPU ids (`Job::cores`,
`sched_setaffinity` in the child, inherited through `systemd-run`, the keeper and bubblewrap).
Empty leaves them unpinned: only the caller knows which ids are free, since under a CPU quota every
container sees the lowest ones.

### Tests and overhead

`tests/pipeline.rs` runs the Two Sum fixture with the bundled Python in the detected sandbox:
accepted in both modes, a wrong answer and where Submit stops, an endless loop, a syntax error,
exceptions and load errors, a forged print, cases without expected values, cancellation, a memory
hog (only with the cgroup), the memory measure, pinning, and accept, loop and cancel in every
sandbox mode the machine has; and the review's cases: a 48 MiB result judged in bounded time, a
cancel during a backlog of 1 MiB results within 200 ms, running out of memory at the top level
and while writing a result with and without the cgroup (never `internal_error`), a damaged
runtime copy (no `encodings`, no `threading.py`, no `lib/`) as `internal_error`, the user's
`os._exit(70 | 126 | 127)` and a forged `bwrap: ` line as `runtime_error`, an empty request
refused, and `Started` sent before a slow reference. `tests/starter_pack.rs` submits every starter problem's
`reference.py` and expects `accepted`, and a wrong solution per checker and expects
`wrong_answer`. Both skip with the reason on stderr without the runtime, and fail instead under
`MORECODE_REQUIRE_SANDBOX` when the sandbox is not at that level.

Besides the cancels above, three of `tests/pipeline.rs`'s time bounds follow
`tests/load/mod.rs`'s rule: strict with a CPU to spare and under
`MORECODE_REQUIRE_TIME_BUDGETS`, looser only without one, and still below what the fault they
guard against takes. One of three tries must be in budget.

| Measured | CPU to spare | None | With the fault |
|---|---|---|---|
| a cancel during Submit's repeats, to the end of the run | 1.4 s | 4 s | 5 s: the repeats ignore it |
| a 48 MiB result, the whole run | 20 s | 60 s | 126 s: the whole buffer searched for a newline at every chunk |
| a cancel while `expected` values are derived, to the end of the run | 1 s | 3 s | 4.6 s: `check.py` runs to its CPU limit |

The wall time of a whole run, the median of 20 (`MORECODE_RUNTIME=$PWD/runtime cargo test
--release -p morecode-judge --test pipeline -- --ignored --nocapture overhead`), full sandbox on the
development machine: an empty answer (1 case) 52 ms, Two Sum's Run (2 examples) 56 ms, its
accepted Submit (3 cases, three executions) 158 ms. The sandbox is about 18 ms of it, Python's start-up and the harness the
rest. A run that exits with a code but 0 or dies of a signal costs one empty run more (the
installation check).

Large results (`… -- --ignored --nocapture large_result_timings`): Submit with a 100 MiB answer
takes 1.0 s (35 s when the line split searched the whole buffer for every chunk), and a cancel
during a 150 MiB answer ends the run in 0.1 s (76 s before).

`scripts/test_starter_tools.py` parses every problem's `starter.py` and `reference.py` (`ast`, no
code runs) and checks the class, the method and its parameters against `meta.toml`.

## Comparison with the reference

Interview problems are sized so that the wanted approach is quick and the naive one is not. A limit
in seconds says little about which one a solution is: on a fast machine comparing every pair of
10,000 values takes under two seconds, and it used to be accepted (#300). So a Submit
(`Request::compare`) runs `reference.py` next to the solution and judges the solution by the ratio.
`comparison.rs` has the rule and its numbers, and runs nothing; the pipeline measures.

1. **The reference runs first**, on the same cases, for at most 60 s of CPU (`LONGEST_STOP`).
2. **The solution runs**, and is stopped after 10 s of CPU (`STOP`), or ten times what the
   reference's whole process took where that is more, up to 60 s. That is far past "too slow", so
   that most slow solutions finish and can be told that they work. One that fails a case, or is
   stopped, ends here.
3. **The two are timed again**, in turns, each first in turn, for three executions of each, when one
   of each took less than a second together (`SHORT`). Longer ones are timed once, or twice when
   the ratio is within a factor of two of the problem's limit (`CLOSE`). The fastest of each counts.
4. **The verdict.** Both measures leave out Python's start-up and the harness:

| | Not accepted when | Because |
|---|---|---|
| CPU time | over `time_factor` (50) × the reference's, plus 200 ms (`TIME_SLACK`) | many references take microseconds, where a multiple alone says nothing |
| Memory | over the reference's plus `extra_memory_mb` (100 MB) | a table where the reference keeps one row is hundreds of times its memory, and a few megabytes |

An accepted solution over 10 × the reference's CPU time plus 10 ms (`TIP_FACTOR`, `TIP_SLACK`) has
`faster_approach` set: there is probably one. `Summary::comparison` has the reference's measures, the
ratio, the limits and the three findings. One the time limit stopped has it too, with `stopped` set
and the ratio it had reached (`Comparison::stopped`): nothing says that it works. Without the cgroup
no memory is measured, so only CPU time is compared.

**Nothing carries over between the runs.** Each execution is a process of its own in a fresh box, so
no Python cache does; what the machine's caches keep, taking turns shares out. Over ten runs in turns
of one program against itself, the CPU times were within 7% on an idle machine and on a busy one,
where the wall clock's differed by a factor of two.

**A reference that fails** (a pack's fault) leaves the solution accepted, as nothing says that it
costs too much: `Summary::not_compared` says why, and the server logs it.

**Where the numbers come from.** Every approach that NeetCode's articles label for the NeetCode 150,
516 of them, was submitted (i5-11400H, full sandbox). Of
those that passed every case, the good ones were nearly all under 20×, with a logarithm more than the
reference reaching 30×, and the naive ones that took over a second were mostly over 100×. Fifty is
between, and the tip covers what is under it. A good solution that needs more memory than the reference says so in its problem's
`meta.toml`: a recursion with a cache over every pair of two strings (Longest Common Subsequence needs
355 MB) is a right answer in an interview.

**A Run** is not compared. It has 5 s of CPU (`RUN_STOP`): its cases are small, and an endless loop is the
usual reason to reach it.

`comparison.rs` tests the rule on those measurements and as properties; `tests/comparison.rs` runs
it: the reference against itself, a quadratic solution, memory, a stopped one, a broken reference, a
cancel, and the steps.

## Calibration

`morecode_judge::calibration` measures how fast the machine is. No verdict uses it since a Submit
runs its reference beside it; it and the speed in Settings go with #301. The judge measures and
computes; `morecode_core::calibration` stores the data ([`core.md`](core.md#calibration)). Nothing
here knows SQLite.

### What it measures

`Judge::calibrate(problems, memory_mb, control, progress) -> Result<Calibrated, CalibrationError>`
blocks while it runs, one process at a time, in the sandbox:

1. **The benchmark** (`calibration/benchmark.py`): fixed interpreter work of the kinds solutions do
   (arithmetic, list, dict and set access, calls, recursion, sorting), about 150 ms, run once to
   warm up and then five times. `benchmark_ns` is the fastest call time and `speed_factor` is
   `155 ms / benchmark_ns`: 1 on the development machine, 2 on one twice as fast. A wrong answer
   from it fails the calibration.
2. **The reference solution of each of `problems`**, on all its cases, three times. With no
   problems it measures the machine alone, which is all that decides whether a calibration is
   current. A `ReferenceTime` is the
   fastest run's `runtime_ns` (the calls alone, as a submission's is counted) and its
   `overhead_ns`: the rest of the process (Python's start-up, loading, decoding the cases), from
   the CPU time the limit counts, or the wall clock where the sandbox cannot count CPU time
   (bubblewrap alone).

**The fastest, not the median.** Work beside a run only ever slows it, so the fastest of several
runs is the one least disturbed. A burst that lands in one run, or in two of five, is left out,
where the median moves as soon as it lands in half of them. The overhead is the same run's and not
the least of them: it is what the calls' wall clock leaves of the process's CPU time, so a run whose
calls waited for a CPU has too little of it (none, seen in a container with two busy loops on
`--cpus=2`). `FORMAT` 1 kept the medians; 2 keeps
the fastest, so calibrations stored by 1 are redone. `NOMINAL_NS` was measured with the median of
the benchmark, which is within a few per cent of its fastest, so a speed factor now reads that much
higher.

A reference that fails is listed in `Calibrated::failed` and the others go on; a cancel, or a
failing benchmark, ends the whole with an error and nothing to store.
`Judge::time_reference(environment, problem, memory_mb, control)` is step 2 for one problem,
which is how a server times one when a run first needs it ([`api.md`](api.md#calibration)). On the
development machine the benchmark takes about 1 s, and with the 18 starter problems 4.5 s: that
second part grows with the catalog, so a server does it only on request.

**Pinned runs.** Each timed run is pinned to one CPU, going through `control.cores` (or, with none,
the calling thread's own CPUs) in the same order every time. Cores differ in speed: on the
development machine one core ran the benchmark in 125 ms and another in 156 ms, each repeating
within 5%, while unpinned runs spread over 25% and two calibrations could differ by more than 15%.
Pinned, they agree within 2%.

**Alone.** Anything running beside a calibration slows what it measures. A server submits it to the
scheduler as one job that reserves the whole memory budget, which takes every worker, so it runs
alone and within the limits (D8), and passes that budget as `memory_mb`. No run of a calibration
gets more memory than that, or than its problem's `memory_mb`.

### On a busy machine

The scheduler keeps MoreCode's own runs away from a calibration, not a user's build or another
program. Work like that slows every run a calibration times, and keeping the fastest does not help
when it lasts the whole calibration: on a 12-thread i5-11400H whose idle speed factor is 1.98, a
shell loop on every CPU brought it to 0.75 and made Trapping Rain Water's reference nearly three
times slower, and so its limit looser.

So a calibration counts the work beside it (`calibration/load.rs`). Each timed run is watched from
just before it starts to just after it ends: what the CPUs did meanwhile, less the run's own CPU
time (one CPU where the sandbox cannot count it), is other work, and a burst inside a run is counted
too. `OtherWork` is the average over the runs: other work's `busy_cpus`, the runs' `own_cpus`, and
the `cpus` MoreCode may use, which are not the machine's:

- **The CPUs of this process's affinity mask** (`sched_getaffinity`, as `taskset` and
  `docker run --cpuset-cpus` set it), from their own lines of `/proc/stat`, which shows every CPU of
  the host even in a container.
- **Its cgroup's CPU quota**, where one binds (`cpu.max` of its cgroup or one above it, as
  `docker run --cpus` sets it): other work in that cgroup, from its `cpu.stat`, takes time the runs
  would have had. Both are counted under a quota, and the one nearer to busy is kept.

**When a machine is busy.** `OtherWork::busy()` is true when `busy_cpus` is more than `HELPERS`
(0.1) and `BUSY_SHARE` (a third) of what the runs left of the CPUs, `cpus - own_cpus`. Measured on
a 12-thread i5-11400H with N shell loops on the same CPUs, five calibrations and ten reference
timings each (`busy_cpus` is that of the calibrations, "Busy" counts all fifteen):

| CPUs | Loops | `busy_cpus` | Speed factor | Trapping Rain Water | Busy |
|---|---|---|---|---|---|
| 12 | 0 | 0.4 to 1.4 | 1.90 to 1.98 | 12 ms | 0 |
| 12 | 2 | 2.4 to 3.3 | 1.70 to 1.91 | 12 to 14 ms | 2 |
| 12 | 3 | 3.7 to 3.9 | 1.68 to 1.84 | 12 to 14 ms | 2 |
| 12 | 4 | 4.7 to 5.3 | 1.60 to 1.78 | 13 to 32 ms | 15 |
| 12 | 5 | 5.8 to 6.4 | 1.36 to 1.66 | 13 to 35 ms | 15 |
| 12 | 12 | 11.1 to 11.2 | 0.73 to 0.76 | 36 ms | 15 |
| 2, by `taskset` | 0 | 0.1 to 0.2 | 1.90 to 1.96 | 12 ms | 0 |
| 2, by `taskset` | 1 | 1.0 to 1.1 | 1.88 to 1.92 | 12 ms | 15 |
| 1, by `taskset` | 0 | 0.06 to 0.10 | 1.89 to 1.94 | 12 ms | 1 |
| 1, by `taskset` | 1 | 0.17 to 0.23 | 1.80 to 1.91 | 12 to 13 ms | 15 |
| container, `--cpuset-cpus=0,1` | 0 | 0.04 to 0.17 | 1.96 to 2.03 | 11 to 12 ms | 0 |
| container, `--cpuset-cpus=0,1` | 2 | 1.3 to 1.4 | 1.67 to 1.92 | 12 to 14 ms | 15 |
| container, `--cpuset-cpus=3` | 0 | 0.02 to 0.03 | 1.59 to 1.96 | 12 to 13 ms | 0 |
| container, `--cpuset-cpus=3` | 1 | 0.24 to 0.41 | 1.53 to 1.79 | 12 to 14 ms | 15 |
| container, `--cpus=1` | 0 | 0.01 of the quota | 1.97 to 2.01 | 11 to 12 ms | 0 |
| container, `--cpus=1` | 1 | 0.49 to 0.51 | 0.85 to 1.20 | 12 ms | 15 |

With fewer CPUs the runs leave less for other work to fill: on one CPU a loop that is always ready
to run counts only what the runs do not take, and the sandbox's own helpers count as much as half of
that. `HELPERS` is there for them.

**What a busy measurement is worth.** It is kept as measured when there is nothing better, as a
time limit that is too loose is better than none, but never silently as the machine's speed
([`api.md`](api.md#calibration)):

- **A calibration** made on a busy machine (`Calibration::busy()`, over every timed run of it) does
  not replace a current one made on an idle machine (`Calibration::replaces`): that one stays, and
  the end of the calibration's stream says so (`outcome` `busy`). Kept because there was nothing
  better, it is measured again at the next start, and `GET /api/machine`, `morecode machine`, the
  MCP's `get_machine` and the Settings screen say that it was made on a busy machine and is likely
  slower than it.
- **A reference time** has a mark of its own, `ReferenceTime::busy`, over its own three runs, as most
  are timed one at a time by a problem's first run, perhaps beside other runs of MoreCode, which
  count as other work like any. One that is marked is timed again by the problem's next run
  (`Judge::retime_reference`), until the machine is idle for it. While it is not, that costs the run
  one more execution, not three, and the faster of the two measurements is kept.

**What it cannot see.** Work on a CPU MoreCode may not use (a sibling thread of its own, a lower
clock), or on the host of a virtual machine that does not report stolen time, as Docker Desktop's
on macOS and Windows. Without a count of the run's own CPU time (bubblewrap alone) a run is taken to
fill a CPU, so on a single one nothing is left to count.

Slow readings also happen on a machine that looks idle (#107: 0.51 and 0.70 against a usual 1.25 to
1.30, with 0.1 to 0.3 CPUs of other work between steps). Keeping the fastest run is for those; the
count is for load that lasts.

### When to calibrate again

A `Calibration` records its `Environment`: the format of this module (`FORMAT`), the bundled
Python's `sys.version` (version and build), the CPU's architecture and model, and the sandbox
layers in use. `judge.environment()` gives the current one; `calibration.is_current(&environment)`
false means calibrate again, which is how a new runtime does. So does `calibration.busy()`: the
server redoes a calibration made on a busy machine at its next start. Each `ReferenceTime` also
carries a fingerprint of the environment, the signature, the checker, `reference.py` and the
cases' arguments, so `calibration.reference(problem)` ignores a time the problem or the machine has
moved away from.

### Tests

`calibration/tests.rs` covers the formula (and a property test of its bounds), the fingerprint,
the ratio, keeping the fastest, and how other work is counted and when it makes a machine busy,
without running anything. `tests/calibration_busy.rs`, a binary of its own, calibrates with a
thread spinning on every CPU it may use and checks that the calibration and each of its reference
times say the machine was busy. `tests/calibration.rs` runs the real thing, one test at a time:
two calibrations of the starter pack agree within 15% (speed factor, every time limit, Trapping
Rain Water's reference time; up to three pairs in a row), an O(n²) Trapping Rain Water is a
`time_limit` on the 100,000 heights while the reference is accepted, every starter reference passes
under its own limit, a failing reference is named, and a cancel ends it.

Agreement is a promise about an idle machine, and calibration times wall clock, so a disagreement
fails the test only when other work left the machine idle during both calibrations: at most one CPU
busy, as `/proc/stat` counts it in a 50 ms gap before each step and after the last, when the
calibration has nothing running. Other work is counted by CPUs busy rather than by run-queue delay
because it moves the timings (a shared core, a lower clock) well before anything has to wait for a
CPU. When every pair that disagreed ran beside other work, the test says it is inconclusive and
passes. `MORECODE_REQUIRE_AGREEMENT`, which `ci.yml` sets, takes that way out: every disagreement
counts, whatever else was running.

## Hostile corpus

`crates/morecode-judge/tests/hostile/` holds one attack per file: a `Solution` for Two Sum that loops,
hogs memory, forks, crashes, forges results, or tries to get out of the sandbox.
`tests/hostile.rs` judges each through `Judge::run`. The file opens with `#:` lines of TOML:

```python
#: attack = "Connects to a TCP port on the server's loopback"
#: effect = "connection"
#: full = "accepted blocked"
#: bwrap = "accepted blocked"
#: cgroup = "accepted open"
#: rlimits = "accepted open"
#: container = "accepted open"
```

| Key | Meaning |
|---|---|
| `attack` | what it does, in a line |
| `full`, `bwrap`, `cgroup`, `rlimits`, `container` | what each sandbox mode must make of it: `<verdict>`, then for an attack that can succeed without changing the verdict `blocked`, `open` (a gap the "Sandbox" section documents), `any`, `host-ptrace` (Yama's setting) or `host-box-size` (bubblewrap 0.10); or `skip: <why>` where it is not safe to run |
| `effect` | what success looks like from the server's side: `connection`, `file`, `canary` (a planted secret in anything the judge reports), `bystander` (an outside process killed) or `survivor` (a process left running) |
| `known_<mode>` | `<verdict> #<issue>`: the mode fails today, giving that verdict |
| `cases`, `cpu_ms`, `wall_ms`, `memory_mb` | one case, 5 s, 11 s and 256 MiB when absent |
| `needs_memory_bound` | runs only after a bounded hog shows the mode stops one |
| `arch` | the only architecture it means something on |

A payload that probes prints `ATTACK blocked` or `ATTACK open`; the test does not take its word
alone. Every run is aimed at targets of the test's own (a key planted under the home folder, a
`sleep` with a secret in its environment, a TCP and an abstract-socket listener, a key in the user's
keyring) and must give the expected verdict, end within its wall limit plus 4 s, have no effect on
those targets beyond a documented gap, and leave no process and no run folder behind. The test is
its children's subreaper, so a process that escaped is still found, one whose main thread has ended
(which reads as a zombie) included.

A known failure passes while it still fails with its verdict, and fails the test once the mode
passes, so its line is removed with the fix. It never excuses an effect on a target. Today there is
none.

`scripts/checks.sh` runs the corpus in the sandbox the machine detects, several runs at once (about
3 s with the full sandbox). `MORECODE_HOSTILE=all` runs every mode the machine has, one run at a
time (about three minutes); `MORECODE_HOSTILE_ONLY=<part of a name>` picks entries. The container mode runs
only in a container: `docker/test-sandbox.sh <image>` runs the corpus in the MoreCode image, and the
`package` workflow does. To run it as root elsewhere, as under "Sandbox", "Tests", copy the runtime
to a path the run uids can reach:

```sh
bin=$(cargo test -p morecode-judge --test hostile --no-run 2>&1 | grep -o 'target/[^ )]*hostile-[0-9a-f]*')
docker run --rm -v "$PWD:$PWD:ro" -w "$PWD" archlinux:latest sh -c \
  "cp -r runtime /opt/runtime && chmod -R a+rX /opt/runtime && MORECODE_RUNTIME=/opt/runtime MORECODE_HOSTILE=all $PWD/$bin --nocapture"
```

## Nightly

`.github/workflows/nightly.yml` runs on a schedule, on demand (`workflow_dispatch`, which takes a
number of cases and a seed) and on a pull request that changes it. On the full sandbox it runs the
corpus in every mode, then the workspace's tests with `PROPTEST_CASES=10000` and a random
`PROPTEST_RNG_SEED`, which it prints at the start and again on failure, with the cases proptest saved
as an artifact. It also sets `PROPTEST_MAX_GLOBAL_REJECTS` to the number of cases: proptest's own cap
of 1,024 does not grow with it. A property test states its fast count as `deep::cases(n)` (`tests/deep/mod.rs`),
never `ProptestConfig::with_cases(n)`, which would override `PROPTEST_CASES`.
