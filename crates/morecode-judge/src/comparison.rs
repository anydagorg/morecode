//! What a correct solution costs next to the problem's reference solution, and whether that is
//! too much (D7).
//!
//! The pipeline runs both on the same cases, in processes of their own, one after the other, so
//! how fast the machine is cancels out. This module only judges the two measurements:
//! [`Comparison::new`] makes them one answer and [`Comparison::verdict`] says what it means. The
//! numbers and where they come from are in `docs/architecture/judge.md`, "Comparison with the
//! reference".

use std::time::Duration;

use serde::Serialize;

use crate::pack;
use crate::pipeline::{Limits, TIMED_RUNS, Verdict};

/// How many times the reference's CPU time a solution may take before it is too slow, unless the
/// problem says otherwise (`time_factor` in `meta.toml`).
pub const TIME_FACTOR: f64 = 50.0;

/// CPU time a solution may always take on top, whatever the reference does: many references
/// finish in microseconds, where a multiple says nothing.
pub const TIME_SLACK: Duration = Duration::from_millis(200);

/// Past this many times the reference's CPU time there is probably a faster approach.
pub const TIP_FACTOR: f64 = 10.0;

/// [`TIME_SLACK`] for the tip.
pub const TIP_SLACK: Duration = Duration::from_millis(10);

/// How much more memory than the reference a solution may use, in MiB, unless the problem says
/// otherwise (`extra_memory_mb`). An amount and not a multiple: a table where the reference keeps
/// one row is hundreds of times its memory, and a few megabytes.
pub const EXTRA_MEMORY_MB: u32 = 100;

/// The CPU time a run always gets before it is stopped. Well past "too slow" for nearly every
/// problem, so that a slow solution can finish and be told that it works.
pub const STOP: Duration = Duration::from_secs(10);

/// A run also gets this many times the reference's whole CPU time, up to [`LONGEST_STOP`]: what
/// keeps [`STOP`] fair where the reference itself takes seconds.
pub const STOP_FACTOR: u32 = 10;

/// The longest any run goes on.
pub const LONGEST_STOP: Duration = Duration::from_secs(60);

/// The CPU time of a Run, on a few small cases and without the reference: an endless loop is the
/// usual reason to reach it, and should not take long to say so.
pub const RUN_STOP: Duration = Duration::from_secs(5);

/// The two are timed [`TIMED_RUNS`] times while one execution of each takes less than this
/// together: longer ones are steadier, and the user waits for them.
pub const SHORT: Duration = Duration::from_secs(1);

/// Longer ones are still timed twice when the first ratio is within this many times the problem's
/// limit, on either side: one execution a busy machine slowed must not decide that.
pub const CLOSE: f64 = 2.0;

/// What one solution costs: the fastest of its executions, and its peak memory.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Cost {
    /// The CPU time of the method calls alone, summed over the cases.
    pub runtime_ns: u64,
    /// Peak memory less an empty run's; `None` where the sandbox cannot measure it.
    pub memory_bytes: Option<u64>,
}

/// A correct solution next to the reference.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Comparison {
    /// The reference's CPU time, as [`Cost::runtime_ns`].
    pub reference_runtime_ns: u64,
    /// The reference's memory, as [`Cost::memory_bytes`].
    pub reference_memory_bytes: Option<u64>,
    /// The solution's CPU time over the reference's: 1.2 is "1.2× the reference".
    pub ratio: f64,
    /// The ratio past which a solution is too slow.
    pub time_factor: f64,
    /// How much more memory than the reference is too much, in bytes.
    pub extra_memory_bytes: u64,
    /// It takes too much CPU time.
    pub too_slow: bool,
    /// It uses too much memory.
    pub too_much_memory: bool,
    /// It is fast enough, but there is probably a faster approach.
    pub faster_approach: bool,
    /// It was stopped before it finished: `ratio` is what it had reached, and whether it is
    /// correct is not known.
    pub stopped: bool,
}

impl Comparison {
    pub fn new(limits: &pack::Limits, solution: Cost, reference: Cost) -> Self {
        let over = |factor: f64, slack: Duration| {
            solution.runtime_ns as f64
                > reference.runtime_ns as f64 * factor + slack.as_nanos() as f64
        };
        let extra_memory_bytes = u64::from(limits.extra_memory_mb) << 20;
        let too_slow = over(limits.time_factor, TIME_SLACK);
        Self {
            reference_runtime_ns: reference.runtime_ns,
            reference_memory_bytes: reference.memory_bytes,
            // A reference too quick for the clock counts as its smallest tick.
            ratio: solution.runtime_ns as f64 / reference.runtime_ns.max(1) as f64,
            time_factor: limits.time_factor,
            extra_memory_bytes,
            too_slow,
            too_much_memory: solution
                .memory_bytes
                .zip(reference.memory_bytes)
                .is_some_and(|(used, least)| used.saturating_sub(least) > extra_memory_bytes),
            faster_approach: !too_slow && over(TIP_FACTOR, TIP_SLACK),
            stopped: false,
        }
    }

    /// A solution the time limit stopped after `spent_ns` of CPU time. Its memory is left out, as
    /// nobody knows what the cases it did not reach would need.
    pub fn stopped(limits: &pack::Limits, spent_ns: u64, reference: Cost) -> Self {
        let solution = Cost {
            runtime_ns: spent_ns,
            memory_bytes: None,
        };
        Self {
            faster_approach: false,
            stopped: true,
            ..Self::new(limits, solution, reference)
        }
    }

    /// How often to time the two in all, judging by this comparison of one execution of each,
    /// which took `together`.
    pub(crate) fn runs(&self, together: Duration) -> usize {
        let close = self.time_factor / CLOSE..=self.time_factor * CLOSE;
        if together < SHORT {
            TIMED_RUNS
        } else if close.contains(&self.ratio) {
            2
        } else {
            1
        }
    }

    /// The verdict of a solution that answered every case correctly at this cost.
    pub fn verdict(&self) -> Verdict {
        match (self.too_slow, self.too_much_memory) {
            (false, false) => Verdict::Accepted,
            (true, false) => Verdict::TooSlow,
            (false, true) => Verdict::TooMuchMemory,
            (true, true) => Verdict::TooSlowAndTooMuchMemory,
        }
    }
}

/// The limits of a Run of `problem`.
pub fn run_limits(problem: &pack::Problem) -> Limits {
    Limits::new(RUN_STOP, problem.meta.limits.memory_mb)
}

/// The limits of a Submit of `problem` before its reference has run. [`with_reference`] loosens
/// them where the reference is slow.
pub fn submit_limits(problem: &pack::Problem) -> Limits {
    Limits::new(STOP, problem.meta.limits.memory_mb)
}

/// `limits` for a solution whose reference took `reference` of CPU time in all, start-up included.
/// Only the times change, and only upwards.
pub(crate) fn with_reference(limits: Limits, reference: Duration) -> Limits {
    let cpu_time = reference
        .saturating_mul(STOP_FACTOR)
        .min(LONGEST_STOP)
        .max(limits.cpu_time);
    Limits {
        cpu_time,
        wall_time: limits.wall_time.max(Limits::wall_for(cpu_time)),
        ..limits
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;

    const MB: u64 = 1 << 20;

    fn cost(ms: f64, memory_mb: u64) -> Cost {
        Cost {
            runtime_ns: (ms * 1e6) as u64,
            memory_bytes: Some(memory_mb * MB),
        }
    }

    fn compare(solution: Cost, reference: Cost) -> Comparison {
        Comparison::new(&pack::Limits::default(), solution, reference)
    }

    /// The measurements the limits were designed on (#300).
    #[test]
    fn known_solutions_get_the_verdicts_they_should() {
        use Verdict::{Accepted, TooMuchMemory, TooSlow, TooSlowAndTooMuchMemory};
        for (name, solution, reference, verdict, tip) in [
            (
                "the reference itself",
                cost(2.2, 1),
                cost(2.1, 1),
                Accepted,
                false,
            ),
            (
                "a full table",
                cost(709.0, 25),
                cost(490.0, 0),
                Accepted,
                false,
            ),
            (
                "a binary search per item",
                cost(71.4, 2),
                cost(5.5, 2),
                Accepted,
                true,
            ),
            ("every pair", cost(1694.0, 0), cost(2.0, 1), TooSlow, false),
            (
                "every substring kept",
                cost(2083.0, 192),
                cost(77.8, 0),
                TooMuchMemory,
                true,
            ),
            (
                "every window kept",
                cost(2195.0, 195),
                cost(13.4, 3),
                TooSlowAndTooMuchMemory,
                false,
            ),
        ] {
            let comparison = compare(solution, reference);
            assert_eq!(comparison.verdict(), verdict, "{name}: {comparison:?}");
            assert_eq!(comparison.faster_approach, tip, "{name}: {comparison:?}");
        }
    }

    #[test]
    fn short_runs_and_close_calls_are_timed_again() {
        let runs = |solution_ms: f64, reference_ms: f64| {
            let together = Duration::from_secs_f64((solution_ms + reference_ms) / 1e3);
            compare(cost(solution_ms, 0), cost(reference_ms, 0)).runs(together)
        };
        assert_eq!(runs(3.0, 2.0), 3);
        assert_eq!(runs(980.0, 10.0), 3);
        // 852×, and 11×: another execution would not change the verdict.
        assert_eq!(runs(1700.0, 2.0), 1);
        assert_eq!(runs(9600.0, 890.0), 1);
        // 40× and 80×: it could.
        assert_eq!(runs(4000.0, 100.0), 2);
        assert_eq!(runs(8000.0, 100.0), 2);
    }

    #[test]
    fn a_tiny_reference_leaves_room_for_the_clock() {
        // 100 µs is 1000× 100 ns, and nobody would call it slow.
        let comparison = compare(cost(0.1, 0), cost(0.0001, 0));
        assert_eq!(comparison.verdict(), Verdict::Accepted);
        assert!(!comparison.faster_approach);
        assert!(compare(cost(1.0, 0), cost(0.0, 0)).ratio.is_finite());
    }

    #[test]
    fn memory_that_was_not_measured_is_never_too_much() {
        let unknown = |cost: Cost| Cost {
            memory_bytes: None,
            ..cost
        };
        let (heavy, light) = (cost(1.0, 900), cost(1.0, 0));
        assert!(compare(heavy, light).too_much_memory);
        assert!(!compare(unknown(heavy), light).too_much_memory);
        assert!(!compare(heavy, unknown(light)).too_much_memory);
    }

    #[test]
    fn a_problem_can_set_its_own_limits() {
        let limits = pack::Limits {
            time_factor: 5.0,
            extra_memory_mb: 500,
            ..pack::Limits::default()
        };
        let comparison = Comparison::new(&limits, cost(900.0, 400), cost(100.0, 0));
        assert_eq!(comparison.verdict(), Verdict::TooSlow);
    }

    #[test]
    fn a_slow_reference_gets_its_solutions_more_time() {
        let limits = Limits::new(STOP, 256);
        assert_eq!(with_reference(limits, Duration::from_millis(60)), limits);
        let slow = with_reference(limits, Duration::from_secs(3));
        assert_eq!(slow, Limits::new(Duration::from_secs(30), 256));
        let slower = with_reference(limits, Duration::from_secs(1000));
        assert_eq!(slower.cpu_time, LONGEST_STOP);
    }

    proptest! {
        /// A machine twice as slow changes no verdict beyond the slack, a solution as cheap as
        /// the reference is always accepted, and costing more never gives a better verdict.
        #[test]
        fn the_verdict_follows_the_cost(
            reference_ns in 0_u64..10_000_000_000,
            solution_ns in 0_u64..100_000_000_000,
            more_ns in 0_u64..10_000_000_000,
            (reference_mb, solution_mb) in (0_u64..512, 0_u64..512),
        ) {
            let reference = Cost { runtime_ns: reference_ns, memory_bytes: Some(reference_mb * MB) };
            let solution = Cost { runtime_ns: solution_ns, memory_bytes: Some(solution_mb * MB) };
            let same = compare(reference, reference);
            prop_assert_eq!(same.verdict(), Verdict::Accepted);
            prop_assert!(!same.faster_approach);

            let judged = compare(solution, reference);
            let dearer = compare(Cost { runtime_ns: solution_ns + more_ns, ..solution }, reference);
            prop_assert!(dearer.too_slow || !judged.too_slow);
            prop_assert!(dearer.ratio >= judged.ratio);
            prop_assert!(!(judged.too_slow && judged.faster_approach));
            if !judged.too_slow {
                let faster = Cost { runtime_ns: solution_ns / 2, ..solution };
                let half = Cost { runtime_ns: reference_ns.div_ceil(2), ..reference };
                prop_assert!(!compare(faster, half).too_slow);
            }
        }
    }
}
