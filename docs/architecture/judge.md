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

`scripts/fetch-runtime.sh` downloads, checks and unpacks them. It is a build and development step;
nothing at run time uses the network. Running it again changes nothing, and an archive whose checksum
is wrong is never unpacked. `--arch x86_64|aarch64` fetches the other architecture into
`runtime-<arch>/`; `--dest` chooses the directory. CI caches `runtime/`, keyed on `runtime.lock`.

```
runtime/
  python/bin/python3
  ruff/ruff
```

To move to a new release, change the version, checksum and URL of all the component's lines.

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

## Sandbox

`morecode_judge::sandbox` runs one untrusted command and reports how it ended. `Sandbox::detect()`
runs once at start-up and tries each layer for real; `Sandbox::run(&Job)` then uses every layer that
worked. `morecode doctor` prints what `detect()` found, with the reason for each missing layer, and
exits non-zero when the sandbox is degraded.

### Layers

| Layer | What it does |
|---|---|
| bubblewrap | New user, PID, network, IPC, UTS and (when possible) cgroup namespaces; `--disable-userns` where supported; `--die-with-parent`, `--new-session`, `--cap-drop ALL`, `--clearenv`. `/usr` and the job's `read_only` paths (the bundled runtime) are bound read-only at the same paths; `/bin`, `/lib*` and `/sbin` are recreated as the host's symlinks or bound read-only. `/box` is a fresh tmpfs (`--size`, where supported) and the working directory. `/dev` and the root are remounted read-only after every mount, so `/box` is the only writable path. No `$HOME`, no `/tmp`, no `/etc` but `ld.so.cache`. |
| cgroup v2 | A `systemd-run --user --scope -p Delegate=yes` per run, through a keeper (below). The payload's `run` leaf gets `memory.max`, `memory.swap.max = 0`, `memory.oom.group = 1`, `pids.max` (64) and `cpu.max = 100000 100000` (one core). The scope's own properties (`MemoryMax`, `MemorySwapMax=0`, `TasksMax`, `CPUQuota=100%`) are a backstop a little above them. Needs Linux 5.14 for `cgroup.kill`. |
| rlimits | Always: `RLIMIT_CPU` (the CPU limit rounded up to whole seconds, `SIGXCPU`, then `SIGKILL` a second later), `RLIMIT_FSIZE` (16 MiB: a bigger file gets `SIGXFSZ`) and `RLIMIT_CORE = 0`. Without the cgroup, also `RLIMIT_AS` at twice the memory limit, a backstop that makes allocations fail. |
| separate uid | Only when the server is root in a container (`/.dockerenv` or `/run/.containerenv`) and has no cgroup layer: each run takes the next uid of 60000-60999, with no supplementary groups and `RLIMIT_NPROC` at the task limit. |

The level is **full** with bubblewrap and the cgroup, **container** with a separate uid, and
**degraded** otherwise, which the server must show as a warning. A degraded run still uses whatever
layers work: bubblewrap without the cgroup keeps the filesystem and network isolation but has no
memory counter, no task limit and only per-process CPU limits.

`detect()` names the setting that blocks bubblewrap: Ubuntu's
`kernel.apparmor_restrict_unprivileged_userns = 1` (24.04 and later), `kernel.unprivileged_userns_clone = 0`
or `user.max_user_namespaces = 0`.

### The keeper

systemd removes an empty scope at once, which would lose `memory.peak` before the server reads it.
So the scope's first process is a small `sh` script, the keeper, that stays until the server lets
it go:

1. The keeper makes `keeper` and `run` leaves in its scope, moves itself into `keeper` and reports
   `cgroup <path>` on fd 4.
2. The server checks that `cpu`, `memory` and `pids` are delegated, enables them for the leaves,
   writes the limits into `run`, and writes `go` on fd 5.
3. The keeper moves a subshell into `run`, reports `started`, and `exec`s the payload (bubblewrap)
   with fds 4 and 5 closed. When it ends, the keeper reports `exit <status>`.
4. The server reads `memory.peak`, `memory.events` (`oom_kill`), `cpu.stat` (`usage_usec`) and
   `pids.peak`, writes `cgroup.kill` for anything left, and closes fd 5. The keeper exits and systemd
   removes the scope.

End of file on fd 5 at any point kills what is in `run`, so a server that dies takes its payloads
with it. While the payload runs, the server checks the wall clock and `cpu.stat` every 5 ms and
writes `cgroup.kill` at either limit.

`systemd-run` is given `--expand-environment=no` where it has the option: since systemd 254 a
scope's command line has `${NAME}` and `$$` expanded by default, which would put the server's
environment into the payload's arguments.

### Descriptors

The payload gets exactly four descriptors: 0 (stdin, fed from `Job::stdin`), 1 and 2 (captured, each
capped at `Limits::output`), and 3, the results pipe, captured the same way into
`Outcome::results`. In the child, before `exec`, every other descriptor is marked close-on-exec with
`close_range`, so nothing the server opened without the flag leaks. bubblewrap and the keeper pass
fd 3 through; the keeper closes its own copy once the payload ends.

The child setup (`sandbox/child.rs`) is the sandbox's only unsafe code: a `pre_exec` that places the
descriptors, sets the rlimits, `PR_SET_PDEATHSIG`, a new session and, in a container, the uid.

### How a run ends

`Outcome::ending` is, in this order: `MemoryLimit` when `memory.events` counts an `oom_kill`;
`TimeLimit(Wall | Cpu)` when the server killed it at a limit; `TimeLimit(Cpu)` for `SIGXCPU`, or
`SIGKILL` with the CPU limit used; otherwise `Signaled(n)` or `Exited(code)`. Through bubblewrap or
the keeper, which report a fatal signal n as exit code 128 + n, such codes read as signals.
`Outcome::usage` has the wall time and, with the cgroup, the CPU time, the peak memory and the peak
task count (`None` without it).

### Tests

`crates/morecode-judge/tests/sandbox.rs` runs `sh` and coreutils payloads in every combination of
layers the machine has. The hostile ones (a fork bomb, a 128 MiB memory hog against a 32 MiB limit)
run only when the cgroup layer that bounds them is present; any test whose layer is missing is
skipped with the reason, unless `MORECODE_REQUIRE_SANDBOX=full` makes it a failure. CI sets it after
installing bubblewrap, lifting AppArmor's user-namespace restriction and starting a systemd user
manager, so CI exercises every layer but the separate uid.
