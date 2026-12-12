//! What a calibration measured survives the store (no Python runs here).

use std::collections::BTreeMap;
use std::sync::Arc;

use morecode_core::calibration::{self, CALIBRATION_KEY, REFERENCE_KEY_PREFIX};
use morecode_core::store::{Clock, DataDir, Date, ManualClock, Store};
use morecode_judge::calibration::{Calibration, Environment, OtherWork, ReferenceTime};

fn store() -> (tempfile::TempDir, Store) {
    let tmp = tempfile::TempDir::new().unwrap();
    let store = Store::open(DataDir::new(tmp.path())).unwrap();
    (tmp, store)
}

fn time(runtime_ns: u64) -> ReferenceTime {
    ReferenceTime {
        key: format!("key-{runtime_ns}"),
        runtime_ns,
        overhead_ns: 30_000_000,
        busy: false,
    }
}

fn measured(speed_factor: f64, problems: &[(&str, u64)]) -> Calibration {
    Calibration {
        environment: Environment {
            format: 1,
            runtime: "3.12.16 (main)".to_owned(),
            cpu: "x86_64 A CPU".to_owned(),
            sandbox: "rlimits".to_owned(),
        },
        benchmark_ns: 150_000_000,
        speed_factor,
        problems: problems
            .iter()
            .map(|&(slug, ns)| (slug.to_owned(), time(ns)))
            .collect::<BTreeMap<_, _>>(),
        other_work: None,
    }
}

#[test]
fn a_calibration_is_stored_and_replaced() {
    let (_tmp, store) = store();
    assert_eq!(calibration::load(&store).unwrap(), None);

    let first = measured(1.0, &[("two-sum", 10), ("3sum", 20)]);
    calibration::save(&store, &first).unwrap();
    assert_eq!(calibration::load(&store).unwrap(), Some(first));

    // A newer one replaces everything: a time it does not have is forgotten, so that problem is
    // timed again.
    store.set_setting("workers", "2").unwrap();
    let second = measured(1.25, &[("two-sum", 11)]);
    calibration::save(&store, &second).unwrap();
    assert_eq!(calibration::load(&store).unwrap(), Some(second));
    assert_eq!(calibration::reference(&store, "3sum").unwrap(), None);

    // One of the machine alone leaves no time at all, and no other setting is touched.
    calibration::save_reference(&store, "my-problem", &time(99)).unwrap();
    calibration::save(&store, &measured(1.5, &[])).unwrap();
    assert_eq!(calibration::reference(&store, "two-sum").unwrap(), None);
    assert_eq!(calibration::reference(&store, "my-problem").unwrap(), None);
    assert_eq!(store.setting("workers").unwrap().as_deref(), Some("2"));
}

#[test]
fn what_other_work_did_is_kept_with_the_calibration() {
    let (_tmp, store) = store();
    let busy = Calibration {
        other_work: Some(OtherWork {
            busy_cpus: 11.5,
            cpus: 12.0,
            own_cpus: 0.65,
        }),
        ..measured(0.7, &[("two-sum", 10)])
    };
    calibration::save(&store, &busy).unwrap();
    let loaded = calibration::load(&store).unwrap().unwrap();
    assert!(loaded.busy());
    assert_eq!(loaded, busy);
    let (latest, _) = calibration::latest(&store).unwrap().unwrap();
    assert!(latest.busy());
}

#[test]
fn one_reference_time_is_added_on_its_own() {
    let (_tmp, store) = store();
    calibration::save(&store, &measured(1.0, &[("two-sum", 10)])).unwrap();
    calibration::save_reference(&store, "my-problem", &time(99)).unwrap();
    let loaded = calibration::load(&store).unwrap().unwrap();
    assert_eq!(loaded.problems.len(), 2);
    assert_eq!(loaded.problems["my-problem"], time(99));
}

#[test]
fn the_latest_calibration_says_when_it_was_kept() {
    let tmp = tempfile::TempDir::new().unwrap();
    let clock = Arc::new(ManualClock::at(Date::new(2026, 12, 10).unwrap()));
    let store = Store::open_with_clock(DataDir::new(tmp.path()), clock.clone()).unwrap();
    assert_eq!(calibration::latest(&store).unwrap(), None);

    calibration::save(&store, &measured(1.0, &[("two-sum", 10)])).unwrap();
    let kept = clock.now_ms();
    assert_eq!(
        calibration::latest(&store).unwrap(),
        Some((measured(1.0, &[]), kept)),
        "the machine's part only"
    );

    // A problem timed later is not a calibration of the machine.
    clock.advance_days(1);
    calibration::save_reference(&store, "my-problem", &time(99)).unwrap();
    assert_eq!(calibration::latest(&store).unwrap().unwrap().1, kept);

    calibration::save(&store, &measured(1.5, &[])).unwrap();
    let (latest, at) = calibration::latest(&store).unwrap().unwrap();
    assert_eq!((latest.speed_factor, at), (1.5, clock.now_ms()));
    assert!(at > kept);

    store.set_setting(CALIBRATION_KEY, "1.5").unwrap();
    assert_eq!(calibration::latest(&store).unwrap(), None);
}

#[test]
fn what_cannot_be_read_is_as_if_it_were_not_there() {
    let (_tmp, store) = store();
    calibration::save(&store, &measured(1.0, &[("two-sum", 10), ("3sum", 20)])).unwrap();
    store
        .set_setting(&format!("{REFERENCE_KEY_PREFIX}3sum"), "{\"ns\":1}")
        .unwrap();
    let loaded = calibration::load(&store).unwrap().unwrap();
    assert_eq!(loaded.problems.keys().collect::<Vec<_>>(), ["two-sum"]);

    store.set_setting(CALIBRATION_KEY, "1.5").unwrap();
    assert_eq!(calibration::load(&store).unwrap(), None);
}
