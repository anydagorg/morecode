//! Where the packs are: the bundled ones, and the user's own.
//!
//! The bundled packs are found the way the bundled runtime is (`morecode_judge::runtime`). A debug
//! build also loads the development packs of its checkout ([`DEV_PACKS`]); a release build never
//! does, as it has no checkout.

use std::ffi::OsString;
use std::fmt;
use std::fs;
use std::path::{Path, PathBuf};

use morecode_judge::pack::PACK_FILE;

use crate::store::DataDir;

/// The environment variable that names the directory holding the bundled packs.
pub const ENV_VAR: &str = "MORECODE_PACKS";

/// Where a debug build finds the packs that only development and the tests load, in the checkout:
/// the sample System design pack. They are outside `packs/`, so no package ships them.
pub const DEV_PACKS: &str = "testdata/dev-packs";

/// The pack shipped with MoreCode. Its name is reserved, and its slugs win over any other pack's.
pub const BUNDLED_PACK: &str = "starter";

/// The directories a [`Catalog`](super::Catalog) loads. Tests build one over temporary
/// directories.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PackDirs {
    /// The directory holding one directory per bundled pack (`…/packs`), if there is one.
    pub bundled: Option<PathBuf>,
    /// The directory holding the packs only a debug build loads ([`DEV_PACKS`]), after the
    /// bundled ones; `None` in a release build.
    pub dev: Option<PathBuf>,
    /// The directory holding one directory per user pack (`<data dir>/packs`). It may not exist.
    pub user: PathBuf,
}

impl PackDirs {
    /// The directories for this process: the bundled packs as [`Locations::resolve`] finds them,
    /// the development packs of a debug build ([`Locations::dev_packs`]), and the user packs of
    /// `data`.
    pub fn resolve(data: &DataDir) -> Result<Self, NotFound> {
        let locations = Locations::of_this_process();
        Ok(Self {
            bundled: Some(locations.resolve()?),
            dev: locations.dev_packs(),
            user: data.packs_dir(),
        })
    }
}

/// What finding the bundled packs reads from the world, so that it can be given something else.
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

    /// The development packs of the checkout, [`DEV_PACKS`], if there is a checkout (a debug
    /// build) and it has them, and `$MORECODE_PACKS` does not name the packs to load. A release
    /// build has no checkout, so it has none, wherever it runs.
    pub fn dev_packs(&self) -> Option<PathBuf> {
        if self.env.as_deref().is_some_and(|value| !value.is_empty()) {
            return None;
        }
        let dir = self.checkout.as_deref()?.join(DEV_PACKS);
        dir.is_dir().then_some(dir)
    }

    /// The bundled packs directory, the first of: `$MORECODE_PACKS`, `packs/` next to the
    /// binary, `packs/` of the checkout. A place without `starter/pack.toml` is passed over,
    /// except the one `$MORECODE_PACKS` names: setting it is a choice, so a wrong value is an
    /// error rather than a silent switch to other problems.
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
                Ok(packs) => return Ok(packs),
                Err(problem) => tried.push((place, dir, problem)),
            }
        }
        Err(NotFound { tried })
    }
}

/// The packs directory `dir`, absolute, if it holds the starter pack.
fn open(dir: &Path) -> Result<PathBuf, String> {
    let packs = fs::canonicalize(dir).map_err(|error| error.to_string())?;
    if packs.join(BUNDLED_PACK).join(PACK_FILE).is_file() {
        Ok(packs)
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
        assert_eq!(locations.resolve().unwrap(), env);
        locations.env = Some(OsString::new());
        assert_eq!(locations.resolve().unwrap(), beside);
        fs::remove_dir_all(&beside).unwrap();
        assert_eq!(locations.resolve().unwrap(), checkout);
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
    fn only_a_debug_build_loads_the_development_packs() {
        let this = Locations {
            env: None,
            ..Locations::of_this_process()
        };
        // This process's own rule: a debug build has its checkout, a release build none.
        assert_eq!(this.checkout.is_some(), cfg!(debug_assertions));
        let dev = this.dev_packs();
        assert_eq!(dev.is_some(), cfg!(debug_assertions), "{dev:?}");
        if let Some(dev) = dev {
            assert!(dev.ends_with(DEV_PACKS), "{dev:?}");
        }
        // Naming the packs to load leaves them out.
        let named = Locations {
            env: Some("elsewhere".into()),
            ..this.clone()
        };
        assert_eq!(named.dev_packs(), None);
        // A release build, wherever it runs: no checkout, so none, even beside a checkout.
        let release = Locations {
            checkout: None,
            ..this
        };
        assert_eq!(release.dev_packs(), None);
        let (_tmp, _, mut locations) = world();
        locations.env = None;
        fs::create_dir_all(locations.checkout.as_ref().unwrap().join(DEV_PACKS)).unwrap();
        assert!(locations.dev_packs().is_some());
        locations.checkout = None;
        assert_eq!(locations.dev_packs(), None);
    }

    #[test]
    #[cfg(debug_assertions)]
    fn a_debug_build_finds_the_checkouts_packs() {
        let locations = Locations {
            env: None,
            exe: None,
            ..Locations::of_this_process()
        };
        let packs = locations.resolve().unwrap();
        assert!(packs.ends_with("packs"), "{packs:?}");
    }
}
