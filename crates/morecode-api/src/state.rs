//! What every handler shares, and how it reaches the store without blocking the async runtime.
//!
//! A [`Store`] is one SQLite connection, which is not `Sync`, and its calls block. So handlers
//! hold none: [`AppState::blocking`] moves the work to tokio's blocking pool, where
//! [`App::store`] lends it a connection of its own from a small pool of idle ones. WAL lets them
//! read while one writes; writes wait for each other up to the store's busy timeout.

use std::ops::Deref;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, PoisonError, RwLock, RwLockReadGuard};

use morecode_core::catalog::{Catalog, PackDirs};
use morecode_core::resources::Machine;
use morecode_core::scheduler::Scheduler;
use morecode_core::store::{Clock, DataDir, OpenReport, Store, StoreError, SystemClock};
use morecode_judge::Judge;

use crate::error::ApiError;
use crate::runs::Runs;

/// How many idle connections are kept; more are opened when needed, and closed after.
const IDLE_STORES: usize = 4;

/// Connections to the one database.
pub(crate) struct Stores {
    dir: DataDir,
    clock: Arc<dyn Clock>,
    /// What opening the first connection did; the later ones find nothing to do.
    opened: OpenReport,
    idle: Mutex<Vec<Store>>,
}

impl Stores {
    /// Opens the first connection, which creates or migrates the database.
    fn open(dir: DataDir, clock: Arc<dyn Clock>) -> Result<Self, StoreError> {
        let first = Store::open_with_clock(dir.clone(), Arc::clone(&clock))?;
        Ok(Self {
            dir,
            clock,
            opened: first.open_report().clone(),
            idle: Mutex::new(vec![first]),
        })
    }

    /// The folder that holds the data.
    pub(crate) fn root(&self) -> &Path {
        self.dir.root()
    }

    /// Runs `work` on a connection no one else is using. Blocks.
    pub(crate) fn with<T>(&self, work: impl FnOnce(&Store) -> T) -> Result<T, StoreError> {
        let idle = self.lock().pop();
        let store = match idle {
            Some(store) => store,
            None => Store::open_with_clock(self.dir.clone(), Arc::clone(&self.clock))?,
        };
        let done = work(&store);
        let mut idle = self.lock();
        if idle.len() < IDLE_STORES {
            idle.push(store);
        }
        Ok(done)
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, Vec<Store>> {
        self.idle.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// The server's one set of everything.
pub struct App {
    pub(crate) stores: Arc<Stores>,
    pub(crate) catalog: RwLock<Catalog>,
    pub(crate) scheduler: Scheduler,
    pub(crate) judge: Arc<Judge>,
    pub(crate) runs: Arc<Runs>,
    /// Held shared while a run is queued, and alone by [`App::when_idle`], so that no run is
    /// queued while the user data is replaced or cleared.
    queueing: RwLock<()>,
    /// The AppImage the server runs from, as `APPIMAGE` names it.
    appimage: Option<PathBuf>,
}

impl App {
    /// Runs `work` on a store connection. Blocks.
    pub(crate) fn store<T, E: Into<ApiError>>(
        &self,
        work: impl FnOnce(&Store) -> Result<T, E>,
    ) -> Result<T, ApiError> {
        self.stores.with(work)?.map_err(Into::into)
    }

    pub(crate) fn catalog(&self) -> RwLockReadGuard<'_, Catalog> {
        self.catalog.read().unwrap_or_else(PoisonError::into_inner)
    }

    /// Held while a run is checked and queued: [`App::when_idle`] waits for it, and it waits for
    /// [`App::when_idle`].
    pub(crate) fn queueing(&self) -> RwLockReadGuard<'_, ()> {
        self.queueing.read().unwrap_or_else(PoisonError::into_inner)
    }

    /// Whether any run is still queued or running.
    pub fn is_busy(&self) -> bool {
        let snapshot = self.scheduler.snapshot();
        !(snapshot.queued.is_empty() && snapshot.running.is_empty())
    }

    /// Runs `work` if no run is queued or running, with no run queued until it returns; `None`,
    /// without running it, when one is. For what replaces or clears the user data: a run queued
    /// just before is seen, and one asked for meanwhile is queued after, on the new data. Blocks.
    pub fn when_idle<T>(&self, work: impl FnOnce() -> T) -> Option<T> {
        let _alone = self
            .queueing
            .write()
            .unwrap_or_else(PoisonError::into_inner);
        (!self.is_busy()).then(work)
    }

    /// Refuses a slug that no pack has.
    pub(crate) fn require(&self, slug: &str) -> Result<(), ApiError> {
        if self.catalog().contains(slug) {
            Ok(())
        } else {
            Err(ApiError::unknown_problem(slug))
        }
    }
}

/// A handle to the [`App`]; cloning it is cheap.
#[derive(Clone)]
pub struct AppState(Arc<App>);

impl Deref for AppState {
    type Target = App;

    fn deref(&self) -> &App {
        &self.0
    }
}

impl AppState {
    /// Opens the store in `data`, loads the packs in `packs` and starts the scheduler for
    /// `machine`. Blocks.
    pub fn new(
        data: DataDir,
        packs: PackDirs,
        machine: Machine,
        judge: Arc<Judge>,
    ) -> Result<Self, StoreError> {
        Self::with_clock(data, packs, machine, judge, Arc::new(SystemClock))
    }

    /// [`AppState::new`] with `clock` for the store: its timestamps and the date of the daily
    /// backup.
    pub fn with_clock(
        data: DataDir,
        packs: PackDirs,
        machine: Machine,
        judge: Arc<Judge>,
        clock: Arc<dyn Clock>,
    ) -> Result<Self, StoreError> {
        let stores = Stores::open(data, clock)?;
        let catalog = stores.with(|store| Catalog::load(packs, store))??;
        let (runs, listener) = Runs::new();
        let limits = machine.limits();
        let scheduler = Scheduler::with_listener(machine, limits, listener);
        Ok(Self(Arc::new(App {
            stores: Arc::new(stores),
            catalog: RwLock::new(catalog),
            scheduler,
            judge,
            runs,
            queueing: RwLock::new(()),
            appimage: None,
        })))
    }

    /// The same state, running from the AppImage at `appimage` (`$APPIMAGE`), or from none.
    ///
    /// # Panics
    ///
    /// When the state was cloned already: set it before it is shared.
    #[must_use]
    pub fn with_appimage(mut self, appimage: Option<PathBuf>) -> Self {
        Arc::get_mut(&mut self.0)
            .expect("the AppImage is set before the state is shared")
            .appimage = appimage;
        self
    }

    /// The AppImage the server runs from, if it does.
    pub(crate) fn appimage(&self) -> Option<&Path> {
        self.appimage.as_deref()
    }

    /// What opening the store did, for the server's log.
    pub fn open_report(&self) -> &OpenReport {
        &self.stores.opened
    }

    /// What the catalog left out of the packs, for the server's log.
    pub fn diagnostics(&self) -> Vec<String> {
        self.catalog()
            .diagnostics()
            .iter()
            .map(ToString::to_string)
            .collect()
    }

    /// Cancels every run, queued or running, and refuses new ones.
    pub fn shut_down(&self) {
        self.scheduler.shutdown();
    }

    /// Runs `work` on tokio's blocking pool: anything that touches the disk, the store or the
    /// packs.
    pub(crate) async fn blocking<T: Send + 'static>(
        &self,
        work: impl FnOnce(&App) -> Result<T, ApiError> + Send + 'static,
    ) -> Result<T, ApiError> {
        let state = self.clone();
        tokio::task::spawn_blocking(move || work(&state))
            .await
            .map_err(ApiError::internal)?
    }
}
