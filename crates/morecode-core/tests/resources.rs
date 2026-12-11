//! Machine limits: detection from fake `/proc` and cgroup trees, validation, and the settings.

use std::fs;

use morecode_core::resources::{
    FALLBACK_MEMORY_MB, Limits, LimitsError, LimitsUpdate, Machine, SaveLimitsError, load_limits,
    save_limits,
};
use morecode_core::store::{DataDir, Store};
use proptest::prelude::*;
use tempfile::TempDir;

const GB: u64 = 1024 * 1024 * 1024;

/// A fake root: `files` are (path under the root, contents).
fn tree(files: &[(&str, String)]) -> TempDir {
    let root = TempDir::new().unwrap();
    for (path, contents) in files {
        let path = root.path().join(path);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, contents).unwrap();
    }
    root
}

fn status(cpus: &str) -> (&'static str, String) {
    (
        "proc/self/status",
        format!("Name:\tmorecode\nCpus_allowed:\tff\nCpus_allowed_list:\t{cpus}\n"),
    )
}

fn meminfo(gb: u64) -> (&'static str, String) {
    (
        "proc/meminfo",
        format!(
            "MemTotal:       {} kB\nMemFree:        1024 kB\n",
            gb * 1024 * 1024
        ),
    )
}

fn own_cgroup(path: &str) -> (&'static str, String) {
    ("proc/self/cgroup", format!("0::{path}\n"))
}

fn detect(root: &TempDir) -> Machine {
    Machine::detect_at(root.path())
}

#[test]
fn a_host_without_limits_has_its_cores_and_memory() {
    let root = tree(&[
        status("0-7"),
        meminfo(16),
        own_cgroup("/user.slice/session.scope"),
        ("sys/fs/cgroup/cgroup.controllers", "cpu memory\n".into()),
    ]);
    let machine = detect(&root);
    assert_eq!(machine.cores(), 8);
    assert_eq!(machine.cpus(), &[0, 1, 2, 3, 4, 5, 6, 7]);
    assert_eq!(machine.memory_mb(), 16 * 1024);
    assert_eq!(machine.max_workers(), 8);
    assert_eq!(machine.max_memory_mb(), 14 * 1024);
    assert!(!machine.cpu_limited_by_cgroup());
    assert!(!machine.memory_limited_by_cgroup());
    assert_eq!(
        machine.default_limits(),
        Limits {
            workers: 4,
            memory_budget_mb: 4096
        }
    );
}

#[test]
fn a_container_with_a_2_gb_limit_reflects_the_limit() {
    let root = tree(&[
        status("0-15"),
        meminfo(64),
        own_cgroup("/"),
        ("sys/fs/cgroup/memory.max", format!("{}\n", 2 * GB)),
        ("sys/fs/cgroup/cpu.max", "max 100000\n".into()),
    ]);
    let machine = detect(&root);
    assert_eq!(machine.memory_mb(), 2048);
    assert!(machine.memory_limited_by_cgroup());
    // 2 GB less the 2 GB reserve is nothing; the floor is 1 GB.
    assert_eq!(machine.max_memory_mb(), 1024);
    assert_eq!(machine.default_limits().memory_budget_mb, 512);
    assert_eq!(machine.cores(), 16);
    assert!(!machine.cpu_limited_by_cgroup());
}

#[test]
fn a_container_with_a_4_gb_limit_keeps_the_reserve() {
    let root = tree(&[
        status("0-15"),
        meminfo(64),
        own_cgroup("/"),
        ("sys/fs/cgroup/memory.max", format!("{}\n", 4 * GB)),
    ]);
    assert_eq!(detect(&root).max_memory_mb(), 2048);
}

#[test]
fn a_cpu_quota_rounds_down_to_whole_cores() {
    for (cpu_max, cores) in [
        ("200000 100000", 2),
        ("250000 100000", 2),
        ("50000 100000", 1),
    ] {
        let root = tree(&[
            status("0-7"),
            meminfo(16),
            own_cgroup("/"),
            ("sys/fs/cgroup/cpu.max", format!("{cpu_max}\n")),
        ]);
        let machine = detect(&root);
        assert_eq!(machine.cores(), cores, "cpu.max {cpu_max}");
        assert_eq!(machine.cpus(), &[0, 1][..cores as usize]);
        assert!(machine.cpu_limited_by_cgroup());
        assert_eq!(machine.max_workers(), cores);
    }
}

#[test]
fn the_affinity_mask_names_the_cpus() {
    let root = tree(&[status("2-3,6"), meminfo(8)]);
    let machine = detect(&root);
    assert_eq!(machine.cpus(), &[2, 3, 6]);
    assert_eq!(machine.default_limits().workers, 1);
}

fn online(cpus: &str) -> (&'static str, String) {
    ("sys/devices/system/cpu/online", format!("{cpus}\n"))
}

#[test]
fn offline_and_hotplug_cpus_in_the_mask_do_not_count() {
    // A VM with 128 hotplug slots and 4 CPUs: the raw mask lists all 128.
    let root = tree(&[status("0-127"), online("0-3"), meminfo(16)]);
    let machine = detect(&root);
    assert_eq!(machine.cpus(), &[0, 1, 2, 3]);
    assert_eq!(machine.max_workers(), 4);

    // CPU 2 taken offline, and a cpuset of 1-5.
    let root = tree(&[status("1-5"), online("0-1,3-7"), meminfo(16)]);
    assert_eq!(detect(&root).cpus(), &[1, 3, 4, 5]);

    // Then a CPU quota keeps the lowest online ones.
    let root = tree(&[
        status("0-127"),
        online("0-3"),
        meminfo(16),
        ("sys/fs/cgroup/cpu.max", "200000 100000\n".into()),
    ]);
    assert_eq!(detect(&root).cpus(), &[0, 1]);
}

#[test]
fn an_online_list_that_misses_the_mask_entirely_is_ignored() {
    let root = tree(&[status("4-5"), online("0-1"), meminfo(16)]);
    assert_eq!(detect(&root).cpus(), &[4, 5]);
}

#[test]
fn without_a_mask_the_lowest_online_cpus_are_used() {
    let parallelism = std::thread::available_parallelism().map_or(1, |n| n.get());
    let root = tree(&[online("0-1,4-1023"), meminfo(16)]);
    let mut expected: Vec<usize> = (0..2).chain(4..1024).collect();
    expected.truncate(parallelism);
    assert_eq!(detect(&root).cpus(), &expected[..]);
}

#[test]
fn the_lowest_limit_on_the_way_up_the_cgroup_tree_counts() {
    let root = tree(&[
        status("0-7"),
        meminfo(32),
        own_cgroup("/app.slice/morecode.service"),
        (
            "sys/fs/cgroup/app.slice/memory.max",
            format!("{}\n", 8 * GB),
        ),
        (
            "sys/fs/cgroup/app.slice/morecode.service/memory.max",
            "max\n".into(),
        ),
        (
            "sys/fs/cgroup/app.slice/morecode.service/cpu.max",
            "300000 100000\n".into(),
        ),
    ]);
    let machine = detect(&root);
    assert_eq!(machine.memory_mb(), 8 * 1024);
    assert_eq!(machine.cores(), 3);
}

#[test]
fn cgroup_v1_limits_count_and_unlimited_ones_do_not() {
    let root = tree(&[
        status("0-7"),
        meminfo(16),
        (
            "sys/fs/cgroup/memory/memory.limit_in_bytes",
            format!("{}\n", 3 * GB),
        ),
        ("sys/fs/cgroup/cpu/cpu.cfs_quota_us", "200000\n".into()),
        ("sys/fs/cgroup/cpu/cpu.cfs_period_us", "100000\n".into()),
    ]);
    let machine = detect(&root);
    assert_eq!(machine.memory_mb(), 3 * 1024);
    assert_eq!(machine.cores(), 2);

    let root = tree(&[
        status("0-7"),
        meminfo(16),
        (
            "sys/fs/cgroup/memory/memory.limit_in_bytes",
            "9223372036854771712\n".into(),
        ),
        ("sys/fs/cgroup/cpu/cpu.cfs_quota_us", "-1\n".into()),
        ("sys/fs/cgroup/cpu/cpu.cfs_period_us", "100000\n".into()),
    ]);
    let machine = detect(&root);
    assert_eq!(machine.memory_mb(), 16 * 1024);
    assert_eq!(machine.cores(), 8);
    assert!(!machine.memory_limited_by_cgroup());
}

#[test]
fn missing_files_fall_back() {
    let root = tree(&[]);
    let machine = detect(&root);
    let parallelism = std::thread::available_parallelism().map_or(1, |n| n.get());
    assert_eq!(machine.cpus().len(), parallelism);
    assert_eq!(machine.memory_mb(), FALLBACK_MEMORY_MB);
}

#[test]
fn malformed_files_are_ignored() {
    let root = tree(&[
        ("proc/self/status", "Cpus_allowed_list:\tgarbage\n".into()),
        ("proc/meminfo", "MemTotal: lots\n".into()),
        own_cgroup("/../.."),
        ("sys/fs/cgroup/memory.max", "nope\n".into()),
        ("sys/fs/cgroup/cpu.max", "\n".into()),
    ]);
    let machine = detect(&root);
    assert!(machine.cores() >= 1);
    assert_eq!(machine.memory_mb(), FALLBACK_MEMORY_MB);
}

#[test]
fn the_real_machine_is_detected() {
    let machine = Machine::detect();
    assert!(machine.cores() >= 1);
    assert!(machine.max_memory_mb() >= 1);
    let defaults = machine.default_limits();
    assert_eq!(
        machine.validate(defaults, LimitsUpdate::default()),
        Ok(defaults)
    );
}

#[test]
fn workers_above_the_core_count_are_refused() {
    let machine = Machine::new(0..8, 16 * 1024);
    let current = machine.default_limits();
    let error = machine
        .validate(
            current,
            LimitsUpdate {
                workers: Some(9),
                ..LimitsUpdate::default()
            },
        )
        .unwrap_err();
    assert_eq!(
        error,
        LimitsError::Workers {
            value: 9,
            min: 1,
            max: 8
        }
    );
    assert_eq!(error.field(), "workers");
    let message = error.to_string();
    assert!(message.contains('9') && message.contains('8'), "{message}");

    for value in [0, u64::from(u32::MAX) + 1] {
        let update = LimitsUpdate {
            workers: Some(value),
            ..LimitsUpdate::default()
        };
        assert!(matches!(
            machine.validate(current, update),
            Err(LimitsError::Workers { .. })
        ));
    }
}

#[test]
fn a_memory_budget_above_the_machine_is_refused() {
    let machine = Machine::new(0..8, 16 * 1024);
    let current = machine.default_limits();
    let update = LimitsUpdate {
        memory_budget_mb: Some(15 * 1024),
        ..LimitsUpdate::default()
    };
    let error = machine.validate(current, update).unwrap_err();
    assert_eq!(
        error,
        LimitsError::MemoryBudget {
            value: 15 * 1024,
            min: 256,
            max: 14 * 1024
        }
    );
    assert_eq!(error.field(), "memory_budget_mb");
    let message = error.to_string();
    assert!(
        message.contains("15360") && message.contains("14336"),
        "{message}"
    );

    let update = LimitsUpdate {
        memory_budget_mb: Some(255),
        ..LimitsUpdate::default()
    };
    assert!(matches!(
        machine.validate(current, update),
        Err(LimitsError::MemoryBudget { .. })
    ));
}

fn store() -> (TempDir, Store) {
    let tmp = TempDir::new().unwrap();
    let store = Store::open(DataDir::new(tmp.path())).unwrap();
    (tmp, store)
}

#[test]
fn limits_are_the_defaults_until_set_and_saved_through_the_store() {
    let (_tmp, store) = store();
    let machine = Machine::new(0..8, 16 * 1024);
    assert_eq!(
        load_limits(&store, &machine).unwrap(),
        machine.default_limits()
    );

    let saved = save_limits(
        &store,
        &machine,
        LimitsUpdate {
            workers: Some(6),
            ..LimitsUpdate::default()
        },
    )
    .unwrap();
    assert_eq!(
        saved,
        Limits {
            workers: 6,
            memory_budget_mb: 4096
        }
    );
    assert_eq!(load_limits(&store, &machine).unwrap(), saved);
    assert_eq!(store.setting("workers").unwrap().as_deref(), Some("6"));
    assert_eq!(store.setting("memory_budget_mb").unwrap(), None);
}

#[test]
fn a_refused_update_writes_nothing() {
    let (_tmp, store) = store();
    let machine = Machine::new(0..8, 16 * 1024);
    let error = save_limits(
        &store,
        &machine,
        LimitsUpdate {
            workers: Some(2),
            memory_budget_mb: Some(1 << 40),
        },
    )
    .unwrap_err();
    assert!(matches!(
        error,
        SaveLimitsError::Limits(LimitsError::MemoryBudget { .. })
    ));
    assert_eq!(store.setting("workers").unwrap(), None);
    assert_eq!(store.setting("memory_budget_mb").unwrap(), None);
}

#[test]
fn stored_limits_above_a_smaller_machine_are_clamped() {
    let (_tmp, store) = store();
    let big = Machine::new(0..32, 128 * 1024);
    save_limits(
        &store,
        &big,
        LimitsUpdate {
            workers: Some(32),
            memory_budget_mb: Some(100 * 1024),
        },
    )
    .unwrap();
    let small = Machine::new(0..4, 8 * 1024);
    assert_eq!(
        load_limits(&store, &small).unwrap(),
        Limits {
            workers: 4,
            memory_budget_mb: 6 * 1024
        }
    );
}

#[test]
fn a_stored_value_that_is_not_a_number_is_the_default() {
    let (_tmp, store) = store();
    let machine = Machine::new(0..8, 16 * 1024);
    store.set_setting("workers", "\"many\"").unwrap();
    store.set_setting("memory_budget_mb", "-5").unwrap();
    assert_eq!(
        load_limits(&store, &machine).unwrap(),
        machine.default_limits()
    );
}

proptest! {
    #[test]
    fn validation_accepts_exactly_the_machines_range(
        cores in 1usize..64,
        memory_mb in 1u64..(256 * 1024),
        workers in 0u64..80,
        budget in 0u64..(300 * 1024),
    ) {
        let machine = Machine::new(0..cores, memory_mb);
        let defaults = machine.default_limits();
        prop_assert_eq!(machine.validate(defaults, LimitsUpdate::default()), Ok(defaults));
        prop_assert!(machine.max_memory_mb() <= machine.memory_mb());

        let result = machine.validate(
            defaults,
            LimitsUpdate { workers: Some(workers), memory_budget_mb: Some(budget) },
        );
        let workers_ok = workers >= 1 && workers <= cores as u64;
        let budget_ok = budget >= machine.min_memory_mb() && budget <= machine.max_memory_mb();
        match result {
            Ok(limits) => {
                prop_assert!(workers_ok && budget_ok);
                prop_assert_eq!(u64::from(limits.workers), workers);
                prop_assert_eq!(limits.memory_budget_mb, budget);
            }
            Err(LimitsError::Workers { value, max, .. }) => {
                prop_assert!(!workers_ok);
                prop_assert_eq!((value, max), (workers, machine.max_workers()));
            }
            Err(LimitsError::MemoryBudget { value, max, .. }) => {
                prop_assert!(workers_ok && !budget_ok);
                prop_assert_eq!((value, max), (budget, machine.max_memory_mb()));
            }
        }
    }

    #[test]
    fn slots_hold_at_least_the_memory_and_never_more_than_the_budget(
        workers in 1u32..64,
        budget in 1u64..(64 * 1024),
        memory in 0u64..(64 * 1024),
    ) {
        let limits = Limits { workers, memory_budget_mb: budget };
        let slots = limits.slots_for(memory);
        prop_assert!(slots >= 1);
        prop_assert_eq!(slots > u64::from(workers), memory > budget);
        prop_assert!(limits.memory_of_slots(slots) >= memory);
        if slots > 1 {
            prop_assert!(limits.memory_of_slots(slots - 1) < memory, "no slot is wasted");
        }
        if slots <= u64::from(workers) {
            prop_assert!(limits.memory_of_slots(slots) <= budget);
        }
    }
}

#[test]
fn runs_are_pinned_only_when_a_cpuset_set_cpus_aside_and_never_under_a_quota() {
    let cpuset = tree(&[status("2-3"), online("0-7"), meminfo(8)]);
    assert!(detect(&cpuset).pins_runs());

    let whole_machine = tree(&[status("0-7"), online("0-7"), meminfo(8)]);
    assert!(!detect(&whole_machine).pins_runs());

    // A VM's hotplug slots in the raw mask set nothing aside.
    let hotplug = tree(&[status("0-127"), online("0-3"), meminfo(8)]);
    assert!(!detect(&hotplug).pins_runs());

    let quota = tree(&[
        status("2-5"),
        online("0-7"),
        meminfo(8),
        own_cgroup("/"),
        ("sys/fs/cgroup/cpu.max", "200000 100000\n".into()),
    ]);
    assert!(detect(&quota).cpus_narrowed_by_affinity());
    assert!(!detect(&quota).pins_runs());
}
