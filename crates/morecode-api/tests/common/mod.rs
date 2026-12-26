//! A server over a temporary data directory, driven through its router with no socket: the
//! checkout's starter pack, this machine's judge, and a machine of two cores.
//!
//! The judge needs the bundled runtime. Without it the tests are skipped with the reason on
//! stderr; `MORECODE_REQUIRE_SANDBOX` turns the skip into a failure, as in the judge's tests.

#![allow(dead_code)]

use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Arc, OnceLock};
use std::time::Duration;

use axum::Router;
use axum::body::Body;
use axum::http::{HeaderMap, Method, Request, StatusCode, header};
use http_body_util::BodyExt;
use morecode_api::{AppState, Token, router};
use morecode_core::catalog::PackDirs;
use morecode_core::resources::Machine;
use morecode_core::store::{Clock, DataDir, SystemClock};
use morecode_judge::Judge;
use morecode_judge::runtime::Runtime;
use morecode_judge::sandbox::Sandbox;
use serde_json::Value;
use tempfile::TempDir;
use tower::ServiceExt;

pub const TOKEN: &str = "test-token";

/// A correct Two Sum.
pub const TWO_SUM: &str = "class Solution:
    def twoSum(self, nums, target):
        seen = {}
        for i, x in enumerate(nums):
            if target - x in seen:
                return [seen[target - x], i]
            seen[x] = i
";

/// Right only when the answer is the first two positions.
pub const FIRST_TWO: &str = "class Solution:
    def twoSum(self, nums, target):
        return [0, 1]
";

/// Keeps a run going, without using the CPU, until it is cancelled or its time is up.
pub const ASLEEP: &str = "import time
class Solution:
    def twoSum(self, nums, target):
        time.sleep(15)
";

fn judge() -> Option<Arc<Judge>> {
    static JUDGE: OnceLock<Result<Arc<Judge>, String>> = OnceLock::new();
    let judge = JUDGE.get_or_init(|| {
        let runtime = Runtime::resolve().map_err(|error| {
            format!("no bundled runtime ({error}); run scripts/fetch-runtime.sh")
        })?;
        Ok(Arc::new(Judge::new(Sandbox::detect(), runtime)))
    });
    match judge {
        Ok(judge) => Some(Arc::clone(judge)),
        Err(why) => {
            assert!(
                std::env::var_os("MORECODE_REQUIRE_SANDBOX").is_none_or(|v| v.is_empty()),
                "the API tests cannot run: {why}"
            );
            let _ = writeln!(std::io::stderr(), "skipped: {why}");
            None
        }
    }
}

pub fn starter_pack() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packs/starter")
        .canonicalize()
        .expect("packs/starter")
}

/// A bundled packs directory that holds the starter pack alone, so that the tests' counts do not
/// move with what else `packs/` ships.
fn starter_only() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../testdata/starter-only")
        .canonicalize()
        .expect("testdata/starter-only")
}

/// The packs only a debug build loads: the sample System design pack.
fn dev_packs() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../testdata/dev-packs")
        .canonicalize()
        .expect("testdata/dev-packs")
}

pub struct Server {
    pub data: TempDir,
    pub state: AppState,
    pub router: Router,
}

/// A fresh server whose data directory `prepare` filled before the packs were read.
pub fn server_with(prepare: impl FnOnce(&Path)) -> Option<Server> {
    let judge = judge()?;
    let data = TempDir::new().unwrap();
    prepare(data.path());
    Some(open(data, judge))
}

/// A fresh server on `machine`, or `None` (the test skipped) without the runtime.
pub fn server_on(machine: Machine) -> Option<Server> {
    Some(open_on(machine, TempDir::new().unwrap(), judge()?))
}

/// Copies the judge's example pack, which has two wiki pages, into `data`'s user packs. Its one
/// problem is the starter pack's too, so only the pages are added.
pub fn add_example_pack(data: &Path) {
    add_fixture_pack(data, "example");
}

fn copy(from: &Path, to: &Path) {
    std::fs::create_dir_all(to).unwrap();
    for entry in std::fs::read_dir(from).unwrap() {
        let entry = entry.unwrap();
        let target = to.join(entry.file_name());
        if entry.file_type().unwrap().is_dir() {
            copy(&entry.path(), &target);
        } else {
            std::fs::copy(entry.path(), target).unwrap();
        }
    }
}

/// Copies the three packs of the same topics, of System design, Data engineering and Machine learning, into `data`'s
/// user packs: both paths have the topics Foundations and Case studies.
pub fn add_packs_of_the_same_topics(data: &Path) {
    let packs = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../testdata/same-topics");
    copy(&packs, &DataDir::new(data).packs_dir());
}

/// Copies a pack of the judge's fixtures into `data`'s user packs.
pub fn add_fixture_pack(data: &Path, name: &str) {
    let fixtures = Path::new(env!("CARGO_MANIFEST_DIR")).join("../morecode-judge/tests/fixtures");
    copy(
        &fixtures.join(name),
        &DataDir::new(data).packs_dir().join(name),
    );
}

/// A fresh server whose store goes by `clock`, or `None` (the test skipped) without the runtime.
pub fn server_by(clock: Arc<dyn Clock>) -> Option<Server> {
    let machine = Machine::new([0, 1], 8192);
    Some(open_by(machine, TempDir::new().unwrap(), judge()?, clock))
}

/// A fresh server whose store goes by `clock` and whose data directory `prepare` filled before the
/// packs were read, or `None` (the test skipped) without the runtime.
pub fn server_by_with(clock: Arc<dyn Clock>, prepare: impl FnOnce(&Path)) -> Option<Server> {
    let judge = judge()?;
    let data = TempDir::new().unwrap();
    prepare(data.path());
    Some(open_by(Machine::new([0, 1], 8192), data, judge, clock))
}

/// A fresh server that also loads the development packs, as a debug build does, or `None` (the
/// test skipped) without the runtime.
pub fn server_with_dev_packs() -> Option<Server> {
    let machine = Machine::new([0, 1], 8192);
    let data = TempDir::new().unwrap();
    let (judge, clock) = (judge()?, Arc::new(SystemClock));
    Some(open_with(
        machine,
        data,
        judge,
        clock,
        None,
        Some(dev_packs()),
    ))
}

/// A fresh server, or `None` (the test skipped) without the runtime.
pub fn server() -> Option<Server> {
    Some(open(TempDir::new().unwrap(), judge()?))
}

fn open(data: TempDir, judge: Arc<Judge>) -> Server {
    open_on(Machine::new([0, 1], 8192), data, judge)
}

fn open_on(machine: Machine, data: TempDir, judge: Arc<Judge>) -> Server {
    open_by(machine, data, judge, Arc::new(SystemClock))
}

/// A fresh server that runs from the AppImage at `appimage`, as `$APPIMAGE` names it, or `None`
/// (the test skipped) without the runtime.
pub fn server_in_appimage(appimage: &Path) -> Option<Server> {
    let machine = Machine::new([0, 1], 8192);
    let clock = Arc::new(SystemClock);
    let data = TempDir::new().unwrap();
    Some(open_from(
        machine,
        data,
        judge()?,
        clock,
        Some(appimage.to_owned()),
    ))
}

fn open_by(machine: Machine, data: TempDir, judge: Arc<Judge>, clock: Arc<dyn Clock>) -> Server {
    open_from(machine, data, judge, clock, None)
}

fn open_from(
    machine: Machine,
    data: TempDir,
    judge: Arc<Judge>,
    clock: Arc<dyn Clock>,
    appimage: Option<PathBuf>,
) -> Server {
    open_with(machine, data, judge, clock, appimage, None)
}

fn open_with(
    machine: Machine,
    data: TempDir,
    judge: Arc<Judge>,
    clock: Arc<dyn Clock>,
    appimage: Option<PathBuf>,
    dev: Option<PathBuf>,
) -> Server {
    let dir = DataDir::new(data.path());
    let packs = PackDirs {
        bundled: Some(starter_only()),
        dev,
        user: dir.packs_dir(),
    };
    let state = AppState::with_clock(dir, packs, machine, judge, clock)
        .unwrap()
        .with_appimage(appimage);
    let router = router(state.clone(), Token::fixed(TOKEN));
    Server {
        data,
        state,
        router,
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        // No run outlives its test.
        self.state.shut_down();
        for _ in 0..1000 {
            if !self.state.is_busy() {
                break;
            }
            std::thread::sleep(Duration::from_millis(10));
        }
    }
}

pub struct Answer {
    pub status: StatusCode,
    pub headers: HeaderMap,
    pub text: String,
    pub bytes: Vec<u8>,
}

impl Answer {
    pub fn json(&self) -> Value {
        serde_json::from_str(&self.text)
            .unwrap_or_else(|error| panic!("{error}: {} {:?}", self.status, self.text))
    }

    /// The `code` of an error body.
    pub fn code(&self) -> String {
        let body = self.json();
        assert!(body["message"].is_string(), "{body}");
        body["code"].as_str().expect("a code").to_owned()
    }
}

/// One event of a run's stream.
#[derive(Debug)]
pub struct Sent {
    pub name: String,
    pub id: usize,
    pub data: Value,
}

pub fn parse_events(text: &str) -> Vec<Sent> {
    text.split("\n\n")
        .filter_map(|block| {
            let field = |name: &str| {
                block
                    .lines()
                    .find_map(|line| line.strip_prefix(name))
                    .map(str::trim)
            };
            Some(Sent {
                name: field("event:")?.to_owned(),
                id: field("id:")?.parse().unwrap(),
                data: serde_json::from_str(field("data:")?).unwrap(),
            })
        })
        .collect()
}

impl Server {
    /// The same data directory in a new server, as after a restart.
    pub fn restart(mut self) -> Server {
        let data = std::mem::replace(&mut self.data, TempDir::new().unwrap());
        drop(self);
        open(data, judge().expect("the first server had one"))
    }

    pub async fn send(&self, request: Request<Body>) -> Answer {
        let response = self.router.clone().oneshot(request).await.unwrap();
        let (parts, body) = response.into_parts();
        let bytes = tokio::time::timeout(Duration::from_secs(60), body.collect())
            .await
            .expect("the response ends")
            .unwrap()
            .to_bytes();
        Answer {
            status: parts.status,
            headers: parts.headers,
            text: String::from_utf8_lossy(&bytes).into_owned(),
            bytes: bytes.to_vec(),
        }
    }

    /// A request with the token, and `body` as JSON if given.
    pub async fn request(&self, method: Method, path: &str, body: Option<Value>) -> Answer {
        let request = Request::builder()
            .method(method)
            .uri(path)
            .header(header::AUTHORIZATION, format!("Bearer {TOKEN}"));
        let request = match body {
            Some(body) => request
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(body.to_string())),
            None => request.body(Body::empty()),
        };
        self.send(request.unwrap()).await
    }

    pub async fn get(&self, path: &str) -> Answer {
        self.request(Method::GET, path, None).await
    }

    /// `GET path`, expecting 200 and JSON.
    pub async fn read(&self, path: &str) -> Value {
        let answer = self.get(path).await;
        assert_eq!(answer.status, StatusCode::OK, "{path}: {}", answer.text);
        answer.json()
    }

    pub async fn post(&self, path: &str, body: Value) -> Answer {
        self.request(Method::POST, path, Some(body)).await
    }

    /// Queues a run at `path` (`/api/runs` or `/api/submissions`) and returns its id.
    pub async fn queue(&self, path: &str, slug: &str, code: &str) -> u64 {
        let answer = self
            .post(path, serde_json::json!({"slug": slug, "code": code}))
            .await;
        assert_eq!(answer.status, StatusCode::ACCEPTED, "{}", answer.text);
        answer.json()["id"].as_u64().unwrap()
    }

    /// Every event of run `id`, once it has finished.
    pub async fn events(&self, id: u64) -> Vec<Sent> {
        let answer = self.get(&format!("/api/runs/{id}/events")).await;
        assert_eq!(answer.status, StatusCode::OK, "{}", answer.text);
        let events = parse_events(&answer.text);
        assert_eq!(
            events.iter().filter(|e| e.name == "finished").count(),
            1,
            "{events:?}"
        );
        assert_eq!(events.last().unwrap().name, "finished");
        events
    }

    /// Runs `code` to its end and returns the `finished` event.
    pub async fn finish(&self, path: &str, slug: &str, code: &str) -> Value {
        let id = self.queue(path, slug, code).await;
        self.events(id).await.pop().unwrap().data
    }
}
