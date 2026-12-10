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
| cgroup v2 | A `systemd-run --user --scope -p Delegate=yes` per run, through a keeper (below). The payload's `run` leaf gets `memory.max`, `memory.swap.max = 0`, `memory.oom.group = 1`, `pids.max` (64) and `cpu.max = 100000 100000` (one core). The scope's own properties (`MemoryMax`, `MemorySwapMax=0`, `TasksMax`, `CPUQuota=100%`) are a backstop a little above them. Needs Linux 5.14 for `cgroup.kill`. |
| rlimits | Always: `RLIMIT_CPU` (the CPU limit rounded up to whole seconds, `SIGXCPU`, then `SIGKILL` a second later), `RLIMIT_FSIZE` (16 MiB: a bigger file gets `SIGXFSZ`) and `RLIMIT_CORE = 0`. Without the cgroup, also `RLIMIT_AS` at twice the memory limit, a backstop that makes allocations fail. |
| system call filter | Always, on x86-64 and AArch64 (`sandbox/seccomp.rs`): `keyctl`, `add_key`, `request_key` and the three `io_uring` calls fail with `ENOSYS`, and a call of another ABI (32-bit, x32) kills the process. bubblewrap loads it just before the payload; without bubblewrap the child loads it in `pre_exec`, after `no_new_privs`. The child also joins a fresh, empty session keyring: the inherited one links the user's own keyring, whose keys a payload could otherwise read. |
| separate uid | Only when the server is root in a container (`/.dockerenv` or `/run/.containerenv`), a smoke run proves it can switch uid, and there is no cgroup layer (the scope belongs to the server's user manager and keeps its uid). Each run takes a free uid of 60000-60999, held by a lock file in `$TMPDIR/morecode-uids` so two servers never share one, with no supplementary groups, `RLIMIT_NPROC` at the task limit and the death signal set again after the switch (changing uid clears it). Before a uid is used and after every run, every process of that uid is killed (`kill(-1)` from a child holding that uid), so nothing a run started outlives it, `setsid` or not. |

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
rlimits alone a process that leaves the session (`setsid`) survives the run. In a container with a
separate uid, the container is what stands between the payload and the host, and the payload still
shares its network and `/tmp`.

`detect()` names the setting that blocks bubblewrap: Ubuntu's
`kernel.apparmor_restrict_unprivileged_userns = 1` (24.04 and later), `kernel.unprivileged_userns_clone = 0`
or `user.max_user_namespaces = 0`. bubblewrap before 0.10 (Ubuntu 24.04 ships 0.9) has no `--size`,
so `/box` is then bounded only by memory: with the cgroup, `memory.max` counts the tmpfs pages the
payload writes; without it, nothing does.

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

1. The keeper makes `keeper` and `run` leaves in its scope, moves itself into `keeper` and reports
   `cgroup <path>` on fd 4.
2. The server checks that `cpu`, `memory` and `pids` are delegated, enables them for the leaves,
   writes the limits into `run`, and writes `go` on fd 5. A cgroup file that answers `EBUSY` is
   retried for up to 100 ms: the keeper's `mkdir` still counts in the scope for a few milliseconds
   after it exits, and the kernel will not enable controllers until it is gone.
3. The keeper moves a subshell into `run`, reports `started`, and `exec`s `env -i` and the payload
   (bubblewrap) with fds 4 and 5 closed. When it ends, the keeper reports `exit <status>`.
4. The server reads `memory.peak`, `memory.events` (`oom_kill`), `cpu.stat` (`usage_usec`) and
   `pids.peak`, writes `cgroup.kill` for anything left, and closes fd 5. The keeper exits and systemd
   removes the scope.

End of file on fd 5 at any point kills what is in `run`. While the payload runs, the server checks
the wall clock and `cpu.stat` every 5 ms and writes `cgroup.kill` at either limit.

`systemd-run` is given `--expand-environment=no` where it has the option: since systemd 254 a
scope's command line has `${NAME}` and `$$` expanded by default, which would put the server's
environment into the payload's arguments.

### When the run ends, or the server dies

| Mode | After the run | If the server dies |
|---|---|---|
| cgroup (with or without bubblewrap) | `cgroup.kill` on the `run` leaf | fd 5 closes and the keeper writes `cgroup.kill`: nothing survives |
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
`Exited(126 | 127)` from `env`; the pipeline (#9) runs only the bundled Python, so it should read a
run that wrote nothing on fd 3 and ended that way as a broken installation, not a wrong answer.

`Outcome::ending` is, in this order: `MemoryLimit` when `memory.events` counts an `oom_kill`;
`TimeLimit(Wall | Cpu)` when the server killed it at a limit; `TimeLimit(Cpu)` for `SIGXCPU`, or
`SIGKILL` with the CPU limit used; otherwise `Signaled(n)` or `Exited(code)`. Through bubblewrap or
the keeper, which report a fatal signal n as exit code 128 + n, such codes read as signals. The CPU
used comes from `cpu.stat` with the cgroup and from `wait4` without it (the payload and every
descendant that was waited for). bubblewrap alone reports the payload's end before reaping it, so
no CPU count reaches the server; there a `SIGKILL` reads as the CPU limit once the rlimit's hard
limit has passed on the wall clock, the earliest it can fire.

`Outcome::usage` has the wall time, the CPU time (`None` only with bubblewrap alone) and, with the
cgroup, the peak memory and the peak task count. With the keeper the wall clock starts at `go` and
is checked every 5 ms; without it, it starts before the spawn and the server sleeps on a pidfd until
the payload ends or the wall limit comes.

### Tests

`crates/morecode-judge/tests/sandbox.rs` runs `sh` and coreutils payloads, and the bundled Python where
a test needs raw system calls, in every combination of layers the machine has. The hostile ones (a
fork bomb, a 128 MiB memory hog against a 32 MiB limit) run only when the cgroup layer that bounds
them is present; the escape tests use `sleep`, which ends by itself. A test that cannot run is
skipped with the reason on stderr, where `cargo test` shows it. `MORECODE_REQUIRE_SANDBOX` makes
skips failures: `full` for a missing bubblewrap, cgroup or rlimits layer, `container` for a missing
separate uid, and either for a missing tool, home folder, runtime or keyring; any other value is an
error. CI sets `full` after installing bubblewrap, lifting AppArmor's user-namespace restriction and
starting a systemd user manager, so CI exercises every layer but the separate uid.

The separate uid runs only as root in a container. To exercise it, build the tests and run the binary
in a container with a recent glibc, the checkout mounted at the same path:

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
