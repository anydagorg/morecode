//! The sandbox: runs one untrusted command under every isolation layer this machine offers.
//!
//! Three layers, each detected at start-up ([`Sandbox::detect`]):
//!
//! - **bubblewrap**: new user, PID, network, IPC and UTS namespaces; `/usr` (and the runtime, and
//!   whatever the job lists) read-only; a fresh tmpfs `/box` as the only writable path.
//! - **cgroup v2**: a delegated `systemd-run --user --scope` per run, with `memory.max`,
//!   `memory.swap.max = 0`, `pids.max` and, where the `cpu` controller is delegated, one core of
//!   `cpu.max`, and the counters read back.
//! - **rlimits**: CPU seconds, file size and no core dumps, always, with a system call filter
//!   that denies the kernel keyrings and io_uring.
//!
//! Without the cgroup, a server in a container that may switch uid (root, or holding the
//! capabilities for it) gives each run its own, and clears what that uid left afterwards;
//! without bubblewrap and the cgroup or that uid, the sandbox says it is degraded. Nothing of the
//! server's environment reaches the payload. The payload's results travel on file descriptor 3,
//! never stdout, so its `print`s cannot forge them.

mod bwrap;
mod cgroup;
mod child;
mod detect;
mod init;
mod remove;
mod seccomp;

use std::ffi::OsString;
use std::fs;
use std::io::{self, Read, Write};
use std::os::fd::{AsFd, OwnedFd, RawFd};
use std::os::unix::fs::{DirBuilderExt, MetadataExt, OpenOptionsExt, PermissionsExt};
use std::os::unix::process::ExitStatusExt;
use std::path::{Component, Path, PathBuf};
use std::process::{Child, Command, ExitStatus, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::mpsc::{RecvTimeoutError, Sender};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use rustix::event::{PollFd, PollFlags, Timespec};
use rustix::io::Errno;
use rustix::process::{Pid, Resource, Signal};
use rustix::thread::CpuSet;

pub use detect::{Detection, Layer, LayerStatus, Level};

/// The payload's working directory and only writable path, under bubblewrap.
pub const BOX: &str = "/box";

/// How often a running payload's clocks are checked.
const TICK: Duration = Duration::from_millis(5);

/// How long a run without the keeper sleeps at most between two looks at [`Hooks::stop`].
const STOP_POLL: Duration = Duration::from_millis(10);

/// How long the keeper may take to start, and the payload to die once killed.
const GRACE: Duration = Duration::from_secs(10);

/// The first uid given to runs in a container; each run takes the next free one of a thousand.
const FIRST_RUN_UID: u32 = 60_000;
const RUN_UIDS: u32 = 1000;

/// Run folders are named `morecode-run-<server pid>-<random>` in the temporary directory, so a
/// server starting up can tell the folders a dead server left behind.
const RUN_PREFIX: &str = "morecode-run-";

/// Where a run with its own uid can leave files for a later run to find, besides its folder: the
/// places anyone may write.
const SHARED_FOLDERS: [&str; 5] = ["/tmp", "/var/tmp", "/dev/shm", "/dev/mqueue", "/run/lock"];

/// Removes what the uid `$1` owns inside the other arguments, run as that uid. Folders are made
/// writable first, each before `find` reads it, by name from the folder it is in: a full path can be
/// longer than the kernel takes. What cannot be entered (another run's folder) holds nothing of this
/// uid's, so `find`'s complaints are expected and only a missing tool fails.
const SWEEP: &str = r#"me=$1; shift
command -v find >/dev/null && command -v chmod >/dev/null || exit 127
find "$@" -mindepth 1 -user "$me" -type d -execdir chmod u+rwx {} ';'
find "$@" -mindepth 1 -user "$me" -delete
exit 0"#;

/// How long [`SWEEP`] may take, so that a huge or very deep tree does not hold a judge worker. Past
/// it, what remains stays, as a folder that cannot be removed does.
const SWEEP_DEADLINE: Duration = Duration::from_secs(30);

/// How long a pipe thread waits before it looks again whether the run is over.
const POLL_SLICE: Duration = Duration::from_millis(20);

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
    cores: Vec<usize>,
}

impl Job {
    /// Runs `program`, an absolute path to an executable file that exists inside the sandbox:
    /// under `/usr` (or `/bin`, `/lib`...) or under a [`read_only`](Self::read_only) path. Box
    /// files are reached by relative paths, since the payload starts in its box.
    pub fn new(program: impl Into<PathBuf>) -> Self {
        Self {
            program: program.into(),
            args: Vec::new(),
            env: Vec::new(),
            read_only: Vec::new(),
            files: Vec::new(),
            stdin: Vec::new(),
            limits: Limits::default(),
            cores: Vec::new(),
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

    /// Pins the payload to these CPU ids (`sched_setaffinity`, inherited by everything it
    /// starts). Empty, the default, leaves it wherever the server may run. Only the caller knows
    /// which ids are free: under a CPU quota every container sees the lowest ids, so the sandbox
    /// never picks any itself.
    pub fn cores(mut self, cores: impl Into<Vec<usize>>) -> Self {
        self.cores = cores.into();
        self
    }

    /// Refuses what cannot run, so such a mistake is an error of [`Sandbox::run`], never an
    /// [`Ending`] that would read as the payload's own.
    fn check(&self, bwrap: bool) -> io::Result<()> {
        if !self.program.is_absolute()
            || self.program.as_os_str().as_encoded_bytes().contains(&b'=')
        {
            return Err(invalid(format!(
                "the program {} is not an absolute path without `=`",
                self.program.display()
            )));
        }
        let executable = fs::metadata(&self.program)
            .is_ok_and(|meta| meta.is_file() && meta.permissions().mode() & 0o111 != 0);
        if !executable {
            return Err(io::Error::new(
                io::ErrorKind::NotFound,
                format!(
                    "the program {} is not an executable file",
                    self.program.display()
                ),
            ));
        }
        if bwrap
            && !bwrap::reaches(&self.program)
            && !self
                .read_only
                .iter()
                .any(|path| self.program.starts_with(path))
        {
            return Err(invalid(format!(
                "the program {} is outside /usr and the read-only paths",
                self.program.display()
            )));
        }
        if let Some(core) = self.cores.iter().find(|&&core| core >= CpuSet::MAX_CPU) {
            return Err(invalid(format!(
                "CPU {core} is past the {} a CPU set holds",
                CpuSet::MAX_CPU
            )));
        }
        for (key, value) in &self.env {
            let key = key.as_encoded_bytes();
            if key.is_empty()
                || key.contains(&b'=')
                || key.contains(&0)
                || value.as_encoded_bytes().contains(&0)
            {
                return Err(invalid(format!(
                    "the variable {:?} is not a valid name",
                    String::from_utf8_lossy(key)
                )));
            }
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
    /// The caller's [`Hooks::stop`] asked for it to end, and it was killed.
    Stopped,
}

/// Which time limit.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Clock {
    Cpu,
    Wall,
}

/// What the payload used. The memory and task counters are `None` without the cgroup layer.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Usage {
    pub wall_time: Duration,
    /// CPU time of all its processes, from `cpu.stat`. Without the cgroup, from `wait4`: the
    /// payload and every descendant that was waited for.
    pub cpu_time: Option<Duration>,
    /// Bytes, from `memory.peak`, or on kernels without it (before Linux 5.19) the most seen while
    /// watching, which can be less than the peak.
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

/// What the caller may do while a run is under way, for [`Sandbox::run_with`].
#[derive(Default)]
pub struct Hooks<'a> {
    /// Asked every few milliseconds ([`TICK`] with the keeper, at most 10 ms without it) on the
    /// thread that called `run_with`; once it returns true the payload is killed through the
    /// sandbox's own path (`cgroup.kill`, or bubblewrap's child and the process group before it
    /// is reaped) and the run ends as [`Ending::Stopped`], unless it had already ended. It is never
    /// called again after that, and nothing is signalled once the payload is reaped.
    pub stop: Option<&'a dyn Fn() -> bool>,
    /// Gets what the payload writes on file descriptor 3 as it arrives, in order: exactly the
    /// bytes [`Outcome::results`] keeps, so nothing past [`Limits::output`]. Sent from a reader
    /// thread; the sender is dropped when that stream ends, shortly after the run.
    pub results: Option<Sender<Vec<u8>>>,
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
    /// Finds which layers work on this machine, by trying each one. Also removes the run folders
    /// that servers which died left behind.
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

    /// Whether runs take a uid of their own: only without the cgroup, whose scope belongs to the
    /// server's user manager and so keeps the server's uid.
    fn applies_uid(&self) -> bool {
        self.separate_uid && self.systemd.is_none()
    }

    /// Runs `job` and waits for it, within its limits.
    ///
    /// An `Err` is the sandbox's own failure (a job that cannot run, a layer that broke) and says
    /// nothing about the payload; an [`Outcome`] is always how the payload itself ended.
    pub fn run(&self, job: &Job) -> io::Result<Outcome> {
        self.run_with(job, Hooks::default())
    }

    /// [`run`](Self::run), with the caller able to stop the run and to read its results as they
    /// arrive.
    pub fn run_with(&self, job: &Job, hooks: Hooks<'_>) -> io::Result<Outcome> {
        job.check(self.bwrap.is_some())?;
        let run_uid = self.applies_uid().then(RunUid::take).transpose()?;
        let user = run_uid.as_ref().map(|run_uid| run_uid.uid);
        let mut workdir = RunDir::create(user, &job.files)?;
        let filter = seccomp::filter();

        let (results, results_writer) = io::pipe()?;
        let mut inherit: Vec<OwnedFd> = vec![results_writer.into()];
        let mut keeper = None;
        if self.systemd.is_some() {
            let (reports, reports_writer) = io::pipe()?;
            let (go_reader, go) = io::pipe()?;
            inherit.push(reports_writer.into());
            inherit.push(go_reader.into());
            keeper = Some((cgroup::reports(reports), go));
        }
        // The number the next inherited descriptor gets in the child.
        let next = |inherit: &[OwnedFd]| 3 + RawFd::try_from(inherit.len()).unwrap_or(RawFd::MAX);
        let mut bwrap_fds = bwrap::Fds::default();
        let mut init = None;
        if self.bwrap.is_some() && self.systemd.is_none() {
            let (held, ends) = init::Init::new()?;
            let info = next(&inherit);
            inherit.push(ends.info);
            let block = next(&inherit);
            inherit.push(ends.block);
            bwrap_fds.info_and_block = Some((info, block));
            init = Some(held);
        }
        // bubblewrap loads the filter itself from a descriptor; otherwise the child does.
        if let (Some(_), Some(filter)) = (&self.bwrap, &filter) {
            let (reader, mut writer) = io::pipe()?;
            writer.write_all(&seccomp::bytes(filter))?;
            drop(writer);
            bwrap_fds.seccomp = Some(next(&inherit));
            inherit.push(reader.into());
        }
        let payload = match &self.bwrap {
            Some(bwrap) => bwrap.argv(job, workdir.path(), bwrap_fds),
            None => direct_argv(job, workdir.home(), self.systemd.is_some()),
        };
        let argv = match &self.systemd {
            Some(systemd) => systemd.argv(&job.limits, payload),
            None => payload,
        };

        // Nothing of the server's environment is inherited: bubblewrap and the keeper set the
        // payload's, and `systemd-run` gets only what reaches the user manager.
        let mut command = Command::new(&argv[0]);
        command
            .args(&argv[1..])
            .env_clear()
            .current_dir(workdir.path())
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        if self.systemd.is_some() {
            command.envs(cgroup::Systemd::environment());
        } else if self.bwrap.is_none() {
            command.envs(environment(job, workdir.home()));
        }
        let mut setup = child::Setup::new(inherit)?;
        let cpu_seconds = cpu_seconds(&job.limits);
        setup.rlimit(Resource::Cpu, cpu_seconds, cpu_seconds + 1);
        setup.rlimit(Resource::Fsize, job.limits.file_size, job.limits.file_size);
        setup.rlimit(Resource::Core, 0, 0);
        if self.systemd.is_none() {
            // Without the cgroup, an address-space cap is the only memory bound: a backstop that
            // makes allocations fail, not a measure.
            let space = job.limits.memory.saturating_mul(2);
            setup.rlimit(Resource::As, space, space);
        }
        if init.is_some() {
            // Bubblewrap without the cgroup: the guard outlives the server just long enough to
            // end the run (#321).
            setup.guard();
        } else {
            setup.new_session();
        }
        if let Some(uid) = user {
            let tasks = u64::from(job.limits.tasks);
            setup.rlimit(Resource::Nproc, tasks, tasks);
            setup.user(uid, uid);
        }
        if !job.cores.is_empty() {
            let mut cores = CpuSet::new();
            for &core in &job.cores {
                cores.set(core);
            }
            setup.affinity(cores);
        }
        if let (None, Some(filter)) = (&self.bwrap, filter) {
            setup.filter(filter);
        }
        let start = Instant::now();
        let mut child = child::spawn(command, setup)?;

        let stop_feeding = Arc::new(AtomicBool::new(false));
        let stdin = child
            .stdin
            .take()
            .and_then(|pipe| feed(pipe, job.stdin.clone(), Arc::clone(&stop_feeding)));
        let stop_reading = Arc::new(AtomicBool::new(false));
        let streams = [
            capture(child.stdout.take(), job.limits.output, &stop_reading, None),
            capture(child.stderr.take(), job.limits.output, &stop_reading, None),
            capture(
                Some(results),
                job.limits.output,
                &stop_reading,
                hooks.results,
            ),
        ];

        let watched = match keeper {
            Some((reports, go)) => watch_keeper(
                &mut child,
                &reports,
                go,
                &job.limits,
                self.bwrap.is_some(),
                hooks.stop,
            ),
            None => watch_direct(&child, &job.limits, init, start, hooks.stop),
        };
        // Whatever the payload left running under its uid, wherever it went, then whatever it
        // left on disk.
        let cleared = user
            .map(|uid| {
                child::kill_every_process_of(uid)?;
                sweep(uid, workdir.path())
            })
            .transpose();
        if matches!(cleared, Ok(Some(Swept::OutOfTime))) {
            workdir.leave();
        }
        stop_feeding.store(true, Ordering::Relaxed);
        if let Some(stdin) = stdin {
            let _ = stdin.join();
        }
        let watched = match (watched, cleared) {
            (Ok(watched), Ok(_)) => watched,
            (Err(error), _) | (Ok(_), Err(error)) => {
                let _ = child.kill();
                // Bounded: a child that outlives its `SIGKILL` is the error being returned.
                let _ = reap(&mut child, GRACE);
                let [_, stderr, _] = collect(streams, Duration::from_secs(1), &stop_reading);
                let said = String::from_utf8_lossy(&stderr.bytes);
                let said = said.trim();
                return Err(if said.is_empty() {
                    error
                } else {
                    io::Error::new(error.kind(), format!("{error}; it said: {said}"))
                });
            }
        };
        // Without bubblewrap, the cgroup or a uid, a process that left the session can hold a
        // pipe open: wait a little, then keep what was read.
        let [stdout, stderr, results] = collect(streams, Duration::from_secs(1), &stop_reading);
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

/// The folder a run's files are written to, removed when the run ends. Without bubblewrap it is
/// also the payload's working directory, `HOME` and `TMPDIR`, which the payload may lock: it is
/// removed with [`remove::remove_tree`], which gets through that.
struct RunDir {
    path: PathBuf,
    /// Set by [`leave`](Self::leave).
    left: bool,
}

impl RunDir {
    /// Only the server may enter it (`0700`). With a uid, the server keeps it and gives it to the
    /// run's group with the sticky bit (`1770`): the payload can add files, but neither replace
    /// nor remove the server's, and no other run can enter.
    fn create(user: Option<u32>, files: &[BoxFile]) -> io::Result<Self> {
        let dir = Self {
            path: tempfile::Builder::new()
                .prefix(&format!("{RUN_PREFIX}{}-", std::process::id()))
                .permissions(fs::Permissions::from_mode(0o700))
                .tempdir()?
                .keep(),
            left: false,
        };
        for file in files {
            let path = dir.path().join(&file.name);
            fs::write(&path, &file.contents)?;
            fs::set_permissions(&path, fs::Permissions::from_mode(0o444))?;
        }
        if let Some(uid) = user {
            std::os::unix::fs::chown(dir.path(), None, Some(uid))?;
            fs::set_permissions(dir.path(), fs::Permissions::from_mode(0o1770))?;
        }
        Ok(dir)
    }

    fn path(&self) -> &Path {
        &self.path
    }

    fn home(&self) -> &Path {
        &self.path
    }

    /// Keeps the folder when the run ends: removing it could take as long again as the sweep that
    /// gave up on it.
    fn leave(&mut self) {
        self.left = true;
    }
}

impl Drop for RunDir {
    fn drop(&mut self) {
        if self.left {
            return;
        }
        // Like `TempDir`, a folder that cannot be removed is left; it goes when a later server
        // starts up, as a dead server's.
        // `O_PATH`: the parent need not be readable, only searchable, as for `TempDir`.
        if let (Some(parent), Some(name)) = (self.path.parent(), self.path.file_name())
            && let Ok(parent) = rustix::fs::open(
                parent,
                rustix::fs::OFlags::PATH
                    | rustix::fs::OFlags::DIRECTORY
                    | rustix::fs::OFlags::CLOEXEC,
                rustix::fs::Mode::empty(),
            )
        {
            let _ = remove::remove_tree(parent.as_fd(), name);
        }
    }
}

/// A uid of the run's own, held until the run ends. A lock file per uid makes it this run's
/// alone, even with several servers in the container: one run's kill of its uid's processes must
/// never reach another's.
struct RunUid {
    uid: u32,
    _lock: fs::File,
}

impl RunUid {
    fn take() -> io::Result<Self> {
        static NEXT: AtomicU32 = AtomicU32::new(0);
        let locks = std::env::temp_dir().join("morecode-uids");
        match fs::DirBuilder::new().mode(0o700).create(&locks) {
            Err(error) if error.kind() != io::ErrorKind::AlreadyExists => return Err(error),
            _ => {}
        }
        // Made by this user and no one else may write in it, or a payload could have made it.
        let meta = fs::symlink_metadata(&locks)?;
        if !meta.is_dir()
            || meta.uid() != rustix::process::geteuid().as_raw()
            || meta.mode() & 0o022 != 0
        {
            return Err(io::Error::other(format!(
                "{} is not a folder of this user's alone",
                locks.display()
            )));
        }
        for _ in 0..RUN_UIDS {
            let uid = FIRST_RUN_UID + NEXT.fetch_add(1, Ordering::Relaxed) % RUN_UIDS;
            let lock = fs::OpenOptions::new()
                .create(true)
                .truncate(false)
                .write(true)
                .mode(0o600)
                .open(locks.join(uid.to_string()))?;
            match lock.try_lock() {
                Ok(()) => {
                    // Anything a run of a server that died left under this uid.
                    child::kill_every_process_of(uid)?;
                    return Ok(Self { uid, _lock: lock });
                }
                Err(fs::TryLockError::WouldBlock) => {}
                Err(fs::TryLockError::Error(error)) => return Err(error),
            }
        }
        Err(io::Error::other("every run uid is in use"))
    }
}

/// Removes the run folders in `temp` that a server which is no longer running left behind.
/// Folders of a live server, or of another user, are left alone.
fn clean_stale_runs(temp: &Path) {
    let (Ok(entries), Ok(temp)) = (fs::read_dir(temp), fs::File::open(temp)) else {
        return;
    };
    let me = rustix::process::geteuid().as_raw();
    for entry in entries.flatten() {
        let name = entry.file_name();
        let Some(pid) = name
            .to_str()
            .and_then(|name| name.strip_prefix(RUN_PREFIX))
            .and_then(|rest| rest.split_once('-'))
            .and_then(|(pid, _)| pid.parse::<i32>().ok())
            .and_then(Pid::from_raw)
        else {
            continue;
        };
        let alive = rustix::process::test_kill_process(pid) != Err(Errno::SRCH);
        let mine = rustix::fs::statat(&temp, &name, rustix::fs::AtFlags::SYMLINK_NOFOLLOW)
            .is_ok_and(|stat| {
                rustix::fs::FileType::from_raw_mode(stat.st_mode).is_dir() && stat.st_uid == me
            });
        if !alive && mine {
            let _ = remove::remove_tree(temp.as_fd(), &name);
        }
    }
}

/// How [`sweep`] ended.
enum Swept {
    Done,
    /// It was killed at [`SWEEP_DEADLINE`].
    OutOfTime,
}

/// Removes the files a run with its own `uid` left in its folder and in [`SHARED_FOLDERS`], so
/// that no later run finds them and the server can remove the folder. Call it once every process
/// of the uid is dead.
fn sweep(uid: u32, run_folder: &Path) -> io::Result<Swept> {
    let mut command = Command::new("/bin/sh");
    command
        .args(["-c", SWEEP, "sh", &uid.to_string()])
        .arg(run_folder)
        .args(SHARED_FOLDERS)
        .env_clear()
        .env("PATH", "/usr/bin:/bin")
        .current_dir("/")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    let mut setup = child::Setup::new(Vec::new())?;
    // A process group of its own, so that `find` and its `chmod`s can be killed with it.
    setup.new_session();
    setup.user(uid, uid);
    let mut child = child::spawn(command, setup)?;
    let Some(status) = wait_or_kill(&mut child, SWEEP_DEADLINE)? else {
        return Ok(Swept::OutOfTime);
    };
    if status.success() {
        Ok(Swept::Done)
    } else {
        Err(io::Error::other(format!(
            "could not clear what uid {uid} left behind ({status})"
        )))
    }
}

/// Waits at most `limit` for `child`, which leads a process group of its own. Past it, kills the
/// group, so that what the child started goes with it, and returns `None`.
fn wait_or_kill(child: &mut Child, limit: Duration) -> io::Result<Option<ExitStatus>> {
    let start = Instant::now();
    let pid = Pid::from_child(child);
    let pidfd = rustix::process::pidfd_open(pid, rustix::process::PidfdFlags::empty()).ok();
    loop {
        if let Some(status) = child.try_wait()? {
            return Ok(Some(status));
        }
        let left = limit.saturating_sub(start.elapsed());
        if left.is_zero() {
            // Not reaped yet, so its pid, which is the group's id, cannot have been reused.
            rustix::process::kill_process_group(pid, Signal::KILL)?;
            child.wait()?;
            return Ok(None);
        }
        match &pidfd {
            Some(pidfd) => {
                let mut fds = [PollFd::new(pidfd, PollFlags::IN)];
                let timeout = Timespec::try_from(left).unwrap_or(Timespec {
                    tv_sec: 1,
                    tv_nsec: 0,
                });
                let _ = rustix::event::poll(&mut fds, Some(&timeout));
            }
            None => std::thread::sleep(left.min(TICK)),
        }
    }
}

/// What watching a run found.
#[derive(Debug, Clone, Copy, Default)]
struct Watched {
    /// The raw status: an exit code, or the signal that killed the direct child.
    status: Status,
    /// Why the server killed the payload.
    killed_for: Option<Kill>,
    wall: Duration,
    stats: cgroup::Stats,
}

/// Why the server killed a payload.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Kill {
    Limit(Clock),
    Stopped,
    /// It made more cgroups in its scope than a run may ([`cgroup::Run::too_many_cgroups`]).
    TooManyCgroups,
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

/// Waits for the keeper's payload, killing it at its limits, reads its counters, and kills the
/// whole scope before it returns: the keeper, the payload and whatever they left, wherever in the
/// scope it went.
///
/// Without bubblewrap, once the payload runs, whatever goes wrong with the keeper is the payload's
/// doing: it may signal its keeper, or write on the keeper's descriptors through `/proc`. A keeper
/// that ends or garbles its reports then ends the run as if `SIGKILL` had, and one that stops
/// reporting meets the wall-clock limit. Under bubblewrap (`bwrap`) the payload cannot reach its
/// keeper, so a keeper that ends or garbles its reports is the sandbox's failure, an `Err`.
fn watch_keeper(
    child: &mut Child,
    reports: &std::sync::mpsc::Receiver<cgroup::Report>,
    go: io::PipeWriter,
    limits: &Limits,
    bwrap: bool,
    stop: Option<&dyn Fn() -> bool>,
) -> io::Result<Watched> {
    let scope = match reports.recv_timeout(GRACE) {
        Ok(cgroup::Report::Cgroup(scope)) => scope,
        Ok(other) => return Err(io::Error::other(format!("the keeper said {other:?} first"))),
        Err(_) => return Err(io::Error::other("systemd-run did not start the scope")),
    };
    // From here on, any return kills the whole scope: dropping `run` does.
    let mut run = cgroup::Run::prepare(&scope, limits, go)?;
    run.go()?;
    let start = Instant::now();
    let mut started = false;
    let mut killed_for = None;
    let mut keeper_failed = false;
    // The first look comes at once: a stop may have been asked for while the scope was being made.
    let mut wait = Duration::ZERO;
    // The payload's status, when the keeper reported it.
    let code = loop {
        match reports.recv_timeout(wait) {
            Ok(cgroup::Report::Started) => started = true,
            Ok(cgroup::Report::Exit(code)) => break Some(code),
            // The keeper ended, or its reports stopped making sense, before the payload's end.
            // (The reader ends the reports at one out of order, so a second `cgroup` never
            // comes.)
            Ok(cgroup::Report::Cgroup(_)) | Err(RecvTimeoutError::Disconnected) => {
                keeper_failed = true;
                break None;
            }
            Err(RecvTimeoutError::Timeout) => {}
        }
        wait = run.tick(TICK);
        let cpu = run.sample();
        let kill = if start.elapsed() >= limits.wall_time {
            Some(Kill::Limit(Clock::Wall))
        } else if cpu.is_some_and(|cpu| cpu >= limits.cpu_time) {
            Some(Kill::Limit(Clock::Cpu))
        } else if stop.is_some_and(|stop| stop()) {
            Some(Kill::Stopped)
        } else if run.too_many_cgroups() {
            Some(Kill::TooManyCgroups)
        } else {
            None
        };
        if kill.is_some() {
            killed_for = kill;
            break None;
        }
    };
    let wall = start.elapsed();
    // A `started` that came in while the clocks were checked.
    if !started {
        started = reports
            .try_iter()
            .any(|report| report == cgroup::Report::Started);
    }
    if !started && killed_for != Some(Kill::Stopped) {
        // Nothing of the payload ran, so nothing of this is its doing.
        return Err(io::Error::other(match (code, killed_for) {
            (Some(code), _) => {
                format!("the payload could not join its cgroup (the keeper's status {code})")
            }
            (None, Some(_)) => "the payload did not start within its limits".to_owned(),
            (None, None) => "the keeper ended before the payload started".to_owned(),
        }));
    }
    if keeper_failed && bwrap {
        return Err(io::Error::other("the keeper ended before the payload did"));
    }
    let stats = run.stats();
    run.kill()?;
    // In case the payload moved the keeper out of the scope: it is this server's child and not
    // reaped yet, so its pid is still its own.
    let _ = child.kill();
    // The scope first: waiting for it lifts the throttles again, which a throttled keeper needs
    // before it can be reaped.
    run.wait_until_empty(GRACE)?;
    reap(child, GRACE)?;
    let status = match code {
        Some(code) => Status::Code {
            code,
            encodes_signals: true,
        },
        // Killed at a limit or by the caller, or the keeper is gone: either way the scope's
        // `cgroup.kill` ended the payload.
        None => Status::Signal(libc::SIGKILL),
    };
    Ok(Watched {
        status,
        killed_for,
        wall,
        stats,
    })
}

/// Waits up to `wait` for `child`, already killed, to end, and reaps it.
fn reap(child: &mut Child, wait: Duration) -> io::Result<()> {
    let deadline = Instant::now() + wait;
    while child.try_wait()?.is_none() {
        if Instant::now() >= deadline {
            return Err(io::Error::other("the keeper outlived its SIGKILL"));
        }
        std::thread::sleep(Duration::from_millis(1));
    }
    Ok(())
}

/// Waits for a payload started without the keeper, killing it at its wall-clock limit. The CPU
/// limit is the rlimit's; `wait4` gives the CPU time that tells it from another `SIGKILL`. `init` is
/// bubblewrap's child, if the payload runs under bubblewrap; `child` is then bubblewrap's guard,
/// whose process group bubblewrap is in, and which exits as bubblewrap does.
fn watch_direct(
    child: &Child,
    limits: &Limits,
    mut init: Option<init::Init>,
    start: Instant,
    stop: Option<&dyn Fn() -> bool>,
) -> io::Result<Watched> {
    let bwrap = init.is_some();
    let pid = Pid::from_child(child);
    // Readable when the child ends, so the wait wakes at once rather than on the next tick.
    // Missing before Linux 5.3: then the wait polls every tick.
    let pidfd = rustix::process::pidfd_open(pid, rustix::process::PidfdFlags::empty()).ok();
    let kill_group = || {
        let _ = rustix::process::kill_process_group(pid, Signal::KILL);
    };
    let mut killed_for = None;
    let (status, cpu) = loop {
        if let Some(ended) = child::reap(pid)? {
            break ended;
        }
        // The payload is not reaped yet, so its pid, which is its process group's id, cannot have
        // been reused: the kills below reach only what it left in its group.
        let left = limits.wall_time.saturating_sub(start.elapsed());
        if killed_for.is_none() {
            if let Some(init) = &mut init {
                init.let_go();
            }
            let kill = if left.is_zero() {
                Some(Kill::Limit(Clock::Wall))
            } else if stop.is_some_and(|stop| stop()) {
                Some(Kill::Stopped)
            } else {
                None
            };
            if let Some(kill) = kill {
                // Under bubblewrap, its child takes the whole PID namespace down with it.
                if let Some(init) = &init {
                    init.kill();
                }
                kill_group();
                killed_for = Some(kill);
            }
        }
        let wait = match (killed_for, stop) {
            (None, None) => left,
            (None, Some(_)) => left.min(STOP_POLL),
            (Some(_), _) => TICK,
        };
        // Bubblewrap's child waits to be let go, so wake for that too.
        let info = init.as_ref().and_then(init::Init::info);
        let info = info.filter(|_| killed_for.is_none());
        match &pidfd {
            Some(pidfd) => {
                let mut fds: Vec<_> = [PollFd::new(pidfd, PollFlags::IN)]
                    .into_iter()
                    .chain(info.map(|info| PollFd::new(info, PollFlags::IN)))
                    .collect();
                let timeout = Timespec::try_from(wait).unwrap_or(Timespec {
                    tv_sec: 1,
                    tv_nsec: 0,
                });
                let _ = rustix::event::poll(&mut fds, Some(&timeout));
            }
            None => std::thread::sleep(wait.min(TICK)),
        }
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
        stats: cgroup::Stats {
            // bubblewrap reports its payload's end before reaping it, so its count misses the
            // payload: only without bubblewrap is it the payload's.
            cpu: (!bwrap).then_some(cpu),
            ..cgroup::Stats::default()
        },
    })
}

/// Names how the run ended: memory first (an out-of-memory kill ends the whole run), then the
/// server's own kill, then the CPU rlimit's signal.
fn classify(watched: &Watched, limits: &Limits) -> Ending {
    if watched.stats.oom_kills > 0 {
        return Ending::MemoryLimit;
    }
    match watched.killed_for {
        Some(Kill::Limit(clock)) => return Ending::TimeLimit(clock),
        Some(Kill::Stopped) => return Ending::Stopped,
        // The payload's doing, so the `SIGKILL` it was ended with, like any other.
        Some(Kill::TooManyCgroups) | None => {}
    }
    let signal = match watched.status {
        Status::Signal(signal) => Some(signal),
        Status::Code {
            code,
            encodes_signals: true,
        } if (129..=128 + 64).contains(&code) => Some(code - 128),
        Status::Code { .. } => None,
    };
    let over_cpu = match watched.stats.cpu {
        Some(cpu) => cpu >= limits.cpu_time,
        // bubblewrap without the cgroup: no CPU count reaches the server, but the rlimit's
        // `SIGKILL` cannot come before its hard limit's seconds have passed on the wall clock.
        None => watched.wall >= Duration::from_secs(cpu_seconds(limits) + 1),
    };
    match (signal, watched.status) {
        (Some(libc::SIGXCPU), _) => Ending::TimeLimit(Clock::Cpu),
        (Some(libc::SIGKILL), _) if over_cpu => Ending::TimeLimit(Clock::Cpu),
        (Some(signal), _) => Ending::Signaled(signal),
        (None, Status::Code { code, .. }) => Ending::Exited(code),
        (None, Status::Signal(signal)) => Ending::Signaled(signal),
    }
}

/// `RLIMIT_CPU`'s soft limit: the CPU limit rounded up to whole seconds. The hard limit, a
/// second later, is `SIGKILL`.
fn cpu_seconds(limits: &Limits) -> u64 {
    limits.cpu_time.as_secs_f64().ceil().max(1.0) as u64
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

/// The payload's command line without bubblewrap. Through the keeper, which runs it with
/// `env -i`, it starts with the payload's whole environment as `NAME=value` words.
fn direct_argv(job: &Job, home: &Path, through_keeper: bool) -> Vec<OsString> {
    let mut argv = Vec::new();
    if through_keeper {
        for (key, value) in environment(job, home) {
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

/// Writes `bytes` to the payload's stdin on a thread, until they are written, the payload stops
/// reading, or `stop` is set. Never blocks for good: a payload that left a process holding its
/// stdin without reading it cannot keep the run from ending.
fn feed(
    pipe: std::process::ChildStdin,
    bytes: Vec<u8>,
    stop: Arc<AtomicBool>,
) -> Option<std::thread::JoinHandle<()>> {
    if bytes.is_empty() {
        // Dropping the pipe is the end of file.
        return None;
    }
    Some(std::thread::spawn(move || {
        if rustix::fs::fcntl_setfl(&pipe, rustix::fs::OFlags::NONBLOCK).is_err() {
            return;
        }
        let mut rest = &bytes[..];
        while !rest.is_empty() && !stop.load(Ordering::Relaxed) {
            match rustix::io::write(&pipe, rest) {
                Ok(written) => rest = &rest[written..],
                Err(Errno::AGAIN) => wait_for(&pipe, PollFlags::OUT),
                Err(Errno::INTR) => {}
                // A payload that stops reading closes the pipe; that is not an error of the run.
                Err(_) => break,
            }
        }
    }))
}

/// Waits until `fd` is ready, or for one [`POLL_SLICE`].
fn wait_for(fd: impl AsFd, flags: PollFlags) {
    let mut fds = [PollFd::new(&fd, flags)];
    let slice = Timespec::try_from(POLL_SLICE).expect("a short duration");
    let _ = rustix::event::poll(&mut fds, Some(&slice));
}

type Stream = Option<(Arc<Mutex<Output>>, std::sync::mpsc::Receiver<()>)>;

/// Reads `pipe` on a thread, keeping at most `limit` bytes, until its end of file or `stop`.
/// With `tee`, also sends each piece it keeps there.
fn capture(
    pipe: Option<impl Read + AsFd + Send + 'static>,
    limit: usize,
    stop: &Arc<AtomicBool>,
    tee: Option<Sender<Vec<u8>>>,
) -> Stream {
    let pipe = pipe?;
    let output = Arc::new(Mutex::new(Output::default()));
    let (done, finished) = std::sync::mpsc::channel();
    let shared = Arc::clone(&output);
    let stop = Arc::clone(stop);
    std::thread::spawn(move || {
        let nonblocking = rustix::fs::fcntl_setfl(&pipe, rustix::fs::OFlags::NONBLOCK).is_ok();
        let mut chunk = vec![0u8; 64 * 1024];
        while !stop.load(Ordering::Relaxed) {
            let read = match rustix::io::read(&pipe, &mut chunk) {
                Ok(0) => break,
                Ok(read) => read,
                Err(Errno::AGAIN) if nonblocking => {
                    wait_for(&pipe, PollFlags::IN);
                    continue;
                }
                Err(Errno::INTR) => continue,
                Err(_) => break,
            };
            let mut output = shared.lock().unwrap_or_else(|poison| poison.into_inner());
            let room = limit.saturating_sub(output.bytes.len());
            let kept = &chunk[..read.min(room)];
            output.bytes.extend_from_slice(kept);
            output.truncated |= read > room;
            drop(output);
            if let Some(tee) = &tee
                && !kept.is_empty()
            {
                // A receiver that went away wants no more; the bytes are still kept.
                let _ = tee.send(kept.to_vec());
            }
        }
        let _ = done.send(());
    });
    Some((output, finished))
}

/// What the streams read, waiting up to `wait` in all for their ends of file; then their threads
/// are told to stop.
fn collect<const N: usize>(streams: [Stream; N], wait: Duration, stop: &AtomicBool) -> [Output; N] {
    let deadline = Instant::now() + wait;
    let outputs = streams.map(|stream| {
        let (output, finished) = stream?;
        let _ = finished.recv_timeout(deadline.saturating_duration_since(Instant::now()));
        let output = output.lock().unwrap_or_else(|poison| poison.into_inner());
        Some(output.clone())
    });
    stop.store(true, Ordering::Relaxed);
    outputs.map(Option::unwrap_or_default)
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
        run.killed_for = Some(Kill::Limit(Clock::Wall));
        assert_eq!(classify(&run, &limits), Ending::TimeLimit(Clock::Wall));
        run.stats.oom_kills = 1;
        assert_eq!(classify(&run, &limits), Ending::MemoryLimit);
    }

    #[test]
    fn a_run_the_caller_stopped_reads_as_stopped_not_as_the_signal() {
        let limits = Limits::default();
        let mut run = watched(through_bwrap(128 + libc::SIGKILL));
        run.killed_for = Some(Kill::Stopped);
        assert_eq!(classify(&run, &limits), Ending::Stopped);
        run.stats.cpu = Some(limits.cpu_time);
        assert_eq!(classify(&run, &limits), Ending::Stopped);
    }

    #[test]
    fn cores_past_a_cpu_set_are_refused() {
        let job = Job::new("/usr/bin/true");
        assert!(job.clone().cores([0, 1]).check(false).is_ok());
        assert!(job.cores([CpuSet::MAX_CPU]).check(false).is_err());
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
    fn a_run_folder_is_the_servers_alone_and_named_after_it() {
        let file = BoxFile::new("input.txt", b"given".to_vec()).unwrap();
        let dir = RunDir::create(None, &[file]).unwrap();
        let mode = |path: &Path| fs::metadata(path).unwrap().permissions().mode() & 0o7777;
        assert_eq!(mode(dir.path()), 0o700);
        assert_eq!(mode(&dir.path().join("input.txt")), 0o444);
        assert_eq!(dir.home(), dir.path());
        let name = dir.path().file_name().unwrap().to_str().unwrap().to_owned();
        let prefix = format!("{RUN_PREFIX}{}-", std::process::id());
        assert!(name.starts_with(&prefix), "{name}");
    }

    #[test]
    fn only_the_run_folders_of_dead_servers_are_removed() {
        let temp = tempfile::tempdir().unwrap();
        let mut ended = std::process::Command::new("/bin/sh")
            .args(["-c", "exit 0"])
            .spawn()
            .unwrap();
        let dead = ended.id();
        ended.wait().unwrap();
        let folder = |name: String| {
            let path = temp.path().join(name);
            fs::create_dir(&path).unwrap();
            fs::write(path.join("solution.py"), "x").unwrap();
            path
        };
        let stale = folder(format!("{RUN_PREFIX}{dead}-abc"));
        // One its payload locked, as the corpus's `locks_the_run_folder` entries do.
        let locked = folder(format!("{RUN_PREFIX}{dead}-locked"));
        fs::create_dir_all(locked.join("locked/inside")).unwrap();
        fs::set_permissions(locked.join("locked"), fs::Permissions::from_mode(0o000)).unwrap();
        fs::set_permissions(&locked, fs::Permissions::from_mode(0o500)).unwrap();
        let live = folder(format!("{RUN_PREFIX}{}-abc", std::process::id()));
        let unrelated = folder(format!("{RUN_PREFIX}abc"));
        let other = folder(format!("other-{dead}-abc"));
        let link = temp.path().join(format!("{RUN_PREFIX}{dead}-link"));
        std::os::unix::fs::symlink(&other, &link).unwrap();
        clean_stale_runs(temp.path());
        assert!(!stale.exists() && !locked.exists());
        assert!(live.exists() && unrelated.exists() && other.exists());
        assert!(other.join("solution.py").exists());
        assert!(
            fs::symlink_metadata(&link).is_ok(),
            "a link is not a run folder"
        );
    }

    #[test]
    fn a_locked_run_folder_is_removed_when_the_run_ends() {
        let dir = RunDir::create(None, &[]).unwrap();
        let path = dir.path().to_owned();
        fs::create_dir_all(path.join("locked/inside")).unwrap();
        fs::write(path.join("locked/inside/kept"), "x").unwrap();
        fs::set_permissions(path.join("locked"), fs::Permissions::from_mode(0o000)).unwrap();
        fs::set_permissions(&path, fs::Permissions::from_mode(0o500)).unwrap();
        drop(dir);
        assert!(fs::symlink_metadata(&path).is_err());
    }

    #[test]
    fn a_run_folder_the_sweep_gave_up_on_is_left() {
        let mut dir = RunDir::create(None, &[]).unwrap();
        let path = dir.path().to_owned();
        dir.leave();
        drop(dir);
        assert!(path.is_dir());
        fs::remove_dir(&path).unwrap();
    }

    #[test]
    fn a_command_past_its_limit_is_killed_with_what_it_started() {
        let shell = |script: &str| {
            let mut command = Command::new("/bin/sh");
            command
                .args(["-c", script])
                .stdin(Stdio::null())
                .stdout(Stdio::piped())
                .stderr(Stdio::null());
            let mut setup = child::Setup::new(Vec::new()).unwrap();
            setup.new_session();
            child::spawn(command, setup).unwrap()
        };
        let mut quick = shell("exit 3");
        let status = wait_or_kill(&mut quick, Duration::from_secs(60)).unwrap();
        assert_eq!(status.and_then(|status| status.code()), Some(3));

        let start = Instant::now();
        let mut slow = shell("sleep 60 & wait");
        let status = wait_or_kill(&mut slow, Duration::from_millis(200)).unwrap();
        assert_eq!(status, None);
        // The pipe closes only once the `sleep` holding it is dead too.
        let mut said = Vec::new();
        slow.stdout.take().unwrap().read_to_end(&mut said).unwrap();
        assert!(start.elapsed() < Duration::from_secs(30));
    }

    #[test]
    fn programs_and_variables_that_cannot_run_are_refused() {
        assert!(Job::new("/usr/bin/true").check(true).is_ok());
        for program in ["/no/such/program", "/etc/hostname", "/usr/bin/a=b"] {
            assert!(Job::new(program).check(false).is_err(), "{program}");
        }
        let job = Job::new("/usr/bin/true");
        for key in ["", "A=B", "A\0"] {
            assert!(job.clone().env(key, "x").check(false).is_err(), "{key:?}");
        }
        assert!(job.clone().env("A", "x\0y").check(false).is_err());
        assert!(job.env("PYTHONHASHSEED", "0").check(false).is_ok());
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
            assert!(job.check(true).is_err(), "{bad}");
        }
        assert!(
            Job::new("/usr/bin/true")
                .read_only("/usr")
                .check(true)
                .is_ok()
        );
        assert!(Job::new("true").check(false).is_err());
    }

    #[test]
    fn the_environment_is_a_fixed_base_then_the_jobs_own() {
        let job = Job::new("/usr/bin/true").env("PYTHONHASHSEED", "0");
        let env = environment(&job, Path::new(BOX));
        assert_eq!(env[1], ("HOME".into(), "/box".into()));
        assert_eq!(env.last(), Some(&("PYTHONHASHSEED".into(), "0".into())));
        let argv = direct_argv(&job, Path::new("/tmp/w"), true);
        assert_eq!(argv[0], "PATH=/usr/bin:/bin");
        assert!(argv.contains(&"HOME=/tmp/w".into()));
        assert_eq!(argv.last(), Some(&"/usr/bin/true".into()));
        assert_eq!(
            direct_argv(&job, Path::new("/tmp/w"), false),
            ["/usr/bin/true"]
        );
    }
}
