//! What the child does between `fork` and `exec`: place its inherited descriptors, set its
//! rlimits, leave the server's keyrings, and, in a container, drop to the run's uid and give up
//! every capability. Also the
//! other raw system calls of the sandbox: reaping with resource usage and killing a run's uid.
//! The only unsafe code of the sandbox.

#![allow(unsafe_code)]

use std::io;
use std::os::fd::{AsRawFd, OwnedFd, RawFd};
use std::os::unix::process::{CommandExt, ExitStatusExt};
use std::process::{Command, ExitStatus};
use std::time::Duration;

use rustix::process::{Pid, Resource, Rlimit, Signal};
use rustix::thread::{CapabilitySet, CapabilitySets};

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
    /// The CPUs to pin the child to.
    affinity: Option<rustix::thread::CpuSet>,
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
            affinity: None,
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

    pub(super) fn affinity(&mut self, cpus: rustix::thread::CpuSet) {
        self.affinity = Some(cpus);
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
        if let Some(cpus) = &self.affinity {
            // The child is single-threaded; what it starts inherits the mask.
            rustix::thread::sched_setaffinity(None, cpus)?;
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
            drop_capabilities()?;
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

/// Gives up every capability. Switching away from root clears them by itself, but switching away
/// from any other uid keeps them, and a server that is not root (the Docker image's) holds the
/// few it needs to switch. One raw system call, so a child may call it between `fork` and `exec`.
fn drop_capabilities() -> rustix::io::Result<()> {
    let none = CapabilitySet::empty();
    rustix::thread::set_capabilities(
        None,
        CapabilitySets {
            effective: none,
            permitted: none,
            inheritable: none,
        },
    )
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
/// lowest free descriptor numbers; were that 3, 4..., the child's `dup2`s would overwrite it. It
/// cannot be: `command` pipes stdin, stdout and stderr, and `std` makes those six descriptors
/// first, so they take any free number below the exec pipe's. (Only another thread closing a low
/// descriptor in the instant between the two could free one, and then a failed exec would read as
/// a payload exiting 127.)
pub(super) fn spawn(mut command: Command, setup: Setup) -> io::Result<std::process::Child> {
    // SAFETY: the closure runs in the forked child, where only async-signal-safe work is allowed.
    // `Setup::apply` allocates nothing and takes no lock: everything it reads was prepared before
    // the fork, and it only makes raw system calls (prctl, getppid, setsid, dup2, close_range,
    // fcntl, keyctl, prlimit, sched_setaffinity, setgroups, setresgid, setresuid, capset,
    // seccomp). Its errors are built from an errno, without allocating.
    unsafe {
        command.pre_exec(move || setup.apply());
    }
    let child = command.spawn();
    // The command holds the parent's copies of the inherited descriptors; the readers see their
    // end only once those are closed.
    drop(command);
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

/// Kills every process of `uid`, from a short-lived child that takes that uid and gives up every
/// capability: `kill(-1)` then reaches exactly the processes of that uid, at once, so none can
/// fork away. (With `CAP_KILL` still held it would reach every process there is, the server
/// included.)
pub(super) fn kill_every_process_of(uid: u32) -> io::Result<()> {
    if uid == 0 {
        return Err(io::Error::other("refusing to kill every process of root"));
    }
    // SAFETY: the child makes only raw, async-signal-safe system calls (setresuid, capset, kill)
    // and leaves with `_exit`, never returning into the server's code.
    let pid = unsafe { libc::fork() };
    if pid < 0 {
        return Err(io::Error::last_os_error());
    }
    if pid == 0 {
        let uid = rustix::process::Uid::from_raw(uid);
        let status = match rustix::thread::set_thread_res_uid(uid, uid, uid)
            .and_then(|()| drop_capabilities())
        {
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
