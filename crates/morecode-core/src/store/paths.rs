//! Where the data lives on disk.

use std::ffi::OsString;
use std::path::{Path, PathBuf};

use super::error::{Result, StoreError};

/// The data directory: `morecode.db` and `backups/`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DataDir {
    root: PathBuf,
}

impl DataDir {
    /// The data directory at `root`. Tests pass a temporary directory here.
    pub fn new(root: impl Into<PathBuf>) -> Self {
        Self { root: root.into() }
    }

    /// The data directory named by the environment; see [`DataDir::resolve`].
    pub fn from_env() -> Result<Self> {
        Self::resolve(|name| std::env::var_os(name))
            .map(Self::new)
            .ok_or(StoreError::NoDataDir)
    }

    /// `$MORECODE_HOME`, else `$XDG_DATA_HOME/morecode`, else `$HOME/.local/share/morecode`.
    ///
    /// Empty variables count as unset, and a relative `XDG_DATA_HOME` is ignored, as the XDG Base
    /// Directory specification says. `var` reads one environment variable.
    pub fn resolve(var: impl Fn(&str) -> Option<OsString>) -> Option<PathBuf> {
        let set = |name: &str| {
            var(name)
                .filter(|value| !value.is_empty())
                .map(PathBuf::from)
        };
        if let Some(home) = set("MORECODE_HOME") {
            return Some(home);
        }
        if let Some(data) = set("XDG_DATA_HOME").filter(|path| path.is_absolute()) {
            return Some(data.join("morecode"));
        }
        set("HOME").map(|home| home.join(".local/share/morecode"))
    }

    /// The directory itself.
    pub fn root(&self) -> &Path {
        &self.root
    }

    /// `morecode.db`.
    pub fn db_path(&self) -> PathBuf {
        self.root.join("morecode.db")
    }

    /// `backups/`.
    pub fn backups_dir(&self) -> PathBuf {
        self.root.join("backups")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn resolve(vars: &[(&str, &str)]) -> Option<PathBuf> {
        DataDir::resolve(|name| {
            vars.iter()
                .find(|(key, _)| *key == name)
                .map(|(_, value)| OsString::from(value))
        })
    }

    #[test]
    fn morecode_home_wins() {
        let all = [
            ("MORECODE_HOME", "/m"),
            ("XDG_DATA_HOME", "/x"),
            ("HOME", "/h"),
        ];
        assert_eq!(resolve(&all), Some(PathBuf::from("/m")));
    }

    #[test]
    fn xdg_data_home_comes_next() {
        let vars = [("XDG_DATA_HOME", "/x"), ("HOME", "/h")];
        assert_eq!(resolve(&vars), Some(PathBuf::from("/x/morecode")));
    }

    #[test]
    fn home_is_the_fallback() {
        assert_eq!(
            resolve(&[("HOME", "/h")]),
            Some(PathBuf::from("/h/.local/share/morecode"))
        );
    }

    #[test]
    fn empty_and_relative_values_are_skipped() {
        let vars = [
            ("MORECODE_HOME", ""),
            ("XDG_DATA_HOME", "relative/dir"),
            ("HOME", "/h"),
        ];
        assert_eq!(
            resolve(&vars),
            Some(PathBuf::from("/h/.local/share/morecode"))
        );
    }

    #[test]
    fn nothing_set_is_none() {
        assert_eq!(resolve(&[]), None);
    }

    #[test]
    fn files_live_under_the_root() {
        let dir = DataDir::new("/d");
        assert_eq!(dir.db_path(), PathBuf::from("/d/morecode.db"));
        assert_eq!(dir.backups_dir(), PathBuf::from("/d/backups"));
    }
}
