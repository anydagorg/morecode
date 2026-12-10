//! What the child does between `fork` and `exec`: place its inherited descriptors, set its
//! rlimits, leave the server's keyrings, and, in a container, drop to the run's uid. Also the
//! other raw system calls of the sandbox: reaping with resource usage and killing a run's uid.
//! The only unsafe code of the sandbox.

#![allow(unsafe_code)]

use std::fs::File;
use std::io;
use std::os::fd::{AsRawFd, OwnedFd, RawFd};
use std::os::unix::process::{CommandExt, ExitStatusExt};
use std::process::{Command, ExitStatus};
use std::sync::{Mutex, MutexGuard};
use std::time::Duration;

use rustix::process::{Pid, Resource, Rlimit, Signal};

/// Inherited descriptors are moved to at least this number in the parent first, so placing them at
/// 3, 4, 5... in the child can never overwrite one that is still to be placed.
const SOURCE_FLOOR: RawFd = 64;

/// `KEYCTL_JOIN_SESSION_KEYRING` (linux/keyctl.h).
const KEYCTL_JOIN_SESSION_KEYRING: libc::c_long = 1;

/// Everything the child applies to itself, prepared before the fork so the child allocates nothing.
pub(super) struct Setup {
    /// Placed at 3, 4, 5... in this order; every other descriptor above 2 is closed on exec.
    inherit: Vec<OwnedFd>,
    rlimits: Vec<(Resource, Rlimit)>,
    /// A new session, so the payload has no controlling terminal and its process group is its pid.
    new_session: bool,
    /// `(uid, gid)` to switch to, with no supplementary groups. Only when running as root.
    user: Option<(u32, u32)>,
    /// The system call filter to load last, when bubblewrap does not load it.
    filter: Option<Vec<libc::sock_filter>>,
    /// The server, whose death must take the child with it.
    parent: Pid,
    /// The highest descriptor number to mark close-on-exec if `close_range` is missing.
    open_files: RawFd,
}

impl Setup {
    pub(super) fn new(inherit: Vec<OwnedFd>) -> io::Result<Self> {
        let inherit = inherit
            .into_iter()
            .map(|fd| rustix::io::fcntl_dupfd_cloexec(&fd, SOURCE_FLOOR).map_err(io::Error::from))
            .collect::<io::Result<Vec<_>>>()?;
        let open_files = rustix::process::getrlimit(Resource::Nofile)
            .current
            .map_or(65_536, |n| RawFd::try_from(n).unwrap_or(RawFd::MAX));
        Ok(Self {
            inherit,
            rlimits: Vec::new(),
            new_session: false,
            user: None,
            filter: None,
            parent: rustix::process::getpid(),
            open_files,
        })
    }

    pub(super) fn rlimit(&mut self, resource: Resource, soft: u64, hard: u64) {
        self.rlimits.push((
            resource,
            Rlimit {
                current: Some(soft),
                maximum: Some(hard),
            },
        ));
    }

    pub(super) fn new_session(&mut self) {
        self.new_session = true;
    }

    pub(super) fn user(&mut self, uid: u32, gid: u32) {
        self.user = Some((uid, gid));
    }

    pub(super) fn filter(&mut self, filter: Vec<libc::sock_filter>) {
        self.filter = Some(filter);
    }

    /// How many descriptors land at 3 and above.
    pub(super) fn inherited(&self) -> usize {
        self.inherit.len()
    }

    /// Runs in the child after the fork. Only raw system calls, no allocation, no locks.
    fn apply(&self) -> io::Result<()> {
        self.die_with_the_server()?;
        if self.new_session {
            rustix::process::setsid()?;
        }
        let mut target: RawFd = 3;
        for fd in &self.inherit {
            // SAFETY: `dup2` is async-signal-safe. Both numbers are valid: `fd` is open (owned by
            // `self`) and at least `SOURCE_FLOOR`, so it is never one of the targets below it. The
            // duplicate has no close-on-exec flag, which is the point: it survives the exec.
            if unsafe { libc::dup2(fd.as_raw_fd(), target) } < 0 {
                return Err(io::Error::last_os_error());
            }
            target += 1;
        }
        self.close_the_rest(target)?;
        // A fresh, empty session keyring instead of the server's, which links the user's keyring.
        // The filter denies the keyring calls anyway; this also covers a kernel where it cannot
        // load. It fails only where keyrings are missing or already denied, and then there is
        // nothing to reach.
        // SAFETY: `keyctl(JOIN_SESSION_KEYRING, NULL)` takes no pointer but the null name.
        let _ = unsafe {
            libc::syscall(
                libc::SYS_keyctl,
                KEYCTL_JOIN_SESSION_KEYRING,
                std::ptr::null::<libc::c_char>(),
            )
        };
        for &(resource, limit) in &self.rlimits {
            rustix::process::setrlimit(resource, limit)?;
        }
        if let Some((uid, gid)) = self.user {
            // The child is single-threaded, so the per-thread system calls change the process.
            rustix::thread::set_thread_groups(&[])?;
            rustix::thread::set_thread_res_gid(
                rustix::process::Gid::from_raw(gid),
                rustix::process::Gid::from_raw(gid),
                rustix::process::Gid::from_raw(gid),
            )?;
            rustix::thread::set_thread_res_uid(
                rustix::process::Uid::from_raw(uid),
                rustix::process::Uid::from_raw(uid),
                rustix::process::Uid::from_raw(uid),
            )?;
            // Changing credentials clears the death signal: set it again.
            self.die_with_the_server()?;
        }
        if let Some(filter) = &self.filter {
            load_filter(filter)?;
        }
        Ok(())
    }

    /// Asks for `SIGKILL` when the server dies, and checks it has not died already.
    fn die_with_the_server(&self) -> io::Result<()> {
        rustix::process::set_parent_process_death_signal(Some(Signal::KILL))?;
        if rustix::process::getppid() != Some(self.parent) {
            return Err(io::Error::from_raw_os_error(libc::ESRCH));
        }
        Ok(())
    }

    /// Marks every descriptor from `first` up close-on-exec, so nothing the server opened without
    /// the flag (a database, a socket) leaks into the payload. Closing them now would also close
    /// the pipe `std` uses to report a failed exec.
    fn close_the_rest(&self, first: RawFd) -> io::Result<()> {
        let first = first.unsigned_abs();
        // SAFETY: `close_range` only changes descriptor flags; it takes no pointers.
        let marked = unsafe {
            libc::syscall(
                libc::SYS_close_range,
                first,
                libc::c_uint::MAX,
                libc::CLOSE_RANGE_CLOEXEC,
            )
        };
        if marked == 0 {
            return Ok(());
        }
        // Kernels before 5.11: mark them one by one.
        for fd in first.cast_signed()..self.open_files {
            // SAFETY: `fcntl(F_SETFD)` takes no pointers; on a closed number it fails with EBADF.
            unsafe { libc::fcntl(fd, libc::F_SETFD, libc::FD_CLOEXEC) };
        }
        Ok(())
    }
}

/// Loads `filter` for this process and every process it starts. `no_new_privs` first, which lets
/// an unprivileged process load a filter and keeps a set-uid program from escaping it.
fn load_filter(filter: &[libc::sock_filter]) -> io::Result<()> {
    rustix::thread::set_no_new_privs(true)?;
    let program = libc::sock_fprog {
        len: u16::try_from(filter.len()).map_err(|_| io::Error::from_raw_os_error(libc::E2BIG))?,
        filter: filter.as_ptr().cast_mut(),
    };
    // SAFETY: `program` points into `filter`, which outlives the call; the kernel copies it.
    // SECCOMP_SET_MODE_FILTER is 1, with no flags.
    let loaded = unsafe { libc::syscall(libc::SYS_seccomp, 1, 0, std::ptr::from_ref(&program)) };
    if loaded != 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(())
}

/// Makes `command` apply `setup` in the child before it executes, and spawns it.
///
/// `std` reports a failed exec through a close-on-exec pipe it makes just before the fork, at the
/// lowest free descriptor numbers. If those were 3, 4... the child's `dup2`s would overwrite it.
/// So, under a lock that keeps concurrent runs from freeing numbers in between, every free number
/// the child will place a descriptor at is held by a placeholder until the spawn returns.
pub(super) fn spawn(mut command: Command, setup: Setup) -> io::Result<std::process::Child> {
    static SPAWNING: Mutex<()> = Mutex::new(());
    let lock: MutexGuard<'_, ()> = SPAWNING.lock().unwrap_or_else(|poison| poison.into_inner());
    let last = 3 + RawFd::try_from(setup.inherited()).unwrap_or(RawFd::MAX);
    let mut placeholders = Vec::new();
    let null = File::open("/dev/null")?;
    loop {
        let fd = rustix::io::fcntl_dupfd_cloexec(&null, 3)?;
        if fd.as_raw_fd() >= last {
            break;
        }
        placeholders.push(fd);
    }
    // SAFETY: the closure runs in the forked child, where only async-signal-safe work is allowed.
    // `Setup::apply` allocates nothing and takes no lock: everything it reads was prepared before
    // the fork, and it only makes raw system calls (prctl, getppid, setsid, dup2, close_range,
    // fcntl, keyctl, prlimit, setgroups, setresgid, setresuid, seccomp). Its errors are built from
    // an errno, without allocating.
    unsafe {
        command.pre_exec(move || setup.apply());
    }
    let child = command.spawn();
    // The command holds the parent's copies of the inherited descriptors; the readers see their
    // end only once those are closed.
    drop(command);
    drop(placeholders);
    drop(lock);
    child
}

/// Reaps `pid` if it has ended, with its CPU time: its own and that of every descendant it
/// waited for.
pub(super) fn reap(pid: Pid) -> io::Result<Option<(ExitStatus, Duration)>> {
    let mut status = 0;
    // SAFETY: an all-zero `rusage` is valid; `wait4` writes `status` and `usage`, both live here.
    let mut usage: libc::rusage = unsafe { std::mem::zeroed() };
    // SAFETY: both pointers are to locals that outlive the call.
    let reaped = unsafe {
        libc::wait4(
            pid.as_raw_nonzero().get(),
            &mut status,
            libc::WNOHANG,
            &mut usage,
        )
    };
    match reaped {
        0 => Ok(None),
        n if n < 0 => Err(io::Error::last_os_error()),
        _ => {
            let time = |t: libc::timeval| {
                Duration::from_secs(t.tv_sec.unsigned_abs())
                    + Duration::from_micros(t.tv_usec.unsigned_abs())
            };
            let cpu = time(usage.ru_utime) + time(usage.ru_stime);
            Ok(Some((ExitStatus::from_raw(status), cpu)))
        }
    }
}

/// Kills every process of `uid`, from a short-lived child that takes that uid: `kill(-1)` reaches
/// exactly the processes it may signal, which are that uid's, at once, so none can fork away.
pub(super) fn kill_every_process_of(uid: u32) -> io::Result<()> {
    if uid == 0 {
        return Err(io::Error::other("refusing to kill every process of root"));
    }
    // SAFETY: the child makes only raw, async-signal-safe system calls (setresuid, kill) and
    // leaves with `_exit`, never returning into the server's code.
    let pid = unsafe { libc::fork() };
    if pid < 0 {
        return Err(io::Error::last_os_error());
    }
    if pid == 0 {
        let uid = rustix::process::Uid::from_raw(uid);
        let status = match rustix::thread::set_thread_res_uid(uid, uid, uid) {
            Ok(()) => {
                // SAFETY: `kill` takes no pointers. Twice, for anything mid-fork the first time.
                unsafe {
                    libc::kill(-1, libc::SIGKILL);
                    libc::kill(-1, libc::SIGKILL);
                }
                0
            }
            Err(_) => 1,
        };
        // SAFETY: `_exit` ends the child without running the server's destructors.
        unsafe { libc::_exit(status) };
    }
    let mut status = 0;
    loop {
        // SAFETY: `status` is a live local.
        let reaped = unsafe { libc::waitpid(pid, &mut status, 0) };
        if reaped == pid {
            break;
        }
        let error = io::Error::last_os_error();
        if error.kind() != io::ErrorKind::Interrupted {
            return Err(error);
        }
    }
    if ExitStatus::from_raw(status).success() {
        Ok(())
    } else {
        Err(io::Error::other(format!(
            "could not take uid {uid} to kill its processes"
        )))
    }
}
