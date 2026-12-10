//! Removing a run folder whatever the payload did to it.
//!
//! Without bubblewrap the run folder is the payload's working directory, and a payload can take its
//! own permissions off it or off any folder it made in it, which `remove_dir_all` cannot get
//! through. [`remove_tree`] gives the owner `rwx` back on every directory before it empties it.
//!
//! The payload may have planted symbolic links, and without the cgroup a process of it may still be
//! running and changing the tree. So every step is taken relative to a directory descriptor, never
//! a path: a directory is opened with `O_NOFOLLOW | O_DIRECTORY`, so a link is unlinked and never
//! entered, and a mode is changed only on a descriptor of the directory itself, never on a name that
//! could have become a link. The walk holds three descriptors at most whatever the depth: it climbs
//! back through `..`, and stops if that is not the directory it came down from, so a folder moved
//! out of the tree while it is being emptied does not take the walk with it. What it removes is
//! either in the tree or something the payload moved out of it, which the payload could have
//! removed itself.
//!
//! A process of the payload that outlived it can keep adding folders as fast as the walk removes
//! them, so the whole removal has a deadline, [`DEADLINE`]: past it, the folder is left, as one
//! that cannot be removed is.

use std::ffi::{CStr, OsStr, OsString};
use std::io;
use std::os::fd::{AsFd, AsRawFd, BorrowedFd, OwnedFd};
use std::os::unix::ffi::OsStrExt;
use std::time::{Duration, Instant};

use rustix::fs::{AtFlags, Dir, Mode, OFlags};
use rustix::io::Errno;

/// How many times [`remove_tree`] starts over when the tree changed under it.
const ATTEMPTS: usize = 3;

/// How many times one walk may find the tree changed under it (a mode taken off again, a
/// directory replaced by a link) before it gives up. A tree nothing else touches needs none.
const RETRIES: u32 = 64;

/// How long [`remove_tree`] may take in all. Far more than a large tree takes (400,000 levels went
/// in about 15 s on tmpfs), and short enough that a judge worker is not held for long.
const DEADLINE: Duration = Duration::from_secs(30);

/// What the owner needs on a directory to list and remove what is in it.
const OWNER_RWX: u32 = 0o700;

/// Removes `name`, an entry of the directory `parent`, and everything under it, without following
/// a symbolic link anywhere. A link is removed, not its target. An entry that is already gone is
/// not an error. It gives up with `TimedOut` after [`DEADLINE`].
pub(super) fn remove_tree(parent: BorrowedFd<'_>, name: &OsStr) -> io::Result<()> {
    remove_tree_until(parent, name, Instant::now() + DEADLINE)
}

fn remove_tree_until(parent: BorrowedFd<'_>, name: &OsStr, deadline: Instant) -> io::Result<()> {
    let mut attempts = 1;
    loop {
        match remove_once(parent, name, deadline) {
            Ok(()) | Err(Errno::NOENT) => return Ok(()),
            Err(error) if attempts == ATTEMPTS || error == Errno::TIMEDOUT => {
                return Err(error.into());
            }
            Err(_) => attempts += 1,
        }
    }
}

/// `TIMEDOUT` once `deadline` has passed.
fn in_time(deadline: Instant) -> Result<(), Errno> {
    if Instant::now() >= deadline {
        Err(Errno::TIMEDOUT)
    } else {
        Ok(())
    }
}

fn remove_once(parent: BorrowedFd<'_>, name: &OsStr, deadline: Instant) -> Result<(), Errno> {
    // Anything but a directory, a link to one included, goes as it is.
    match rustix::fs::unlinkat(parent, name, AtFlags::empty()) {
        Err(Errno::ISDIR) => {}
        done => return done,
    }
    let root = open_dir(parent, name, |_| true)?;
    // The (device, inode) of each directory above the current one, up to the root.
    let mut above: Vec<(u64, u64)> = Vec::new();
    let mut current = root;
    // The directory the walk just emptied and climbed out of: going straight back into it means
    // something keeps filling it.
    let mut emptied = None;
    let mut retries = 0;
    let mut retry = |error: Errno| {
        retries += 1;
        if retries > RETRIES {
            Err(error)
        } else {
            Ok(())
        }
    };
    loop {
        in_time(deadline)?;
        let fd = current.as_fd();
        match first_full_subdir(fd, deadline) {
            Ok(Some(child)) => match open_dir(fd, &child, |_| true) {
                Ok(child) => {
                    if emptied.take() == Some(id(&rustix::fs::fstat(&child)?)) {
                        retry(Errno::NOTEMPTY)?;
                    }
                    above.push(id(&rustix::fs::fstat(fd)?));
                    current = child;
                }
                // It became something else, or went: look again.
                Err(error @ (Errno::LOOP | Errno::NOTDIR | Errno::NOENT | Errno::ACCESS)) => {
                    retry(error)?;
                }
                Err(error) => return Err(error),
            },
            Ok(None) => {
                let Some(expected) = above.pop() else { break };
                emptied = Some(id(&rustix::fs::fstat(fd)?));
                // Climb back, unless `..` is no longer where the walk came from.
                current = open_dir(fd, OsStr::new(".."), |stat| id(stat) == expected)?;
            }
            // The payload took the mode off again while the walk was in it.
            Err(Errno::ACCESS) => {
                retry(Errno::ACCESS)?;
                rustix::fs::fchmod(fd, Mode::from_raw_mode(OWNER_RWX))?;
            }
            Err(error) => return Err(error),
        }
    }
    rustix::fs::unlinkat(parent, name, AtFlags::REMOVEDIR)
}

/// Removes every entry of `dir` that is not a directory, and every empty directory, and returns
/// the name of the first directory that is not empty, if there is one.
fn first_full_subdir(fd: BorrowedFd<'_>, deadline: Instant) -> Result<Option<OsString>, Errno> {
    // A stream of its own, read from the start.
    let mut dir = Dir::read_from(fd)?;
    while let Some(entry) = dir.read() {
        in_time(deadline)?;
        let entry = entry?;
        let name = entry.file_name();
        if name == c"." || name == c".." {
            continue;
        }
        let name = os_str(name);
        match rustix::fs::unlinkat(fd, name, AtFlags::empty()) {
            Ok(()) | Err(Errno::NOENT) => continue,
            Err(Errno::ISDIR) => {}
            Err(error) => return Err(error),
        }
        match rustix::fs::unlinkat(fd, name, AtFlags::REMOVEDIR) {
            Ok(()) | Err(Errno::NOENT) => {}
            Err(Errno::NOTEMPTY | Errno::EXIST) => return Ok(Some(name.to_owned())),
            Err(error) => return Err(error),
        }
    }
    Ok(None)
}

/// Opens the directory `name` of `parent` to be emptied, without following a link, and gives its
/// owner `rwx` on it if they lack it. `expected` checks it before any change is made to it.
fn open_dir(
    parent: BorrowedFd<'_>,
    name: &OsStr,
    expected: impl Fn(&rustix::fs::Stat) -> bool,
) -> Result<OwnedFd, Errno> {
    // `O_PATH` needs no permission on the directory itself, so a locked one opens too.
    let handle = rustix::fs::openat(
        parent,
        name,
        OFlags::PATH | OFlags::DIRECTORY | OFlags::NOFOLLOW | OFlags::CLOEXEC,
        Mode::empty(),
    )?;
    let stat = rustix::fs::fstat(&handle)?;
    if !expected(&stat) {
        return Err(Errno::XDEV);
    }
    if stat.st_mode & OWNER_RWX != OWNER_RWX {
        give_owner_rwx(&handle, stat.st_mode)?;
    }
    // `.` of a descriptor is that directory, whatever its name now points to.
    rustix::fs::openat(
        &handle,
        c".",
        OFlags::RDONLY | OFlags::DIRECTORY | OFlags::CLOEXEC,
        Mode::empty(),
    )
}

/// Adds `rwx` for the owner to the directory `handle` holds. `fchmod` refuses an `O_PATH`
/// descriptor and `fchmodat` follows links, so the mode is set through the descriptor's own entry
/// in `/proc`, which names this very directory and nothing else.
fn give_owner_rwx(handle: &OwnedFd, mode: u32) -> Result<(), Errno> {
    let raw = handle.as_raw_fd();
    let mode = Mode::from_raw_mode((mode & 0o7777) | OWNER_RWX);
    rustix::fs::chmod(format!("/proc/self/fd/{raw}"), mode)
}

fn id(stat: &rustix::fs::Stat) -> (u64, u64) {
    (stat.st_dev, stat.st_ino)
}

fn os_str(name: &CStr) -> &OsStr {
    OsStr::from_bytes(name.to_bytes())
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::os::unix::fs::{PermissionsExt, symlink};
    use std::path::Path;

    use super::*;

    fn remove(path: &Path) -> io::Result<()> {
        let parent = fs::File::open(path.parent().unwrap())?;
        remove_tree(parent.as_fd(), path.file_name().unwrap())
    }

    fn mode(path: &Path) -> u32 {
        fs::symlink_metadata(path).unwrap().permissions().mode() & 0o7777
    }

    fn chmod(path: &Path, mode: u32) {
        fs::set_permissions(path, fs::Permissions::from_mode(mode)).unwrap();
    }

    #[test]
    fn a_tree_with_locked_folders_is_removed() {
        let temp = tempfile::tempdir().unwrap();
        let run = temp.path().join("run");
        fs::create_dir_all(run.join("locked/inside/deeper")).unwrap();
        fs::write(run.join("locked/inside/file"), "x").unwrap();
        fs::write(run.join("kept"), "x").unwrap();
        fs::create_dir(run.join("no-search")).unwrap();
        fs::write(run.join("no-search/file"), "x").unwrap();
        chmod(&run.join("locked/inside"), 0o000);
        chmod(&run.join("locked"), 0o000);
        chmod(&run.join("no-search"), 0o600);
        chmod(&run, 0o500);
        remove(&run).unwrap();
        assert!(!run.exists());
    }

    #[test]
    fn a_link_is_removed_and_its_target_left_as_it_was() {
        let temp = tempfile::tempdir().unwrap();
        let outside = temp.path().join("outside");
        fs::create_dir(&outside).unwrap();
        fs::write(outside.join("secret"), "x").unwrap();
        let file = temp.path().join("file");
        fs::write(&file, "x").unwrap();
        chmod(&outside, 0o500);
        chmod(&file, 0o400);
        let run = temp.path().join("run");
        fs::create_dir_all(run.join("locked")).unwrap();
        symlink(&outside, run.join("to-a-folder")).unwrap();
        symlink(&file, run.join("to-a-file")).unwrap();
        symlink(&outside, run.join("locked/to-a-folder")).unwrap();
        chmod(&run.join("locked"), 0o000);
        remove(&run).unwrap();
        assert!(!run.exists());
        assert_eq!(mode(&outside), 0o500);
        assert_eq!(mode(&file), 0o400);
        assert!(outside.join("secret").exists());
        chmod(&outside, 0o700);
    }

    #[test]
    fn a_run_folder_that_is_a_link_is_unlinked_not_followed() {
        let temp = tempfile::tempdir().unwrap();
        let outside = temp.path().join("outside");
        fs::create_dir(&outside).unwrap();
        fs::write(outside.join("secret"), "x").unwrap();
        chmod(&outside, 0o500);
        let run = temp.path().join("run");
        symlink(&outside, &run).unwrap();
        remove(&run).unwrap();
        assert!(fs::symlink_metadata(&run).is_err());
        assert_eq!(mode(&outside), 0o500);
        assert!(outside.join("secret").exists());
        chmod(&outside, 0o700);
    }

    #[test]
    fn a_tree_deeper_than_a_path_can_be_long_is_removed() {
        let temp = tempfile::tempdir().unwrap();
        let run = temp.path().join("run");
        fs::create_dir(&run).unwrap();
        // Deeper than any path may be long, made a level at a time from a descriptor.
        let mut dir = fs::File::open(&run).unwrap();
        // 20,000: a recursive removal on a 2 MiB stack overflows well before that.
        for _ in 0..20_000 {
            rustix::fs::mkdirat(&dir, "d", Mode::from_raw_mode(0o700)).unwrap();
            rustix::fs::openat(&dir, "f", OFlags::CREATE | OFlags::WRONLY, Mode::RUSR).unwrap();
            let next = rustix::fs::openat(&dir, "d", OFlags::RDONLY, Mode::empty()).unwrap();
            rustix::fs::fchmod(&dir, Mode::from_raw_mode(0o500)).unwrap();
            dir = next.into();
        }
        drop(dir);
        remove(&run).unwrap();
        assert!(!run.exists());
    }

    #[test]
    fn a_tree_that_keeps_growing_is_given_up_at_the_deadline() {
        use std::sync::Arc;
        use std::sync::atomic::{AtomicBool, Ordering};

        let temp = tempfile::tempdir().unwrap();
        let run = temp.path().join("run");
        fs::create_dir(&run).unwrap();
        // A leftover process of the payload: it adds a full folder under a new name as fast as it
        // can, so the walk always finds another one to empty. It gives up after 10 s itself, so
        // that a removal without a deadline fails this test instead of filling the disk.
        let stop = Arc::new(AtomicBool::new(false));
        let grower = {
            let (run, stop) = (run.clone(), Arc::clone(&stop));
            std::thread::spawn(move || {
                let began = Instant::now();
                let mut n = 0_u64;
                while !stop.load(Ordering::Relaxed) && began.elapsed() < Duration::from_secs(10) {
                    let dir = run.join(format!("z{n}"));
                    n += 1;
                    if fs::create_dir(&dir).is_ok() {
                        let _ = fs::write(dir.join("f"), "x");
                    }
                }
            })
        };
        let parent = fs::File::open(temp.path()).unwrap();
        let started = Instant::now();
        let result = remove_tree_until(
            parent.as_fd(),
            OsStr::new("run"),
            started + Duration::from_secs(1),
        );
        let took = started.elapsed();
        stop.store(true, Ordering::Relaxed);
        grower.join().unwrap();
        assert!(took < Duration::from_secs(5), "took {took:?}: {result:?}");
        if let Err(error) = result {
            assert_eq!(error.kind(), io::ErrorKind::TimedOut);
        }
    }

    #[test]
    fn what_is_already_gone_is_not_an_error() {
        let temp = tempfile::tempdir().unwrap();
        remove(&temp.path().join("never-made")).unwrap();
    }
}
