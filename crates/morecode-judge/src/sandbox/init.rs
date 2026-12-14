//! Bubblewrap's child, the first process of the sandbox's PID namespace, for a run without the
//! cgroup layer: killing it ends everything in the namespace.
//!
//! Killing only bubblewrap is not enough while it starts (#314). Its child leaves its process
//! group (`--new-session`), starts the payload, and only then asks to die with bubblewrap. A
//! `SIGKILL` to the group in between reaches bubblewrap alone, and the child's request comes too
//! late to fire. So bubblewrap says who its child is (`--info-fd`) and holds it just before it
//! leaves the group (`--block-fd`), until the server has it. Held, the child is in the group; let
//! go, it is killed by itself.

use std::io::{self, Read, Write};
use std::os::fd::OwnedFd;

use rustix::io::Errno;
use rustix::process::{Pid, PidfdFlags, Signal};

/// The descriptors bubblewrap gets.
pub(super) struct Ends {
    pub(super) info: OwnedFd,
    pub(super) block: OwnedFd,
}

/// The server's side.
pub(super) struct Init {
    /// What bubblewrap says of its child; `None` once it has said it, or ended.
    info: Option<io::PipeReader>,
    said: Vec<u8>,
    /// A byte on it lets the child go.
    hold: io::PipeWriter,
    /// The child, once it has been let go.
    child: Option<Child>,
}

struct Child {
    pid: Pid,
    /// Missing before Linux 5.3: then the pid alone names it.
    pidfd: Option<OwnedFd>,
}

impl Init {
    pub(super) fn new() -> io::Result<(Self, Ends)> {
        let (info, info_writer) = io::pipe()?;
        let (block, hold) = io::pipe()?;
        rustix::fs::fcntl_setfl(&info, rustix::fs::OFlags::NONBLOCK)?;
        let init = Self {
            info: Some(info),
            said: Vec::new(),
            hold,
            child: None,
        };
        let ends = Ends {
            info: info_writer.into(),
            block: block.into(),
        };
        Ok((init, ends))
    }

    /// Readable when [`let_go`](Self::let_go) has something to do.
    pub(super) fn info(&self) -> Option<&io::PipeReader> {
        self.info.as_ref()
    }

    /// Lets the child go if bubblewrap has said who it is. Never blocks. If bubblewrap ends without
    /// saying it, its set-up failed, and there is nothing to let go.
    pub(super) fn let_go(&mut self) {
        let Some(info) = &mut self.info else { return };
        let mut chunk = [0; 512];
        let ended = loop {
            match info.read(&mut chunk) {
                Ok(0) => break true,
                Ok(read) => self.said.extend(&chunk[..read]),
                Err(error) if error.kind() == io::ErrorKind::Interrupted => {}
                Err(error) => break error.kind() != io::ErrorKind::WouldBlock,
            }
        };
        if let Some(pid) = child_pid(&self.said) {
            // It is held, so the pid is still its own, unless its set-up failed.
            self.child = match rustix::process::pidfd_open(pid, PidfdFlags::empty()) {
                Err(Errno::SRCH) => None,
                pidfd => Some(Child {
                    pid,
                    pidfd: pidfd.ok(),
                }),
            };
            // Fails only if bubblewrap has ended.
            let _ = self.hold.write_all(b"1");
            self.info = None;
        } else if ended {
            self.info = None;
        }
    }

    /// Kills the child, and so its whole namespace, if it has been let go; until then it is in
    /// bubblewrap's process group. Call it before bubblewrap is reaped.
    pub(super) fn kill(&self) {
        let Some(child) = &self.child else { return };
        let _ = match &child.pidfd {
            Some(pidfd) => rustix::process::pidfd_send_signal(pidfd, Signal::KILL),
            None => rustix::process::kill_process(child.pid, Signal::KILL),
        };
    }
}

/// The child's pid, once all of `said` is there: a JSON object with a `child-pid`.
fn child_pid(said: &[u8]) -> Option<Pid> {
    let said = serde_json::from_slice::<serde_json::Value>(said).ok()?;
    let pid = said.get("child-pid")?.as_i64()?;
    Pid::from_raw(i32::try_from(pid).ok()?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_child_is_known_only_once_bubblewrap_has_said_everything() {
        let said = b"{\n    \"child-pid\": 4321,\n    \"cgroup-namespace\": 4026531835\n}\n";
        assert_eq!(child_pid(said), Pid::from_raw(4321));
        assert_eq!(child_pid(b"{\n    \"child-pid\": 4321"), None);
        assert_eq!(child_pid(b""), None);
    }

    #[test]
    fn the_child_is_held_until_bubblewrap_has_said_who_it_is() {
        let (mut init, ends) = Init::new().unwrap();
        let mut info = io::PipeWriter::from(ends.info);
        let mut block = io::PipeReader::from(ends.block);
        info.write_all(b"{ \"child-pid\": ").unwrap();
        init.let_go();
        assert!(init.child.is_none() && init.info().is_some());

        info.write_all(format!("{} }}", std::process::id()).as_bytes())
            .unwrap();
        init.let_go();
        assert!(init.child.is_some() && init.info().is_none());
        let mut byte = [0];
        block.read_exact(&mut byte).unwrap();
    }

    #[test]
    fn a_bubblewrap_that_ends_without_a_child_is_not_waited_for() {
        let (mut init, ends) = Init::new().unwrap();
        drop(ends.info);
        init.let_go();
        assert!(init.child.is_none() && init.info().is_none());
        // Nothing to kill.
        init.kill();
    }
}
