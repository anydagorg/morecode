//! The namespace layer: bubblewrap's command line.

use std::ffi::OsString;
use std::os::fd::RawFd;
use std::path::{Path, PathBuf};
use std::process::Command;

use super::{BOX, Job};

/// The top-level system directories bound or linked into the sandbox, besides `/usr`. On a
/// merged-`/usr` system they are symlinks into `/usr` and are recreated as the same symlinks.
const SYSTEM_DIRS: [&str; 6] = ["/bin", "/sbin", "/lib", "/lib32", "/lib64", "/libx32"];

/// The descriptors bubblewrap uses itself, by their numbers in the child.
#[derive(Debug, Clone, Copy, Default)]
pub(super) struct Fds {
    /// Where it reads the system call filter.
    pub(super) seccomp: Option<RawFd>,
    /// Where it says who its child is, and where the child then waits ([`super::init`]).
    pub(super) info_and_block: Option<(RawFd, RawFd)>,
}

/// The `bwrap` binary and the options it supports.
#[derive(Debug, Clone)]
pub(super) struct Bwrap {
    pub(super) path: PathBuf,
    pub(super) version: String,
    /// `--disable-userns` (bubblewrap 0.8): the payload cannot make user namespaces of its own.
    disable_userns: bool,
    /// `--size` (bubblewrap 0.10): a cap on the `/box` tmpfs.
    size: bool,
}

impl Bwrap {
    /// Finds `bwrap` on `PATH` and asks it what it supports.
    pub(super) fn find() -> Result<Self, String> {
        let path = super::which("bwrap").ok_or("bwrap is not installed (package bubblewrap)")?;
        let output = |arg: &str| {
            Command::new(&path)
                .arg(arg)
                .env_clear()
                .output()
                .map(|out| String::from_utf8_lossy(&out.stdout).into_owned())
                .map_err(|error| format!("{} {arg}: {error}", path.display()))
        };
        let version = output("--version")?.trim().to_owned();
        let help = output("--help")?;
        Ok(Self {
            disable_userns: help.contains("--disable-userns"),
            size: help.contains("--size"),
            path,
            version,
        })
    }

    /// The command line that runs `job` inside a new sandbox. `files` holds the job's box files,
    /// bound read-only into `/box` under their names.
    pub(super) fn argv(&self, job: &Job, files: &Path, fds: Fds) -> Vec<OsString> {
        let mut argv = Args(vec![self.path.clone().into()]);
        // Every namespace. `--unshare-user` rather than `--unshare-all`'s "try", so a machine that
        // cannot make a user namespace fails instead of silently running without one.
        argv.push([
            "--unshare-user",
            "--unshare-ipc",
            "--unshare-pid",
            "--unshare-net",
            "--unshare-uts",
            "--unshare-cgroup-try",
        ]);
        if self.disable_userns {
            argv.push(["--disable-userns"]);
        }
        argv.push(["--die-with-parent", "--new-session", "--cap-drop", "ALL"]);
        argv.push(["--hostname", "morecode"]);
        if let Some((info, block)) = fds.info_and_block {
            argv.push(["--info-fd".into(), OsString::from(info.to_string())]);
            argv.push(["--block-fd".into(), OsString::from(block.to_string())]);
        }
        if let Some(fd) = fds.seccomp {
            // Loaded last, just before the payload starts; bubblewrap closes the descriptor.
            argv.push(["--seccomp".into(), OsString::from(fd.to_string())]);
        }
        argv.push(["--clearenv"]);
        for (key, value) in super::environment(job, Path::new(BOX)) {
            argv.push(["--setenv".into(), key, value]);
        }
        argv.push(["--ro-bind", "/usr", "/usr"]);
        for dir in SYSTEM_DIRS {
            let path = Path::new(dir);
            match path.read_link() {
                Ok(target) => argv.push(["--symlink".into(), OsString::from(target), dir.into()]),
                Err(_) if path.is_dir() => argv.push(["--ro-bind", dir, dir]),
                Err(_) => {}
            }
        }
        // The dynamic loader's cache: not secret, and some distributions need it to find libraries.
        argv.push(["--ro-bind-try", "/etc/ld.so.cache", "/etc/ld.so.cache"]);
        argv.push(["--proc", "/proc", "--dev", "/dev"]);
        if self.size {
            argv.push([
                "--size".into(),
                OsString::from(job.limits.box_size.to_string()),
            ]);
        }
        argv.push(["--tmpfs", BOX]);
        for path in &job.read_only {
            argv.push(["--ro-bind".into(), OsString::from(path), path.into()]);
        }
        for file in &job.files {
            let inside = Path::new(BOX).join(&file.name);
            argv.push([
                "--ro-bind".into(),
                OsString::from(files.join(&file.name)),
                inside.into(),
            ]);
        }
        // `--dev` and the root are writable tmpfs mounts; `/box` is a mount of its own and stays
        // writable.
        argv.push(["--remount-ro", "/dev", "--remount-ro", "/"]);
        argv.push(["--chdir", BOX, "--"]);
        argv.0.push(job.program.clone().into());
        argv.0.extend(job.args.iter().cloned());
        argv.0
    }
}

/// Whether `path` lies under what every sandbox sees: `/usr` and the system directories.
pub(super) fn reaches(path: &Path) -> bool {
    path.starts_with("/usr") || SYSTEM_DIRS.iter().any(|dir| path.starts_with(dir))
}

struct Args(Vec<OsString>);

impl Args {
    fn push<const N: usize, T: Into<OsString>>(&mut self, args: [T; N]) {
        self.0.extend(args.map(Into::into));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sandbox::BoxFile;

    fn bwrap() -> Bwrap {
        Bwrap {
            path: PathBuf::from("/usr/bin/bwrap"),
            version: "bubblewrap 0.11.0".into(),
            disable_userns: true,
            size: true,
        }
    }

    fn argv(job: &Job) -> Vec<String> {
        let fds = Fds {
            seccomp: Some(6),
            info_and_block: Some((4, 5)),
        };
        bwrap()
            .argv(job, Path::new("/tmp/files"), fds)
            .into_iter()
            .map(|arg| arg.into_string().unwrap())
            .collect()
    }

    fn job() -> Job {
        Job::new("/opt/runtime/bin/python3")
            .arg("harness.py")
            .read_only("/opt/runtime")
            .file(BoxFile::new("solution.py", b"x = 1\n".to_vec()).unwrap())
    }

    #[test]
    fn the_box_is_the_only_writable_mount_and_everything_else_is_remounted_read_only() {
        let argv = argv(&job());
        let end = argv.iter().position(|arg| arg == "--").unwrap();
        let options = &argv[..end];
        // No read-write bind of any kind, and the one tmpfs is the box.
        for writable in [
            "--bind",
            "--bind-try",
            "--dev-bind",
            "--dev-bind-try",
            "--overlay",
        ] {
            assert!(
                !options.contains(&writable.to_owned()),
                "{writable} in {argv:?}"
            );
        }
        let tmpfs: Vec<_> = options
            .windows(2)
            .filter(|pair| pair[0] == "--tmpfs")
            .map(|pair| pair[1].as_str())
            .collect();
        assert_eq!(tmpfs, [BOX]);
        // The read-only remounts come after every mount, or a later mount would be writable.
        let last_mount = options
            .iter()
            .rposition(|arg| arg.starts_with("--ro-bind") || arg == "--tmpfs" || arg == "--dev")
            .unwrap();
        let remount_root = options
            .windows(2)
            .position(|pair| pair == ["--remount-ro", "/"]);
        let remount_dev = options
            .windows(2)
            .position(|pair| pair == ["--remount-ro", "/dev"]);
        assert!(remount_root.unwrap() > last_mount, "{argv:?}");
        assert!(remount_dev.unwrap() > last_mount, "{argv:?}");
    }

    #[test]
    fn every_namespace_is_new_and_the_network_is_never_shared() {
        let argv = argv(&job());
        for flag in [
            "--unshare-user",
            "--unshare-pid",
            "--unshare-net",
            "--unshare-ipc",
            "--disable-userns",
            "--die-with-parent",
            "--new-session",
            "--clearenv",
        ] {
            assert!(
                argv.contains(&flag.to_owned()),
                "{flag} missing in {argv:?}"
            );
        }
        assert!(!argv.contains(&"--share-net".to_owned()));
    }

    #[test]
    fn the_runtime_and_box_files_are_bound_read_only_and_the_program_runs_in_the_box() {
        let argv = argv(&job()).join(" ");
        assert!(
            argv.contains("--ro-bind /opt/runtime /opt/runtime"),
            "{argv}"
        );
        assert!(
            argv.contains("--ro-bind /tmp/files/solution.py /box/solution.py"),
            "{argv}"
        );
        assert!(
            argv.ends_with("--chdir /box -- /opt/runtime/bin/python3 harness.py"),
            "{argv}"
        );
        assert!(argv.contains("--setenv HOME /box"), "{argv}");
        assert!(argv.contains("--seccomp 6"), "{argv}");
        assert!(argv.contains("--info-fd 4 --block-fd 5"), "{argv}");
    }

    #[test]
    fn an_old_bubblewrap_gets_neither_size_nor_disable_userns() {
        let old = Bwrap {
            disable_userns: false,
            size: false,
            ..bwrap()
        };
        let argv: Vec<_> = old.argv(&job(), Path::new("/tmp/files"), Fds::default());
        assert!(!argv.contains(&"--size".into()));
        assert!(!argv.contains(&"--disable-userns".into()));
    }
}
