//! What the machine has, and the run limits the user sets within it (D8).
//!
//! [`Machine::detect`] reads the cores and memory this process may use: the CPU affinity mask
//! (only the CPUs that are online) and `/proc/meminfo`, each further limited by cgroup quotas (`cpu.max` and `memory.max` in
//! cgroup v2, `cpu.cfs_quota_us` and `memory.limit_in_bytes` in cgroup v1), so that inside a
//! container the container's limits count, not the host's. [`Machine::detect_at`] reads the same
//! files under another root, which is how the tests use fake `/proc` and `/sys/fs/cgroup` trees.
//!
//! The user's [`Limits`] (settings `workers` and `memory_budget_mb`) can never exceed
//! [`Machine::max_workers`] and [`Machine::max_memory_mb`]: [`Machine::validate`] refuses higher
//! values with a [`LimitsError`] naming the field, the value and the range, which every door (API,
//! CLI, MCP) shows as is. [`load_limits`] and [`save_limits`] keep them in the store.
//!
//! Memory is counted in MB of 1024 × 1024 bytes throughout.

use std::fs;
use std::path::{Path, PathBuf};
use std::thread;

use crate::store::{Store, StoreError};

/// Memory kept for the system and MoreCode itself: [`Machine::max_memory_mb`] is the machine's
/// memory minus this.
pub const SYSTEM_RESERVE_MB: u64 = 2048;

/// The least [`Machine::max_memory_mb`] can be, the reserve notwithstanding, unless the machine
/// has less than this in all.
pub const MIN_MAX_MEMORY_MB: u64 = 1024;

/// The smallest memory budget: what the largest problem of the bundled packs needs. Lower only on a machine
/// whose [`Machine::max_memory_mb`] is lower.
pub const MIN_MEMORY_BUDGET_MB: u64 = 512;

/// The memory assumed when `/proc/meminfo` cannot be read and no cgroup sets a limit.
pub const FALLBACK_MEMORY_MB: u64 = 1024;

/// The settings key of [`Limits::workers`].
pub const WORKERS_KEY: &str = "workers";

/// The settings key of [`Limits::memory_budget_mb`].
pub const MEMORY_BUDGET_KEY: &str = "memory_budget_mb";

const MB: u64 = 1024 * 1024;

/// The cores and memory this process may use.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Machine {
    cpus: Vec<usize>,
    memory_mb: u64,
    cpu_limited_by_cgroup: bool,
    memory_limited_by_cgroup: bool,
    cpus_narrowed_by_affinity: bool,
}

impl Machine {
    /// Detect this machine's resources from `/`.
    pub fn detect() -> Self {
        Self::detect_at(Path::new("/"))
    }

    /// Detect the resources described by the files under `root` (`root/proc/self/status`,
    /// `root/sys/devices/system/cpu/online`, `root/proc/self/cgroup`, `root/proc/meminfo`,
    /// `root/sys/fs/cgroup/…`). Missing or unreadable files are skipped: no affinity list falls
    /// back to [`std::thread::available_parallelism`] (that many CPUs, the lowest online ids), no
    /// online list to every CPU in the mask, no `MemTotal` to [`FALLBACK_MEMORY_MB`], no cgroup
    /// file to no limit.
    pub fn detect_at(root: &Path) -> Self {
        // `Cpus_allowed_list` is the raw mask: unlike `sched_getaffinity` it keeps CPUs that are
        // offline or only possible (a VM's hotplug slots), so it is narrowed to the online ones.
        let online = read(root, "sys/devices/system/cpu/online")
            .and_then(|list| parse_cpu_list(list.trim()));
        let mask = read(root, "proc/self/status").and_then(|status| {
            status.lines().find_map(|line| {
                line.strip_prefix("Cpus_allowed_list:")
                    .and_then(|list| parse_cpu_list(list.trim()))
            })
        });
        let cpus_narrowed_by_affinity =
            mask.as_ref()
                .zip(online.as_ref())
                .is_some_and(|(mask, online)| {
                    let allowed = online.iter().filter(|cpu| mask.contains(cpu)).count();
                    allowed > 0 && allowed < online.len()
                });
        let mut cpus = match (mask, online) {
            (Some(mask), Some(online)) => {
                let both: Vec<usize> = mask
                    .iter()
                    .copied()
                    .filter(|cpu| online.binary_search(cpu).is_ok())
                    .collect();
                // No overlap means one of the files is wrong; the mask is the safer guess.
                if both.is_empty() { mask } else { both }
            }
            (Some(mask), None) => mask,
            (None, online) => {
                let n = thread::available_parallelism().map_or(1, |n| n.get());
                match online {
                    Some(mut online) if online.len() >= n => {
                        online.truncate(n);
                        online
                    }
                    _ => (0..n).collect(),
                }
            }
        };

        let cgroups = cgroup_dirs(root);
        let cpu_quota = cgroups
            .iter()
            .filter_map(|dir| read_path(&dir.join("cpu.max")).and_then(|t| parse_cpu_max(&t)))
            .chain(cgroup_v1_cpu_quota(root))
            .min();
        let cpu_limited_by_cgroup = cpu_quota.is_some_and(|quota| quota < cpus.len());
        if let Some(quota) = cpu_quota {
            cpus.truncate(quota.max(1));
        }

        let mem_total = read(root, "proc/meminfo").and_then(|info| parse_mem_total_mb(&info));
        let mem_limit = cgroups
            .iter()
            .filter_map(|dir| {
                read_path(&dir.join("memory.max")).and_then(|t| parse_memory_max_mb(&t))
            })
            .chain(
                read(root, "sys/fs/cgroup/memory/memory.limit_in_bytes")
                    .and_then(|t| parse_memory_max_mb(&t)),
            )
            .min();
        let (memory_mb, memory_limited_by_cgroup) = match (mem_total, mem_limit) {
            (Some(total), Some(limit)) if limit < total => (limit, true),
            (Some(total), _) => (total, false),
            (None, Some(limit)) => (limit, true),
            (None, None) => (FALLBACK_MEMORY_MB, false),
        };

        Self {
            cpus,
            memory_mb: memory_mb.max(1),
            cpu_limited_by_cgroup,
            memory_limited_by_cgroup,
            cpus_narrowed_by_affinity,
        }
    }

    /// A machine with these CPU ids and this much memory, as if detected. An empty `cpus` is
    /// taken as one CPU, id 0; repeated ids count once.
    pub fn new(cpus: impl IntoIterator<Item = usize>, memory_mb: u64) -> Self {
        let mut cpus: Vec<usize> = cpus.into_iter().collect();
        cpus.sort_unstable();
        cpus.dedup();
        if cpus.is_empty() {
            cpus.push(0);
        }
        Self {
            cpus,
            memory_mb: memory_mb.max(1),
            cpu_limited_by_cgroup: false,
            memory_limited_by_cgroup: false,
            cpus_narrowed_by_affinity: false,
        }
    }

    /// The ids of the CPUs runs may be pinned to, lowest first; as many as [`Self::cores`].
    pub fn cpus(&self) -> &[usize] {
        &self.cpus
    }

    /// How many cores this process may use: the affinity mask, limited by any cgroup CPU quota.
    pub fn cores(&self) -> u32 {
        u32::try_from(self.cpus.len()).unwrap_or(u32::MAX)
    }

    /// The memory this process may use, in MB: `MemTotal`, limited by any cgroup memory limit.
    pub fn memory_mb(&self) -> u64 {
        self.memory_mb
    }

    /// Whether a cgroup CPU quota (a container's `--cpus`) lowered [`Self::cores`].
    pub fn cpu_limited_by_cgroup(&self) -> bool {
        self.cpu_limited_by_cgroup
    }

    /// Whether the affinity mask (a container's cpuset) leaves out some of the online CPUs, so
    /// that [`Self::cpus`] are CPUs set aside for this process rather than the lowest of all.
    pub fn cpus_narrowed_by_affinity(&self) -> bool {
        self.cpus_narrowed_by_affinity
    }

    /// Whether a run should be pinned to the cores the scheduler gives it: only when a cpuset set
    /// CPUs aside, and never under a CPU quota, where every container sees the same lowest ids.
    pub fn pins_runs(&self) -> bool {
        self.cpus_narrowed_by_affinity && !self.cpu_limited_by_cgroup
    }

    /// Whether a cgroup memory limit (a container's `--memory`) lowered [`Self::memory_mb`].
    pub fn memory_limited_by_cgroup(&self) -> bool {
        self.memory_limited_by_cgroup
    }

    /// The most `workers` can be: one per core.
    pub fn max_workers(&self) -> u32 {
        self.cores()
    }

    /// The most `memory_budget_mb` can be: the memory less [`SYSTEM_RESERVE_MB`], but at least
    /// [`MIN_MAX_MEMORY_MB`] (or all of it, on a machine with less).
    pub fn max_memory_mb(&self) -> u64 {
        self.memory_mb
            .saturating_sub(SYSTEM_RESERVE_MB)
            .max(MIN_MAX_MEMORY_MB.min(self.memory_mb))
    }

    /// The least `memory_budget_mb` can be: [`MIN_MEMORY_BUDGET_MB`], or
    /// [`Self::max_memory_mb`] if that is lower.
    pub fn min_memory_mb(&self) -> u64 {
        MIN_MEMORY_BUDGET_MB.min(self.max_memory_mb())
    }

    /// The limits used until the user sets their own: half the cores (at least 1) and a quarter
    /// of the memory (within [`Self::min_memory_mb`] and [`Self::max_memory_mb`]).
    pub fn default_limits(&self) -> Limits {
        Limits {
            workers: (self.cores() / 2).max(1),
            memory_budget_mb: (self.memory_mb / 4)
                .clamp(self.min_memory_mb(), self.max_memory_mb()),
        }
    }

    /// Apply `update` to `current` and check the result fits this machine. Both fields are
    /// checked, `workers` first; nothing changes on an error.
    pub fn validate(&self, current: Limits, update: LimitsUpdate) -> Result<Limits, LimitsError> {
        let workers = match update.workers {
            None => current.workers,
            Some(value) => match u32::try_from(value) {
                Ok(w) if (1..=self.max_workers()).contains(&w) => w,
                _ => {
                    return Err(LimitsError::Workers {
                        value,
                        min: 1,
                        max: self.max_workers(),
                    });
                }
            },
        };
        let memory_budget_mb = match update.memory_budget_mb {
            None => current.memory_budget_mb,
            Some(value) if (self.min_memory_mb()..=self.max_memory_mb()).contains(&value) => value,
            Some(value) => {
                return Err(LimitsError::MemoryBudget {
                    value,
                    min: self.min_memory_mb(),
                    max: self.max_memory_mb(),
                });
            }
        };
        Ok(Limits {
            workers,
            memory_budget_mb,
        })
    }

    /// `limits` brought within this machine: each value clamped to its range. For values stored
    /// on a bigger machine, or before a container's limits were lowered.
    pub fn clamp(&self, limits: Limits) -> Limits {
        Limits {
            workers: limits.workers.clamp(1, self.max_workers()),
            memory_budget_mb: limits
                .memory_budget_mb
                .clamp(self.min_memory_mb(), self.max_memory_mb()),
        }
    }
}

/// How many runs may go at once, and how much memory they may hold between them.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Limits {
    /// Workers: a run takes at least one, and runs start only while workers are free.
    pub workers: u32,
    /// The memory all running runs may reserve together, in MB.
    pub memory_budget_mb: u64,
}

impl Limits {
    /// The worker slots a run needing `memory_mb` takes: each worker brings
    /// `memory_budget_mb / workers` of memory, so this is
    /// `ceil(memory_mb / (memory_budget_mb / workers))`, at least 1. More than
    /// [`Self::workers`] exactly when `memory_mb` exceeds the budget: such a run can never start.
    pub fn slots_for(&self, memory_mb: u64) -> u64 {
        let workers = u128::from(self.workers.max(1));
        let budget = u128::from(self.memory_budget_mb.max(1));
        let slots = (u128::from(memory_mb) * workers).div_ceil(budget).max(1);
        u64::try_from(slots).unwrap_or(u64::MAX)
    }

    /// The memory `slots` worker slots hold, in MB: `slots × memory_budget_mb / workers`,
    /// rounded down. At least the `memory_mb` that [`Self::slots_for`] gave `slots` for, and at
    /// most the budget when `slots ≤ workers`.
    pub fn memory_of_slots(&self, slots: u64) -> u64 {
        let workers = u128::from(self.workers.max(1));
        let reserved = u128::from(slots) * u128::from(self.memory_budget_mb) / workers;
        u64::try_from(reserved).unwrap_or(u64::MAX)
    }
}

/// A change to some of the [`Limits`]; `None` keeps the current value. Values are `u64` so a
/// door can pass on whatever number the user typed and get it back in the error.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct LimitsUpdate {
    /// The new [`Limits::workers`].
    pub workers: Option<u64>,
    /// The new [`Limits::memory_budget_mb`].
    pub memory_budget_mb: Option<u64>,
}

/// A limit the machine cannot give. The API answers it with HTTP 422; the CLI and MCP show the
/// message as is.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum LimitsError {
    /// `workers` is 0 or above the cores this process may use.
    #[error("workers must be from {min} to {max} (the cores this machine has), not {value}")]
    Workers { value: u64, min: u32, max: u32 },

    /// `memory_budget_mb` is below the smallest budget or above the memory this machine can
    /// spare.
    #[error(
        "memory_budget_mb must be from {min} to {max} MB (this machine's memory less a reserve \
         for the system), not {value}"
    )]
    MemoryBudget { value: u64, min: u64, max: u64 },
}

impl LimitsError {
    /// The settings key the error is about.
    pub fn field(&self) -> &'static str {
        match self {
            Self::Workers { .. } => WORKERS_KEY,
            Self::MemoryBudget { .. } => MEMORY_BUDGET_KEY,
        }
    }
}

/// Why [`save_limits`] did not save.
#[derive(Debug, thiserror::Error)]
pub enum SaveLimitsError {
    /// A value does not fit the machine; nothing was written.
    #[error(transparent)]
    Limits(#[from] LimitsError),

    /// The store failed.
    #[error(transparent)]
    Store(#[from] StoreError),
}

/// The limits in the store, each brought within `machine` ([`Machine::clamp`]). A value that is
/// not set, or not a whole number, is the machine's default.
pub fn load_limits(store: &Store, machine: &Machine) -> Result<Limits, StoreError> {
    let defaults = machine.default_limits();
    let number = |key| -> Result<Option<u64>, StoreError> {
        Ok(store
            .setting(key)?
            .and_then(|json| serde_json::from_str::<u64>(&json).ok()))
    };
    let workers =
        number(WORKERS_KEY)?.map_or(defaults.workers, |w| u32::try_from(w).unwrap_or(u32::MAX));
    let memory_budget_mb = number(MEMORY_BUDGET_KEY)?.unwrap_or(defaults.memory_budget_mb);
    Ok(machine.clamp(Limits {
        workers,
        memory_budget_mb,
    }))
}

/// Validate `update` against `machine` and the stored limits, then store the fields it sets,
/// both or neither. Returns the limits now in force. To store and apply them as one step, which
/// is safe when two updates come at once, use [`crate::scheduler::Scheduler::save_limits`]:
/// calling this and then [`crate::scheduler::Scheduler::set_limits`] from two threads at once
/// can leave the scheduler on the limits that were stored first.
pub fn save_limits(
    store: &Store,
    machine: &Machine,
    update: LimitsUpdate,
) -> Result<Limits, SaveLimitsError> {
    let limits = machine.validate(load_limits(store, machine)?, update)?;
    let workers = limits.workers.to_string();
    let memory = limits.memory_budget_mb.to_string();
    let mut values = Vec::with_capacity(2);
    if update.workers.is_some() {
        values.push((WORKERS_KEY, workers.as_str()));
    }
    if update.memory_budget_mb.is_some() {
        values.push((MEMORY_BUDGET_KEY, memory.as_str()));
    }
    store.set_settings(&values)?;
    Ok(limits)
}

fn read(root: &Path, relative: &str) -> Option<String> {
    read_path(&root.join(relative))
}

fn read_path(path: &Path) -> Option<String> {
    fs::read_to_string(path).ok()
}

/// The cgroup v2 directories whose limits apply to this process: its own cgroup (from
/// `/proc/self/cgroup`, line `0::<path>`) and every parent up to the mount point. Inside a
/// container with a cgroup namespace the path is `/`, so this is the mount point alone.
fn cgroup_dirs(root: &Path) -> Vec<PathBuf> {
    let mount = root.join("sys/fs/cgroup");
    let own = read(root, "proc/self/cgroup")
        .and_then(|text| {
            text.lines()
                .find_map(|line| line.strip_prefix("0::").map(str::to_owned))
        })
        .unwrap_or_default();
    let mut dirs = vec![mount.clone()];
    let mut dir = mount;
    for part in own.trim().split('/') {
        if part.is_empty() || part == "." || part == ".." || part.contains(' ') {
            continue;
        }
        dir = dir.join(part);
        dirs.push(dir.clone());
    }
    dirs
}

/// The whole cores a cgroup v1 CPU quota allows, if one is set.
fn cgroup_v1_cpu_quota(root: &Path) -> Option<usize> {
    let quota: i64 = read(root, "sys/fs/cgroup/cpu/cpu.cfs_quota_us")?
        .trim()
        .parse()
        .ok()?;
    let period: i64 = read(root, "sys/fs/cgroup/cpu/cpu.cfs_period_us")?
        .trim()
        .parse()
        .ok()?;
    if quota <= 0 || period <= 0 {
        return None;
    }
    usize::try_from((quota / period).max(1)).ok()
}

/// A CPU list such as `0-3,8,10-11`; `None` if malformed or empty.
fn parse_cpu_list(text: &str) -> Option<Vec<usize>> {
    let mut cpus = Vec::new();
    for part in text.split(',').map(str::trim).filter(|p| !p.is_empty()) {
        match part.split_once('-') {
            Some((lo, hi)) => {
                let (lo, hi): (usize, usize) = (lo.trim().parse().ok()?, hi.trim().parse().ok()?);
                if lo > hi || hi - lo > 1 << 16 {
                    return None;
                }
                cpus.extend(lo..=hi);
            }
            None => cpus.push(part.parse().ok()?),
        }
    }
    cpus.sort_unstable();
    cpus.dedup();
    (!cpus.is_empty()).then_some(cpus)
}

/// `cpu.max` (`<quota> <period>` or `max <period>`) as whole cores, rounded down, at least 1.
fn parse_cpu_max(text: &str) -> Option<usize> {
    let mut fields = text.split_whitespace();
    let quota: u64 = fields.next()?.parse().ok()?;
    let period: u64 = fields.next().map_or(Some(100_000), |p| p.parse().ok())?;
    if period == 0 {
        return None;
    }
    usize::try_from((quota / period).max(1)).ok()
}

/// `memory.max` (bytes, or `max`) or v1 `memory.limit_in_bytes`, in MB rounded down.
fn parse_memory_max_mb(text: &str) -> Option<u64> {
    let bytes: u64 = text.trim().parse().ok()?;
    Some(bytes / MB)
}

/// `MemTotal:  16303756 kB` from `/proc/meminfo`, in MB.
fn parse_mem_total_mb(text: &str) -> Option<u64> {
    let line = text.lines().find_map(|l| l.strip_prefix("MemTotal:"))?;
    let kb: u64 = line.split_whitespace().next()?.parse().ok()?;
    Some(kb / 1024)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_cpu_lists() {
        assert_eq!(parse_cpu_list("0-3"), Some(vec![0, 1, 2, 3]));
        assert_eq!(parse_cpu_list("0-1,4,6-7"), Some(vec![0, 1, 4, 6, 7]));
        assert_eq!(parse_cpu_list("5"), Some(vec![5]));
        assert_eq!(parse_cpu_list(""), None);
        assert_eq!(parse_cpu_list("3-1"), None);
        assert_eq!(parse_cpu_list("a"), None);
    }

    #[test]
    fn parses_cpu_max() {
        assert_eq!(parse_cpu_max("max 100000\n"), None);
        assert_eq!(parse_cpu_max("200000 100000\n"), Some(2));
        assert_eq!(parse_cpu_max("150000 100000"), Some(1));
        assert_eq!(parse_cpu_max("50000 100000"), Some(1));
        assert_eq!(parse_cpu_max("100000 0"), None);
    }

    #[test]
    fn parses_memory() {
        assert_eq!(parse_memory_max_mb("max\n"), None);
        assert_eq!(parse_memory_max_mb("2147483648\n"), Some(2048));
        assert_eq!(
            parse_mem_total_mb("MemTotal:       16303756 kB\nMemFree: 1 kB\n"),
            Some(15921)
        );
    }

    #[test]
    fn max_memory_keeps_a_reserve_but_at_least_a_gigabyte() {
        assert_eq!(Machine::new([0], 16384).max_memory_mb(), 14336);
        assert_eq!(Machine::new([0], 4096).max_memory_mb(), 2048);
        assert_eq!(Machine::new([0], 3000).max_memory_mb(), 1024);
        assert_eq!(Machine::new([0], 2048).max_memory_mb(), 1024);
        assert_eq!(Machine::new([0], 512).max_memory_mb(), 512);
    }

    #[test]
    fn slots_cover_the_memory_and_fit_the_budget() {
        let limits = Limits {
            workers: 4,
            memory_budget_mb: 1000,
        };
        assert_eq!(limits.slots_for(0), 1);
        assert_eq!(limits.slots_for(250), 1);
        assert_eq!(limits.slots_for(251), 2);
        assert_eq!(limits.slots_for(1000), 4);
        assert_eq!(limits.slots_for(1001), 5);
        assert_eq!(limits.memory_of_slots(2), 500);
        assert_eq!(limits.memory_of_slots(4), 1000);
    }
}
