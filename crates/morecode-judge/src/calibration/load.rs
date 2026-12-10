//! Other work beside a calibration: how many of the CPUs MoreCode may use something else kept busy
//! while its timed runs ran. See `docs/architecture/judge.md`, "On a busy machine".

use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

/// A calibration was made on a busy machine when other work kept more than this share of the room
/// its own runs left busy ([`OtherWork::share`]), and more than [`BUSY_FLOOR`] CPUs.
pub const BUSY_SHARE: f64 = 0.6;

/// However small the room, other work under this many CPUs never makes a machine busy. On one CPU,
/// the rest of the system and the sandbox's own helpers take 0.12 to 0.16 of it, which in a
/// container, where the runs keep it busy longer, is most of the room; a busy loop beside them
/// takes 0.27 to 0.41.
pub const BUSY_FLOOR: f64 = 0.2;

/// A calibration was made beside noticeable other work when the machine was busy, or other work
/// kept more than this share of the room busy and more than [`LOADED_FLOOR`] CPUs. It is then not
/// kept in place of one made on an idle machine that it reads markedly slower than
/// ([`MARKEDLY_SLOWER`](super::MARKEDLY_SLOWER)).
pub const LOADED_SHARE: f64 = 0.25;

/// Other work under this many CPUs is not noticeable ([`BUSY_FLOOR`] says what one CPU counts).
pub const LOADED_FLOOR: f64 = 0.25;

/// What other work did while a calibration measured.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct OtherWork {
    /// How many CPUs work other than the calibration's own runs kept busy, on average, while
    /// those runs ran: from 0 to `cpus`.
    pub busy_cpus: f64,
    /// The CPUs MoreCode may use ([`Usable`]): those it may run on, or its cgroup's CPU quota
    /// where that is less.
    pub cpus: f64,
    /// How many CPUs the calibration's own runs kept busy, on average: about 0.6 of one, as a run
    /// also waits for its sandbox to start.
    #[serde(default)]
    pub own_cpus: f64,
}

impl OtherWork {
    /// The room the calibration's runs left: the CPUs, less their own.
    pub fn room(&self) -> f64 {
        (self.cpus - self.own_cpus).max(0.0)
    }

    /// The share of the room that other work kept busy, from 0 to 1. Other work can take no more
    /// than the room: on one CPU that a busy loop shares with the runs, it counts 0.4 CPUs and
    /// fills the room.
    pub fn share(&self) -> f64 {
        let room = self.room();
        if room > 0.0 {
            (self.busy_cpus / room).min(1.0)
        } else {
            0.0
        }
    }

    /// Whether the machine was busy: other work kept more than [`BUSY_SHARE`] of the room busy.
    /// What such a calibration measured is likely slower than the machine is.
    pub fn busy(&self) -> bool {
        self.busy_cpus > BUSY_FLOOR && self.share() > BUSY_SHARE
    }

    /// Whether other work was noticeable: the machine was busy, or other work kept more than
    /// [`LOADED_SHARE`] of the room busy.
    pub fn loaded(&self) -> bool {
        self.busy() || (self.busy_cpus > LOADED_FLOOR && self.share() > LOADED_SHARE)
    }
}

/// The CPUs this process may use: those its affinity mask names (`sched_getaffinity`, as
/// `taskset` and `docker run --cpuset-cpus` set it), and the CPU quota of its cgroup or of any
/// cgroup above it (`cpu.max`, as `docker run --cpus` sets it).
#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Usable {
    /// The CPU numbers it may run on; empty where the mask cannot be read, for every CPU.
    pub cpus: Vec<usize>,
    /// The tightest CPU quota, if any is set.
    pub quota: Option<Quota>,
}

/// A cgroup's CPU quota: `cpus` CPUs' worth of time, shared by everything in the cgroup.
#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Quota {
    pub cpus: f64,
    /// That cgroup's `cpu.stat`, which counts the CPU time used in it.
    pub stat: PathBuf,
}

impl Usable {
    /// This process's.
    pub fn here() -> Self {
        let cpus = rustix::thread::sched_getaffinity(None)
            .map(|set| {
                (0..rustix::thread::CpuSet::MAX_CPU)
                    .filter(|&cpu| set.is_set(cpu))
                    .collect()
            })
            .unwrap_or_default();
        let quota = std::fs::read_to_string("/proc/self/cgroup")
            .ok()
            .and_then(|cgroups| quota(Path::new("/sys/fs/cgroup"), &cgroups));
        Usable { cpus, quota }
    }

    /// The quota, where it is less than the CPUs of the mask: a quota of more cannot be used.
    fn binding_quota(&self, cpus: f64) -> Option<&Quota> {
        self.quota.as_ref().filter(|quota| quota.cpus < cpus)
    }
}

/// The tightest `cpu.max` from the cgroup v2 that `cgroups` (`/proc/self/cgroup`) names up to
/// `root`, the cgroup2 mount.
pub(crate) fn quota(root: &Path, cgroups: &str) -> Option<Quota> {
    let path = cgroups.lines().find_map(|line| line.strip_prefix("0::"))?;
    let mut dir = root.join(path.trim().trim_start_matches('/'));
    let mut tightest: Option<Quota> = None;
    loop {
        let max = std::fs::read_to_string(dir.join("cpu.max")).ok();
        if let Some(cpus) = max.as_deref().and_then(parse_cpu_max)
            && tightest.as_ref().is_none_or(|quota| cpus < quota.cpus)
        {
            tightest = Some(Quota {
                cpus,
                stat: dir.join("cpu.stat"),
            });
        }
        if dir == root || !dir.pop() || !dir.starts_with(root) {
            return tightest;
        }
    }
}

/// `cpu.max` as CPUs: `200000 100000` is 2; `max 100000`, no quota, is `None`.
pub(crate) fn parse_cpu_max(text: &str) -> Option<f64> {
    let mut fields = text.split_whitespace();
    let quota: f64 = fields.next()?.parse().ok()?;
    let period: f64 = fields.next()?.parse().ok()?;
    (quota > 0.0 && period > 0.0).then(|| quota / period)
}

/// What a cgroup's `cpu.stat` says it has used so far.
pub(crate) fn parse_usage(stat: &str) -> Option<Duration> {
    stat.lines()
        .find_map(|line| line.strip_prefix("usage_usec "))
        .and_then(|usec| usec.trim().parse().ok())
        .map(Duration::from_micros)
}

/// The time of the usable CPUs, in `/proc/stat`'s ticks, so far.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct CpuTime {
    pub busy: u64,
    pub total: u64,
    /// How many CPUs those are.
    pub cpus: u32,
}

impl CpuTime {
    /// From `/proc/stat`'s per-CPU lines, those of `usable` alone (of every CPU when it is empty).
    pub fn parse(stat: &str, usable: &[usize]) -> Option<Self> {
        let mut sum = CpuTime {
            busy: 0,
            total: 0,
            cpus: 0,
        };
        for line in stat.lines() {
            let Some((name, times)) = line.split_once(' ') else {
                continue;
            };
            let Some(Ok(cpu)) = name.strip_prefix("cpu").map(str::parse::<usize>) else {
                continue;
            };
            if !usable.is_empty() && !usable.contains(&cpu) {
                continue;
            }
            // user, nice, system, idle, iowait, irq, softirq, steal; the guest times that follow
            // are already in user and nice.
            let fields: Vec<u64> = times
                .split_whitespace()
                .take(8)
                .map(str::parse)
                .collect::<Result<_, _>>()
                .ok()?;
            let [_, _, _, idle, iowait, _, _, _] = fields[..] else {
                return None;
            };
            let total: u64 = fields.iter().sum();
            sum.busy += total - idle - iowait;
            sum.total += total;
            sum.cpus += 1;
        }
        (sum.cpus > 0).then_some(sum)
    }
}

/// What the usable CPUs had done at one moment.
#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) struct Sample {
    /// `None` where `/proc/stat` cannot say.
    pub stat: Option<CpuTime>,
    /// What the cgroup with the quota had used, where there is one that binds.
    pub usage: Option<Duration>,
}

/// Adds up other work over a calibration's timed runs, each watched from just before it starts to
/// just after it ends, so that a burst inside a run is counted too.
///
/// It is counted two ways, and the busier is kept: on the CPUs of the mask, where any work on them
/// slows a run (a shared core, a lower clock), and, under a quota, in the cgroup that has it,
/// where any other work takes CPU time the run would have had.
#[derive(Debug)]
pub(crate) struct Watch {
    usable: Usable,
    /// CPU-seconds of the runs' own work.
    own: f64,
    /// CPU-seconds of other work on the CPUs of the mask, and how many CPUs those are.
    on_cpus: f64,
    cpus: f64,
    /// CPU-seconds of other work in the cgroup with the quota, while one binds, over the seconds
    /// that could be counted so.
    in_quota: f64,
    quota: Option<f64>,
    quota_watched: f64,
    /// The seconds watched.
    watched: f64,
}

/// One run being watched.
pub(crate) struct Watching {
    start: Sample,
    began: Instant,
}

impl Default for Watch {
    fn default() -> Self {
        Self::new(Usable::here())
    }
}

impl Watch {
    pub fn new(usable: Usable) -> Self {
        Watch {
            usable,
            own: 0.0,
            on_cpus: 0.0,
            cpus: 0.0,
            in_quota: 0.0,
            quota: None,
            quota_watched: 0.0,
            watched: 0.0,
        }
    }

    fn sample(&self) -> Sample {
        let stat = std::fs::read_to_string("/proc/stat")
            .ok()
            .and_then(|stat| CpuTime::parse(&stat, &self.usable.cpus));
        let usage = stat
            .and_then(|stat| self.usable.binding_quota(f64::from(stat.cpus)))
            .and_then(|quota| std::fs::read_to_string(&quota.stat).ok())
            .and_then(|text| parse_usage(&text));
        Sample { stat, usage }
    }

    pub fn start(&self) -> Watching {
        Watching {
            start: self.sample(),
            began: Instant::now(),
        }
    }

    /// Ends the watch of a run that used `own` CPU time (`None` where the sandbox cannot count
    /// it: the run is then taken to have kept one CPU busy throughout, as a pinned run can at
    /// most).
    pub fn end(&mut self, watching: Watching, own: Option<Duration>) {
        let wall = watching.began.elapsed();
        let end = self.sample();
        self.add(watching.start, end, wall, own);
    }

    pub(crate) fn add(
        &mut self,
        start: Sample,
        end: Sample,
        wall: Duration,
        own: Option<Duration>,
    ) {
        let seconds = wall.as_secs_f64();
        let Some((start_stat, end_stat)) = start.stat.zip(end.stat) else {
            return;
        };
        let total = end_stat.total.saturating_sub(start_stat.total);
        // Nothing counted in so short a while says nothing.
        if total == 0 || seconds <= 0.0 {
            return;
        }
        let cpus = f64::from(end_stat.cpus);
        let own = own.map_or(1.0, |own| own.as_secs_f64() / seconds).min(1.0);
        let busy = end_stat.busy.saturating_sub(start_stat.busy) as f64 / total as f64 * cpus;
        self.own += own * seconds;
        self.on_cpus += (busy - own).max(0.0) * seconds;
        self.cpus = cpus;
        if let (Some(quota), Some((before, after))) =
            (self.usable.binding_quota(cpus), start.usage.zip(end.usage))
        {
            let used = after.saturating_sub(before).as_secs_f64() / seconds;
            self.in_quota += (used - own).max(0.0) * seconds;
            self.quota = Some(quota.cpus);
            self.quota_watched += seconds;
        }
        self.watched += seconds;
    }

    /// What other work did over every run watched, the busier of the two counts; `None` when no
    /// run could be.
    pub fn other_work(&self) -> Option<OtherWork> {
        if self.watched <= 0.0 {
            return None;
        }
        let own_cpus = self.own / self.watched;
        let on_cpus = OtherWork {
            busy_cpus: (self.on_cpus / self.watched).min(self.cpus),
            cpus: self.cpus,
            own_cpus,
        };
        let Some(quota) = self.quota.filter(|_| self.quota_watched > 0.0) else {
            return Some(on_cpus);
        };
        let in_quota = OtherWork {
            busy_cpus: (self.in_quota / self.quota_watched).min(quota),
            cpus: quota,
            own_cpus,
        };
        Some(if in_quota.share() > on_cpus.share() {
            in_quota
        } else {
            on_cpus
        })
    }
}
