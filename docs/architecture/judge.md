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
