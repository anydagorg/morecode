//! A calibration made while other work keeps every CPU busy says so (#107).
//!
//! The one test here fills the machine on purpose, so it has a binary of its own: nothing else of
//! the judge's runs beside it (cargo runs test binaries one at a time).

mod pipeline_common;

use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Instant;

use morecode_judge::calibration::Calibrated;
use morecode_judge::pack;
use morecode_judge::pipeline::Control;
use pipeline_common::{judge, say};

/// Keeps one thread spinning per CPU while `work` runs, and stops them all before returning,
/// whatever `work` does.
fn with_every_cpu_busy<T>(work: impl FnOnce() -> T) -> T {
    let cpus = std::thread::available_parallelism().map_or(1, usize::from);
    let stop = AtomicBool::new(false);
    std::thread::scope(|scope| {
        for _ in 0..cpus {
            scope.spawn(|| {
                let mut spins = 0_u64;
                while !stop.load(Ordering::Relaxed) {
                    spins = std::hint::black_box(spins.wrapping_add(1));
                }
            });
        }
        // Stops the spinners even when `work` panics; the scope then joins them.
        struct Stop<'a>(&'a AtomicBool);
        impl Drop for Stop<'_> {
            fn drop(&mut self) {
                self.0.store(true, Ordering::Relaxed);
            }
        }
        let _stop = Stop(&stop);
        work()
    })
}

#[test]
fn a_calibration_made_while_every_cpu_is_busy_says_so() {
    let Some(judge) = judge("a_calibration_made_while_every_cpu_is_busy_says_so") else {
        return;
    };
    let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packs/starter");
    let problems: Vec<_> = pack::load(&dir)
        .unwrap_or_else(|diagnostics| panic!("{diagnostics:#?}"))
        .problems
        .into_iter()
        .filter(|problem| ["two-sum", "trapping-rain-water"].contains(&problem.slug.as_str()))
        .collect();
    assert_eq!(problems.len(), 2);

    let started = Instant::now();
    let Calibrated {
        calibration,
        failed,
    } = with_every_cpu_busy(|| {
        judge
            .calibrate(&problems, 1024, &Control::default(), &mut |_| {})
            .unwrap()
    });
    assert!(failed.is_empty(), "{failed:#?}");
    if std::fs::read_to_string("/proc/stat").is_err() {
        say("skipped the busy check: /proc/stat cannot say what the CPUs did");
        return;
    }
    let other = calibration
        .other_work
        .expect("/proc/stat can be read, so the other work is counted");
    say(&format!(
        "with every CPU busy: speed factor {:.3}, other work kept {:.2} of {} CPUs busy, of \
         the {:.2} its runs left, in {:.1} s",
        calibration.speed_factor,
        other.busy_cpus,
        other.cpus,
        other.room(),
        started.elapsed().as_secs_f64()
    ));
    assert!(calibration.busy(), "{other:?}");
    for (slug, time) in &calibration.problems {
        assert!(time.busy, "{slug}: {time:?}");
    }
    // Every CPU the runs did not use was busy: nearly all of the room is counted, on one CPU (where
    // the runs leave 0.4 of it) as on many.
    assert!(other.busy_cpus >= other.room() * 0.8, "{other:?}");
    let usable = std::thread::available_parallelism().map_or(1.0, |n| n.get() as f64);
    assert!(
        other.cpus >= usable && other.cpus < usable + 1.0,
        "{other:?}"
    );
}
