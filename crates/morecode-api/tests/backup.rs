//! The server's daily backup, with a clock the test moves. One test only: `serve` stops on
//! `SIGTERM`, which here goes to this whole test process.
//!
//! Skipped without the bundled runtime, as the other server tests are.

use std::path::Path;
use std::process::Command;
use std::sync::{Arc, mpsc};
use std::thread;
use std::time::{Duration, Instant};

use morecode_api::server::{Config, Timing, serve_with};
use morecode_core::store::{Date, ManualClock};
use morecode_judge::Judge;
use morecode_judge::runtime::Runtime;
use morecode_judge::sandbox::Sandbox;
use tempfile::TempDir;

fn wait_for(path: &Path) {
    let deadline = Instant::now() + Duration::from_secs(30);
    while !path.exists() {
        assert!(Instant::now() < deadline, "no {}", path.display());
        thread::sleep(Duration::from_millis(10));
    }
}

#[test]
fn the_server_backs_up_at_start_up_and_again_when_the_date_changes() {
    let runtime = match Runtime::resolve() {
        Ok(runtime) => runtime,
        Err(error) => {
            assert!(
                std::env::var_os("MORECODE_REQUIRE_SANDBOX").is_none_or(|v| v.is_empty()),
                "{error}"
            );
            eprintln!("skipped: {error}");
            return;
        }
    };
    let judge = Arc::new(Judge::new(Sandbox::detect(), runtime));
    let data = TempDir::new().unwrap();
    let backups = data.path().join("backups");
    // Left by a backup of a process that no longer runs: above the kernel's highest id.
    std::fs::create_dir(&backups).unwrap();
    let left = backups.join(format!("morecode-{}-0.partial", u32::MAX));
    std::fs::write(&left, "half a copy").unwrap();

    // One second before midnight.
    let clock = Arc::new(ManualClock::at(Date::new(2026, 12, 11).unwrap()));
    clock.advance(-1000);
    let timing = Timing {
        clock: clock.clone(),
        backup_check: Duration::from_millis(20),
    };
    let config = Config::local(data.path().to_owned());
    let (ready, started) = mpsc::channel();
    let server = thread::spawn(move || {
        serve_with(config, judge, timing, move |info| {
            ready.send(info.pid).unwrap();
        })
    });
    let pid = started
        .recv_timeout(Duration::from_secs(60))
        .expect("the server starts");

    let today = backups.join("morecode-2026-12-10.db");
    let tomorrow = backups.join("morecode-2026-12-11.db");
    wait_for(&today);
    assert!(!left.exists(), "the stale partial is removed first");
    assert!(!tomorrow.exists());
    clock.advance(1000);
    wait_for(&tomorrow);
    assert!(today.exists());

    let kill = Command::new("kill")
        .args(["-TERM", &pid.to_string()])
        .status()
        .unwrap();
    assert!(kill.success());
    server.join().unwrap().unwrap();
}
