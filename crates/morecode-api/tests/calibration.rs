//! Calibration through the server: at start-up, on demand, the limits runs get from it and the
//! ratio a submission records. These measure time, so they take a lock and run one at a time.

mod common;

use std::collections::BTreeMap;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use axum::http::{Method, StatusCode};
use common::{ASLEEP, Server, TWO_SUM, parse_events, server, starter_pack};
use morecode_core::calibration;
use morecode_core::store::{DataDir, Store};
use morecode_judge::calibration::{Calibration, OtherWork, ReferenceTime};
use serde_json::{Value, json};
use tokio::sync::{Mutex, MutexGuard};

const QUADRATIC_TRAP: &str = "class Solution:
    def trap(self, height):
        water = 0
        for i, h in enumerate(height):
            water += min(max(height[: i + 1]), max(height[i:])) - h
        return water
";

async fn alone() -> MutexGuard<'static, ()> {
    static LOCK: Mutex<()> = Mutex::const_new(());
    LOCK.lock().await
}

async fn wait_idle(server: &Server) {
    let deadline = Instant::now() + Duration::from_secs(120);
    while server.state.is_busy() {
        assert!(Instant::now() < deadline, "still busy");
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
}

fn store(server: &Server) -> Store {
    Store::open(DataDir::new(server.data.path())).unwrap()
}

fn stored(server: &Server) -> Option<Calibration> {
    calibration::load(&store(server)).unwrap()
}

fn reference_time(server: &Server, slug: &str) -> Option<ReferenceTime> {
    calibration::reference(&store(server), slug).unwrap()
}

/// Queues the start-up calibration, as `serve` does, and waits for it.
async fn start_up(server: &Server) -> bool {
    let state = server.state.clone();
    let queued = tokio::task::spawn_blocking(move || state.calibrate_if_needed())
        .await
        .unwrap();
    wait_idle(server).await;
    queued
}

/// `calibration` as if other work had kept `busy_cpus` of 12 CPUs busy while it measured.
fn with_other_work(calibration: Calibration, busy_cpus: f64) -> Calibration {
    Calibration {
        other_work: Some(OtherWork {
            busy_cpus,
            cpus: 12.0,
            own_cpus: 0.65,
        }),
        ..calibration
    }
}

fn idle(calibration: Calibration) -> Calibration {
    with_other_work(calibration, 0.2)
}

/// Marks the stored calibration as made on a busy machine, so that the next one is kept however
/// busy this one is while the tests run.
fn forget_idle(server: &Server) {
    let stored = stored(server).expect("calibrated");
    calibration::save(&store(server), &with_other_work(stored, 11.5)).unwrap();
}

/// What `slug`'s reference took, marked as measured on an idle machine: one measured on a busy
/// one, as this may be, is timed again by the next run.
fn settled(server: &Server, slug: &str) -> ReferenceTime {
    let time = ReferenceTime {
        busy: false,
        ..reference_time(server, slug).expect("timed by a run")
    };
    calibration::save_reference(&store(server), slug, &time).unwrap();
    time
}

/// Whether a calibration can tell that the machine is busy; says so when a check is skipped.
fn counts_other_work() -> bool {
    let counts = std::fs::read_to_string("/proc/stat").is_ok();
    if !counts {
        eprintln!("skipped a busy machine: it cannot say what its CPUs did");
    }
    counts
}

/// Keeps one thread spinning per CPU until dropped.
struct EveryCpuBusy {
    stop: Arc<AtomicBool>,
    spinners: Vec<std::thread::JoinHandle<()>>,
}

impl EveryCpuBusy {
    fn start() -> Self {
        let stop = Arc::new(AtomicBool::new(false));
        let cpus = std::thread::available_parallelism().map_or(1, usize::from);
        let spinners = (0..cpus)
            .map(|_| {
                let stop = Arc::clone(&stop);
                std::thread::spawn(move || {
                    let mut spins = 0_u64;
                    while !stop.load(Ordering::Relaxed) {
                        spins = std::hint::black_box(spins.wrapping_add(1));
                    }
                })
            })
            .collect();
        Self { stop, spinners }
    }
}

impl Drop for EveryCpuBusy {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
        for spinner in self.spinners.drain(..) {
            let _ = spinner.join();
        }
    }
}

/// The calibration `GET /api/machine` answers.
async fn reported(server: &Server) -> Value {
    let machine = server.read("/api/machine").await;
    let fields = machine.as_object().unwrap();
    assert!(fields.contains_key("calibration"), "{machine}");
    machine["calibration"].clone()
}

fn now_ms() -> i64 {
    let since = SystemTime::now().duration_since(UNIX_EPOCH).unwrap();
    i64::try_from(since.as_millis()).unwrap()
}

fn starter_problems() -> usize {
    std::fs::read_dir(starter_pack().join("problems"))
        .unwrap()
        .count()
}

/// The `finished` event of a calibration's stream.
fn ending(events: &str) -> Value {
    let data = events
        .split("\n\n")
        .filter(|block| block.contains("event: finished"))
        .find_map(|block| block.lines().find_map(|line| line.strip_prefix("data:")))
        .unwrap_or_else(|| panic!("no end: {events}"));
    serde_json::from_str(data.trim()).unwrap()
}

#[tokio::test]
async fn the_first_start_calibrates_and_the_next_does_not_until_the_runtime_changes() {
    let _alone = alone().await;
    let Some(server) = server() else { return };
    assert_eq!(stored(&server), None);
    assert_eq!(reported(&server).await, Value::Null);
    let before = now_ms();
    assert!(start_up(&server).await, "an empty data directory");
    let measured = stored(&server).expect("kept");
    assert_eq!(measured.problems, BTreeMap::new(), "the machine alone");
    let calibration = reported(&server).await;
    assert_eq!(
        calibration["other_work"]["busy"],
        json!(measured.busy()),
        "{calibration}"
    );
    // As if the machine had been idle: a busy one is redone (the next test).
    let first = idle(measured);
    calibration::save(&store(&server), &first).unwrap();
    let calibration = reported(&server).await;
    assert_eq!(calibration["speed_factor"], first.speed_factor);
    assert_eq!(calibration["current"], true);
    assert_eq!(calibration["other_work"]["busy"], false);
    let at = calibration["calibrated_at"].as_i64().unwrap();
    assert!((before..=now_ms()).contains(&at), "{before} {at}");

    let server = server.restart();
    assert!(!start_up(&server).await, "it is current");
    assert_eq!(stored(&server), Some(first.clone()));
    assert_eq!(reported(&server).await, calibration, "kept as it was");

    // As left by another version of the bundled Python.
    let mut old = first.clone();
    old.environment.runtime = "3.11.0 (another build)".to_owned();
    old.problems = BTreeMap::new();
    calibration::save(&store(&server), &old).unwrap();
    let calibration = reported(&server).await;
    assert_eq!(calibration["speed_factor"], old.speed_factor);
    assert_eq!(calibration["current"], false, "another runtime");
    let server = server.restart();
    assert!(start_up(&server).await, "another runtime");
    let redone = stored(&server).unwrap();
    assert_eq!(redone.environment, first.environment);
    assert_eq!(redone.problems, BTreeMap::new());
    assert_eq!(reported(&server).await["current"], true);
}

#[tokio::test]
async fn a_busy_calibration_is_redone_at_the_next_start_and_never_replaces_an_idle_one() {
    let _alone = alone().await;
    let Some(server) = server() else { return };
    assert!(start_up(&server).await, "an empty data directory");
    let busy = with_other_work(stored(&server).unwrap(), 11.5);
    calibration::save(&store(&server), &busy).unwrap();
    let calibration = reported(&server).await;
    assert_eq!(calibration["current"], true);
    assert_eq!(
        calibration["other_work"],
        json!({"busy_cpus": 11.5, "cpus": 12.0, "busy": true})
    );
    let server = server.restart();
    assert!(start_up(&server).await, "made while the machine was busy");
    assert_ne!(stored(&server).unwrap().other_work, busy.other_work);

    // One made on an idle machine stays when the machine is busy for the next.
    let earlier = idle(stored(&server).unwrap());
    calibration::save(&store(&server), &earlier).unwrap();
    let answer = {
        let _busy = EveryCpuBusy::start();
        server
            .request(Method::POST, "/api/machine/calibration", None)
            .await
    };
    if !counts_other_work() {
        return;
    }
    let end = ending(&answer.text);
    assert_eq!(end["event"], "finished", "{end}");
    assert_eq!(end["outcome"], "busy", "{end}");
    assert_eq!(end["other_work"]["busy"], true, "{end}");
    assert_eq!(end["timed"], 0);
    assert!(end["speed_factor"].as_f64().unwrap() > 0.0, "{end}");
    let error = end["error"].as_str().unwrap();
    assert!(error.contains("was not kept"), "{error}");
    assert_eq!(stored(&server), Some(earlier.clone()), "kept as it was");
    assert_eq!(
        reported(&server).await["speed_factor"],
        earlier.speed_factor
    );
}

/// The first run of a problem times its reference, perhaps beside other work (#107).
#[tokio::test]
async fn a_reference_timed_on_a_busy_machine_is_timed_again_by_the_next_run() {
    let _alone = alone().await;
    let Some(server) = server() else { return };
    let slug = "two-sum";
    if counts_other_work() {
        let _busy = EveryCpuBusy::start();
        server.finish("/api/runs", slug, TWO_SUM).await;
        let first = reference_time(&server, slug).expect("kept: better than the ceiling");
        assert!(first.busy, "{first:?}");
        // Still busy: timed again, and the faster is kept.
        server.finish("/api/runs", slug, TWO_SUM).await;
        let second = reference_time(&server, slug).unwrap();
        assert!(second.busy, "{second:?}");
        assert!(second.runtime_ns <= first.runtime_ns);
    } else {
        server.finish("/api/runs", slug, TWO_SUM).await;
    }
    // As a build on every CPU could leave it. However busy this machine is, it is timed again.
    let slow = ReferenceTime {
        runtime_ns: 60_000_000_000,
        overhead_ns: 60_000_000_000,
        busy: true,
        ..settled(&server, slug)
    };
    calibration::save_reference(&store(&server), slug, &slow).unwrap();
    server.finish("/api/runs", slug, TWO_SUM).await;
    let again = reference_time(&server, slug).unwrap();
    assert!(again.runtime_ns < slow.runtime_ns / 2, "{again:?}");
    assert!(again.overhead_ns < slow.overhead_ns / 2, "{again:?}");

    // One made on an idle machine is not.
    let idle = settled(&server, slug);
    server.finish("/api/runs", slug, TWO_SUM).await;
    assert_eq!(reference_time(&server, slug), Some(idle));
}

#[tokio::test]
async fn calibrating_on_demand_reports_progress_and_takes_every_worker() {
    let _alone = alone().await;
    let Some(server) = server() else { return };
    // A run holds one of two workers; the calibration needs both, so it waits.
    let two = server
        .request(Method::PATCH, "/api/settings", Some(json!({"workers": 2})))
        .await;
    assert_eq!(two.status, StatusCode::OK, "{}", two.text);
    let run = server.queue("/api/submissions", "two-sum", ASLEEP).await;
    let all = json!({"references": "all"});
    let follow = server.request(Method::POST, "/api/machine/calibration", Some(all));
    let cancel = async {
        let deadline = Instant::now() + Duration::from_secs(20);
        while server.read("/api/machine").await["load"]["queued"] != 1 {
            assert!(Instant::now() < deadline);
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
        // Asked for the machine alone while one that does that and more waits: no second job.
        let state = server.state.clone();
        tokio::task::spawn_blocking(move || state.calibrate_if_needed())
            .await
            .unwrap();
        assert_eq!(server.read("/api/machine").await["load"]["queued"], 1);
        let path = format!("/api/runs/{run}");
        let answer = server.request(Method::DELETE, &path, None).await;
        assert_eq!(answer.status, StatusCode::NO_CONTENT);
    };
    let (answer, ()) = tokio::join!(follow, cancel);
    assert_eq!(answer.status, StatusCode::OK, "{}", answer.text);
    assert!(
        answer.headers["content-type"]
            .to_str()
            .unwrap()
            .starts_with("text/event-stream")
    );

    let events: Vec<(String, Value)> = answer
        .text
        .split("\n\n")
        .filter_map(|block| {
            let field = |name: &str| block.lines().find_map(|line| line.strip_prefix(name));
            let data = serde_json::from_str(field("data:")?.trim()).unwrap();
            Some((field("event:")?.trim().to_owned(), data))
        })
        .collect();
    for (name, data) in &events {
        assert_eq!(data["event"], name.as_str());
    }
    assert_eq!(events[0].0, "queued", "{events:?}");
    let steps: Vec<u64> = events
        .iter()
        .filter(|(name, _)| name == "progress")
        .map(|(_, data)| {
            assert_eq!(data["total"], starter_problems() + 1);
            data["done"].as_u64().unwrap()
        })
        .collect();
    assert!(!steps.is_empty(), "{events:?}");
    assert!(steps.is_sorted(), "{steps:?}");
    let (name, end) = events.last().unwrap();
    assert_eq!(name, "finished");
    assert_eq!(end["outcome"], "calibrated", "{end}");
    assert_eq!(end["timed"], starter_problems());
    assert_eq!(end["failed"], json!([]));
    assert_eq!(end["error"], Value::Null);
    assert!(end["speed_factor"].as_f64().unwrap() > 0.0);
    // Nothing was kept before it, so it is kept however busy the machine was.
    assert!(end.as_object().unwrap().contains_key("other_work"), "{end}");
    assert!(stored(&server).is_some());
    assert_eq!(reported(&server).await["speed_factor"], end["speed_factor"]);

    // The settings neither show it nor take it.
    let settings = server.read("/api/settings").await;
    let mut keys: Vec<&str> = settings
        .as_object()
        .unwrap()
        .keys()
        .map(String::as_str)
        .collect();
    keys.sort_unstable();
    assert_eq!(
        keys,
        [
            "app_text_percent",
            "code_size_px",
            "memory_budget_mb",
            "theme",
            "workers"
        ]
    );
    for key in ["calibration", "reference_time.two-sum"] {
        let answer = server
            .request(Method::PATCH, "/api/settings", Some(json!({key: 1})))
            .await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{key}");
    }
}

#[tokio::test]
async fn a_problems_first_run_after_start_up_times_its_reference_and_the_next_reuses_it() {
    let _alone = alone().await;
    let Some(server) = server() else { return };
    assert!(start_up(&server).await);
    assert_eq!(reference_time(&server, "two-sum"), None, "not at start-up");

    server.finish("/api/runs", "two-sum", TWO_SUM).await;
    let first = settled(&server, "two-sum");
    server.finish("/api/runs", "two-sum", TWO_SUM).await;
    // Another measurement would not give the same nanoseconds.
    assert_eq!(reference_time(&server, "two-sum"), Some(first.clone()));
    assert_eq!(reference_time(&server, "3sum"), None, "never run");

    // Calibrating again forgets it, so the next run times it afresh.
    forget_idle(&server);
    let answer = server
        .request(Method::POST, "/api/machine/calibration", None)
        .await;
    let end = ending(&answer.text);
    assert_eq!(end["outcome"], "calibrated", "{end}");
    assert_eq!(end["timed"], 0);
    assert_eq!(reference_time(&server, "two-sum"), None);
    server.finish("/api/runs", "two-sum", TWO_SUM).await;
    assert!(reference_time(&server, "two-sum").is_some_and(|time| time != first));
}

#[tokio::test]
async fn timing_every_reference_is_not_answered_by_a_calibration_of_the_machine_alone() {
    let _alone = alone().await;
    let Some(server) = server() else { return };
    let run = server.queue("/api/submissions", "two-sum", ASLEEP).await;
    let machine_alone = server.request(Method::POST, "/api/machine/calibration", None);
    let rest = async {
        let queued = async |count: u64| {
            let deadline = Instant::now() + Duration::from_secs(20);
            while server.read("/api/machine").await["load"]["queued"] != count {
                assert!(Instant::now() < deadline);
                tokio::time::sleep(Duration::from_millis(10)).await;
            }
        };
        queued(1).await;
        let all = server.post("/api/machine/calibration", json!({"references": "all"}));
        let cancel = async {
            // A second job, behind the first.
            queued(2).await;
            let path = format!("/api/runs/{run}");
            server.request(Method::DELETE, &path, None).await;
        };
        tokio::join!(all, cancel).0
    };
    let (machine_alone, all) = tokio::join!(machine_alone, rest);
    assert_eq!(ending(&machine_alone.text)["timed"], 0);
    let steps = format!("\"total\":{}", starter_problems() + 1);
    assert!(all.text.contains(&steps), "{}", all.text);
    // Not kept when other work kept the machine busy for it and not for the first one.
    let end = ending(&all.text);
    let timed = match end["outcome"].as_str().unwrap() {
        "busy" if end["other_work"]["busy"] == true => 0,
        _ => starter_problems(),
    };
    assert_eq!(end["timed"], timed, "{end}");
    assert_eq!(stored(&server).unwrap().problems.len(), timed);

    for body in [json!({"references": "some"}), json!({"all": true})] {
        let answer = server.post("/api/machine/calibration", body.clone()).await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{body}");
        assert_eq!(answer.code(), "invalid_body");
    }
}

#[tokio::test]
async fn a_submitted_reference_has_a_ratio_and_a_quadratic_trap_is_a_time_limit() {
    let _alone = alone().await;
    let Some(server) = server() else { return };
    // No calibration: the run times the reference itself, and keeps the time.
    let slug = "trapping-rain-water";
    assert_eq!(reference_time(&server, slug), None);
    let reference = std::fs::read_to_string(
        starter_pack()
            .join("problems")
            .join(slug)
            .join("reference.py"),
    )
    .unwrap();
    let finished = server.finish("/api/submissions", slug, &reference).await;
    assert_eq!(finished["verdict"], "accepted", "{finished}");
    let kept = settled(&server, slug);

    let id = finished["submission"].as_i64().unwrap();
    let detail = server.read(&format!("/api/submissions/{id}")).await;
    let ratio = detail["ref_ratio"].as_f64().expect("compared");
    assert!(ratio > 0.2 && ratio < 5.0, "{ratio}");
    assert_eq!(finished["ref_ratio"], detail["ref_ratio"], "{finished}");
    let listed = server.read(&format!("/api/submissions?slug={slug}")).await;
    assert_eq!(listed[0]["ref_ratio"], detail["ref_ratio"], "{listed}");

    let finished = server
        .finish("/api/submissions", slug, QUADRATIC_TRAP)
        .await;
    assert_eq!(finished["verdict"], "time_limit", "{finished}");
    assert_eq!(finished["ref_ratio"], Value::Null);
    // Far below the ten seconds of an untimed problem.
    assert!(finished["cpu_time_ns"].as_u64().unwrap_or(0) < 5_000_000_000);
    assert_eq!(reference_time(&server, slug), Some(kept), "timed once");
    let id = finished["submission"].as_i64().unwrap();
    let detail = server.read(&format!("/api/submissions/{id}")).await;
    assert_eq!(detail["ref_ratio"], Value::Null);

    // A Run is compared with nothing.
    let finished = server.finish("/api/runs", "two-sum", TWO_SUM).await;
    assert_eq!(finished["ref_ratio"], Value::Null);
    let id = finished["submission"].as_i64().unwrap();
    let detail = server.read(&format!("/api/submissions/{id}")).await;
    assert_eq!(detail["ref_ratio"], Value::Null);
}

#[tokio::test]
async fn a_changed_reference_is_timed_again() {
    let _alone = alone().await;
    let Some(server) = server() else { return };
    let created = server
        .post("/api/problems", json!({"slug": "mine"}))
        .await
        .json();
    let dir = std::path::PathBuf::from(created["path"].as_str().unwrap());
    let code = std::fs::read_to_string(dir.join("reference.py")).unwrap();

    server.finish("/api/runs", "mine", &code).await;
    let first = reference_time(&server, "mine").expect("timed");
    std::fs::write(dir.join("reference.py"), format!("{code}\n# edited\n")).unwrap();
    server.finish("/api/runs", "mine", &code).await;
    let second = reference_time(&server, "mine").expect("timed again");
    assert_ne!(first.key, second.key);
}

#[tokio::test]
async fn a_shutdown_ends_a_waiting_calibrations_stream() {
    let _alone = alone().await;
    let Some(server) = server() else { return };
    let run = server.queue("/api/submissions", "two-sum", ASLEEP).await;
    let follow = server.request(Method::POST, "/api/machine/calibration", None);
    let stop = async {
        let deadline = Instant::now() + Duration::from_secs(20);
        while server.read("/api/machine").await["load"]["queued"] != 1 {
            assert!(Instant::now() < deadline);
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
        server.state.shut_down();
    };
    let (answer, ()) = tokio::join!(follow, stop);
    assert!(
        answer.text.contains("\"outcome\":\"cancelled\""),
        "{}",
        answer.text
    );
    let events = parse_events(&server.get(&format!("/api/runs/{run}/events")).await.text);
    assert_eq!(events.last().unwrap().data["verdict"], "cancelled");
    assert_eq!(stored(&server), None);

    let answer = server
        .request(Method::POST, "/api/machine/calibration", None)
        .await;
    assert_eq!(answer.status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(answer.code(), "shutting_down");
}
