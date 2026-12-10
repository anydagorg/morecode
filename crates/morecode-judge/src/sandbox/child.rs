//! What the child does between `fork` and `exec`: place its inherited descriptors, set its
//! rlimits, and, in a container, drop to the run's uid. The only unsafe code of the sandbox.

#![allow(unsafe_code)]

use std::io;
use std::os::fd::{AsRawFd, OwnedFd, RawFd};
use std::os::unix::process::CommandExt;
use std::process::Command;

use rustix::process::{Resource, Rlimit, Signal};

/// Inherited descriptors are moved to at least this number in the parent first, so placing them at
/// 3, 4, 5... in the child can never overwrite one that is still to be placed.
const SOURCE_FLOOR: RawFd = 64;

/// Everything the child applies to itself, prepared before the fork so the child allocates nothing.
pub(super) struct Setup {
    /// Placed at 3, 4, 5... in this order; every other descriptor above 2 is closed on exec.
    inherit: Vec<OwnedFd>,
    rlimits: Vec<(Resource, Rlimit)>,
    /// A new session, so the payload has no controlling terminal and its process group is its pid.
    new_session: bool,
    /// `(uid, gid)` to switch to, with no supplementary groups. Only when running as root.
    user: Option<(u32, u32)>,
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

    /// Runs in the child after the fork. Only raw system calls, no allocation, no locks.
    fn apply(&self) -> io::Result<()> {
        // Die with the thread that spawned us, which waits for us until the run ends.
        rustix::process::set_parent_process_death_signal(Some(Signal::KILL))?;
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

/// Makes `command` apply `setup` in the child before it executes.
pub(super) fn install(command: &mut Command, setup: Setup) {
    // SAFETY: the closure runs in the forked child, where only async-signal-safe work is allowed.
    // `Setup::apply` allocates nothing and takes no lock: everything it reads was prepared before
    // the fork, and it only makes raw system calls (prctl, setsid, dup2, close_range, fcntl,
    // prlimit, setgroups, setresgid, setresuid). Its errors are built from an errno, without
    // allocating.
    unsafe {
        command.pre_exec(move || setup.apply());
    }
}
