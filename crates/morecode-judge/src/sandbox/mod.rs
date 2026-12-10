//! The sandbox: runs one untrusted command under every isolation layer this machine offers.
//!
//! Three layers, each detected at start-up ([`Sandbox::detect`]):
//!
//! - **bubblewrap**: new user, PID, network, IPC and UTS namespaces; `/usr` (and the runtime, and
//!   whatever the job lists) read-only; a fresh tmpfs `/box` as the only writable path.
//! - **cgroup v2**: a delegated `systemd-run --user --scope` per run, with `memory.max`,
//!   `memory.swap.max = 0`, `pids.max` and one core of `cpu.max`, and the counters read back.
//! - **rlimits**: CPU seconds, file size and no core dumps, always.
//!
//! When bubblewrap and the cgroup are both missing, a server running as root in a container gives
//! each run its own uid instead; otherwise the sandbox runs on rlimits alone and says it is
//! degraded. The payload's results travel on file descriptor 3, never stdout, so its `print`s
//! cannot forge them.

mod bwrap;
mod cgroup;
mod child;
mod detect;

use std::ffi::OsString;
use std::fs;
use std::io::{self, Read, Write};
use std::os::fd::OwnedFd;
use std::os::unix::fs::PermissionsExt;
use std::os::unix::process::ExitStatusExt;
use std::path::{Component, Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc::RecvTimeoutError;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use rustix::process::{Pid, Resource, Signal};

pub use detect::{Detection, Layer, LayerStatus, Level};

/// The payload's working directory and only writable path, under bubblewrap.
pub const BOX: &str = "/box";

/// How often a running payload's clocks are checked.
const TICK: Duration = Duration::from_millis(5);

/// How long the keeper may take to start, and the payload to die once killed.
const GRACE: Duration = Duration::from_secs(10);

/// The first uid given to runs in a container; each run takes the next of a thousand.
const FIRST_RUN_UID: u32 = 60_000;

/// The limits of one run.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Limits {
    /// Bytes of memory, `memory.max`. Swap is off.
    pub memory: u64,
    /// CPU time of all the payload's processes together.
    pub cpu_time: Duration,
    /// Time on the wall clock.
    pub wall_time: Duration,
    /// Processes and threads, `pids.max`, the sandbox's own two or three included.
    pub tasks: u32,
    /// The largest file the payload may write, in bytes.
    pub file_size: u64,
    /// The size of the `/box` tmpfs, in bytes.
    pub box_size: u64,
    /// Bytes kept of stdout, of stderr and of the results; the rest is read and dropped.
    pub output: usize,
}

impl Default for Limits {
    fn default() -> Self {
        Self {
            memory: 256 << 20,
            cpu_time: Duration::from_secs(2),
            wall_time: Duration::from_secs(5),
            tasks: 64,
            file_size: 16 << 20,
            box_size: 64 << 20,
            output: 16 << 20,
        }
    }
}

/// A file copied into the box, read-only, before the payload starts.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BoxFile {
    name: String,
    contents: Vec<u8>,
}

impl BoxFile {
    /// A file named `name` directly inside the box: no `/`, not `.` or `..`.
    pub fn new(name: impl Into<String>, contents: Vec<u8>) -> io::Result<Self> {
        let name = name.into();
        let plain = !name.is_empty() && name != "." && name != ".." && !name.contains(['/', '\0']);
        if !plain {
            return Err(invalid(format!(
                "box file name {name:?} is not a plain name"
            )));
        }
        Ok(Self { name, contents })
    }
}

/// One command to run in the sandbox.
#[derive(Debug, Clone)]
pub struct Job {
    program: PathBuf,
    args: Vec<OsString>,
    env: Vec<(OsString, OsString)>,
    read_only: Vec<PathBuf>,
    files: Vec<BoxFile>,
    stdin: Vec<u8>,
    limits: Limits,
}

impl Job {
    /// Runs `program`, an absolute path that exists inside the sandbox: under `/usr` or under a
    /// [`read_only`](Self::read_only) path. Box files are reached by relative paths, since the
    /// payload starts in its box.
    pub fn new(program: impl Into<PathBuf>) -> Self {
        Self {
            program: program.into(),
            args: Vec::new(),
            env: Vec::new(),
            read_only: Vec::new(),
            files: Vec::new(),
            stdin: Vec::new(),
            limits: Limits::default(),
        }
    }

    pub fn arg(mut self, arg: impl Into<OsString>) -> Self {
        self.args.push(arg.into());
        self
    }

    pub fn args<I: IntoIterator<Item = A>, A: Into<OsString>>(mut self, args: I) -> Self {
        self.args.extend(args.into_iter().map(Into::into));
        self
    }

    /// Sets a variable. The payload sees nothing of the server's environment.
    pub fn env(mut self, key: impl Into<OsString>, value: impl Into<OsString>) -> Self {
        self.env.push((key.into(), value.into()));
        self
    }

    /// Makes `path`, absolute, readable at the same path inside, such as the bundled runtime.
    pub fn read_only(mut self, path: impl Into<PathBuf>) -> Self {
        self.read_only.push(path.into());
        self
    }

    pub fn file(mut self, file: BoxFile) -> Self {
        self.files.push(file);
        self
    }

    pub fn stdin(mut self, stdin: impl Into<Vec<u8>>) -> Self {
        self.stdin = stdin.into();
        self
    }

    pub fn limits(mut self, limits: Limits) -> Self {
        self.limits = limits;
        self
    }

    fn check(&self) -> io::Result<()> {
        if !self.program.is_absolute() {
            return Err(invalid(format!(
                "the program {} is not an absolute path",
                self.program.display()
            )));
        }
        for path in &self.read_only {
            let plain = path.is_absolute()
                && path
                    .components()
                    .all(|c| matches!(c, Component::RootDir | Component::Normal(_)))
                && path.components().count() > 1;
            if !plain || path.starts_with(BOX) {
                return Err(invalid(format!(
                    "the read-only path {} must be absolute, below the root and outside {BOX}",
                    path.display()
                )));
            }
            if !path.exists() {
                return Err(invalid(format!(
                    "the read-only path {} does not exist",
                    path.display()
                )));
            }
        }
        Ok(())
    }
}

/// How the payload ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Ending {
    /// It exited with this code.
    Exited(i32),
    /// A signal killed it, such as 11 for a segmentation fault or 25 for a file over the size
    /// limit. Under bubblewrap or the keeper, an exit code of 128 + n reads as signal n.
    Signaled(i32),
    /// The memory limit killed it.
    MemoryLimit,
    /// A time limit killed it.
    TimeLimit(Clock),
}

/// Which time limit.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Clock {
    Cpu,
    Wall,
}

/// What the payload used. The cgroup counters are `None` without the cgroup layer.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Usage {
    pub wall_time: Duration,
    /// CPU time of all its processes, from `cpu.stat`.
    pub cpu_time: Option<Duration>,
    /// Bytes, from `memory.peak`.
    pub peak_memory: Option<u64>,
    /// Processes and threads at the busiest moment, from `pids.peak`, or on kernels without it
    /// the most seen while watching.
    pub peak_tasks: Option<u64>,
}

/// One captured stream.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Output {
    pub bytes: Vec<u8>,
    /// More was written than [`Limits::output`] keeps.
    pub truncated: bool,
}

/// The result of one run.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Outcome {
    pub ending: Ending,
    pub usage: Usage,
    pub stdout: Output,
    pub stderr: Output,
    /// What the payload wrote on file descriptor 3.
    pub results: Output,
}

/// The sandbox of this machine: the layers that work here, found once at start-up.
#[derive(Debug, Clone)]
pub struct Sandbox {
    bwrap: Option<bwrap::Bwrap>,
    systemd: Option<cgroup::Systemd>,
    separate_uid: bool,
    detection: Detection,
}

impl Sandbox {
    /// Finds which layers work on this machine, by trying each one.
    pub fn detect() -> Self {
        detect::detect()
    }

    /// What [`detect`](Self::detect) found, for `morecode doctor` and the start-up warning.
    pub fn detection(&self) -> &Detection {
        &self.detection
    }

    /// This sandbox without `layer`, such as rlimits alone for a test. Rlimits cannot be removed.
    pub fn without(&self, layer: Layer) -> Self {
        let mut less = self.clone();
        match layer {
            Layer::Bubblewrap => less.bwrap = None,
            Layer::Cgroup => less.systemd = None,
            Layer::SeparateUid => less.separate_uid = false,
            Layer::Rlimits => return less,
        }
        less.detection.disable(layer);
        less
    }

    /// Runs `job` and waits for it, within its limits.
    pub fn run(&self, job: &Job) -> io::Result<Outcome> {
        job.check()?;
        let workdir = tempfile::Builder::new().prefix("morecode-run-").tempdir()?;
        for file in &job.files {
            let path = workdir.path().join(&file.name);
            fs::write(&path, &file.contents)?;
            fs::set_permissions(&path, fs::Permissions::from_mode(0o444))?;
        }
        // The keeper's scope belongs to the server's own user manager, so it keeps the server's uid.
        let user = (self.separate_uid && self.systemd.is_none()).then(next_run_uid);
        if let Some(uid) = user {
            std::os::unix::fs::chown(workdir.path(), Some(uid), Some(uid))?;
        }

        let payload = match &self.bwrap {
            Some(bwrap) => bwrap.argv(job, workdir.path()),
            None => direct_argv(job, workdir.path(), self.systemd.is_some()),
        };
        let (results, results_writer) = io::pipe()?;
        let mut inherit: Vec<OwnedFd> = vec![results_writer.into()];
        let mut keeper = None;
        let argv = match &self.systemd {
            Some(systemd) => {
                let (reports, reports_writer) = io::pipe()?;
                let (go_reader, go) = io::pipe()?;
                inherit.push(reports_writer.into());
                inherit.push(go_reader.into());
                keeper = Some((cgroup::reports(reports), go));
                systemd.argv(&job.limits, payload)
            }
            None => payload,
        };

        let mut command = Command::new(&argv[0]);
        command
            .args(&argv[1..])
            .current_dir(workdir.path())
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        if self.bwrap.is_none() && self.systemd.is_none() {
            command.env_clear().envs(environment(job, workdir.path()));
        }
        let mut setup = child::Setup::new(inherit)?;
        let cpu_seconds = job.limits.cpu_time.as_secs_f64().ceil().max(1.0) as u64;
        setup.rlimit(Resource::Cpu, cpu_seconds, cpu_seconds + 1);
        setup.rlimit(Resource::Fsize, job.limits.file_size, job.limits.file_size);
        setup.rlimit(Resource::Core, 0, 0);
        if self.systemd.is_none() {
            // Without the cgroup, an address-space cap is the only memory bound: a backstop that
            // makes allocations fail, not a measure.
            let space = job.limits.memory.saturating_mul(2);
            setup.rlimit(Resource::As, space, space);
        }
        setup.new_session();
        if let Some(uid) = user {
            let tasks = u64::from(job.limits.tasks);
            setup.rlimit(Resource::Nproc, tasks, tasks);
            setup.user(uid, uid);
        }
        child::install(&mut command, setup);
        let mut child = command.spawn()?;
        // The command holds the parent's copies of the inherited descriptors; the readers see
        // their end only once those are closed.
        drop(command);

        let stdin = child.stdin.take().map(|pipe| feed(pipe, job.stdin.clone()));
        let streams = [
            capture(child.stdout.take(), job.limits.output),
            capture(child.stderr.take(), job.limits.output),
            capture(Some(results), job.limits.output),
        ];

        let watched = match keeper {
            Some((reports, go)) => watch_keeper(&mut child, &reports, go, &job.limits),
            None => watch_direct(&mut child, &job.limits, self.bwrap.is_some()),
        };
        let watched = match watched {
            Ok(watched) => watched,
            Err(error) => {
                let _ = child.kill();
                let _ = child.wait();
                let [_, stderr, _] = streams;
                let stderr = collect(stderr, Duration::from_secs(1));
                let said = String::from_utf8_lossy(&stderr.bytes);
                let said = said.trim();
                return Err(if said.is_empty() {
                    error
                } else {
                    io::Error::new(error.kind(), format!("{error}; it said: {said}"))
                });
            }
        };
        if let Some(stdin) = stdin {
            let _ = stdin.join();
        }
        // In a degraded run a process that left the session can hold a pipe open: wait a little,
        // then keep what was read.
        let [stdout, stderr, results] =
            streams.map(|stream| collect(stream, Duration::from_secs(1)));
        Ok(Outcome {
            ending: classify(&watched, &job.limits),
            usage: Usage {
                wall_time: watched.wall,
                cpu_time: watched.stats.cpu,
                peak_memory: watched.stats.peak_memory,
                peak_tasks: watched.stats.peak_tasks,
            },
            stdout,
            stderr,
            results,
        })
    }
}

/// What watching a run found.
#[derive(Debug, Clone, Copy, Default)]
struct Watched {
    /// The raw status: an exit code, or the signal that killed the direct child.
    status: Status,
    /// The limit the server killed the payload for.
    killed_for: Option<Clock>,
    wall: Duration,
    stats: cgroup::Stats,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Status {
    /// An exit code. Through bubblewrap or the keeper, 128 + n means signal n.
    Code {
        code: i32,
        encodes_signals: bool,
    },
    Signal(i32),
}

impl Default for Status {
    fn default() -> Self {
        Self::Code {
            code: 0,
            encodes_signals: false,
        }
    }
}

/// Waits for the keeper's payload, killing it at its limits, and reads its counters.
fn watch_keeper(
    child: &mut Child,
    reports: &std::sync::mpsc::Receiver<cgroup::Report>,
    go: io::PipeWriter,
    limits: &Limits,
) -> io::Result<Watched> {
    let scope = match reports.recv_timeout(GRACE) {
        Ok(cgroup::Report::Cgroup(scope)) => scope,
        Ok(other) => return Err(io::Error::other(format!("the keeper said {other:?} first"))),
        Err(_) => return Err(io::Error::other("systemd-run did not start the scope")),
    };
    let mut run = cgroup::Run::prepare(&scope, limits, go)?;
    run.go()?;
    let start = Instant::now();
    let mut started = false;
    let mut killed_for = None;
    let mut killed_at = None;
    let code = loop {
        match reports.recv_timeout(TICK) {
            Ok(cgroup::Report::Started) => started = true,
            Ok(cgroup::Report::Exit(code)) => break code,
            Ok(other) => return Err(io::Error::other(format!("the keeper said {other:?} late"))),
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => {
                return Err(io::Error::other("the keeper died before the payload ended"));
            }
        }
        let cpu = run.sample();
        if killed_for.is_none() {
            let clock = if start.elapsed() >= limits.wall_time {
                Some(Clock::Wall)
            } else if cpu.is_some_and(|cpu| cpu >= limits.cpu_time) {
                Some(Clock::Cpu)
            } else {
                None
            };
            if let Some(clock) = clock {
                run.kill()?;
                killed_for = Some(clock);
                killed_at = Some(Instant::now());
            }
        } else if killed_at.is_some_and(|at| at.elapsed() > GRACE) {
            return Err(io::Error::other("the payload outlived cgroup.kill"));
        }
    };
    let wall = start.elapsed();
    if !started {
        return Err(io::Error::other(format!(
            "the payload could not join its cgroup (the keeper's status {code})"
        )));
    }
    let stats = run.stats();
    // Kills whatever the payload left behind, lets the keeper go, and systemd removes the scope.
    let _ = run.kill();
    run.release();
    child.wait()?;
    Ok(Watched {
        status: Status::Code {
            code,
            encodes_signals: true,
        },
        killed_for,
        wall,
        stats,
    })
}

/// Waits for a payload started without the keeper, killing it at its wall-clock limit. The CPU
/// limit is the rlimit's.
fn watch_direct(child: &mut Child, limits: &Limits, bwrap: bool) -> io::Result<Watched> {
    let start = Instant::now();
    let group = Pid::from_child(child);
    let kill_group = || {
        let _ = rustix::process::kill_process_group(group, Signal::KILL);
    };
    let mut killed_for = None;
    let status = loop {
        if let Some(status) = child.try_wait()? {
            break status;
        }
        if killed_for.is_none() && start.elapsed() >= limits.wall_time {
            // bubblewrap takes its whole PID namespace down with it.
            kill_group();
            killed_for = Some(Clock::Wall);
        }
        std::thread::sleep(TICK);
    };
    let wall = start.elapsed();
    if !bwrap {
        // What the payload left behind in its session.
        kill_group();
    }
    let status = match (status.code(), status.signal()) {
        (Some(code), _) => Status::Code {
            code,
            encodes_signals: bwrap,
        },
        (None, Some(signal)) => Status::Signal(signal),
        (None, None) => return Err(io::Error::other(format!("unexpected status {status}"))),
    };
    Ok(Watched {
        status,
        killed_for,
        wall,
        stats: cgroup::Stats::default(),
    })
}

/// Names how the run ended: memory first (an out-of-memory kill ends the whole run), then the
/// server's own kill, then the CPU rlimit's signal.
fn classify(watched: &Watched, limits: &Limits) -> Ending {
    if watched.stats.oom_kills > 0 {
        return Ending::MemoryLimit;
    }
    if let Some(clock) = watched.killed_for {
        return Ending::TimeLimit(clock);
    }
    let signal = match watched.status {
        Status::Signal(signal) => Some(signal),
        Status::Code {
            code,
            encodes_signals: true,
        } if (129..=128 + 64).contains(&code) => Some(code - 128),
        Status::Code { .. } => None,
    };
    let over_cpu = watched.stats.cpu.is_some_and(|cpu| cpu >= limits.cpu_time);
    match (signal, watched.status) {
        (Some(libc::SIGXCPU), _) => Ending::TimeLimit(Clock::Cpu),
        (Some(libc::SIGKILL), _) if over_cpu => Ending::TimeLimit(Clock::Cpu),
        (Some(signal), _) => Ending::Signaled(signal),
        (None, Status::Code { code, .. }) => Ending::Exited(code),
        (None, Status::Signal(signal)) => Ending::Signaled(signal),
    }
}

/// The payload's environment: a fixed base, then the job's own variables.
fn environment(job: &Job, home: &Path) -> Vec<(OsString, OsString)> {
    let mut env: Vec<(OsString, OsString)> = vec![
        ("PATH".into(), "/usr/bin:/bin".into()),
        ("HOME".into(), home.into()),
        ("TMPDIR".into(), home.into()),
        ("LANG".into(), "C.UTF-8".into()),
    ];
    env.extend(job.env.iter().cloned());
    env
}

/// The payload's command line without bubblewrap. Through the keeper, `env -i` clears the server's
/// environment, which `systemd-run` needs and the keeper passes on.
fn direct_argv(job: &Job, workdir: &Path, through_keeper: bool) -> Vec<OsString> {
    let mut argv = Vec::new();
    if through_keeper {
        argv.push("/usr/bin/env".into());
        argv.push("-i".into());
        for (key, value) in environment(job, workdir) {
            let mut pair = key;
            pair.push("=");
            pair.push(value);
            argv.push(pair);
        }
    }
    argv.push(job.program.clone().into());
    argv.extend(job.args.iter().cloned());
    argv
}

fn next_run_uid() -> u32 {
    static NEXT: AtomicU32 = AtomicU32::new(0);
    FIRST_RUN_UID + NEXT.fetch_add(1, Ordering::Relaxed) % 1000
}

fn feed(mut pipe: std::process::ChildStdin, bytes: Vec<u8>) -> std::thread::JoinHandle<()> {
    std::thread::spawn(move || {
        // A payload that stops reading closes the pipe; that is not an error of the run.
        let _ = pipe.write_all(&bytes);
    })
}

type Stream = Option<(Arc<Mutex<Output>>, std::sync::mpsc::Receiver<()>)>;

/// Reads `pipe` on a thread, keeping at most `limit` bytes.
fn capture(pipe: Option<impl Read + Send + 'static>, limit: usize) -> Stream {
    let mut pipe = pipe?;
    let output = Arc::new(Mutex::new(Output::default()));
    let (done, finished) = std::sync::mpsc::channel();
    let shared = Arc::clone(&output);
    std::thread::spawn(move || {
        let mut chunk = [0u8; 64 * 1024];
        loop {
            let read = match pipe.read(&mut chunk) {
                Ok(0) => break,
                Ok(read) => read,
                Err(error) if error.kind() == io::ErrorKind::Interrupted => continue,
                Err(_) => break,
            };
            let mut output = shared.lock().unwrap_or_else(|poison| poison.into_inner());
            let room = limit.saturating_sub(output.bytes.len());
            output.bytes.extend_from_slice(&chunk[..read.min(room)]);
            output.truncated |= read > room;
        }
        let _ = done.send(());
    });
    Some((output, finished))
}

fn collect(stream: Stream, wait: Duration) -> Output {
    let Some((output, finished)) = stream else {
        return Output::default();
    };
    let _ = finished.recv_timeout(wait);
    let output = output.lock().unwrap_or_else(|poison| poison.into_inner());
    output.clone()
}

/// Finds `name` on `PATH`.
fn which(name: &str) -> Option<PathBuf> {
    let path = std::env::var_os("PATH")?;
    std::env::split_paths(&path)
        .map(|dir| dir.join(name))
        .find(|candidate| {
            candidate
                .metadata()
                .is_ok_and(|meta| meta.is_file() && meta.permissions().mode() & 0o111 != 0)
        })
}

fn invalid(message: String) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidInput, message)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn watched(status: Status) -> Watched {
        Watched {
            status,
            ..Watched::default()
        }
    }

    fn through_bwrap(code: i32) -> Status {
        Status::Code {
            code,
            encodes_signals: true,
        }
    }

    #[test]
    fn exit_codes_above_128_read_as_signals_only_through_bubblewrap_or_the_keeper() {
        let limits = Limits::default();
        assert_eq!(
            classify(&watched(through_bwrap(139)), &limits),
            Ending::Signaled(11)
        );
        assert_eq!(
            classify(&watched(through_bwrap(7)), &limits),
            Ending::Exited(7)
        );
        assert_eq!(
            classify(&watched(through_bwrap(255)), &limits),
            Ending::Exited(255)
        );
        let direct = Status::Code {
            code: 139,
            encodes_signals: false,
        };
        assert_eq!(classify(&watched(direct), &limits), Ending::Exited(139));
        assert_eq!(
            classify(&watched(Status::Signal(11)), &limits),
            Ending::Signaled(11)
        );
    }

    #[test]
    fn memory_wins_over_time_and_time_over_the_signal_it_caused() {
        let limits = Limits::default();
        let mut run = watched(through_bwrap(137));
        run.killed_for = Some(Clock::Wall);
        assert_eq!(classify(&run, &limits), Ending::TimeLimit(Clock::Wall));
        run.stats.oom_kills = 1;
        assert_eq!(classify(&run, &limits), Ending::MemoryLimit);
    }

    #[test]
    fn the_cpu_rlimit_reads_as_the_cpu_limit() {
        let limits = Limits::default();
        assert_eq!(
            classify(&watched(Status::Signal(libc::SIGXCPU)), &limits),
            Ending::TimeLimit(Clock::Cpu)
        );
        let mut killed = watched(through_bwrap(128 + libc::SIGKILL));
        assert_eq!(classify(&killed, &limits), Ending::Signaled(libc::SIGKILL));
        killed.stats.cpu = Some(limits.cpu_time);
        assert_eq!(classify(&killed, &limits), Ending::TimeLimit(Clock::Cpu));
    }

    #[test]
    fn box_file_names_are_plain() {
        for bad in ["", ".", "..", "a/b", "/etc/passwd", "a\0b"] {
            assert!(BoxFile::new(bad, Vec::new()).is_err(), "{bad:?}");
        }
        assert!(BoxFile::new("solution.py", Vec::new()).is_ok());
    }

    #[test]
    fn read_only_paths_must_be_absolute_plain_and_outside_the_box() {
        for bad in [
            "/",
            "relative",
            "/usr/../home",
            "/box",
            "/box/x",
            "/does/not/exist",
        ] {
            let job = Job::new("/usr/bin/true").read_only(bad);
            assert!(job.check().is_err(), "{bad}");
        }
        assert!(Job::new("/usr/bin/true").read_only("/usr").check().is_ok());
        assert!(Job::new("true").check().is_err());
    }

    #[test]
    fn the_environment_is_a_fixed_base_then_the_jobs_own() {
        let job = Job::new("/usr/bin/true").env("PYTHONHASHSEED", "0");
        let env = environment(&job, Path::new(BOX));
        assert_eq!(env[1], ("HOME".into(), "/box".into()));
        assert_eq!(env.last(), Some(&("PYTHONHASHSEED".into(), "0".into())));
        let argv = direct_argv(&job, Path::new("/tmp/w"), true);
        assert_eq!(argv[..2], ["/usr/bin/env", "-i"]);
        assert!(argv.contains(&"HOME=/tmp/w".into()));
        assert_eq!(argv.last(), Some(&"/usr/bin/true".into()));
    }
}
