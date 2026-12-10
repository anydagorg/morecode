//! What a calibration measured survives the store (no Python runs here).

use std::collections::BTreeMap;

use morecode_core::calibration::{self, CALIBRATION_KEY, REFERENCE_KEY_PREFIX};
use morecode_core::store::{DataDir, Store};
use morecode_judge::calibration::{Calibration, Environment, ReferenceTime};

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
    }
}

#[test]
fn a_calibration_is_stored_and_replaced() {
    let (_tmp, store) = store();
    assert_eq!(calibration::load(&store).unwrap(), None);

    let first = measured(1.0, &[("two-sum", 10), ("3sum", 20)]);
    calibration::save(&store, &first).unwrap();
    assert_eq!(calibration::load(&store).unwrap(), Some(first));

    // A newer one replaces the machine's part and the times it has; the others stay.
    let second = measured(1.25, &[("two-sum", 11)]);
    calibration::save(&store, &second).unwrap();
    let loaded = calibration::load(&store).unwrap().unwrap();
    assert_eq!(loaded.speed_factor, 1.25);
    assert_eq!(loaded.problems["two-sum"], time(11));
    assert_eq!(loaded.problems["3sum"], time(20));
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
