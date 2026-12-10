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
//! them was in still completes: both sides then put back the modes systemd needs and lift every
//! throttle, so that the killed processes can end, and the server lifts them again until the
//! scope is empty.

use std::ffi::{CStr, CString, OsString};
use std::fs;
use std::io::{self, BufRead, BufReader, PipeReader, PipeWriter, Read, Write};
use std::os::fd::{AsFd, OwnedFd};
use std::os::unix::fs::FileExt;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{self, Receiver};
use std::time::{Duration, Instant};

use rustix::fs::{Mode, OFlags, RawMode};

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
/// whole scope through fd 8, then, with nothing left in it that could undo them, lifts what would
/// keep the killed processes from ending, puts back the modes systemd needs, and freezes and thaws
/// the scope so that systemd reads `cgroup.events` again.
const REAPER: &str = r#"cg=$1
case $cg in /sys/fs/cgroup/?*/?*) ;; *) exit 1 ;; esac
echo 1 >&8
exec 8>&-
chmod -R u+rwX "$cg"
find "$cg" -type d -exec /bin/sh -c 'for d; do
  echo "max 100000" > "$d/cpu.max"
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

/// How often [`Run::wait_until_empty`] puts back the modes and lifts the throttles again.
const LIFT_EVERY: Duration = Duration::from_millis(20);

/// The mode a cgroup directory is given back before the server enters it: its owner may list it,
/// search it and add to it.
const UNLOCKED_DIR: RawMode = 0o755;

/// The variables `systemd-run` needs to reach the user manager; nothing else of the server's
/// environment reaches the scope, and the keeper clears even these for the payload.
const SYSTEMD_ENVIRONMENT: [&str; 3] = ["PATH", "XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS"];

/// The controllers the `run` leaf needs.
const CONTROLLERS: [&str; 3] = ["cpu", "memory", "pids"];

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

/// One run's scope and its `run` leaf, limits written, and the line that lets the keeper go.
///
/// The scope belongs to the payload's user, so without bubblewrap the payload may `chmod` any of
/// its files or directories, which refuses every later open, the server's included. Every file the
/// server needs once the payload runs is therefore opened here, before it starts, and reached only
/// through that descriptor: a mode is checked when a file is opened, never when an open one is
/// read or written. (Renaming is no threat: cgroup v2 refuses it.)
///
/// Dropping it kills the whole scope.
pub(super) struct Run {
    /// The scope's `cgroup.kill`.
    kill: Held,
    /// The scope's `cgroup.events`, which says whether a process is left.
    events: Held,
    /// The scope's `cgroup.freeze`, only to make systemd read `cgroup.events` again.
    freeze: Held,
    /// The `run` leaf's counters.
    cpu: Held,
    tasks: Held,
    peak_tasks: Option<Held>,
    peak_memory: Option<Held>,
    memory_events: Held,
    /// The scope's, which still count once the payload turns the controllers off for `run`.
    scope_peak_memory: Option<Held>,
    scope_memory_events: Held,
    /// The scope and its two leaves, whose modes systemd needs back to remove them.
    dirs: [Held; 3],
    go: PipeWriter,
    /// The most tasks seen by [`sample`](Self::sample), for kernels without `pids.peak`.
    most_tasks: u64,
}

impl Run {
    /// Checks the scope the keeper reported, enables the controllers, writes the limits and opens
    /// every file the run needs.
    pub(super) fn prepare(scope: &Path, limits: &Limits, go: PipeWriter) -> io::Result<Self> {
        if !scope.starts_with("/sys/fs/cgroup/") || scope.components().count() < 5 {
            return Err(io::Error::other(format!(
                "the keeper reported an unexpected cgroup {}",
                scope.display()
            )));
        }
        let scope = Dir::open(scope)?;
        let delegated = scope.read("cgroup.controllers")?;
        let missing: Vec<_> = CONTROLLERS
            .into_iter()
            .filter(|wanted| !delegated.split_whitespace().any(|c| c == *wanted))
            .collect();
        if !missing.is_empty() {
            return Err(io::Error::other(format!(
                "the scope has no {} controller delegated (it has: {})",
                missing.join(", "),
                delegated.trim()
            )));
        }
        for needed in ["cgroup.kill", "cgroup.events", "cgroup.freeze"] {
            if !scope.has(needed) {
                return Err(io::Error::other(format!(
                    "the cgroup has no {needed} (cgroup.kill needs Linux 5.14)"
                )));
            }
        }
        scope.write("cgroup.subtree_control", "+cpu +memory +pids")?;
        let leaf = scope.child("run")?;
        for needed in ["memory.max", "pids.max", "cpu.max"] {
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
        // One core: 100 ms of CPU in every 100 ms period.
        leaf.write("cpu.max", "100000 100000")?;
        let optional = |file: &str| leaf.has(file).then(|| leaf.hold(file, OFlags::RDONLY));
        Ok(Self {
            kill: scope.hold("cgroup.kill", OFlags::WRONLY)?,
            events: scope.hold("cgroup.events", OFlags::RDONLY)?,
            freeze: scope.hold("cgroup.freeze", OFlags::WRONLY)?,
            cpu: leaf.hold("cpu.stat", OFlags::RDONLY)?,
            tasks: leaf.hold("pids.current", OFlags::RDONLY)?,
            peak_tasks: optional("pids.peak").transpose()?,
            peak_memory: optional("memory.peak").transpose()?,
            memory_events: leaf.hold("memory.events", OFlags::RDONLY)?,
            scope_peak_memory: scope
                .has("memory.peak")
                .then(|| scope.hold("memory.peak", OFlags::RDONLY))
                .transpose()?,
            scope_memory_events: scope.hold("memory.events", OFlags::RDONLY)?,
            dirs: [scope.child("keeper")?.held()?, leaf.held()?, scope.held()?],
            go,
            most_tasks: 0,
        })
    }

    /// Lets the keeper start the payload.
    pub(super) fn go(&mut self) -> io::Result<()> {
        self.go.write_all(b"go\n")
    }

    /// Kills every process in the scope: the keeper, the payload, and whatever either started,
    /// in whichever of the scope's cgroups it went. A scope systemd has already removed, being
    /// empty, has nothing left to kill.
    ///
    /// Then puts back the modes systemd needs to see the scope empty and remove it, and lifts
    /// every throttle in the scope. `cgroup.kill` has sent every one of its processes a `SIGKILL`
    /// by the time it returns, and a process with a `SIGKILL` pending never runs its own code
    /// again, but a system call it was already in still completes: a `chmod` or a write of
    /// `cpu.max` in flight can undo either afterwards. [`wait_until_empty`](Self::wait_until_empty)
    /// therefore does both again while the scope is populated.
    pub(super) fn kill(&self) -> io::Result<()> {
        let killed = match self.kill.write("1") {
            Err(error) if !gone(&error) => Err(io::Error::new(
                error.kind(),
                format!("{}: {error}", self.kill.path.display()),
            )),
            _ => Ok(()),
        };
        self.restore();
        // Even with nothing left: the walk unlocks the cgroups the payload made, which systemd must
        // enter to remove the scope.
        self.walk(Walk::Lift);
        killed
    }

    /// Walks the scope and every cgroup below it, the payload's own included. [`Walk::Lift`]
    /// lifts what the payload may have set on any of them to keep its killed processes from
    /// running to their end: a `cpu.max` of a thousandth of a core, the least `cpu.weight`,
    /// `cpu.idle`, a low `memory.high`, an `io.max`. A killed process acts on its `SIGKILL` only
    /// once it runs, so the scope would not empty for a long while. [`Walk::Remove`] removes the
    /// cgroups below the scope, deepest first.
    ///
    /// The walk goes depth first through one descriptor at a time (down by name, back up by
    /// `..`), so no depth of nesting runs the server out of descriptors. Every directory is given
    /// back its mode before it is entered, listed or left, and a file the payload locked before it
    /// is written: the server is their owner. A cgroup that cannot be entered is skipped, and a
    /// parent that cannot be reached by `..` is reached again from the scope, so one subtree never
    /// ends the walk of the rest.
    fn walk(&self, walk: Walk) {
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
            unlock(&current);
            if walk == Walk::Lift {
                lift_one(&current);
            }
            pending.push(subdirectories(&current));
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
        let held = [
            &self.kill,
            &self.events,
            &self.freeze,
            &self.cpu,
            &self.tasks,
        ]
        .into_iter()
        .chain(&self.peak_tasks)
        .chain(&self.peak_memory)
        .chain([&self.memory_events])
        .chain(&self.scope_peak_memory)
        .chain([&self.scope_memory_events])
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

    /// Waits up to `wait` for the scope to hold no process, after [`kill`](Self::kill). Every
    /// [`LIFT_EVERY`] it puts back the modes and lifts the throttles again, which a system call
    /// in flight when the scope was killed may have undone.
    pub(super) fn wait_until_empty(&self, wait: Duration) -> io::Result<()> {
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
                self.walk(Walk::Lift);
                lift_at = Instant::now() + LIFT_EVERY;
            }
            std::thread::sleep(Duration::from_millis(1));
        }
        self.remove();
        Ok(())
    }

    /// Removes every cgroup below the empty scope, deepest first, for systemd to remove the scope
    /// itself.
    fn remove(&self) {
        self.walk(Walk::Remove);
    }

    /// Whether any process is left anywhere in the scope. A scope systemd removed is empty.
    fn populated(&self) -> bool {
        match self.events.read() {
            Ok(events) => key(&events, "populated") != Some(0),
            Err(error) => !gone(&error),
        }
    }

    /// The CPU time the payload has used so far, all its processes together.
    pub(super) fn cpu(&self) -> Option<Duration> {
        let stat = self.cpu.read().ok()?;
        key(&stat, "usage_usec").map(Duration::from_micros)
    }

    /// Notes the current number of tasks, and returns the CPU time used so far.
    pub(super) fn sample(&mut self) -> Option<Duration> {
        if let Some(current) = number(&self.tasks) {
            self.most_tasks = self.most_tasks.max(current);
        }
        self.cpu()
    }

    pub(super) fn stats(&self) -> Stats {
        Stats {
            peak_memory: self
                .peak_memory
                .as_ref()
                .and_then(number)
                .or_else(|| self.scope_peak_memory.as_ref().and_then(number)),
            cpu: self.cpu(),
            peak_tasks: self
                .peak_tasks
                .as_ref()
                .and_then(number)
                .or(Some(self.most_tasks)),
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

impl Drop for Run {
    fn drop(&mut self) {
        let _ = self.kill();
    }
}

/// What [`Run::walk`] does to each cgroup.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Walk {
    /// Lifts its throttles.
    Lift,
    /// Removes it, once it is empty and the cgroups below it are removed.
    Remove,
}

/// What [`Walk::Lift`] writes into each cgroup, where the controller is on.
const LIFTED: [(&str, &str); 5] = [
    ("cpu.max", "max 100000"),
    ("cpu.weight", "100"),
    ("cpu.idle", "0"),
    ("cpu.uclamp.max", "max"),
    ("memory.high", "max"),
];

/// Lifts the throttles of one cgroup, `io.max` device by device.
fn lift_one(dir: &OwnedFd) {
    for (file, value) in LIFTED {
        let _ = write_unlocked(dir, file, value.as_bytes());
    }
    let Ok(limits) = open_unlocked(dir, "io.max", OFlags::RDONLY).and_then(|mut file| {
        let mut text = String::new();
        file.read_to_string(&mut text).map(|_| text)
    }) else {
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
    use super::*;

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
    fn flat_keyed_files_are_read_by_key() {
        let stat = "usage_usec 1500\nuser_usec 1000\nsystem_usec 500\n";
        assert_eq!(key(stat, "usage_usec"), Some(1500));
        assert_eq!(key(stat, "system_usec"), Some(500));
        assert_eq!(key(stat, "usage"), None);
        let events = "low 0\nhigh 0\nmax 4\noom 2\noom_kill 1\noom_group_kill 1\n";
        assert_eq!(key(events, "oom_kill"), Some(1));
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
