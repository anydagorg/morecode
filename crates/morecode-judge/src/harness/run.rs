//! Running the harness: a pipe as file descriptor 3, stdout and stderr captured apart.

use std::io::{self, Read};
use std::os::fd::{AsRawFd, RawFd};
use std::os::unix::process::CommandExt;
use std::process::{Command, ExitStatus, Stdio};
use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use super::RESULT_FD;
use super::protocol::{ProtocolError, Report};

/// How much of the process's stdout and of its stderr is kept: 64 KiB each.
pub const CAPTURE_LIMIT: usize = 64 * 1024;
/// How much of fd 3 is kept: 256 MiB. Past it the results are cut, and the report is
/// [`cut_off`](Report::cut_off).
pub const RESULTS_LIMIT: usize = 256 * 1024 * 1024;

/// How long a run may take, and how much of its output is kept.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct RunOptions {
    /// Wall-clock limit; the process is killed past it. `None`: no limit.
    pub timeout: Option<Duration>,
    /// The most bytes of stdout, and of stderr, kept.
    pub capture_limit: usize,
    /// The most bytes of fd 3 kept.
    pub results_limit: usize,
}

impl Default for RunOptions {
    fn default() -> Self {
        Self {
            timeout: None,
            capture_limit: CAPTURE_LIMIT,
            results_limit: RESULTS_LIMIT,
        }
    }
}

/// Text a process wrote, cut at a limit.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct Captured {
    /// The first bytes, as UTF-8 with invalid sequences replaced.
    pub text: String,
    /// Whether more was written than was kept.
    pub truncated: bool,
}

/// What a run gave back.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RunOutput {
    /// How the process ended.
    pub status: ExitStatus,
    /// Whether it was killed for running past the timeout.
    pub timed_out: bool,
    /// The wall-clock time from spawn to exit.
    pub wall: Duration,
    /// Everything written to fd 3.
    pub results: Vec<u8>,
    /// Whether fd 3 went past the limit.
    pub results_truncated: bool,
    /// The process's own stdout: what was printed outside a case (at import, say) or straight to
    /// file descriptor 1. A case's `print`s are in its [`super::CaseResult`].
    pub stdout: Captured,
    /// The process's own stderr, likewise; a crash of the interpreter shows here.
    pub stderr: Captured,
}

impl RunOutput {
    /// Reads the results into a [`Report`]; it is [`cut_off`](Report::cut_off) when fd 3 went
    /// past the limit, even at a line's end.
    pub fn report(&self) -> Result<Report, ProtocolError> {
        let mut report = Report::parse(&self.results)?;
        report.cut_off |= self.results_truncated;
        Ok(report)
    }
}

/// How long the pipes may stay open after the process exits (a child it left behind may hold
/// them) before what was read so far is returned.
const DRAIN_GRACE: Duration = Duration::from_secs(2);
const POLL: Duration = Duration::from_millis(2);

/// Runs `cmd` (the harness's command, or a sandbox wrapping it) with a pipe as fd 3, its stdout
/// and stderr captured, and waits for it to exit or time out.
///
/// The command's stdout, stderr and fd 3 are replaced; its stdin is left as set.
pub fn run(mut cmd: Command, options: RunOptions) -> io::Result<RunOutput> {
    let (results_reader, results_writer) = io::pipe()?;
    pass_as_fd3(&mut cmd, results_writer.as_raw_fd());
    cmd.stdout(Stdio::piped()).stderr(Stdio::piped());

    let started = Instant::now();
    let mut child = cmd.spawn()?;
    // The parent's end must close, or reading fd 3 never ends; and `cmd` holds the raw fd.
    drop(results_writer);
    drop(cmd);

    let results = Collector::spawn(results_reader, options.results_limit);
    let stdout = Collector::spawn(child.stdout.take().expect("piped"), options.capture_limit);
    let stderr = Collector::spawn(child.stderr.take().expect("piped"), options.capture_limit);

    let deadline = options.timeout.map(|t| started + t);
    let mut timed_out = false;
    let status = loop {
        if let Some(status) = child.try_wait()? {
            break status;
        }
        if deadline.is_some_and(|d| Instant::now() >= d) {
            timed_out = true;
            // It may have exited since `try_wait`; either way, `wait` reaps it.
            let _ = child.kill();
            break child.wait()?;
        }
        thread::sleep(POLL);
    };
    let wall = started.elapsed();

    let drain_until = Instant::now() + DRAIN_GRACE;
    let (results, results_truncated) = results.finish(drain_until);
    let stdout = stdout.finish(drain_until);
    let stderr = stderr.finish(drain_until);
    Ok(RunOutput {
        status,
        timed_out,
        wall,
        results,
        results_truncated,
        stdout: captured(stdout),
        stderr: captured(stderr),
    })
}

fn captured((bytes, truncated): (Vec<u8>, bool)) -> Captured {
    Captured {
        text: String::from_utf8_lossy(&bytes).into_owned(),
        truncated,
    }
}

/// Makes `fd` the child's file descriptor 3, open across `exec`.
#[allow(unsafe_code)]
fn pass_as_fd3(cmd: &mut Command, fd: RawFd) {
    let hook = move || {
        // SAFETY: plain system calls on descriptors this process owns; no allocation, no locks.
        let result = unsafe {
            if fd == RESULT_FD {
                // dup2 onto itself would keep the close-on-exec flag: clear it instead.
                libc::fcntl(fd, libc::F_SETFD, 0)
            } else {
                libc::dup2(fd, RESULT_FD)
            }
        };
        if result == -1 {
            Err(io::Error::last_os_error())
        } else {
            Ok(())
        }
    };
    // SAFETY: the hook runs in the child between fork and exec, where only async-signal-safe
    // functions may be called; `fcntl` and `dup2` are, and the hook neither allocates nor locks.
    unsafe {
        cmd.pre_exec(hook);
    }
}

/// Reads a pipe on its own thread, keeping the first `limit` bytes and discarding the rest, so the
/// writer never blocks on a full pipe.
struct Collector {
    kept: Arc<Mutex<(Vec<u8>, bool)>>,
    done: mpsc::Receiver<()>,
}

impl Collector {
    fn spawn(mut pipe: impl Read + Send + 'static, limit: usize) -> Self {
        let kept = Arc::new(Mutex::new((Vec::new(), false)));
        let (tx, done) = mpsc::channel();
        let shared = Arc::clone(&kept);
        thread::spawn(move || {
            let mut chunk = vec![0u8; 64 * 1024];
            loop {
                match pipe.read(&mut chunk) {
                    Ok(0) => break,
                    Ok(n) => {
                        let mut kept = shared.lock().unwrap_or_else(|e| e.into_inner());
                        let room = limit.saturating_sub(kept.0.len());
                        if n > room {
                            kept.1 = true;
                        }
                        kept.0.extend_from_slice(&chunk[..n.min(room)]);
                    }
                    Err(e) if e.kind() == io::ErrorKind::Interrupted => {}
                    Err(_) => break,
                }
            }
            let _ = tx.send(());
        });
        Self { kept, done }
    }

    /// What was read, once the pipe closes or `until` passes.
    fn finish(self, until: Instant) -> (Vec<u8>, bool) {
        let left = until.saturating_duration_since(Instant::now());
        let closed = self.done.recv_timeout(left).is_ok();
        let mut kept = self.kept.lock().unwrap_or_else(|e| e.into_inner());
        let (bytes, truncated) = std::mem::take(&mut *kept);
        // Still open: something outlived the process and may write more; call it cut.
        (bytes, truncated || !closed)
    }
}
