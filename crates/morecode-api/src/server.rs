//! `morecode serve`: one server per data directory, which `server.json` there tells its clients
//! how to reach.

use std::fs::{self, DirBuilder, File, OpenOptions, TryLockError};
use std::io::{self, Read, Write};
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr, TcpStream};
use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt, PermissionsExt};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};

use morecode_core::catalog::PackDirs;
use morecode_core::resources::Machine;
use morecode_core::store::{Clock, DataDir, SystemClock};
use morecode_judge::Judge;
use serde::{Deserialize, Serialize};
use tokio::net::TcpListener;
use tokio::signal::unix::{SignalKind, signal};

use crate::{AppState, Token, backups, router};

/// The file in the data directory that says how to reach the running server.
pub const SERVER_FILE: &str = "server.json";

/// The file a running server holds locked.
const LOCK_FILE: &str = "server.lock";

/// How long a stopping server waits for connections to close and runs to end.
const GRACE: Duration = Duration::from_secs(5);

/// How long a new server waits for the lock while its holder does not answer: one that is
/// starting, stopping or just killed. A stopping server can hold it for twice `GRACE`.
const CLAIM_WAIT: Duration = Duration::from_secs(12);

/// How long the lock's holder has to answer before the lock is tried again.
const PROBE: Duration = Duration::from_secs(1);

/// What `server.json` holds. It is written with mode `0600`: the token opens everything.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ServerInfo {
    /// The address to connect to.
    pub host: IpAddr,
    pub port: u16,
    pub pid: u32,
    pub token: String,
}

impl ServerInfo {
    /// Where `server.json` is in the data directory `data`.
    pub fn path(data: &Path) -> PathBuf {
        data.join(SERVER_FILE)
    }

    /// What `data`'s `server.json` says; `None` when there is none. A server that was killed
    /// leaves the file behind, so ask `/api/health` before trusting it.
    pub fn read(data: &Path) -> io::Result<Option<Self>> {
        match fs::read(Self::path(data)) {
            Ok(bytes) => serde_json::from_slice(&bytes)
                .map(Some)
                .map_err(io::Error::other),
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
            Err(error) => Err(error),
        }
    }

    /// The address of the server, without a trailing slash.
    pub fn url(&self) -> String {
        format!("http://{}", SocketAddr::new(self.host, self.port))
    }

    fn write(&self, data: &Path) -> io::Result<()> {
        let partial = data.join(format!("{SERVER_FILE}.{}", self.pid));
        // Left by a server with this pid that was killed while writing.
        let _ = fs::remove_file(&partial);
        let mut file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .mode(0o600)
            .open(&partial)?;
        // The mode above is cut by the umask, never widened; this makes it exactly 0600.
        file.set_permissions(fs::Permissions::from_mode(0o600))?;
        file.write_all(serde_json::to_string(self)?.as_bytes())?;
        file.write_all(b"\n")?;
        drop(file);
        fs::rename(partial, Self::path(data))
    }
}

/// The data directory a server uses: `$MORECODE_HOME`, else under `$XDG_DATA_HOME` or `~`.
pub fn default_data_dir() -> Result<PathBuf, ServeError> {
    Ok(DataDir::from_env()?.root().to_owned())
}

/// How to serve.
#[derive(Debug, Clone)]
pub struct Config {
    pub host: IpAddr,
    /// 0: any free port.
    pub port: u16,
    /// Whether `host` may be one that other machines can reach.
    pub allow_remote: bool,
    pub data: PathBuf,
}

impl Config {
    /// A server on 127.0.0.1 and a free port, over `data`.
    pub fn local(data: PathBuf) -> Self {
        Self {
            host: Ipv4Addr::LOCALHOST.into(),
            port: 0,
            allow_remote: false,
            data,
        }
    }
}

/// Why the server did not start, or stopped.
#[derive(Debug, thiserror::Error)]
pub enum ServeError {
    #[error(
        "{0} is reachable from other machines; add --allow-remote if that is what you want (the \
         Docker image does)"
    )]
    Remote(IpAddr),

    #[error(
        "a MoreCode server is already running on this data directory{}",
        .0.as_ref().map(|other| format!(" (pid {}, {})", other.pid, other.url())).unwrap_or_default()
    )]
    AlreadyRunning(Option<ServerInfo>),

    #[error("cannot listen on {at}: {source}")]
    Bind {
        at: SocketAddr,
        #[source]
        source: io::Error,
    },

    #[error(transparent)]
    Packs(#[from] morecode_core::catalog::NotFound),

    #[error(transparent)]
    Store(#[from] morecode_core::store::StoreError),

    #[error("cannot {action}: {source}")]
    Io {
        action: &'static str,
        #[source]
        source: io::Error,
    },
}

fn io_error(action: &'static str) -> impl FnOnce(io::Error) -> ServeError {
    move |source| ServeError::Io { action, source }
}

/// Whether a server answers where `info` says. Any answer will do, so no token is sent. A
/// connection is not enough: a server that is being killed can still accept one.
fn answers(info: &ServerInfo) -> bool {
    let address = SocketAddr::new(info.host, info.port);
    let Ok(mut stream) = TcpStream::connect_timeout(&address, PROBE) else {
        return false;
    };
    let request = format!("GET /api/health HTTP/1.1\r\nHost: {address}\r\n\r\n");
    stream.set_read_timeout(Some(PROBE)).is_ok()
        && stream.write_all(request.as_bytes()).is_ok()
        && matches!(stream.read(&mut [0]), Ok(1))
}

/// Takes the data directory for this server; the lock lasts as long as the file stays open.
///
/// A held lock is refused at once when its holder answers. Otherwise it may be about to be
/// released, as the kernel closes a killed server's port before its lock, so it is tried again for
/// up to `wait`.
fn claim(data: &Path, wait: Duration) -> Result<File, ServeError> {
    // As the store would make it: only this user's.
    DirBuilder::new()
        .recursive(true)
        .mode(0o700)
        .create(data)
        .map_err(io_error("create the data directory"))?;
    let lock = OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(false)
        .mode(0o600)
        .open(data.join(LOCK_FILE))
        .map_err(io_error("open the server's lock"))?;
    let deadline = Instant::now() + wait;
    loop {
        match lock.try_lock() {
            Ok(()) => return Ok(lock),
            Err(TryLockError::WouldBlock) => {}
            Err(TryLockError::Error(error)) => {
                return Err(io_error("lock the data directory")(error));
            }
        }
        let holder = ServerInfo::read(data).ok().flatten();
        if holder.as_ref().is_some_and(answers) || Instant::now() >= deadline {
            return Err(ServeError::AlreadyRunning(holder));
        }
        thread::sleep(Duration::from_millis(20));
    }
}

/// The time the server goes by. Tests give it a clock they move.
#[derive(Clone)]
pub struct Timing {
    /// The store's clock.
    pub clock: Arc<dyn Clock>,
    /// How often the server checks that today's backup exists.
    pub backup_check: Duration,
}

impl Default for Timing {
    /// The system's clock, checked hourly.
    fn default() -> Self {
        Self {
            clock: Arc::new(SystemClock),
            backup_check: Duration::from_secs(60 * 60),
        }
    }
}

/// The AppImage this server runs from: `$APPIMAGE`, which the AppImage's runtime sets, when it is
/// not empty.
fn appimage() -> Option<PathBuf> {
    std::env::var_os("APPIMAGE")
        .filter(|path| !path.is_empty())
        .map(PathBuf::from)
}

/// Serves until `SIGINT` or `SIGTERM`. `ready` is called once, when requests can be made.
///
/// Blocks, running its own async runtime.
pub fn serve(
    config: Config,
    judge: Arc<Judge>,
    ready: impl FnOnce(&ServerInfo),
) -> Result<(), ServeError> {
    serve_with(config, judge, Timing::default(), ready)
}

/// [`serve`] by the given [`Timing`].
pub fn serve_with(
    config: Config,
    judge: Arc<Judge>,
    timing: Timing,
    ready: impl FnOnce(&ServerInfo),
) -> Result<(), ServeError> {
    if !config.host.is_loopback() && !config.allow_remote {
        return Err(ServeError::Remote(config.host));
    }
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .map_err(io_error("start the async runtime"))?;

    let data = DataDir::new(&config.data);
    // Taken before the store is opened: a second server touches nothing.
    let _lock = claim(&config.data, CLAIM_WAIT)?;
    let packs = PackDirs::resolve(&data)?;
    let state = AppState::with_clock(data, packs, Machine::detect(), judge, timing.clock)?
        .with_appimage(appimage());
    backups::log_opened(state.open_report());
    for left_out in state.diagnostics() {
        eprintln!("morecode: left out of the catalog: {left_out}");
    }
    let token = Token::generate().map_err(io_error("make a token"))?;

    let done = runtime.block_on(run(&config, state, token, timing.backup_check, ready));
    // Whatever still runs on the blocking pool must not hold the process open.
    runtime.shutdown_timeout(GRACE);
    done
}

async fn run(
    config: &Config,
    state: AppState,
    token: Token,
    backup_check: Duration,
    ready: impl FnOnce(&ServerInfo),
) -> Result<(), ServeError> {
    let mut interrupt = signal(SignalKind::interrupt()).map_err(io_error("listen for Ctrl-C"))?;
    let mut terminate =
        signal(SignalKind::terminate()).map_err(io_error("listen for a stop signal"))?;
    let at = SocketAddr::new(config.host, config.port);
    let listener = TcpListener::bind(at)
        .await
        .map_err(|source| ServeError::Bind { at, source })?;
    let port = listener
        .local_addr()
        .map_err(io_error("read the port"))?
        .port();
    let info = ServerInfo {
        host: match config.host {
            IpAddr::V4(host) if host.is_unspecified() => Ipv4Addr::LOCALHOST.into(),
            IpAddr::V6(host) if host.is_unspecified() => Ipv6Addr::LOCALHOST.into(),
            host => host,
        },
        port,
        pid: std::process::id(),
        token: token.as_str().to_owned(),
    };
    info.write(&config.data)
        .map_err(io_error("write server.json"))?;

    let app = router(state.clone(), token);
    let (stop, mut stopping) = tokio::sync::watch::channel(false);
    let server = axum::serve(listener, app).with_graceful_shutdown(async move {
        let _ = stopping.wait_for(|stop| *stop).await;
    });
    let server = tokio::spawn(server.into_future());
    // Beside the server, so a large database does not delay it. A copy being written when the
    // server stops has until `GRACE` to finish.
    let backups = tokio::spawn(backups::keep(state.clone(), backup_check));
    ready(&info);

    tokio::select! {
        _ = interrupt.recv() => {}
        _ = terminate.recv() => {}
    }
    backups.abort();
    // Removed first, so no client is sent to a server that is on its way out.
    let _ = fs::remove_file(ServerInfo::path(&config.data));
    // Cancelling the runs ends their event streams, which would otherwise hold connections open.
    state.shut_down();
    let _ = stop.send(true);
    let deadline = Instant::now() + GRACE;
    let served = tokio::time::timeout(GRACE, server).await;
    // The runs' threads clean their sandboxes up as they end.
    while state.is_busy() && Instant::now() < deadline {
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    match served {
        Ok(Ok(result)) => result.map_err(io_error("serve")),
        Ok(Err(panic)) => Err(io_error("serve")(io::Error::other(panic))),
        // A client that never closes its connection does not keep the server up.
        Err(_) => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use std::net::TcpListener;

    use tempfile::TempDir;

    use super::*;

    /// A held lock in `data`, with a `server.json` that names `listener`.
    fn held(data: &Path, listener: &TcpListener) -> File {
        let lock = claim(data, Duration::ZERO).unwrap();
        let info = ServerInfo {
            host: Ipv4Addr::LOCALHOST.into(),
            port: listener.local_addr().unwrap().port(),
            pid: std::process::id(),
            token: String::new(),
        };
        info.write(data).unwrap();
        lock
    }

    #[test]
    fn a_lock_whose_holder_answers_is_refused_without_waiting() {
        let data = TempDir::new().unwrap();
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let _lock = held(data.path(), &listener);
        thread::spawn(move || {
            for mut stream in listener.incoming().map_while(Result::ok) {
                let _ = stream.read(&mut [0; 1024]);
                let _ = stream.write_all(b"HTTP/1.1 401 Unauthorized\r\n\r\n");
            }
        });

        let asked = Instant::now();
        let refused = claim(data.path(), Duration::from_secs(60));
        assert!(matches!(refused, Err(ServeError::AlreadyRunning(Some(_)))));
        assert!(asked.elapsed() < Duration::from_secs(30));
    }

    #[test]
    fn a_lock_that_stays_held_is_refused_after_the_wait() {
        let data = TempDir::new().unwrap();
        let _lock = claim(data.path(), Duration::ZERO).unwrap();

        let wait = Duration::from_millis(100);
        let asked = Instant::now();
        let refused = claim(data.path(), wait);
        assert!(matches!(refused, Err(ServeError::AlreadyRunning(None))));
        assert!(asked.elapsed() >= wait);
    }
}
