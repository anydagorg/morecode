//! The cgroup v2 layer: a delegated `systemd-run --user --scope` per run, with a keeper.
//!
//! The scope's own process is a small `sh` script, the keeper. It moves itself into a `keeper`
//! leaf, reports the scope's path, and waits. The server enables the controllers, writes the
//! limits into a `run` leaf and says `go`. The keeper starts the payload inside `run`, waits for
//! it, reports its exit status, and stays alive until the server has read `memory.peak` and the
//! other counters: an empty scope is removed by systemd at once, which would lose them.
//!
//! Protocol, one line each, keeper to server on fd 4: `cgroup <path>`, `started`, `exit <status>`.
//! Server to keeper on fd 5: `go`, then end of file to release it. End of file before `go` aborts
//! the run; end of file at any time kills whatever is left in `run`, so the payload dies with the
//! server.

use std::ffi::OsString;
use std::fs;
use std::io::{self, BufRead, BufReader, PipeReader, PipeWriter, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{self, Receiver};
use std::time::Duration;

use super::Limits;

const KEEPER: &str = r#"set -eu
cg=
while IFS= read -r line; do
  case $line in 0::*) cg=/sys/fs/cgroup${line#0::} ;; esac
done < /proc/self/cgroup
[ -n "$cg" ]
mkdir "$cg/keeper" "$cg/run"
echo 0 > "$cg/keeper/cgroup.procs"
echo "cgroup $cg" >&4
IFS= read -r go <&5
[ "$go" = go ]
{ read -r _ <&5 || :; echo 1 > "$cg/run/cgroup.kill" || :; } </dev/null >/dev/null 2>&1 3>&- 4>&- &
set +e
(
  echo 0 > "$cg/run/cgroup.procs" || exit 1
  echo started >&4
  exec /usr/bin/env -i "$@" 4>&- 5<&-
)
status=$?
exec 3>&-
echo "exit $status" >&4
wait
"#;

/// How long a cgroup file that answers `EBUSY` is retried.
const BUSY_FOR: Duration = Duration::from_millis(100);

/// The variables `systemd-run` needs to reach the user manager; nothing else of the server's
/// environment reaches the scope, and the keeper clears even these for the payload.
const SYSTEMD_ENVIRONMENT: [&str; 3] = ["PATH", "XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS"];

/// The controllers the `run` leaf needs.
const CONTROLLERS: [&str; 3] = ["cpu", "memory", "pids"];

/// What the keeper reported.
#[derive(Debug, PartialEq, Eq)]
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
        ]);
        argv.extend(payload);
        argv
    }
}

/// Reads the keeper's reports on a thread, so the server can wait for them with a timeout.
pub(super) fn reports(pipe: PipeReader) -> Receiver<Report> {
    let (send, receive) = mpsc::channel();
    std::thread::spawn(move || {
        for line in BufReader::new(pipe).lines() {
            let Ok(line) = line else { break };
            let Some(report) = parse(&line) else { break };
            if send.send(report).is_err() {
                break;
            }
        }
    });
    receive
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

/// The `run` leaf of one scope, limits written, and the line that lets the keeper go.
pub(super) struct Run {
    leaf: PathBuf,
    go: Option<PipeWriter>,
    /// The most tasks seen by [`sample`](Self::sample), for kernels without `pids.peak`.
    most_tasks: u64,
}

impl Run {
    /// Checks the scope the keeper reported, enables the controllers and writes the limits.
    pub(super) fn prepare(scope: &Path, limits: &Limits, go: PipeWriter) -> io::Result<Self> {
        if !scope.starts_with("/sys/fs/cgroup/") || scope.components().count() < 5 {
            return Err(io::Error::other(format!(
                "the keeper reported an unexpected cgroup {}",
                scope.display()
            )));
        }
        let delegated = fs::read_to_string(scope.join("cgroup.controllers"))?;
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
        write(scope, "cgroup.subtree_control", "+cpu +memory +pids")?;
        let leaf = scope.join("run");
        for needed in ["cgroup.kill", "memory.max", "pids.max", "cpu.max"] {
            if !leaf.join(needed).exists() {
                return Err(io::Error::other(format!(
                    "the cgroup has no {needed} (cgroup.kill needs Linux 5.14)"
                )));
            }
        }
        write(&leaf, "memory.max", &limits.memory.to_string())?;
        // Missing when the kernel does not account swap; then there is nothing to turn off.
        if leaf.join("memory.swap.max").exists() {
            write(&leaf, "memory.swap.max", "0")?;
        }
        // One out-of-memory kill takes the whole payload, not one of its processes.
        if leaf.join("memory.oom.group").exists() {
            write(&leaf, "memory.oom.group", "1")?;
        }
        write(&leaf, "pids.max", &limits.tasks.to_string())?;
        // One core: 100 ms of CPU in every 100 ms period.
        write(&leaf, "cpu.max", "100000 100000")?;
        Ok(Self {
            leaf,
            go: Some(go),
            most_tasks: 0,
        })
    }

    /// Lets the keeper start the payload.
    pub(super) fn go(&mut self) -> io::Result<()> {
        match &mut self.go {
            Some(go) => go.write_all(b"go\n"),
            None => Err(io::Error::other("the keeper was already released")),
        }
    }

    /// Kills every process left in the `run` leaf.
    pub(super) fn kill(&self) -> io::Result<()> {
        write(&self.leaf, "cgroup.kill", "1")
    }

    /// The CPU time the payload has used so far, all its processes together.
    pub(super) fn cpu(&self) -> Option<Duration> {
        let stat = fs::read_to_string(self.leaf.join("cpu.stat")).ok()?;
        key(&stat, "usage_usec").map(Duration::from_micros)
    }

    /// Notes the current number of tasks, and returns the CPU time used so far.
    pub(super) fn sample(&mut self) -> Option<Duration> {
        let current = fs::read_to_string(self.leaf.join("pids.current")).ok();
        if let Some(current) = current.and_then(|text| text.trim().parse().ok()) {
            self.most_tasks = self.most_tasks.max(current);
        }
        self.cpu()
    }

    pub(super) fn stats(&self) -> Stats {
        let read = |file: &str| fs::read_to_string(self.leaf.join(file)).ok();
        let number = |file: &str| read(file).and_then(|text| text.trim().parse().ok());
        Stats {
            peak_memory: number("memory.peak"),
            cpu: self.cpu(),
            peak_tasks: number("pids.peak").or(Some(self.most_tasks)),
            oom_kills: read("memory.events")
                .and_then(|events| key(&events, "oom_kill"))
                .unwrap_or(0),
        }
    }

    /// Lets the keeper exit, which kills anything left in `run`; systemd then removes the scope.
    pub(super) fn release(&mut self) {
        self.go = None;
    }
}

impl Drop for Run {
    fn drop(&mut self) {
        self.release();
    }
}

fn write(dir: &Path, file: &str, value: &str) -> io::Result<()> {
    let path = dir.join(file);
    let mut pause = Duration::from_micros(500);
    let mut waited = Duration::ZERO;
    loop {
        match fs::write(&path, value) {
            // A process that just left the cgroup (the keeper's `mkdir`) still counts for a few
            // milliseconds, and the kernel refuses to enable controllers until it is gone.
            Err(error) if error.raw_os_error() == Some(libc::EBUSY) && waited < BUSY_FOR => {
                std::thread::sleep(pause);
                waited += pause;
                pause = (pause * 2).min(Duration::from_millis(16));
            }
            result => {
                return result.map_err(|error| {
                    io::Error::new(error.kind(), format!("{}: {error}", path.display()))
                });
            }
        }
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
