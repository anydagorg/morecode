//! A pack's content hash, to tell whether it changed since it was last read.
//!
//! FNV-1a: it detects edits, it does not defend against anyone. It covers what the loader reads:
//! `pack.toml`, `problems/`, `wiki/`, `sets/`, `roadmaps/`, `cards/` and `quizzes/`; hidden entries are not part of a
//! pack. Of `problems/` that is every file, or, for a pack read as an index only ([`Depth`]), the
//! names there and each one's [`INDEX_FILES`], so that the cases are not read.

use std::ffi::OsString;
use std::fs;
use std::path::Path;

use morecode_judge::pack::{
    CARDS_DIR, INDEX_FILES, PACK_FILE, PROBLEMS_DIR, QUIZZES_DIR, ROADMAPS_DIR, SETS_DIR, WIKI_DIR,
};

/// How much of a pack's problems is read when it is loaded.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum Depth {
    /// What the index needs; the rest of a problem is read when it is used.
    Index,
    /// Everything, so that everything wrong with the pack is reported.
    Full,
}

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

    /// The [`INDEX_FILES`] of the problem directory `path`.
    fn index_files(&mut self, path: &Path) {
        if !path.is_dir() {
            return self.file(path);
        }
        self.field(b"directory");
        for name in INDEX_FILES {
            self.file(&path.join(name));
        }
    }

    /// A directory's names and, of each, what a load of `depth` reads.
    fn problems(&mut self, path: &Path, depth: Depth) {
        if depth == Depth::Full {
            return self.tree(path, 0);
        }
        let Some(names) = names(path) else {
            return self.file(path);
        };
        self.field(b"directory");
        for name in names {
            self.field(name.as_encoded_bytes());
            self.index_files(&path.join(&name));
        }
    }

    /// A file's contents, or a directory's names and what is in them.
    fn tree(&mut self, path: &Path, depth: u32) {
        if !path.is_dir() {
            return self.file(path);
        }
        self.field(b"directory");
        let Some(names) = names(path) else {
            return self.field(b"unreadable");
        };
        if depth >= MAX_DEPTH {
            return self.field(b"too deep");
        }
        for name in names {
            self.field(name.as_encoded_bytes());
            self.tree(&path.join(&name), depth + 1);
        }
    }
}

/// The names in the directory `path`, sorted, leaving out hidden entries; `None` when it cannot
/// be listed.
fn names(path: &Path) -> Option<Vec<OsString>> {
    let mut names: Vec<_> = fs::read_dir(path)
        .ok()?
        .filter_map(|entry| entry.ok().map(|entry| entry.file_name()))
        .filter(|name| !name.as_encoded_bytes().starts_with(b"."))
        .collect();
    names.sort();
    Some(names)
}

/// The hash of what a load of `depth` reads of the pack in `dir`.
pub(super) fn pack_hash(dir: &Path, depth: Depth) -> u64 {
    let mut hash = Fnv::new();
    hash.file(&dir.join(PACK_FILE));
    hash.problems(&dir.join(PROBLEMS_DIR), depth);
    hash.tree(&dir.join(WIKI_DIR), 0);
    hash.tree(&dir.join(SETS_DIR), 0);
    hash.tree(&dir.join(ROADMAPS_DIR), 0);
    hash.tree(&dir.join(CARDS_DIR), 0);
    hash.tree(&dir.join(QUIZZES_DIR), 0);
    hash.0
}

/// The hash of what a load of `depth` reads of one problem, as the index stores it.
pub(super) fn problem_hash(dir: &Path, slug: &str, depth: Depth) -> String {
    let mut hash = Fnv::new();
    let problem = dir.join(PROBLEMS_DIR).join(slug);
    match depth {
        Depth::Index => hash.index_files(&problem),
        Depth::Full => hash.tree(&problem, 0),
    }
    format!("{:016x}", hash.0)
}
