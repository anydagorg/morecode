//! Other work beside a calibration: how many CPUs something else kept busy while its timed runs
//! ran, from `/proc/stat`. See `docs/architecture/judge.md`, "On a busy machine".

use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

/// A calibration was made on a busy machine when other work kept more than this share of the
/// CPUs busy, on average, while it ran (and more than [`BUSY_FLOOR`]).
pub const BUSY_SHARE: f64 = 0.5;

/// However few CPUs a machine has, other work under this many CPUs does not make it busy.
pub const BUSY_FLOOR: f64 = 0.5;

/// What other work did while a calibration measured.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct OtherWork {
    /// How many CPUs work other than the calibration's own runs kept busy, on average, while
    /// those runs ran: from 0 to `cpus`.
    pub busy_cpus: f64,
    /// The CPUs of the machine, as `/proc/stat` counts them.
    pub cpus: u32,
}

impl OtherWork {
    /// Whether the machine was busy: other work kept more than [`BUSY_SHARE`] of its CPUs busy
    /// (and more than [`BUSY_FLOOR`]). What such a calibration measured is likely slower than the
    /// machine is.
    pub fn busy(&self) -> bool {
        self.busy_cpus > (f64::from(self.cpus) * BUSY_SHARE).max(BUSY_FLOOR)
    }
}

/// The time of all CPUs, in `/proc/stat`'s ticks, so far.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct CpuTime {
    pub busy: u64,
    pub total: u64,
    pub cpus: u32,
}

impl CpuTime {
    pub fn parse(stat: &str) -> Option<Self> {
        // user, nice, system, idle, iowait, irq, softirq, steal; the guest times that follow are
        // already in user and nice.
        let fields: Vec<u64> = stat
            .lines()
            .next()?
            .strip_prefix("cpu ")?
            .split_whitespace()
            .take(8)
            .map(str::parse)
            .collect::<Result<_, _>>()
            .ok()?;
        let [_, _, _, idle, iowait, _, _, _] = fields[..] else {
            return None;
        };
        let total: u64 = fields.iter().sum();
        let cpus = stat.lines().skip(1).filter(|l| l.starts_with("cpu"));
        Some(CpuTime {
            busy: total - idle - iowait,
            total,
            cpus: u32::try_from(cpus.count()).ok()?,
        })
    }

    /// The ticks so far; `None` where `/proc/stat` cannot say.
    pub fn now() -> Option<Self> {
        Self::parse(&std::fs::read_to_string("/proc/stat").ok()?)
    }
}

/// Adds up other work over a calibration's timed runs, each watched from just before it starts to
/// just after it ends, so that a burst inside a run is counted too.
#[derive(Debug, Default)]
pub(crate) struct Watch {
    /// CPU-seconds of other work, and the seconds watched.
    other: f64,
    watched: f64,
    cpus: u32,
    /// Whether any run could be watched at all.
    seen: bool,
}

/// One run being watched.
pub(crate) struct Watching {
    start: Option<CpuTime>,
    began: Instant,
}

impl Watch {
    pub fn start() -> Watching {
        Watching {
            start: CpuTime::now(),
            began: Instant::now(),
        }
    }

    /// Ends the watch of a run that used `own` CPU time (`None` where the sandbox cannot count
    /// it: the run is then taken to have kept one CPU busy throughout, as a pinned run can at
    /// most).
    pub fn end(&mut self, watching: Watching, own: Option<Duration>) {
        let wall = watching.began.elapsed();
        if let Some((start, end)) = watching.start.zip(CpuTime::now()) {
            self.add(start, end, wall, own);
        }
    }

    pub(crate) fn add(
        &mut self,
        start: CpuTime,
        end: CpuTime,
        wall: Duration,
        own: Option<Duration>,
    ) {
        let total = end.total.saturating_sub(start.total);
        let seconds = wall.as_secs_f64();
        // Nothing counted in so short a while says nothing.
        if total == 0 || seconds <= 0.0 {
            return;
        }
        let busy = end.busy.saturating_sub(start.busy) as f64 / total as f64 * f64::from(end.cpus);
        let own = own.map_or(1.0, |own| own.as_secs_f64() / seconds).min(1.0);
        self.other += (busy - own).max(0.0) * seconds;
        self.watched += seconds;
        self.cpus = end.cpus;
        self.seen = true;
    }

    /// What other work did over every run watched; `None` when none could be.
    pub fn other_work(&self) -> Option<OtherWork> {
        self.seen.then(|| OtherWork {
            busy_cpus: (self.other / self.watched).min(f64::from(self.cpus)),
            cpus: self.cpus,
        })
    }
}
