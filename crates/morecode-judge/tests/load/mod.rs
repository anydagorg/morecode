//! How a test with a time bound holds on a busy machine: the bound is strict when a CPU was free
//! while it was measured, and always under `MORECODE_REQUIRE_TIME_BUDGETS`, which CI sets. Only a
//! machine with no CPU to spare (several builds at once) gets the looser one, which a real
//! regression still exceeds.

#![allow(dead_code)]

use std::io::Write;
use std::time::Duration;

/// The time of all CPUs, in `/proc/stat`'s ticks: so far, or [`CpuTime::add`]ed over a while.
#[derive(Debug, Clone, Copy, Default)]
pub struct CpuTime {
    pub busy: u64,
    pub total: u64,
    pub cpus: u64,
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
            cpus: cpus.count() as u64,
        })
    }

    /// The ticks so far; `None` where `/proc/stat` cannot say.
    pub fn now() -> Option<Self> {
        Self::parse(&std::fs::read_to_string("/proc/stat").ok()?)
    }

    /// Adds what the CPUs did from `start` to `end`.
    pub fn add(&mut self, start: Self, end: Self) {
        self.busy += end.busy.saturating_sub(start.busy);
        self.total += end.total.saturating_sub(start.total);
        self.cpus = end.cpus;
    }

    /// How many CPUs were busy, on average, over what was added; 0 when nothing was, so that a
    /// test stays strict.
    pub fn busy_cpus(self) -> f64 {
        self.busy as f64 / self.total.max(1) as f64 * self.cpus as f64
    }
}

/// Whether at least one CPU was idle, on average, from `start` to `end`.
pub fn had_a_cpu_to_spare(start: CpuTime, end: CpuTime) -> bool {
    let mut during = CpuTime::default();
    during.add(start, end);
    // Nothing counted in so short a while is no sign of a busy machine.
    during.total == 0 || during.cpus as f64 - during.busy_cpus() >= 1.0
}

/// How long something may take: with a CPU to spare, and with none.
#[derive(Debug, Clone, Copy)]
pub struct Budget {
    pub spare: Duration,
    pub busy: Duration,
}

impl Budget {
    pub const fn millis(spare: u64, busy: u64) -> Self {
        Budget {
            spare: Duration::from_millis(spare),
            busy: Duration::from_millis(busy),
        }
    }

    /// Whether what `took` this long passes. `required` holds it to the strict budget however
    /// busy the machine looks.
    pub fn holds(self, took: Duration, cpu_to_spare: bool, required: bool) -> bool {
        took < if cpu_to_spare || required {
            self.spare
        } else {
            self.busy
        }
    }

    /// Fails unless one of three measurements is in budget for the machine it was made on. The
    /// tries are for load that comes and goes; what is always slow fails all of them.
    pub fn assert(self, what: &str, mut measure: impl FnMut() -> Duration) {
        let required =
            std::env::var_os("MORECODE_REQUIRE_TIME_BUDGETS").is_some_and(|v| !v.is_empty());
        for attempt in 1..=3 {
            let start = CpuTime::now();
            let took = measure();
            // A machine that cannot say is taken to have one: the strict budget.
            let spare = start
                .zip(CpuTime::now())
                .is_none_or(|(start, end)| had_a_cpu_to_spare(start, end));
            // The real stderr: the harness captures `eprintln!` and never shows it.
            let _ = writeln!(
                std::io::stderr(),
                "{what}: took {took:?} (try {attempt}, CPU to spare: {spare})"
            );
            if self.holds(took, spare, required) {
                return;
            }
        }
        panic!("{what}: took too long three times ({self:?}, strict required: {required})");
    }
}
