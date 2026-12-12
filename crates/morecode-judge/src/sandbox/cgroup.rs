//! The cgroup v2 layer: a delegated `systemd-run --user --scope` per run, with a keeper.
//!
//! The scope's own process is a small `sh` script, the keeper. It moves itself into a `keeper`
//! leaf, reports the scope's path, and waits. The server enables the controllers, writes the
//! limits into a `run` leaf and says `go`. The keeper starts the payload inside `run`, in a session
//! of its own, waits for it, reports its exit status, and stays alive until the server has read
//! `memory.peak` and the other counters: an empty scope is removed by systemd at once, which would
//! lose them. The server then kills the whole scope, keeper included.
//!
//! Protocol, one line each, keeper to server on fd 4: `cgroup <path>`, `started`, `exit <status>`.
//! Server to keeper on fd 5: `go`. End of file before `go` aborts the run; end of file at any time
//! kills the whole scope, so the payload dies with the server.
//!
//! Without bubblewrap the payload can reach the scope, which belongs to its user, and `chmod` or
//! throttle any of its cgroups. Both sides therefore open the `cgroup.kill` files they need before
//! the payload starts and write them through those descriptors (the keeper on fds 7 and 8, closed
//! for the payload). Once the scope is killed, its processes act no more, but a system call one of
//! them was in still completes, and `cgroup.kill` misses a process whose main thread has ended:
//! while the scope is populated, both sides put back the modes systemd needs, kill every process
//! and thread still listed, and lift every throttle, so that the killed processes can end. Once
//! it is empty, the server removes the payload's cgroups off the run's path.

use std::ffi::{CStr, CString, OsString};
use std::fs;
use std::io::{self, BufRead, BufReader, PipeReader, PipeWriter, Read, Write};
use std::os::fd::{AsFd, OwnedFd};
use std::os::unix::fs::FileExt;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{self, Receiver};
use std::time::{Duration, Instant};

use rustix::fs::{Mode, OFlags, RawMode};
use rustix::process::{Pid, PidfdFlags, Signal};

use super::Limits;

const KEEPER: &str = r#"set -eu
systemd_run=$1 expand=$2 reaper=$3
shift 3
cg=
while IFS= read -r line; do
  case $line in 0::*) cg=/sys/fs/cgroup${line#0::} ;; esac
done < /proc/self/cgroup
[ -n "$cg" ]
mkdir "$cg/keeper" "$cg/run"
echo 0 > "$cg/keeper/cgroup.procs"
exec 7>"$cg/run/cgroup.kill" 8>"$cg/cgroup.kill"
echo "cgroup $cg" >&4
IFS= read -r go <&5
[ "$go" = go ]
{
  read -r _ <&5 || :
  echo 1 >&7 || :
  unit=${cg##*/}
  "$systemd_run" --user --scope --quiet --collect --unit="${unit%.scope}-reaper" $expand \
    -- /bin/sh -c "$reaper" morecode-reaper "$cg" || {
    chmod u+rwx "$cg" "$cg/keeper" "$cg/run" || :
    chmod u+r "$cg/cgroup.events" || :
    echo 1 >&8 || :
  }
} </dev/null >/dev/null 2>&1 3>&- 4>&- &
set +e
(
  echo 0 > "$cg/run/cgroup.procs" || exit 1
  echo started >&4
  exec /usr/bin/setsid -w /usr/bin/env -i "$@" 4>&- 5<&- 7>&- 8>&-
)
status=$?
exec 3>&-
echo "exit $status" >&4
wait
"#;

/// What the keeper's helper runs, in a scope of its own, once the server has died: kills the run's
/// whole scope through fd 8, then puts back the modes systemd needs, kills what `cgroup.kill`
/// missed (a process whose main thread ended), lifts what would keep the killed processes from
/// ending, and freezes and thaws the scope so that systemd reads `cgroup.events` again.
const REAPER: &str = r#"cg=$1
case $cg in /sys/fs/cgroup/?*/morecode-run-*) ;; *) exit 1 ;; esac
echo 1 >&8
exec 8>&-
chmod -R u+rwX "$cg"
find "$cg" -type d -exec /bin/sh -c 'for d; do
  for listed in "$d/cgroup.procs" "$d/cgroup.threads"; do
    while read -r id; do kill -KILL "$id"; done < "$listed"
  done
  echo "100000 100000" > "$d/cpu.max"
  echo 100 > "$d/cpu.weight"
  echo 0 > "$d/cpu.idle"
  echo max > "$d/cpu.uclamp.max"
  echo max > "$d/memory.high"
  while read -r device _; do
    echo "$device rbps=max wbps=max riops=max wiops=max" > "$d/io.max"
  done < "$d/io.max"
done' morecode-lift {} +
echo 1 > "$cg/cgroup.freeze"
echo 0 > "$cg/cgroup.freeze"
"#;

/// How long a cgroup file that answers `EBUSY` is retried.
const BUSY_FOR: Duration = Duration::from_millis(100);

/// How often [`Scope::wait_until_empty`] puts back the modes, kills what is listed and lifts the
/// throttles, while the scope is populated.
const LIFT_EVERY: Duration = Duration::from_millis(20);

/// How long a scope still populated when its run is dropped (an error ended the run) is killed and
/// lifted in the background before its cgroups are removed anyway, and how long removing them may
/// take.
const CLEAN_UP_FOR: Duration = Duration::from_secs(60);

/// The most cgroups a run's scope may hold, its two leaves included. No solution makes one; a
/// payload that can (there is no bubblewrap) could make tens of thousands, and looking for its
/// killed processes in them would hold the run past its limits.
const MOST_CGROUPS: u64 = 256;

/// How many processes [`kill_members`] holds a pidfd for at once: a payload may start thousands,
/// more than the server may open files.
const KILLED_AT_ONCE: usize = 64;

/// How long systemd is given to remove an empty scope once the server has removed the cgroups
/// below it. After that, systemd has given up on it (its unit is gone) and the server removes the
/// directory.
const SYSTEMD_REMOVES_WITHIN: Duration = Duration::from_secs(5);

/// `PIDFD_THREAD` (Linux 6.9): a pidfd for a thread that does not lead its group.
const PIDFD_THREAD: PidfdFlags = PidfdFlags::from_bits_retain(libc::O_EXCL as u32);

/// The mode a cgroup directory is given back before the server enters it: its owner may list it,
/// search it and add to it.
const UNLOCKED_DIR: RawMode = 0o755;

/// The variables `systemd-run` needs to reach the user manager; nothing else of the server's
/// environment reaches the scope, and the keeper clears even these for the payload.
const SYSTEMD_ENVIRONMENT: [&str; 3] = ["PATH", "XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS"];

/// The controllers a run cannot do without: they are its memory and task limits.
const REQUIRED: [&str; 2] = ["memory", "pids"];

/// Enabled too when the scope has it, to hold a run to one core. systemd before 252 does not
/// delegate it to user managers (Ubuntu 22.04 has 249), and a run's CPU time is limited without
/// it: the server reads `cpu.stat`, which every cgroup has, and `RLIMIT_CPU` is always set.
const CPU: &str = "cpu";

/// The controllers to enable for the `run` leaf, of those the scope has (its
/// `cgroup.controllers`). The error is the required ones it lacks.
fn controllers(delegated: &str) -> Result<Vec<&'static str>, Vec<&'static str>> {
    let has = |wanted: &str| delegated.split_whitespace().any(|c| c == wanted);
    let missing: Vec<_> = REQUIRED.into_iter().filter(|c| !has(c)).collect();
    if !missing.is_empty() {
        return Err(missing);
    }
    Ok(REQUIRED
        .into_iter()
        .chain(has(CPU).then_some(CPU))
        .collect())
}

/// What the keeper reported.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) enum Report {
    Cgroup(PathBuf),
    Started,
    Exit(i32),
}

/// The `systemd-run` binary, found on `PATH`.
#[derive(Debug, Clone)]
pub(super) struct Systemd {
    pub(super) path: PathBuf,
    /// `--expand-environment` (systemd 254). Newer releases expand `${NAME}` and `$$` in a
    /// scope's command line by default, which would put the server's environment into the
    /// payload's arguments; it must be turned off. Older ones never expand for a scope.
    pub(super) expand_environment: bool,
}

impl Systemd {
    pub(super) fn new(path: PathBuf) -> Self {
        let help = std::process::Command::new(&path)
            .arg("--help")
            .env_clear()
            .output()
            .map(|out| String::from_utf8_lossy(&out.stdout).into_owned())
            .unwrap_or_default();
        Self {
            expand_environment: help.contains("--expand-environment"),
            path,
        }
    }
}

impl Systemd {
    /// The server's variables `systemd-run` may see.
    pub(super) fn environment() -> Vec<(OsString, OsString)> {
        SYSTEMD_ENVIRONMENT
            .iter()
            .filter_map(|name| Some(((*name).into(), std::env::var_os(name)?)))
            .collect()
    }

    /// The command line that runs `payload` in a new scope through the keeper, which runs it with
    /// `env -i`: `payload` may start with `NAME=value` words, its whole environment.
    pub(super) fn argv(&self, limits: &Limits, payload: Vec<OsString>) -> Vec<OsString> {
        static NEXT: AtomicU64 = AtomicU64::new(0);
        let unit = format!(
            "morecode-run-{}-{}",
            std::process::id(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        );
        // The scope's own limits are a backstop above the `run` leaf's, which are the real ones:
        // they also hold the keeper, and they bound the payload if a leaf write ever went wrong.
        let memory = limits.memory.saturating_add(64 << 20);
        let tasks = u64::from(limits.tasks) + 8;
        let mut argv: Vec<OsString> = vec![
            self.path.clone().into(),
            "--user".into(),
            "--scope".into(),
            "--quiet".into(),
            "--collect".into(),
            format!("--unit={unit}").into(),
        ];
        if self.expand_environment {
            argv.push("--expand-environment=no".into());
        }
        argv.extend([
            "--property=Delegate=yes".into(),
            format!("--property=MemoryMax={memory}").into(),
            "--property=MemorySwapMax=0".into(),
            format!("--property=TasksMax={tasks}").into(),
            "--property=CPUQuota=100%".into(),
            "--".into(),
            "/bin/sh".into(),
            "-c".into(),
            KEEPER.into(),
            "morecode-keeper".into(),
            // What the keeper's helper needs to leave the scope if the server dies.
            self.path.clone().into(),
            if self.expand_environment {
                "--expand-environment=no".into()
            } else {
                OsString::new()
            },
            REAPER.into(),
        ]);
        argv.extend(payload);
        argv
    }
}

/// The longest line the keeper writes: `cgroup ` and a path, which is shorter than `PATH_MAX`.
const LONGEST_REPORT: u64 = 8 << 10;

/// The most reports the keeper writes: `cgroup`, `started` and `exit`.
const REPORTS: usize = 3;

/// Reads the keeper's reports on a thread, so the server can wait for them with a timeout.
///
/// Without bubblewrap the payload can write on the pipe through `/proc`, valid lines included. A
/// report that cannot follow the ones before it is garbled and ends them, as the end of the pipe
/// does, so the channel never holds more than the keeper's [`REPORTS`] and the reader never waits
/// on the server to take one.
pub(super) fn reports(pipe: PipeReader) -> Receiver<Report> {
    let (send, receive) = mpsc::sync_channel(REPORTS);
    std::thread::spawn(move || {
        read_reports(BufReader::new(pipe), |report| send.send(report).is_ok())
    });
    receive
}

/// Hands `pipe`'s reports to `send`, in the keeper's order (`cgroup`, then `started` unless the
/// payload could not join its cgroup, then `exit`), until a report breaks it, the pipe ends or
/// `send` says the server is gone.
fn read_reports(mut pipe: impl BufRead, mut send: impl FnMut(Report) -> bool) {
    let mut last: Option<Report> = None;
    while let Some(report) = next_report(&mut pipe) {
        let follows = matches!(
            (&last, &report),
            (None, Report::Cgroup(_))
                | (Some(Report::Cgroup(_)), Report::Started | Report::Exit(_))
                | (Some(Report::Started), Report::Exit(_))
        );
        if !follows {
            return;
        }
        let done = matches!(report, Report::Exit(_));
        last = Some(report.clone());
        if !send(report) || done {
            return;
        }
    }
}

/// The next report, or `None` at the end of the pipe or for anything else: without bubblewrap the
/// payload can write on the pipe through `/proc`, and a line it never ends must not grow the
/// server's memory, which no cgroup bounds.
fn next_report(pipe: &mut impl BufRead) -> Option<Report> {
    let mut line = Vec::new();
    pipe.take(LONGEST_REPORT)
        .read_until(b'\n', &mut line)
        .ok()?;
    if line.pop() != Some(b'\n') {
        return None;
    }
    parse(std::str::from_utf8(&line).ok()?)
}

fn parse(line: &str) -> Option<Report> {
    if line == "started" {
        return Some(Report::Started);
    }
    if let Some(path) = line.strip_prefix("cgroup ") {
        return Some(Report::Cgroup(PathBuf::from(path)));
    }
    line.strip_prefix("exit ")?.parse().ok().map(Report::Exit)
}

/// The counters of a finished run.
#[derive(Debug, Default, Clone, Copy)]
pub(super) struct Stats {
    pub(super) peak_memory: Option<u64>,
    pub(super) cpu: Option<Duration>,
    pub(super) peak_tasks: Option<u64>,
    pub(super) oom_kills: u64,
}

/// How often a run is looked at where its peak memory has to be sampled: memory moves much
/// faster than the limits need watching.
const MEMORY_TICK: Duration = Duration::from_millis(1);

/// One run's scope and its `run` leaf, limits written, and the line that lets the keeper go.
///
/// Dropping it kills the whole scope, and removes the payload's cgroups once it is empty, on a
/// thread of its own.
pub(super) struct Run {
    scope: Arc<Scope>,
    go: PipeWriter,
    seen: Seen,
}

/// What the server holds of a run's scope.
///
/// The scope belongs to the payload's user, so without bubblewrap the payload may `chmod` any of
/// its files or directories, which refuses every later open, the server's included. Every file the
/// server needs once the payload runs is therefore opened before it starts, and reached only
/// through that descriptor: a mode is checked when a file is opened, never when an open one is
/// read or written. (Renaming is no threat: cgroup v2 refuses it.)
struct Scope {
    /// The scope's `cgroup.kill`.
    kill: Held,
    /// The scope's `cgroup.events`, which says whether a process is left.
    events: Held,
    /// The scope's `cgroup.freeze`, only to make systemd read `cgroup.events` again.
    freeze: Held,
    /// The scope's `cgroup.stat`, which counts the cgroups below it.
    stat: Held,
    counters: Counters,
    /// The scope and its two leaves, whose modes systemd needs back to remove them.
    dirs: [Held; 3],
}

/// What a run used: the `run` leaf's counters, and the scope's, which still count once the payload
/// turns the controllers off for `run`. Held as [`Scope`] holds the rest.
struct Counters {
    cpu: Held,
    tasks: Held,
    peak_tasks: Option<Held>,
    memory: Memory,
    memory_events: Held,
    scope_memory_events: Held,
}

/// How a run's peak memory is measured: one number of the `run` leaf, and the scope's, read when
/// the leaf has it no more.
enum Memory {
    /// `memory.peak`, from Linux 5.19.
    Peak([Held; 2]),
    /// Before it (Ubuntu 22.04's 5.15 kernel), the most `memory.current` seen while watching: a
    /// lower bound, as what is taken and given back between two looks is missed.
    Sampled([Held; 2]),
}

/// The most [`Run::sample`] saw of what the kernel keeps no peak of.
#[derive(Debug, Default)]
struct Seen {
    /// For kernels without `pids.peak`.
    tasks: u64,
    /// For kernels without `memory.peak`.
    memory: u64,
}

impl Counters {
    fn hold(leaf: &Dir, scope: &Dir) -> io::Result<Self> {
        let both = |file: &str| {
            Ok::<_, io::Error>([
                leaf.hold(file, OFlags::RDONLY)?,
                scope.hold(file, OFlags::RDONLY)?,
            ])
        };
        Ok(Self {
            cpu: leaf.hold("cpu.stat", OFlags::RDONLY)?,
            tasks: leaf.hold("pids.current", OFlags::RDONLY)?,
            peak_tasks: leaf
                .has("pids.peak")
                .then(|| leaf.hold("pids.peak", OFlags::RDONLY))
                .transpose()?,
            memory: if leaf.has("memory.peak") {
                Memory::Peak(both("memory.peak")?)
            } else {
                Memory::Sampled(both("memory.current")?)
            },
            memory_events: leaf.hold("memory.events", OFlags::RDONLY)?,
            scope_memory_events: scope.hold("memory.events", OFlags::RDONLY)?,
        })
    }

    fn held(&self) -> impl Iterator<Item = &Held> {
        let (Memory::Peak(memory) | Memory::Sampled(memory)) = &self.memory;
        [&self.cpu, &self.tasks]
            .into_iter()
            .chain(&self.peak_tasks)
            .chain(memory)
            .chain([&self.memory_events, &self.scope_memory_events])
    }

    /// How long to wait between two looks, where the caller would wait `usual`.
    fn tick(&self, usual: Duration) -> Duration {
        match self.memory {
            Memory::Peak(_) => usual,
            Memory::Sampled(_) => usual.min(MEMORY_TICK),
        }
    }

    /// The CPU time used so far, all the run's processes together.
    fn cpu(&self) -> Option<Duration> {
        let stat = self.cpu.read().ok()?;
        key(&stat, "usage_usec").map(Duration::from_micros)
    }

    /// Notes the current number of tasks, and the memory where there is no `memory.peak`.
    fn sample(&self, seen: &mut Seen) {
        if let Some(current) = number(&self.tasks) {
            seen.tasks = seen.tasks.max(current);
        }
        self.sample_memory(seen);
    }

    fn sample_memory(&self, seen: &mut Seen) {
        if let Memory::Sampled(current) = &self.memory
            && let Some(current) = current.iter().find_map(number)
        {
            seen.memory = seen.memory.max(current);
        }
    }

    fn stats(&self, seen: &mut Seen) -> Stats {
        // One last look: what the payload used is partly still counted, however short its run.
        self.sample_memory(seen);
        Stats {
            peak_memory: match &self.memory {
                Memory::Peak(peak) => peak.iter().find_map(number),
                // Nothing seen is no measurement, not a run that used no memory.
                Memory::Sampled(_) => Some(seen.memory).filter(|&most| most > 0),
            },
            cpu: self.cpu(),
            peak_tasks: self
                .peak_tasks
                .as_ref()
                .and_then(number)
                .or(Some(seen.tasks)),
            // Either cgroup's: with the controllers off for `run`, the scope's backstop is the
            // limit, and its counts are the only ones left.
            oom_kills: [&self.memory_events, &self.scope_memory_events]
                .into_iter()
                .filter_map(|held| key(&held.read().ok()?, "oom_kill"))
                .max()
                .unwrap_or(0),
        }
    }
}

impl Run {
    /// Checks the scope the keeper reported, enables the controllers, writes the limits and opens
    /// every file the run needs.
    pub(super) fn prepare(scope: &Path, limits: &Limits, go: PipeWriter) -> io::Result<Self> {
        let named = scope
            .file_name()
            .and_then(|name| name.to_str())
            .is_some_and(|name| name.starts_with("morecode-run-") && name.ends_with(".scope"));
        if !scope.starts_with("/sys/fs/cgroup/") || scope.components().count() < 5 || !named {
            return Err(io::Error::other(format!(
                "the keeper reported an unexpected cgroup {}",
                scope.display()
            )));
        }
        let scope = Dir::open(scope)?;
        let delegated = scope.read("cgroup.controllers")?;
        let enabled = controllers(&delegated).map_err(|missing| {
            io::Error::other(format!(
                "the scope has no {} controller delegated (it has: {})",
                missing.join(", "),
                delegated.trim()
            ))
        })?;
        for needed in ["cgroup.kill", "cgroup.events", "cgroup.freeze"] {
            if !scope.has(needed) {
                return Err(io::Error::other(format!(
                    "the cgroup has no {needed} (cgroup.kill needs Linux 5.14)"
                )));
            }
        }
        let enable: Vec<_> = enabled.iter().map(|c| format!("+{c}")).collect();
        scope.write("cgroup.subtree_control", &enable.join(" "))?;
        let leaf = scope.child("run")?;
        let cpu = enabled.contains(&CPU).then_some("cpu.max");
        for needed in ["memory.max", "pids.max"].into_iter().chain(cpu) {
            if !leaf.has(needed) {
                return Err(io::Error::other(format!("the cgroup has no {needed}")));
            }
        }
        leaf.write("memory.max", &limits.memory.to_string())?;
        // Missing when the kernel does not account swap; then there is nothing to turn off.
        if leaf.has("memory.swap.max") {
            leaf.write("memory.swap.max", "0")?;
        }
        // One out-of-memory kill takes the whole payload, not one of its processes.
        if leaf.has("memory.oom.group") {
            leaf.write("memory.oom.group", "1")?;
        }
        leaf.write("pids.max", &limits.tasks.to_string())?;
        if let Some(cpu) = cpu {
            leaf.write(cpu, ONE_CORE)?;
        }
        let scope = Scope::hold(scope, leaf)?;
        Ok(Self {
            scope: Arc::new(scope),
            go,
            seen: Seen::default(),
        })
    }

    /// How long to wait between two looks at the run, where the caller would wait `usual`.
    pub(super) fn tick(&self, usual: Duration) -> Duration {
        self.scope.counters.tick(usual)
    }

    /// Lets the keeper start the payload.
    pub(super) fn go(&mut self) -> io::Result<()> {
        self.go.write_all(b"go\n")
    }

    /// Kills every process in the scope: the keeper, the payload, and whatever either started,
    /// in whichever of the scope's cgroups it went. See [`Scope::kill`].
    pub(super) fn kill(&self) -> io::Result<()> {
        self.scope.kill()
    }

    /// Waits up to `wait` for the scope to hold no process, after [`kill`](Self::kill). See
    /// [`Scope::wait_until_empty`].
    pub(super) fn wait_until_empty(&self, wait: Duration) -> io::Result<()> {
        self.scope.wait_until_empty(wait)
    }

    /// Notes the current number of tasks, and the memory where there is no `memory.peak`, and
    /// returns the CPU time used so far.
    pub(super) fn sample(&mut self) -> Option<Duration> {
        self.scope.counters.sample(&mut self.seen);
        self.scope.counters.cpu()
    }

    /// Whether the payload made more cgroups than [`MOST_CGROUPS`] in its scope.
    pub(super) fn too_many_cgroups(&self) -> bool {
        self.scope
            .stat
            .read()
            .ok()
            .and_then(|stat| key(&stat, "nr_descendants"))
            .is_some_and(|cgroups| cgroups > MOST_CGROUPS)
    }

    pub(super) fn stats(&mut self) -> Stats {
        self.scope.counters.stats(&mut self.seen)
    }
}

impl Drop for Run {
    fn drop(&mut self) {
        let _ = self.scope.kill();
        // Off the run's path: systemd may take seconds to give up on the scope.
        let scope = Arc::clone(&self.scope);
        let spawned = std::thread::Builder::new()
            .name("morecode-scope".to_owned())
            .spawn(move || scope.clean_up());
        if spawned.is_err() {
            self.scope.clean_up();
        }
    }
}

impl Scope {
    fn hold(scope: Dir, leaf: Dir) -> io::Result<Self> {
        Ok(Self {
            kill: scope.hold("cgroup.kill", OFlags::WRONLY)?,
            events: scope.hold("cgroup.events", OFlags::RDONLY)?,
            freeze: scope.hold("cgroup.freeze", OFlags::WRONLY)?,
            stat: scope.hold("cgroup.stat", OFlags::RDONLY)?,
            counters: Counters::hold(&leaf, &scope)?,
            dirs: [scope.child("keeper")?.held()?, leaf.held()?, scope.held()?],
        })
    }

    /// Kills every process in the scope, and puts back the modes systemd needs to see the scope
    /// empty and remove it. A scope systemd has already removed, being empty, has nothing left to
    /// kill.
    ///
    /// `cgroup.kill` has sent every one of its processes a `SIGKILL` by the time it returns, and a
    /// process with a `SIGKILL` pending never runs its own code again. But a system call it was
    /// already in still completes (a `chmod`, a write of `cpu.max`), and the kill misses a process
    /// whose main thread has ended: [`wait_until_empty`](Self::wait_until_empty) deals with both.
    fn kill(&self) -> io::Result<()> {
        let killed = match self.kill.write("1") {
            Err(error) if !gone(&error) => Err(io::Error::new(
                error.kind(),
                format!("{}: {error}", self.kill.path.display()),
            )),
            _ => Ok(()),
        };
        self.restore();
        killed
    }

    /// Waits up to `wait` for the scope to hold no process, after [`kill`](Self::kill). Every
    /// [`LIFT_EVERY`] while it is populated, it puts back the modes, kills every process and
    /// thread still listed in a populated cgroup of the scope, and lifts their throttles: see
    /// [`walk`](Self::walk).
    fn wait_until_empty(&self, wait: Duration) -> io::Result<()> {
        let deadline = Instant::now() + wait;
        let mut lift_at = Instant::now() + LIFT_EVERY;
        while self.populated() {
            let now = Instant::now();
            if now >= deadline {
                return Err(io::Error::other(
                    "a process of the run outlived cgroup.kill",
                ));
            }
            if now >= lift_at {
                self.restore();
                self.walk(Walk::Lift, deadline);
                lift_at = Instant::now() + LIFT_EVERY;
            }
            std::thread::sleep(Duration::from_millis(1));
        }
        // A `chmod` in flight at the kill may have landed since. Nothing is left to do another.
        self.restore();
        Ok(())
    }

    /// What [`Run`]'s drop leaves to a thread of its own: once the scope is empty, removes every
    /// cgroup below it, deepest first, then leaves the scope itself to systemd, and removes its
    /// directory only if systemd has given up on it.
    ///
    /// systemd removes an empty scope as soon as it sees it empty, but gives up on one that holds
    /// a cgroup it cannot enter (the payload locked it) or a deep chain of them, and then leaves
    /// the directory with its unit gone. Removing the scope before systemd has seen it empty would
    /// leave its unit active, with no cgroup, instead.
    fn clean_up(&self) {
        // Empty already, unless an error ended the run before its scope was.
        let _ = self.wait_until_empty(CLEAN_UP_FOR);
        self.walk(Walk::Remove, Instant::now() + CLEAN_UP_FOR);
        let deadline = Instant::now() + SYSTEMD_REMOVES_WITHIN;
        while !self.removed() {
            if Instant::now() >= deadline {
                self.remove_scope();
                return;
            }
            std::thread::sleep(Duration::from_millis(10));
        }
    }

    /// Removes the scope's directory, which systemd left: from its parent, by the name
    /// [`Run::prepare`] checked.
    fn remove_scope(&self) {
        let scope = &self.dirs[2];
        let Some(name) = scope
            .path
            .file_name()
            .and_then(|name| CString::new(name.as_encoded_bytes()).ok())
        else {
            return;
        };
        if let Ok(parent) = rustix::fs::openat(&scope.file, "..", Dir::FLAGS, Mode::empty()) {
            let _ = rustix::fs::unlinkat(&parent, &name, rustix::fs::AtFlags::REMOVEDIR);
        }
    }

    /// Walks the scope and the cgroups below it, the payload's own included.
    ///
    /// [`Walk::Lift`] visits the scope and every cgroup with a process left in it, and the
    /// cgroups above those. In each it first SIGKILLs every process and thread still listed (see
    /// [`kill_members`]), then lifts what the payload may have set to keep its killed processes
    /// from running to their end: a `cpu.max` of a thousandth of a core, the least `cpu.weight`,
    /// `cpu.idle`, a low `memory.high`, an `io.max`. A killed process acts on its `SIGKILL` only
    /// once it runs, so the scope would not empty for a long while. An empty cgroup is never
    /// entered, and the walk stops once the scope is empty. [`Walk::Remove`] removes every cgroup
    /// below the scope, deepest first. Either stops at `deadline`, however many cgroups are left.
    ///
    /// The walk goes depth first through one descriptor at a time (down by name, back up by
    /// `..`), so no depth of nesting runs the server out of descriptors. Every directory is given
    /// back its mode before it is entered, listed or left, and a file the payload locked before it
    /// is written: the server is their owner. A cgroup that cannot be entered is skipped, and a
    /// parent that cannot be reached by `..` is reached again from the scope, so one subtree never
    /// ends the walk of the rest.
    fn walk(&self, walk: Walk, deadline: Instant) {
        let late = || Instant::now() >= deadline;
        let scope = &self.dirs[2].file;
        unlock(scope);
        let Ok(mut current) = rustix::fs::openat(scope, ".", Dir::FLAGS, Mode::empty()) else {
            return;
        };
        // The names from the scope down to `current`.
        let mut path: Vec<CString> = Vec::new();
        // The names of the cgroups still to visit, one list per level from the scope down to
        // `current`'s children.
        let mut pending: Vec<Vec<CString>> = Vec::new();
        loop {
            // Nothing left to lift for: a deep chain takes a while to walk.
            if late() || walk == Walk::Lift && !self.populated() {
                return;
            }
            unlock(&current);
            let mut below = subdirectories(&current);
            if walk == Walk::Lift {
                kill_members(&current);
                lift_one(&current, path.is_empty());
                below.retain(|name| !late() && may_be_populated(&current, name));
            }
            pending.push(below);
            loop {
                let Some(names) = pending.last_mut() else {
                    return;
                };
                if let Some(name) = names.pop() {
                    if let Some(child) = enter(&current, &name) {
                        current = child;
                        path.push(name);
                        break;
                    }
                    continue;
                }
                pending.pop();
                let Some(left) = path.pop() else {
                    return;
                };
                let depth = path.len();
                current = match leave(&current) {
                    Some(parent) => parent,
                    None => {
                        let Some((parent, reached)) = reach(scope, &path) else {
                            return;
                        };
                        path.truncate(reached);
                        pending.truncate(reached + 1);
                        parent
                    }
                };
                // Only from its own parent: a cgroup above it may hold one of the same name.
                if walk == Walk::Remove && path.len() == depth {
                    let _ = rustix::fs::unlinkat(&current, &left, rustix::fs::AtFlags::REMOVEDIR);
                }
            }
        }
    }

    /// Puts back every mode the payload changed. If it changed any, systemd may have missed the
    /// scope's last change of `cgroup.events` (it could not read it then): freezing and thawing
    /// the scope changes it again.
    fn restore(&self) {
        let held = [&self.kill, &self.events, &self.freeze]
            .into_iter()
            .chain(self.counters.held())
            .chain(&self.dirs);
        let mut changed = false;
        for held in held {
            changed |= held.restore();
        }
        if changed {
            let _ = self.freeze.write("1");
            let _ = self.freeze.write("0");
        }
    }

    /// Whether any process is left anywhere in the scope. A scope systemd removed is empty.
    fn populated(&self) -> bool {
        match self.events.read() {
            Ok(events) => key(&events, "populated") != Some(0),
            Err(error) => !gone(&error),
        }
    }

    /// Whether the scope's cgroup is gone.
    fn removed(&self) -> bool {
        self.events.read().is_err_and(|error| gone(&error))
    }
}

/// What [`Scope::walk`] does to each cgroup.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Walk {
    /// Kills what is listed in it and lifts its throttles.
    Lift,
    /// Removes it, once it is empty and the cgroups below it are removed.
    Remove,
}

/// One core: 100 ms of CPU in every 100 ms period. The `run` leaf's limit, and what
/// [`Walk::Lift`] puts back: enough for a killed process to end, and no more for one that has not.
const ONE_CORE: &str = "100000 100000";

/// What [`Walk::Lift`] puts back in each cgroup where the controller is on, besides `cpu.max`.
const LIFTED: [(&str, &str); 4] = [
    ("cpu.weight", "100"),
    ("cpu.idle", "0"),
    ("cpu.uclamp.max", "max"),
    ("memory.high", "max"),
];

/// Lifts the throttles of one cgroup, the scope (`scope`) or one below it, `io.max` device by
/// device. Only what is set is written: a write of `cpu.max` checks the limits of every cgroup
/// below it, so writing every level of a deep chain would cost the square of its depth.
fn lift_one(dir: &OwnedFd, scope: bool) {
    if read_unlocked(dir, "cpu.max").is_some_and(|max| !enough_cpu(max.trim(), scope)) {
        let _ = write_unlocked(dir, "cpu.max", ONE_CORE.as_bytes());
    }
    for (file, value) in LIFTED {
        if read_unlocked(dir, file).is_some_and(|now| now.trim() != value) {
            let _ = write_unlocked(dir, file, value.as_bytes());
        }
    }
    // Only the devices with a limit are listed.
    let Some(limits) = read_unlocked(dir, "io.max") else {
        return;
    };
    for device in limits
        .lines()
        .filter_map(|line| line.split_whitespace().next())
    {
        let line = format!("{device} rbps=max wbps=max riops=max wiops=max");
        let _ = write_unlocked(dir, "io.max", line.as_bytes());
    }
}

/// Whether a `cpu.max` of `max` lets a killed process run: on the scope, which bounds every
/// cgroup below it, one core exactly, so that a process the kill missed never gets more; below
/// it, at least one core.
fn enough_cpu(max: &str, scope: bool) -> bool {
    if scope {
        return max == ONE_CORE;
    }
    let Some((quota, period)) = max.split_once(' ') else {
        return false;
    };
    quota == "max"
        || matches!(
            (quota.parse::<u64>(), period.parse::<u64>()),
            (Ok(quota), Ok(period)) if quota >= period
        )
}

/// SIGKILLs every process and thread listed in the cgroup `dir`.
///
/// `cgroup.kill` misses some. A process whose main thread ended with the `exit` system call (not
/// `exit_group`) lives on in its other threads, and Linux 7.2 signals only its exited leader. A
/// signal to its id, or to a thread's, reaches them all.
///
/// Each id is signalled through a pidfd, and only if it is still listed once the pidfd is open:
/// an id that a process outside the scope took over after its own died is never signalled.
fn kill_members(dir: &OwnedFd) {
    for file in ["cgroup.procs", "cgroup.threads"] {
        let ids = listed(dir, file).unwrap_or_default();
        for ids in ids.chunks(KILLED_AT_ONCE) {
            let opened: Vec<(i32, OwnedFd)> = ids
                .iter()
                .filter_map(|&id| {
                    let pid = Pid::from_raw(id)?;
                    let pidfd = rustix::process::pidfd_open(pid, PidfdFlags::empty())
                        // A thread that does not lead its group.
                        .or_else(|_| rustix::process::pidfd_open(pid, PIDFD_THREAD));
                    Some((id, pidfd.ok()?))
                })
                .collect();
            if opened.is_empty() {
                continue;
            }
            let Some(still) = listed(dir, file) else {
                break;
            };
            for (id, pidfd) in opened {
                if still.contains(&id) {
                    let _ = rustix::process::pidfd_send_signal(&pidfd, Signal::KILL);
                }
            }
        }
    }
}

/// The ids in `file` of the cgroup `dir`, `cgroup.procs` or `cgroup.threads`.
fn listed(dir: &OwnedFd, file: &str) -> Option<Vec<i32>> {
    let text = read_unlocked(dir, file)?;
    Some(
        text.lines()
            .filter_map(|id| id.trim().parse().ok())
            .collect(),
    )
}

/// Whether the cgroup `name` below `dir` may hold a process: not when its `cgroup.events` says
/// it holds none, or when it is gone. One the payload locked may.
fn may_be_populated(dir: &OwnedFd, name: &CStr) -> bool {
    let mut events = name.to_bytes().to_vec();
    events.extend_from_slice(b"/cgroup.events");
    let Ok(events) = CString::new(events) else {
        return true;
    };
    let flags = OFlags::RDONLY | OFlags::NOFOLLOW | OFlags::CLOEXEC;
    match rustix::fs::openat(dir, &events, flags, Mode::empty()) {
        Ok(file) => {
            let mut text = String::new();
            match fs::File::from(file).read_to_string(&mut text) {
                Ok(_) => key(&text, "populated") != Some(0),
                Err(error) => !gone(&error),
            }
        }
        Err(rustix::io::Errno::NOENT | rustix::io::Errno::NODEV) => false,
        Err(_) => true,
    }
}

/// Opens `file` in `dir`, first giving it back its default mode if the payload took it away.
fn open_unlocked(dir: &OwnedFd, file: &str, flags: OFlags) -> io::Result<fs::File> {
    let flags = flags | OFlags::NOFOLLOW | OFlags::CLOEXEC;
    let open = || rustix::fs::openat(dir, file, flags, Mode::empty());
    match open() {
        Err(rustix::io::Errno::ACCESS) => {
            rustix::fs::chmodat(
                dir,
                file,
                Mode::from_raw_mode(0o644),
                rustix::fs::AtFlags::empty(),
            )?;
            open()
        }
        opened => opened,
    }
    .map(fs::File::from)
    .map_err(io::Error::from)
}

fn write_unlocked(dir: &OwnedFd, file: &str, value: &[u8]) -> io::Result<()> {
    open_unlocked(dir, file, OFlags::WRONLY)?.write_all(value)
}

/// The whole of `file` in `dir`, or `None` where it is missing (its controller is off).
fn read_unlocked(dir: &OwnedFd, file: &str) -> Option<String> {
    let mut text = String::new();
    open_unlocked(dir, file, OFlags::RDONLY)
        .ok()?
        .read_to_string(&mut text)
        .ok()?;
    Some(text)
}

/// Gives the directory `dir` back the mode the server needs to search and list it. Through the
/// descriptor, so its mode does not matter.
fn unlock(dir: &impl AsFd) {
    let _ = rustix::fs::fchmod(dir, Mode::from_raw_mode(UNLOCKED_DIR));
}

/// The cgroup `name` below `dir`, given back its mode first, whatever it is: a directory the
/// payload made readable but not searchable (0400) opens, and then refuses everything inside it.
fn enter(dir: &OwnedFd, name: &CStr) -> Option<OwnedFd> {
    let _ = rustix::fs::chmodat(
        dir,
        name,
        Mode::from_raw_mode(UNLOCKED_DIR),
        rustix::fs::AtFlags::empty(),
    );
    rustix::fs::openat(dir, name, Dir::FLAGS, Mode::empty()).ok()
}

/// The parent of `dir`, a cgroup below the scope, given back its mode first.
fn leave(dir: &OwnedFd) -> Option<OwnedFd> {
    unlock(dir);
    enter(dir, c"..")
}

/// The deepest cgroup on `path` below `scope` the server can enter, and how many names down it
/// is: the cgroups below one it cannot enter are left, not the rest of the walk.
fn reach(scope: &impl AsFd, path: &[CString]) -> Option<(OwnedFd, usize)> {
    unlock(scope);
    let mut current = rustix::fs::openat(scope, ".", Dir::FLAGS, Mode::empty()).ok()?;
    for (depth, name) in path.iter().enumerate() {
        match enter(&current, name) {
            Some(child) => current = child,
            None => return Some((current, depth)),
        }
    }
    Some((current, path.len()))
}

/// The names of the cgroups directly below `dir`.
fn subdirectories(dir: &OwnedFd) -> Vec<CString> {
    let Ok(entries) = rustix::io::dup(dir).and_then(rustix::fs::Dir::new) else {
        return Vec::new();
    };
    entries
        .filter_map(Result::ok)
        .filter(|entry| entry.file_type() == rustix::fs::FileType::Directory)
        .map(|entry| entry.file_name().to_owned())
        .filter(|name| name.as_bytes() != b"." && name.as_bytes() != b"..")
        .collect()
}

/// Whether `error` says the cgroup is gone: systemd removes an empty scope.
fn gone(error: &io::Error) -> bool {
    matches!(error.raw_os_error(), Some(libc::ENOENT | libc::ENODEV))
}

/// The number a single-value cgroup file such as `pids.current` holds.
fn number(held: &Held) -> Option<u64> {
    held.read().ok()?.trim().parse().ok()
}

/// A cgroup file or directory opened before the payload starts, with the mode it had then.
struct Held {
    file: fs::File,
    mode: RawMode,
    path: PathBuf,
}

impl Held {
    fn new(fd: OwnedFd, path: PathBuf) -> io::Result<Self> {
        let mode = rustix::fs::fstat(&fd).map_err(io::Error::from)?.st_mode & 0o7777;
        Ok(Self {
            file: fd.into(),
            mode,
            path,
        })
    }

    /// Reads the whole file, from its start, with the OS error code kept for [`gone`].
    fn read(&self) -> io::Result<String> {
        let mut bytes = Vec::new();
        let mut buffer = [0; 4096];
        loop {
            let read = self.file.read_at(&mut buffer, bytes.len() as u64)?;
            if read == 0 {
                break;
            }
            bytes.extend_from_slice(&buffer[..read]);
        }
        String::from_utf8(bytes)
            .map_err(|_| io::Error::other(format!("{} is not text", self.path.display())))
    }

    /// Writes `value`, with the OS error code kept for [`gone`].
    fn write(&self, value: &str) -> io::Result<()> {
        self.file.write_all_at(value.as_bytes(), 0)
    }

    /// Puts back the mode it had when it was opened. Returns whether it had changed.
    fn restore(&self) -> bool {
        let Ok(stat) = rustix::fs::fstat(&self.file) else {
            return false;
        };
        if stat.st_mode & 0o7777 == self.mode {
            return false;
        }
        let _ = rustix::fs::fchmod(&self.file, Mode::from_raw_mode(self.mode));
        true
    }
}

/// A cgroup directory, held open: its files are reached through the descriptor, never by path.
struct Dir {
    fd: OwnedFd,
    path: PathBuf,
}

impl Dir {
    const FLAGS: OFlags = OFlags::RDONLY
        .union(OFlags::DIRECTORY)
        .union(OFlags::NOFOLLOW)
        .union(OFlags::CLOEXEC);

    fn open(path: &Path) -> io::Result<Self> {
        let fd = rustix::fs::open(path, Self::FLAGS, Mode::empty()).map_err(|error| {
            io::Error::new(
                io::Error::from(error).kind(),
                format!("{}: {error}", path.display()),
            )
        })?;
        Ok(Self {
            fd,
            path: path.to_owned(),
        })
    }

    fn child(&self, name: &str) -> io::Result<Self> {
        let path = self.path.join(name);
        let fd = rustix::fs::openat(&self.fd, name, Self::FLAGS, Mode::empty())
            .map_err(|error| self.annotate(name, error.into()))?;
        Ok(Self { fd, path })
    }

    fn has(&self, file: &str) -> bool {
        rustix::fs::statat(&self.fd, file, rustix::fs::AtFlags::SYMLINK_NOFOLLOW).is_ok()
    }

    fn file(&self, file: &str, flags: OFlags) -> io::Result<fs::File> {
        let flags = flags | OFlags::NOFOLLOW | OFlags::CLOEXEC;
        rustix::fs::openat(&self.fd, file, flags, Mode::empty())
            .map(fs::File::from)
            .map_err(io::Error::from)
    }

    /// Opens `file` to be reached through its descriptor from now on.
    fn hold(&self, file: &str, flags: OFlags) -> io::Result<Held> {
        let opened = self
            .file(file, flags)
            .map_err(|error| self.annotate(file, error))?;
        Held::new(opened.into(), self.path.join(file))
    }

    /// This directory, to be reached through its descriptor from now on.
    fn held(self) -> io::Result<Held> {
        Held::new(self.fd, self.path)
    }

    fn read(&self, file: &str) -> io::Result<String> {
        let mut text = String::new();
        self.file(file, OFlags::RDONLY)
            .and_then(|mut handle| handle.read_to_string(&mut text))
            .map_err(|error| self.annotate(file, error))?;
        Ok(text)
    }

    fn write(&self, file: &str, value: &str) -> io::Result<()> {
        let mut pause = Duration::from_micros(500);
        let mut waited = Duration::ZERO;
        loop {
            let written = self
                .file(file, OFlags::WRONLY)
                .and_then(|mut handle| handle.write_all(value.as_bytes()));
            match written {
                // A process that just left the cgroup (the keeper's `mkdir`) still counts for a
                // few milliseconds, and the kernel refuses to enable controllers until it is gone.
                Err(error) if error.raw_os_error() == Some(libc::EBUSY) && waited < BUSY_FOR => {
                    std::thread::sleep(pause);
                    waited += pause;
                    pause = (pause * 2).min(Duration::from_millis(16));
                }
                result => return result.map_err(|error| self.annotate(file, error)),
            }
        }
    }

    fn annotate(&self, file: &str, error: io::Error) -> io::Error {
        let path = self.path.join(file);
        io::Error::new(error.kind(), format!("{}: {error}", path.display()))
    }
}

/// The value of `name` in a flat-keyed cgroup file such as `cpu.stat`.
fn key(text: &str, name: &str) -> Option<u64> {
    text.lines().find_map(|line| {
        let (key, value) = line.split_once(' ')?;
        (key == name).then(|| value.trim().parse().ok()).flatten()
    })
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::PermissionsExt;

    use proptest::prelude::*;

    use super::*;

    #[test]
    fn ubuntu_22_04s_delegation_is_used_without_cpu() {
        assert_eq!(controllers("memory pids\n"), Ok(vec!["memory", "pids"]));
        assert_eq!(
            controllers("cpuset cpu io memory pids\n"),
            Ok(vec!["memory", "pids", "cpu"])
        );
        // `cpuset` is not `cpu`.
        assert_eq!(
            controllers("cpuset memory pids"),
            Ok(vec!["memory", "pids"])
        );
        assert_eq!(controllers("cpu pids"), Err(vec!["memory"]));
        assert_eq!(controllers(""), Err(vec!["memory", "pids"]));
    }

    proptest! {
        #[test]
        fn a_scope_is_refused_only_without_memory_or_pids(
            delegated in proptest::sample::subsequence(
                vec!["cpuset", "cpu", "io", "memory", "hugetlb", "pids", "rdma", "misc"],
                0..=8,
            )
            .prop_shuffle(),
        ) {
            let has = |c: &str| delegated.contains(&c);
            match controllers(&delegated.join(" ")) {
                Ok(enabled) => {
                    prop_assert!(has("memory") && has("pids"));
                    prop_assert!(enabled.contains(&"memory") && enabled.contains(&"pids"));
                    prop_assert_eq!(enabled.contains(&"cpu"), has("cpu"));
                    // Nothing the scope lacks is written to `cgroup.subtree_control`.
                    prop_assert!(enabled.iter().all(|c| has(c)), "{:?}", enabled);
                }
                Err(missing) => {
                    prop_assert!(!missing.is_empty());
                    for c in REQUIRED {
                        prop_assert_eq!(missing.contains(&c), !has(c));
                    }
                    prop_assert!(!missing.contains(&CPU));
                }
            }
        }
    }

    #[test]
    fn the_keepers_reports_are_parsed_and_anything_else_ends_them() {
        assert_eq!(
            parse("cgroup /sys/fs/cgroup/a b"),
            Some(Report::Cgroup(PathBuf::from("/sys/fs/cgroup/a b")))
        );
        assert_eq!(parse("started"), Some(Report::Started));
        assert_eq!(parse("exit 137"), Some(Report::Exit(137)));
        assert_eq!(parse("exit x"), None);
        assert_eq!(parse("hello"), None);
    }

    #[test]
    fn reports_are_read_line_by_line_and_an_endless_line_ends_them() {
        let mut pipe = io::Cursor::new(b"cgroup /sys/fs/cgroup/a\nstarted\nexit 0\n".to_vec());
        assert_eq!(
            next_report(&mut pipe),
            Some(Report::Cgroup(PathBuf::from("/sys/fs/cgroup/a")))
        );
        assert_eq!(next_report(&mut pipe), Some(Report::Started));
        assert_eq!(next_report(&mut pipe), Some(Report::Exit(0)));
        assert_eq!(next_report(&mut pipe), None);
        // A line with no end: read up to the longest report, then given up.
        let mut endless = BufReader::new(io::repeat(b'x'));
        assert_eq!(next_report(&mut endless), None);
        let mut unended = io::Cursor::new(b"started".to_vec());
        assert_eq!(next_report(&mut unended), None);
        let mut long = vec![b'x'; usize::try_from(LONGEST_REPORT).unwrap()];
        long.extend_from_slice(b"\nstarted\n");
        assert_eq!(next_report(&mut io::Cursor::new(long)), None);
    }

    fn read_all(pipe: &[u8]) -> Vec<Report> {
        let mut reports = Vec::new();
        read_reports(io::Cursor::new(pipe.to_vec()), |report| {
            reports.push(report);
            true
        });
        reports
    }

    #[test]
    fn a_report_out_of_the_keepers_order_ends_them() {
        let cgroup = || Report::Cgroup(PathBuf::from("/sys/fs/cgroup/a"));
        assert_eq!(
            read_all(b"cgroup /sys/fs/cgroup/a\nstarted\nexit 0\n"),
            [cgroup(), Report::Started, Report::Exit(0)]
        );
        // A payload that could not join its cgroup never started.
        assert_eq!(
            read_all(b"cgroup /sys/fs/cgroup/a\nexit 1\n"),
            [cgroup(), Report::Exit(1)]
        );
        // A second `started`, as a payload writing on the pipe through `/proc` would add.
        assert_eq!(
            read_all(b"cgroup /sys/fs/cgroup/a\nstarted\nstarted\nexit 0\n"),
            [cgroup(), Report::Started]
        );
        assert_eq!(
            read_all(b"cgroup /sys/fs/cgroup/a\nstarted\nexit 0\nexit 0\n"),
            [cgroup(), Report::Started, Report::Exit(0)]
        );
        assert_eq!(
            read_all(b"cgroup /sys/fs/cgroup/a\ncgroup /sys/fs/cgroup/b\n"),
            [cgroup()]
        );
        assert_eq!(read_all(b"started\n"), []);
    }

    #[test]
    fn a_flood_of_valid_reports_is_never_queued() {
        let (reader, mut writer) = io::pipe().unwrap();
        let receive = reports(reader);
        // Writes until the reader has stopped and closed its end of the pipe.
        let flood = std::thread::spawn(move || {
            writer.write_all(b"cgroup /sys/fs/cgroup/a\nstarted\n")?;
            let lines = b"started\n".repeat(8192);
            loop {
                writer.write_all(&lines)?;
            }
        });
        let received: Vec<Report> = receive.iter().collect();
        assert_eq!(
            received,
            [
                Report::Cgroup(PathBuf::from("/sys/fs/cgroup/a")),
                Report::Started
            ]
        );
        let ended: io::Result<()> = flood.join().unwrap();
        assert_eq!(
            ended.unwrap_err().kind(),
            io::ErrorKind::BrokenPipe,
            "the reader still reads"
        );
    }

    #[test]
    fn a_lift_writes_cpu_max_only_where_a_killed_process_would_lack_a_core() {
        assert!(enough_cpu(ONE_CORE, true));
        // A payload that gave its scope every core, or eight, gets one back.
        assert!(!enough_cpu("max 100000", true));
        assert!(!enough_cpu("800000 100000", true));
        assert!(!enough_cpu("1000 1000000", true));
        // Below the scope, which bounds them, a core or more is left alone.
        assert!(enough_cpu("max 100000", false));
        assert!(enough_cpu("100000 100000", false));
        assert!(enough_cpu("200000 100000", false));
        assert!(!enough_cpu("99999 100000", false));
        assert!(!enough_cpu("1000 1000000", false));
        assert!(!enough_cpu("garbled", false));
    }

    #[test]
    fn flat_keyed_files_are_read_by_key() {
        let stat = "usage_usec 1500\nuser_usec 1000\nsystem_usec 500\n";
        assert_eq!(key(stat, "usage_usec"), Some(1500));
        assert_eq!(key(stat, "system_usec"), Some(500));
        assert_eq!(key(stat, "usage"), None);
        let events = "low 0\nhigh 0\nmax 4\noom 2\noom_kill 1\noom_group_kill 1\n";
        assert_eq!(key(events, "oom_kill"), Some(1));
    }

    /// A folder standing in for a scope, with `cgroups` cgroups in it besides its leaves, and for
    /// the `cgroup.kill` only a real one has.
    fn fake_scope(cgroups: usize) -> (tempfile::TempDir, Scope) {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path();
        for file in ["cgroup.kill", "cgroup.freeze", "cgroup.stat"] {
            fs::write(path.join(file), "").unwrap();
        }
        let names = (0..cgroups).map(|n| format!("c{n}"));
        for name in ["keeper".to_owned(), "run".to_owned()]
            .into_iter()
            .chain(names)
        {
            fs::create_dir(path.join(name)).unwrap();
        }
        for dir in [path.to_owned(), path.join("run")] {
            for file in [
                "cpu.stat",
                "pids.current",
                "memory.events",
                "memory.current",
            ] {
                fs::write(dir.join(file), "").unwrap();
            }
        }
        fs::write(path.join("cgroup.events"), "populated 1\n").unwrap();
        let opened = Dir::open(path).unwrap();
        let leaf = opened.child("run").unwrap();
        (dir, Scope::hold(opened, leaf).unwrap())
    }

    #[test]
    fn a_walk_stops_at_its_deadline() {
        let (dir, scope) = fake_scope(50);
        let left = || {
            fs::read_dir(dir.path())
                .unwrap()
                .flatten()
                .filter(|entry| {
                    entry.file_name().to_str().unwrap().starts_with('c') && entry.path().is_dir()
                })
                .count()
        };
        fs::write(dir.path().join("cpu.max"), "max 100000").unwrap();
        for walk in [Walk::Lift, Walk::Remove] {
            scope.walk(walk, Instant::now());
        }
        assert_eq!(left(), 50);
        let max = || fs::read_to_string(dir.path().join("cpu.max")).unwrap();
        assert_eq!(max(), "max 100000");
        let later = Instant::now() + Duration::from_secs(60);
        scope.walk(Walk::Remove, later);
        assert_eq!(left(), 0);
        // Never back to `max`: a process the kill missed would get every core.
        scope.walk(Walk::Lift, later);
        assert_eq!(max(), "100000 100000");
    }

    #[test]
    fn an_empty_scope_has_its_modes_back() {
        let (dir, scope) = fake_scope(0);
        let events = dir.path().join("cgroup.events");
        let mode = || fs::metadata(&events).unwrap().permissions().mode() & 0o777;
        let before = mode();
        fs::write(&events, "populated 0\n").unwrap();
        // As a `chmod` the kill found half done: systemd cannot see that the scope is empty.
        fs::set_permissions(&events, fs::Permissions::from_mode(0o000)).unwrap();
        scope.wait_until_empty(Duration::ZERO).unwrap();
        assert_eq!(mode(), before);
    }

    #[test]
    fn a_process_listed_after_more_than_the_server_may_open_is_killed() {
        use std::os::unix::process::ExitStatusExt;
        use std::process::Command;

        const NAME: &str = concat!(
            "sandbox::cgroup::tests::",
            "a_process_listed_after_more_than_the_server_may_open_is_killed"
        );
        const FEW_FILES: &str = "MORECODE_TEST_FEW_FILES";
        if std::env::var_os(FEW_FILES).is_none() {
            // Again in a process of its own, which may open 128 files.
            let out = Command::new("/bin/sh")
                .args(["-c", r#"ulimit -n 128 && exec "$0" --exact "$1""#])
                .arg(std::env::current_exe().unwrap())
                .arg(NAME)
                .env(FEW_FILES, "1")
                .output()
                .unwrap();
            let said = String::from_utf8_lossy(&out.stdout);
            assert!(out.status.success() && said.contains("1 passed"), "{said}");
            return;
        }
        let sleeper = || Command::new("sleep").arg("60").spawn().unwrap();
        let [mut first, mut last] = [sleeper(), sleeper()];
        // One process listed a thousand times takes as many pidfds as a thousand of them.
        let mut listed = format!("{}\n", first.id()).repeat(1000);
        listed.push_str(&format!("{}\n", last.id()));
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("cgroup.procs"), listed).unwrap();
        kill_members(&Dir::open(dir.path()).unwrap().fd);
        let deadline = Instant::now() + Duration::from_secs(5);
        let mut ended = last.try_wait().unwrap();
        while ended.is_none() && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(5));
            ended = last.try_wait().unwrap();
        }
        for child in [&mut first, &mut last] {
            let _ = child.kill();
            let _ = child.wait();
        }
        let signal = ended.and_then(|status| status.signal());
        assert_eq!(signal, Some(libc::SIGKILL), "the last process is left");
    }

    /// Folders standing in for a `run` leaf and its scope, and the counters held in them.
    struct Fake {
        leaf: tempfile::TempDir,
        scope: tempfile::TempDir,
        counters: Counters,
        seen: Seen,
    }

    impl Fake {
        fn new(peak: Option<u64>) -> Self {
            let [leaf, scope] = [(); 2].map(|()| tempfile::tempdir().unwrap());
            for dir in [&leaf, &scope] {
                for file in [
                    "cpu.stat",
                    "pids.current",
                    "memory.events",
                    "memory.current",
                ] {
                    fs::write(dir.path().join(file), "").unwrap();
                }
                if let Some(peak) = peak {
                    fs::write(dir.path().join("memory.peak"), format!("{peak}\n")).unwrap();
                }
            }
            let open = |dir: &tempfile::TempDir| Dir::open(dir.path()).unwrap();
            let counters = Counters::hold(&open(&leaf), &open(&scope)).unwrap();
            Self {
                leaf,
                scope,
                counters,
                seen: Seen::default(),
            }
        }

        fn sample(&mut self) {
            self.counters.sample(&mut self.seen);
        }

        fn peak_memory(&mut self) -> Option<u64> {
            self.counters.stats(&mut self.seen).peak_memory
        }
    }

    /// Writes `dir`'s `memory.current`, in place as the server holds it open: empty for `None`, a
    /// file that gives no number.
    fn set_current(dir: &tempfile::TempDir, current: Option<u64>) {
        let text = current.map_or_else(String::new, |current| format!("{current}\n"));
        fs::write(dir.path().join("memory.current"), text).unwrap();
    }

    #[test]
    fn memory_is_sampled_only_without_memory_peak() {
        let with = Fake::new(Some(0)).counters;
        assert!(matches!(with.memory, Memory::Peak(_)));
        assert_eq!(
            with.tick(Duration::from_millis(5)),
            Duration::from_millis(5)
        );
        let without = Fake::new(None).counters;
        assert!(matches!(without.memory, Memory::Sampled(_)));
        assert_eq!(without.tick(Duration::from_millis(5)), MEMORY_TICK);
        assert_eq!(without.tick(Duration::ZERO), Duration::ZERO);
    }

    #[test]
    fn a_run_with_nothing_seen_has_no_peak() {
        let mut run = Fake::new(None);
        run.sample();
        assert_eq!(run.peak_memory(), None);
        set_current(&run.leaf, Some(0));
        run.sample();
        assert_eq!(run.peak_memory(), None);
    }

    #[test]
    fn the_scopes_memory_is_sampled_where_the_leafs_is_gone() {
        let mut run = Fake::new(None);
        set_current(&run.scope, Some(7));
        set_current(&run.leaf, Some(5));
        run.sample();
        assert_eq!(run.peak_memory(), Some(5));
        // The payload turned the controllers off for `run`.
        set_current(&run.leaf, None);
        run.sample();
        assert_eq!(run.peak_memory(), Some(7));
    }

    proptest! {
        /// The sampled peak is the most any look saw, the last one at the end included.
        #[test]
        fn the_sampled_peak_is_the_most_seen(
            looks in proptest::collection::vec(proptest::option::of(0..1_u64 << 40), 0..20),
            at_end in proptest::option::of(0..1_u64 << 40),
        ) {
            let mut run = Fake::new(None);
            for current in &looks {
                set_current(&run.leaf, *current);
                run.sample();
            }
            set_current(&run.leaf, at_end);
            let most = looks.iter().chain([&at_end]).flatten().copied().max();
            prop_assert_eq!(run.peak_memory(), most.filter(|&most| most > 0));
        }

        #[test]
        fn memory_peak_is_taken_over_anything_current(
            peak in 0..1_u64 << 40,
            looks in proptest::collection::vec(0..1_u64 << 40, 0..8),
        ) {
            let mut run = Fake::new(Some(peak));
            for current in looks {
                set_current(&run.leaf, Some(current));
                run.sample();
            }
            prop_assert_eq!(run.peak_memory(), Some(peak));
        }
    }

    #[test]
    fn the_scope_backstop_sits_above_the_run_limits() {
        let systemd = Systemd {
            path: PathBuf::from("/usr/bin/systemd-run"),
            expand_environment: true,
        };
        let limits = Limits::default();
        let argv: Vec<String> = systemd
            .argv(&limits, vec!["/usr/bin/true".into()])
            .into_iter()
            .map(|arg| arg.into_string().unwrap())
            .collect();
        let memory = format!("--property=MemoryMax={}", limits.memory + (64 << 20));
        assert!(argv.contains(&memory), "{argv:?}");
        assert!(argv.contains(&"--property=MemorySwapMax=0".to_owned()));
        assert!(argv.contains(&format!("--property=TasksMax={}", limits.tasks + 8)));
        assert!(argv.contains(&"--property=Delegate=yes".to_owned()));
        assert_eq!(argv.last().map(String::as_str), Some("/usr/bin/true"));
    }

    #[test]
    fn systemd_never_expands_variables_in_the_payloads_arguments() {
        let systemd = |expand_environment| Systemd {
            path: PathBuf::from("/usr/bin/systemd-run"),
            expand_environment,
        };
        let has_flag = |systemd: Systemd| {
            let argv = systemd.argv(&Limits::default(), vec!["${HOME}".into()]);
            let end = argv.iter().position(|arg| arg == "--").unwrap();
            argv[..end].contains(&"--expand-environment=no".into())
        };
        assert!(has_flag(systemd(true)));
        // A systemd without the option never expands a scope's command line.
        assert!(!has_flag(systemd(false)));
    }
}
