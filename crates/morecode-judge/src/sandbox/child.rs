//! What the child does between `fork` and `exec`: place its inherited descriptors, set its
//! rlimits, leave the server's keyrings, and, in a container, drop to the run's uid and give up
//! every capability; under bubblewrap without the cgroup, stay behind as bubblewrap's guard. Also
//! the other raw system calls of the sandbox: reaping with resource usage and killing a run's uid.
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
    /// Stay behind as the guard of what is executed ([`guard`]); implies the new session.
    guard: bool,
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
            guard: false,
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

    /// Makes the child fork what it executes off and stay behind as its guard, in the new session:
    /// see [`guard`]. Only for bubblewrap without the cgroup.
    pub(super) fn guard(&mut self) {
        self.new_session = true;
        self.guard = true;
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
        // Who must not die before the child: the server, or the guard the child is forked from.
        let parent = if self.guard {
            rustix::process::setsid()?;
            guard(self.parent, self.open_files)?
        } else {
            die_with(self.parent)?;
            if self.new_session {
                rustix::process::setsid()?;
            }
            self.parent
        };
        if self.guard {
            die_with(parent)?;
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
            die_with(parent)?;
        }
        if let Some(filter) = &self.filter {
            load_filter(filter)?;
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

/// Asks for `SIGKILL` when `parent` dies, and checks it has not died already.
fn die_with(parent: Pid) -> io::Result<()> {
    rustix::process::set_parent_process_death_signal(Some(Signal::KILL))?;
    if rustix::process::getppid() != Some(parent) {
        return Err(io::Error::from_raw_os_error(libc::ESRCH));
    }
    Ok(())
}

/// Forks what the child executes (bubblewrap) off, and returns in that new process with the
/// guard's pid; the child itself stays behind as the guard and never returns (#321).
///
/// The server's death signal must end the payload, but bubblewrap's child, the first process of
/// the payload's PID namespace, asks to die with bubblewrap only once it has started the payload.
/// Bubblewrap killed before that, its child and the payload would run on. So the death signal
/// reaches the guard instead (`SIGUSR1`, which it waits for), and the guard kills bubblewrap, its
/// own child. As a subreaper, the guard is then the parent of whatever bubblewrap left, its child
/// above all, and kills that too before it ends. Bubblewrap dies with the guard, so a stop that
/// kills the guard's process group still ends it. The payload cannot reach the guard: it is
/// outside the payload's PID namespace.
///
/// The guard holds none of the server's descriptors, so a pipe ends when the payload's ends do,
/// and exits with bubblewrap's exit code, or 128 + n for a signal n, as bubblewrap reports the
/// payload's.
fn guard(server: Pid, open_files: RawFd) -> io::Result<Pid> {
    // SAFETY: an all-zero `sigset_t` is valid, and `sigemptyset` sets it anyway.
    let mut waited: libc::sigset_t = unsafe { std::mem::zeroed() };
    // SAFETY: as above; `sigprocmask` fills it.
    let mut before: libc::sigset_t = unsafe { std::mem::zeroed() };
    // SAFETY: the signal sets are locals that outlive every call that takes them; the calls are
    // async-signal-safe and the child is single-threaded, so `sigprocmask` sets its mask.
    unsafe {
        libc::sigemptyset(&mut waited);
        libc::sigaddset(&mut waited, libc::SIGCHLD);
        libc::sigaddset(&mut waited, libc::SIGUSR1);
        if libc::sigprocmask(libc::SIG_BLOCK, &waited, &mut before) != 0 {
            return Err(io::Error::last_os_error());
        }
    }
    rustix::process::set_parent_process_death_signal(Some(Signal::USR1))?;
    if rustix::process::getppid() != Some(server) {
        return Err(io::Error::from_raw_os_error(libc::ESRCH));
    }
    // SAFETY: `prctl(PR_SET_CHILD_SUBREAPER)` takes no pointers.
    if unsafe { libc::prctl(libc::PR_SET_CHILD_SUBREAPER, 1, 0, 0, 0) } != 0 {
        return Err(io::Error::last_os_error());
    }
    // A name of its own, rather than the server's, in `ps`.
    // SAFETY: the name is a NUL-terminated constant.
    unsafe { libc::prctl(libc::PR_SET_NAME, c"morecode-guard".as_ptr(), 0, 0, 0) };
    let guard = rustix::process::getpid();
    // A bare `clone`, as `fork` with nothing shared: libc's `fork` would run the `pthread_atfork`
    // handlers, which may wait for a lock some thread of the server held when it forked.
    // SAFETY: no stack, no thread pointers; the child is single-threaded, and both sides go on
    // with raw system calls only until bubblewrap's `exec`.
    let bwrap = unsafe {
        libc::syscall(
            libc::SYS_clone,
            libc::c_ulong::from(libc::SIGCHLD.unsigned_abs()),
            0,
            0,
            0,
            0,
        )
    };
    let Ok(bwrap) = libc::pid_t::try_from(bwrap) else {
        return Err(io::Error::other("clone returned no pid"));
    };
    if bwrap < 0 {
        return Err(io::Error::last_os_error());
    }
    if bwrap == 0 {
        // SAFETY: `before` is the mask this process had, a live local.
        if unsafe { libc::sigprocmask(libc::SIG_SETMASK, &before, std::ptr::null_mut()) } != 0 {
            return Err(io::Error::last_os_error());
        }
        return Ok(guard);
    }
    stand_guard(bwrap, &waited, open_files)
}

/// The guard's life: waits for bubblewrap to end, killing it if the server dies first, then kills
/// what bubblewrap left and exits as bubblewrap did.
fn stand_guard(bwrap: libc::pid_t, waited: &libc::sigset_t, open_files: RawFd) -> ! {
    // SAFETY: `close_range` takes no pointers.
    let closed = unsafe { libc::syscall(libc::SYS_close_range, 0, libc::c_uint::MAX, 0) };
    if closed != 0 {
        for fd in 0..open_files {
            // SAFETY: `close` on a number that may not be open fails with EBADF, harmlessly.
            unsafe { libc::close(fd) };
        }
    }
    let status = loop {
        // SAFETY: `waited` outlives the call; no siginfo is asked for.
        let signal = unsafe { libc::sigwaitinfo(waited, std::ptr::null_mut()) };
        if signal == libc::SIGUSR1 {
            // The server died. Bubblewrap is not reaped yet, so its pid is still its own.
            // SAFETY: `kill` takes no pointers.
            unsafe { libc::kill(bwrap, libc::SIGKILL) };
        }
        if let Some(status) = reap_until(bwrap) {
            break status;
        }
    };
    kill_children();
    let code = if libc::WIFEXITED(status) {
        libc::WEXITSTATUS(status)
    } else {
        128 + libc::WTERMSIG(status)
    };
    // SAFETY: `_exit` ends the guard without running the server's destructors.
    unsafe { libc::_exit(code) }
}

/// Reaps every child that has ended; `bwrap`'s status if it was one of them.
fn reap_until(bwrap: libc::pid_t) -> Option<libc::c_int> {
    let mut ended = None;
    loop {
        let mut status = 0;
        // SAFETY: `status` is a live local.
        let reaped = unsafe { libc::waitpid(-1, &mut status, libc::WNOHANG) };
        if reaped <= 0 {
            return ended;
        }
        if reaped == bwrap {
            ended = Some(status);
        }
    }
}

/// Kills every child of the calling thread, as `/proc/thread-self/children` lists them. Its
/// children are not reaped, so none of the pids can be another process's.
fn kill_children() {
    let path = c"/proc/thread-self/children";
    // SAFETY: the path is a NUL-terminated constant.
    let fd = unsafe { libc::open(path.as_ptr(), libc::O_RDONLY | libc::O_CLOEXEC) };
    if fd < 0 {
        return;
    }
    let mut chunk = [0u8; 512];
    let mut pid: libc::pid_t = 0;
    loop {
        // SAFETY: `chunk` is a live local of the length given.
        let read = unsafe { libc::read(fd, chunk.as_mut_ptr().cast(), chunk.len()) };
        let Ok(read) = usize::try_from(read) else {
            break;
        };
        if read == 0 {
            break;
        }
        for &byte in &chunk[..read] {
            if byte.is_ascii_digit() {
                pid = pid
                    .saturating_mul(10)
                    .saturating_add(libc::pid_t::from(byte - b'0'));
            } else if pid > 0 {
                // SAFETY: `kill` takes no pointers.
                unsafe { libc::kill(pid, libc::SIGKILL) };
                pid = 0;
            }
        }
    }
    if pid > 0 {
        // SAFETY: as above.
        unsafe { libc::kill(pid, libc::SIGKILL) };
    }
    // SAFETY: `fd` is open and the guard's own.
    unsafe { libc::close(fd) };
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
    // seccomp; for the guard also sigprocmask, clone, sigwaitinfo, waitpid, open, read, kill,
    // close and _exit). Its errors are built from an errno, without allocating.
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
