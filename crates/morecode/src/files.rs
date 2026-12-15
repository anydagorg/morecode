//! Writing a file the CLI and the MCP server were asked for, such as a backup.

use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::os::unix::fs::OpenOptionsExt;
use std::path::Path;

/// Writes `bytes` to `file`, readable by this user only, through a file of its own beside it, so
/// a write that fails leaves no half file. Without `replace` it never replaces a file, and says
/// so with [`io::ErrorKind::AlreadyExists`].
pub fn write_new(file: &Path, bytes: &[u8], replace: bool) -> io::Result<()> {
    let mut partial = file.as_os_str().to_owned();
    partial.push(format!(".{}.partial", std::process::id()));
    let partial = Path::new(&partial);
    let written = OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .open(partial)
        .and_then(|mut out| out.write_all(bytes).and_then(|()| out.sync_all()));
    if let Err(error) = written {
        let _ = fs::remove_file(partial);
        return Err(error);
    }
    let placed = if replace {
        fs::rename(partial, file)
    } else {
        // A hard link never replaces a file.
        match fs::hard_link(partial, file) {
            // A file system without hard links (FAT, some network ones).
            Err(error) if error.kind() != io::ErrorKind::AlreadyExists && !file.exists() => {
                fs::rename(partial, file)
            }
            placed => placed,
        }
    };
    let _ = fs::remove_file(partial);
    placed
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::PermissionsExt;

    use super::*;

    #[test]
    fn a_file_is_never_replaced_unless_asked_and_nothing_is_left_beside_it() {
        let dir = tempfile::TempDir::new().unwrap();
        let file = dir.path().join("backup.db");
        write_new(&file, b"one", false).unwrap();
        assert_eq!(fs::read(&file).unwrap(), b"one");
        assert_eq!(
            fs::metadata(&file).unwrap().permissions().mode() & 0o777,
            0o600
        );
        let error = write_new(&file, b"two", false).unwrap_err();
        assert_eq!(error.kind(), io::ErrorKind::AlreadyExists);
        assert_eq!(fs::read(&file).unwrap(), b"one");
        write_new(&file, b"three", true).unwrap();
        assert_eq!(fs::read(&file).unwrap(), b"three");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);

        let missing = dir.path().join("no/such/dir/backup.db");
        assert!(write_new(&missing, b"x", false).is_err());
    }
}
