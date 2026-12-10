//! Where the bundled Python and ruff are.
//!
//! A runtime directory holds `python/bin/python3` and `ruff/ruff`, as `scripts/fetch-runtime.sh`
//! lays them out. The host's Python is never used.

use std::ffi::OsString;
use std::fmt;
use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};

/// The environment variable that names a runtime directory.
pub const ENV_VAR: &str = "MORECODE_RUNTIME";

const PYTHON: &str = "python/bin/python3";
const RUFF: &str = "ruff/ruff";

/// A runtime directory holding both programs.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Runtime {
    root: PathBuf,
    source: Source,
}

impl Runtime {
    /// Resolves the runtime for this process: `$MORECODE_RUNTIME` if it is set, else `runtime/` next
    /// to the binary, then, in a debug build, the `runtime/` of the checkout this crate was built
    /// from.
    pub fn resolve() -> Result<Self, NotFound> {
        Locations::of_this_process().resolve()
    }

    /// The runtime directory, absolute and with symlinks resolved.
    pub fn root(&self) -> &Path {
        &self.root
    }

    /// The Python interpreter.
    pub fn python(&self) -> PathBuf {
        self.root.join(PYTHON)
    }

    /// The ruff binary.
    pub fn ruff(&self) -> PathBuf {
        self.root.join(RUFF)
    }

    /// Which of the places it came from.
    pub fn source(&self) -> Source {
        self.source
    }
}

/// The places a runtime is looked for, in order.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Source {
    /// `$MORECODE_RUNTIME`.
    Env,
    /// `runtime/` next to the binary: how an installed app ships it.
    BesideBinary,
    /// `runtime/` of the checkout the binary was built from; debug builds only.
    Checkout,
}

/// What resolution reads from the world, so that it can be given something else.
#[derive(Debug, Clone, Default)]
pub struct Locations {
    /// The value of `$MORECODE_RUNTIME`; empty counts as unset.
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
            // This crate is at <checkout>/crates/morecode-judge.
            checkout: cfg!(debug_assertions)
                .then(|| Path::new(env!("CARGO_MANIFEST_DIR")).ancestors().nth(2))
                .flatten()
                .map(Path::to_path_buf),
        }
    }

    /// The first place that holds both programs. A place that does not is passed over, except the
    /// one `$MORECODE_RUNTIME` names: setting it is a choice, so a wrong value is an error rather
    /// than a silent switch to another Python.
    pub fn resolve(&self) -> Result<Runtime, NotFound> {
        let candidates = [
            (
                Source::Env,
                self.env
                    .as_deref()
                    .filter(|value| !value.is_empty())
                    .map(PathBuf::from),
            ),
            (
                Source::BesideBinary,
                self.exe
                    .as_deref()
                    .and_then(Path::parent)
                    .map(|dir| dir.join("runtime")),
            ),
            (
                Source::Checkout,
                self.checkout.as_deref().map(|dir| dir.join("runtime")),
            ),
        ];

        let mut tried = Vec::new();
        for (source, dir) in candidates {
            let outcome = match &dir {
                Some(dir) => open(dir),
                None => Err(match source {
                    Source::Env => "not set".to_owned(),
                    Source::BesideBinary | Source::Checkout => "unknown".to_owned(),
                }),
            };
            let chosen = source == Source::Env && dir.is_some();
            match outcome {
                Ok(root) => return Ok(Runtime { root, source }),
                Err(problem) => tried.push(Tried {
                    source,
                    dir,
                    problem,
                }),
            }
            if chosen {
                break;
            }
        }
        Err(NotFound { tried })
    }
}

/// The canonical form of `dir`, if it is a runtime directory.
fn open(dir: &Path) -> Result<PathBuf, String> {
    let root = fs::canonicalize(dir).map_err(|error| error.to_string())?;
    let missing: Vec<&str> = [PYTHON, RUFF]
        .into_iter()
        .filter(|program| !is_executable(&root.join(program)))
        .collect();
    if missing.is_empty() {
        Ok(root)
    } else {
        Err(format!("no executable {}", missing.join(" or ")))
    }
}

fn is_executable(path: &Path) -> bool {
    fs::metadata(path).is_ok_and(|file| file.is_file() && file.permissions().mode() & 0o111 != 0)
}

#[derive(Debug, Clone)]
struct Tried {
    source: Source,
    dir: Option<PathBuf>,
    problem: String,
}

/// No place held a runtime. The message names each one and what was wrong with it.
#[derive(Debug, Clone)]
pub struct NotFound {
    tried: Vec<Tried>,
}

impl fmt::Display for NotFound {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        writeln!(
            f,
            "the bundled Python and ruff were not found (a runtime directory holds {PYTHON} and {RUFF}). Looked in:"
        )?;
        for tried in &self.tried {
            let place = match tried.source {
                Source::Env => "$MORECODE_RUNTIME",
                Source::BesideBinary => "runtime/ next to the binary",
                Source::Checkout => "runtime/ of the checkout",
            };
            match &tried.dir {
                Some(dir) => writeln!(f, "  {place} ({}): {}", dir.display(), tried.problem)?,
                None => writeln!(f, "  {place}: {}", tried.problem)?,
            }
        }
        write!(
            f,
            "In a checkout, run scripts/fetch-runtime.sh; otherwise set {ENV_VAR} to a runtime directory."
        )
    }
}

impl std::error::Error for NotFound {}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    fn program(path: &Path, mode: u32) {
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, "#!/bin/sh\n").unwrap();
        fs::set_permissions(path, fs::Permissions::from_mode(mode)).unwrap();
    }

    fn install(dir: &Path) {
        program(&dir.join(PYTHON), 0o755);
        program(&dir.join(RUFF), 0o755);
    }

    /// Three places in a temporary directory, none holding a runtime yet.
    struct World {
        _tmp: TempDir,
        env: PathBuf,
        beside: PathBuf,
        checkout: PathBuf,
        locations: Locations,
    }

    fn world() -> World {
        let tmp = tempfile::tempdir().unwrap();
        let base = fs::canonicalize(tmp.path()).unwrap();
        let env = base.join("from-env");
        World {
            env: env.clone(),
            beside: base.join("app/runtime"),
            checkout: base.join("checkout/runtime"),
            locations: Locations {
                env: Some(env.into()),
                exe: Some(base.join("app/morecode")),
                checkout: Some(base.join("checkout")),
            },
            _tmp: tmp,
        }
    }

    fn found(locations: &Locations) -> (Source, PathBuf) {
        let runtime = locations.resolve().unwrap();
        (runtime.source(), runtime.root().to_path_buf())
    }

    #[test]
    fn the_environment_variable_comes_first() {
        let world = world();
        install(&world.env);
        install(&world.beside);
        install(&world.checkout);

        assert_eq!(found(&world.locations), (Source::Env, world.env));
    }

    #[test]
    fn then_runtime_next_to_the_binary() {
        let mut world = world();
        install(&world.beside);
        install(&world.checkout);
        world.locations.env = None;

        assert_eq!(
            found(&world.locations),
            (Source::BesideBinary, world.beside)
        );
    }

    #[test]
    fn then_the_checkout() {
        let mut world = world();
        install(&world.checkout);
        world.locations.env = Some(OsString::new());

        assert_eq!(found(&world.locations), (Source::Checkout, world.checkout));
    }

    #[test]
    fn an_environment_variable_without_a_runtime_is_an_error_not_a_fallback() {
        let world = world();
        install(&world.beside);

        let message = world.locations.resolve().unwrap_err().to_string();

        assert!(message.contains(world.env.to_str().unwrap()), "{message}");
        assert!(
            !message.contains(world.beside.to_str().unwrap()),
            "{message}"
        );
    }

    #[test]
    fn a_runtime_needs_both_programs_and_they_must_be_executable() {
        let mut world = world();
        world.locations.env = None;
        program(&world.beside.join(PYTHON), 0o755);
        program(&world.beside.join(RUFF), 0o644);
        install(&world.checkout);

        assert_eq!(found(&world.locations), (Source::Checkout, world.checkout));
    }

    #[test]
    fn the_programs_are_inside_the_runtime() {
        let world = world();
        install(&world.env);

        let runtime = world.locations.resolve().unwrap();

        assert_eq!(runtime.python(), world.env.join("python/bin/python3"));
        assert_eq!(runtime.ruff(), world.env.join("ruff/ruff"));
    }

    #[test]
    fn the_error_names_every_place_it_looked() {
        let mut world = world();
        world.locations.env = None;
        program(&world.beside.join(PYTHON), 0o755);

        let message = world.locations.resolve().unwrap_err().to_string();

        for dir in [&world.beside, &world.checkout] {
            assert!(message.contains(dir.to_str().unwrap()), "{message}");
        }
        assert!(message.contains("$MORECODE_RUNTIME: not set"), "{message}");
        assert!(message.contains("no executable ruff/ruff\n"), "{message}");
        assert!(message.contains("scripts/fetch-runtime.sh"), "{message}");
    }

    #[test]
    fn the_error_says_when_the_variable_is_not_set() {
        let message = Locations::default().resolve().unwrap_err().to_string();

        assert!(message.contains("$MORECODE_RUNTIME: not set"), "{message}");
    }

    #[test]
    #[cfg(debug_assertions)]
    fn this_process_looks_in_the_checkout_of_this_crate() {
        let checkout = Locations::of_this_process().checkout.unwrap();

        assert!(checkout.join("runtime.lock").is_file(), "{checkout:?}");
    }
}
