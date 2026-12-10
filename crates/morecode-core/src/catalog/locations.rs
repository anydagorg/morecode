//! Where the packs are: the bundled starter pack, and the user's own.
//!
//! The starter pack is found the way the bundled runtime is (`morecode_judge::runtime`).

use std::ffi::OsString;
use std::fmt;
use std::fs;
use std::path::{Path, PathBuf};

use morecode_judge::pack::PACK_FILE;

use crate::store::DataDir;

/// The environment variable that names the directory holding the bundled packs.
pub const ENV_VAR: &str = "MORECODE_PACKS";

/// The pack shipped with MoreCode. Its name is reserved, and its slugs win over any other pack's.
pub const BUNDLED_PACK: &str = "starter";

/// The directories a [`Catalog`](super::Catalog) loads. Tests build one over temporary
/// directories.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PackDirs {
    /// The bundled pack's own directory (`…/packs/starter`), if there is one.
    pub bundled: Option<PathBuf>,
    /// The directory holding one directory per user pack (`<data dir>/packs`). It may not exist.
    pub user: PathBuf,
}

impl PackDirs {
    /// The directories for this process: the bundled pack as [`Locations::resolve`] finds it, and
    /// the user packs of `data`.
    pub fn resolve(data: &DataDir) -> Result<Self, NotFound> {
        Ok(Self {
            bundled: Some(Locations::of_this_process().resolve()?),
            user: data.packs_dir(),
        })
    }
}

/// What finding the bundled pack reads from the world, so that it can be given something else.
#[derive(Debug, Clone, Default)]
pub struct Locations {
    /// The value of `$MORECODE_PACKS`; empty counts as unset.
    pub env: Option<OsString>,
    /// The path of the running binary.
    pub exe: Option<PathBuf>,
    /// The root of the source checkout; `None` in a release build, so that an installed binary
    /// never looks in, or names, the build machine's paths.
    pub checkout: Option<PathBuf>,
}

impl Locations {
    /// The environment, binary and checkout of the running process.
    pub fn of_this_process() -> Self {
        Self {
            env: std::env::var_os(ENV_VAR),
            exe: std::env::current_exe().ok(),
            // This crate is at <checkout>/crates/morecode-core.
            checkout: cfg!(debug_assertions)
                .then(|| Path::new(env!("CARGO_MANIFEST_DIR")).ancestors().nth(2))
                .flatten()
                .map(Path::to_path_buf),
        }
    }

    /// The bundled pack's directory, `starter/` under the first of: `$MORECODE_PACKS`, `packs/`
    /// next to the binary, `packs/` of the checkout. A place without `starter/pack.toml` is
    /// passed over, except the one `$MORECODE_PACKS` names: setting it is a choice, so a wrong
    /// value is an error rather than a silent switch to other problems.
    pub fn resolve(&self) -> Result<PathBuf, NotFound> {
        let env = self
            .env
            .as_deref()
            .filter(|value| !value.is_empty())
            .map(PathBuf::from);
        let places = match env {
            Some(dir) => vec![("$MORECODE_PACKS", dir)],
            None => [
                (
                    "packs/ next to the binary",
                    self.exe.as_deref().and_then(Path::parent),
                ),
                ("packs/ of the checkout", self.checkout.as_deref()),
            ]
            .into_iter()
            .filter_map(|(place, parent)| Some((place, parent?.join("packs"))))
            .collect(),
        };
        let mut tried = Vec::new();
        for (place, dir) in places {
            match open(&dir) {
                Ok(pack) => return Ok(pack),
                Err(problem) => tried.push((place, dir, problem)),
            }
        }
        Err(NotFound { tried })
    }
}

/// The bundled pack's directory in the packs directory `dir`, absolute.
fn open(dir: &Path) -> Result<PathBuf, String> {
    let pack = fs::canonicalize(dir)
        .map_err(|error| error.to_string())?
        .join(BUNDLED_PACK);
    if pack.join(PACK_FILE).is_file() {
        Ok(pack)
    } else {
        Err(format!("no {BUNDLED_PACK}/{PACK_FILE}"))
    }
}

/// No place held the bundled pack. The message names each one and what was wrong with it.
#[derive(Debug, Clone)]
pub struct NotFound {
    tried: Vec<(&'static str, PathBuf, String)>,
}

impl fmt::Display for NotFound {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        writeln!(
            f,
            "the bundled {BUNDLED_PACK} pack was not found. Looked in:"
        )?;
        for (place, dir, problem) in &self.tried {
            writeln!(f, "  {place} ({}): {problem}", dir.display())?;
        }
        write!(
            f,
            "Set {ENV_VAR} to a directory that holds {BUNDLED_PACK}/, or reinstall MoreCode."
        )
    }
}

impl std::error::Error for NotFound {}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    fn install(packs: &Path) {
        fs::create_dir_all(packs.join(BUNDLED_PACK)).unwrap();
        fs::write(packs.join(BUNDLED_PACK).join(PACK_FILE), "").unwrap();
    }

    /// Three places in a temporary directory, none holding the pack yet.
    fn world() -> (TempDir, [PathBuf; 3], Locations) {
        let tmp = TempDir::new().unwrap();
        let base = fs::canonicalize(tmp.path()).unwrap();
        let places = [
            base.join("from-env"),
            base.join("app/packs"),
            base.join("checkout/packs"),
        ];
        let locations = Locations {
            env: Some(places[0].clone().into()),
            exe: Some(base.join("app/morecode")),
            checkout: Some(base.join("checkout")),
        };
        (tmp, places, locations)
    }

    #[test]
    fn the_variable_then_next_to_the_binary_then_the_checkout() {
        let (_tmp, [env, beside, checkout], mut locations) = world();
        for dir in [&env, &beside, &checkout] {
            install(dir);
        }
        assert_eq!(locations.resolve().unwrap(), env.join("starter"));
        locations.env = Some(OsString::new());
        assert_eq!(locations.resolve().unwrap(), beside.join("starter"));
        fs::remove_dir_all(&beside).unwrap();
        assert_eq!(locations.resolve().unwrap(), checkout.join("starter"));
    }

    #[test]
    fn a_wrong_variable_is_an_error_not_a_fallback() {
        let (_tmp, [env, beside, _], locations) = world();
        install(&beside);

        let message = locations.resolve().unwrap_err().to_string();

        assert!(message.contains(env.to_str().unwrap()), "{message}");
        assert!(!message.contains(beside.to_str().unwrap()), "{message}");
    }

    #[test]
    fn the_error_names_every_place_it_looked() {
        let (_tmp, [_, beside, checkout], mut locations) = world();
        locations.env = None;
        fs::create_dir_all(&beside).unwrap();

        let message = locations.resolve().unwrap_err().to_string();

        for dir in [&beside, &checkout] {
            assert!(message.contains(dir.to_str().unwrap()), "{message}");
        }
        assert!(message.contains("no starter/pack.toml"), "{message}");
    }

    #[test]
    #[cfg(debug_assertions)]
    fn a_debug_build_finds_the_checkouts_starter_pack() {
        let locations = Locations {
            env: None,
            exe: None,
            ..Locations::of_this_process()
        };
        let pack = locations.resolve().unwrap();
        assert!(pack.ends_with("packs/starter"), "{pack:?}");
    }
}
