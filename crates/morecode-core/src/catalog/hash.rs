//! A pack's content hash, to tell whether it changed since it was last read.
//!
//! FNV-1a: it detects edits, it does not defend against anyone. It covers what the loader reads,
//! `pack.toml` and everything under `problems/`, `wiki/`, `sets/` and `roadmaps/`; hidden entries
//! are not part of a pack.

use std::fs;
use std::path::Path;

use morecode_judge::pack::{PACK_FILE, PROBLEMS_DIR, ROADMAPS_DIR, SETS_DIR, WIKI_DIR};

/// Deeper than any pack goes; stops a symbolic link that points at its own parent.
const MAX_DEPTH: u32 = 8;

#[derive(Clone, Copy)]
struct Fnv(u64);

impl Fnv {
    fn new() -> Self {
        Self(0xcbf2_9ce4_8422_2325)
    }

    /// Adds `bytes` with their length, so that two fields never run into each other.
    fn field(&mut self, bytes: &[u8]) {
        for &byte in (bytes.len() as u64).to_le_bytes().iter().chain(bytes) {
            self.0 = (self.0 ^ u64::from(byte)).wrapping_mul(0x0000_0100_0000_01b3);
        }
    }

    fn file(&mut self, path: &Path) {
        // Only a regular file is read: reading a pipe would block.
        match fs::metadata(path) {
            Ok(meta) if meta.is_file() => match fs::read(path) {
                Ok(bytes) => {
                    self.field(b"file");
                    self.field(&bytes);
                }
                Err(_) => self.field(b"unreadable"),
            },
            Ok(_) => self.field(b"other"),
            Err(_) => self.field(b"missing"),
        }
    }

    /// A file's contents, or a directory's names and what is in them.
    fn tree(&mut self, path: &Path, depth: u32) {
        if !path.is_dir() {
            return self.file(path);
        }
        self.field(b"directory");
        let Ok(entries) = fs::read_dir(path) else {
            return self.field(b"unreadable");
        };
        if depth >= MAX_DEPTH {
            return self.field(b"too deep");
        }
        let mut names: Vec<_> = entries
            .filter_map(|entry| entry.ok().map(|entry| entry.file_name()))
            .filter(|name| !name.as_encoded_bytes().starts_with(b"."))
            .collect();
        names.sort();
        for name in names {
            self.field(name.as_encoded_bytes());
            self.tree(&path.join(&name), depth + 1);
        }
    }
}

/// The hash of the pack in `dir`.
pub(super) fn pack_hash(dir: &Path) -> u64 {
    let mut hash = Fnv::new();
    hash.file(&dir.join(PACK_FILE));
    hash.tree(&dir.join(PROBLEMS_DIR), 0);
    hash.tree(&dir.join(WIKI_DIR), 0);
    hash.tree(&dir.join(SETS_DIR), 0);
    hash.tree(&dir.join(ROADMAPS_DIR), 0);
    hash.0
}

/// The hash of one problem's files, as the index stores it.
pub(super) fn problem_hash(dir: &Path, slug: &str) -> String {
    let mut hash = Fnv::new();
    hash.tree(&dir.join(PROBLEMS_DIR).join(slug), 0);
    format!("{:016x}", hash.0)
}
