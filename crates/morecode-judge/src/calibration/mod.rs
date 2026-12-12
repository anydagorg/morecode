//! Machine calibration and relative time limits (D7): how fast this machine is, what each
//! problem's reference solution takes on it, and the time limit that follows.
//!
//! [`Judge::calibrate`] runs a fixed CPU benchmark and then the reference solution of each problem
//! it is given (none, to measure the machine alone), several times each, in this machine's sandbox,
//! and keeps the fastest of each; it also counts what other work kept the CPUs busy meanwhile
//! ([`OtherWork`]). The [`Calibration`] it returns is plain data: whoever calls it stores it
//! (`morecode_core::calibration`). [`time_limits`] turns a
//! [`ReferenceTime`] into the limits of a run, and [`Calibration::ref_ratio`] compares an accepted
//! Submit with the reference. See `docs/architecture/judge.md`, "Calibration".

mod load;
#[cfg(test)]
mod tests;

pub use load::{BUSY_SHARE, HELPERS, OtherWork};

use std::collections::BTreeMap;
use std::fmt;
use std::fs;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::Value as Json;

use crate::harness::{self, Harness, Report};
use crate::pack::{Param, Problem, ReturnType, Signature, ValueType};
use crate::pipeline::{
    Control, Judge, Limits, Mode, Request, Summary, TIMED_RUNS, Timing, Untimed, Verdict,
};
use crate::sandbox::Layer;
use load::Watch;

/// The layout and meaning of a [`Calibration`]. Bump it when the benchmark, what a
/// [`ReferenceTime`] measures or how it is keyed changes: stored calibrations are then redone.
/// 2: the fastest of the timed runs, where 1 kept their median.
pub const FORMAT: u32 = 2;

/// A time limit is never less than this for each case of the run, on top of the process's own
/// overhead.
pub const CASE_FLOOR: Duration = Duration::from_millis(100);

/// No time limit is more than this, and a problem with no reference time gets exactly this.
pub const CEILING: Duration = Duration::from_secs(10);

/// The fixed CPU benchmark, a `Solution` whose `bench` method does the work.
const BENCHMARK: &str = include_str!("benchmark.py");
/// What `bench` is called with, and what it must return.
const ROUNDS: u64 = 15;
const ANSWER: u64 = 1_274_136;
/// The benchmark's time on the machine that defines a speed factor of 1 (Intel i5-8300H, full
/// sandbox).
const NOMINAL_NS: u64 = 155_000_000;
/// Timed runs of the benchmark, after one to warm the machine up.
const BENCHMARK_RUNS: usize = 5;

/// What a calibration was measured on. A calibration is current only on the same one.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Environment {
    /// [`FORMAT`].
    pub format: u32,
    /// The bundled Python's `sys.version`, which names the version and the build.
    pub runtime: String,
    /// The architecture and CPU model.
    pub cpu: String,
    /// The sandbox layers in use, which set the cost of starting a run.
    pub sandbox: String,
}

/// What a problem's reference solution takes on this machine: the fastest of [`TIMED_RUNS`] runs
/// on all of the problem's cases.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ReferenceTime {
    /// A fingerprint of the [`Environment`] and of what was timed (signature, checker,
    /// `reference.py`, the cases' arguments): a time is used only while both still match.
    pub key: String,
    /// The method calls alone, summed over the cases, as [`Summary::runtime_ns`] counts them.
    pub runtime_ns: u64,
    /// The rest of the process: Python's start-up, loading, decoding the cases. CPU time, or wall
    /// clock where the sandbox cannot count CPU time, less `runtime_ns`.
    pub overhead_ns: u64,
    /// Whether other work kept the machine busy while it was measured ([`OtherWork::busy`]): it is
    /// then likely slower than the machine is, and is measured again when it is next needed
    /// ([`Judge::retime_reference`]).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub busy: bool,
}

impl ReferenceTime {
    /// Whether this was measured on `environment`, for `problem` as it is now.
    pub fn is_for(&self, environment: &Environment, problem: &Problem) -> bool {
        self.key == key(environment, problem)
    }

    /// What to keep of this, just measured, and of `earlier`, measured on a busy machine. One
    /// measured on a machine that was not busy stands. Of two busy ones the faster is kept, as
    /// other work only ever slows a run ([`fastest`]), and it is still busy.
    fn or_faster(self, earlier: &ReferenceTime) -> Self {
        if self.busy && self.key == earlier.key && earlier.runtime_ns < self.runtime_ns {
            ReferenceTime {
                busy: true,
                ..earlier.clone()
            }
        } else {
            self
        }
    }

    /// `runtime_ns` over the reference's: 1.2 is "1.2× the reference". `None` when the
    /// reference's time is zero.
    pub fn ratio(&self, runtime_ns: u64) -> Option<f64> {
        (self.runtime_ns > 0).then(|| runtime_ns as f64 / self.runtime_ns as f64)
    }
}

/// A calibration of this machine. Serializable as it is.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Calibration {
    pub environment: Environment,
    /// The benchmark's fastest time, in nanoseconds.
    pub benchmark_ns: u64,
    /// How fast this machine runs the benchmark: 1 is the machine the limits were designed on,
    /// 2 is twice as fast. For showing; time limits come from the reference times.
    pub speed_factor: f64,
    /// Each timed problem's reference, by slug.
    #[serde(default)]
    pub problems: BTreeMap<String, ReferenceTime>,
    /// What other work did while this was measured; `None` where `/proc/stat` could not say.
    #[serde(default)]
    pub other_work: Option<OtherWork>,
}

impl Calibration {
    /// Whether this was measured on `environment`. When it was not (a new runtime, another
    /// machine, another sandbox), calibrate again.
    pub fn is_current(&self, environment: &Environment) -> bool {
        self.environment == *environment
    }

    /// Whether other work kept the machine busy while this was measured ([`OtherWork::busy`]):
    /// its times are then likely slower than the machine is, and it should be measured again.
    pub fn busy(&self) -> bool {
        self.other_work.is_some_and(|other| other.busy())
    }

    /// Whether this, just measured, is kept in place of `earlier`, the calibration stored before
    /// it. It is, unless this one was made on a busy machine and `earlier` is a current one that
    /// was not: `earlier` then says more about this machine.
    pub fn replaces(&self, earlier: Option<&Calibration>) -> bool {
        !self.busy()
            || earlier
                .is_none_or(|earlier| earlier.busy() || !earlier.is_current(&self.environment))
    }

    /// The reference time of `problem`, if this calibration has one for the problem as it is now.
    pub fn reference(&self, problem: &Problem) -> Option<&ReferenceTime> {
        self.problems
            .get(&problem.slug)
            .filter(|time| time.is_for(&self.environment, problem))
    }

    /// The limits of a run of `cases` cases of `problem` ([`time_limits`] with this reference).
    pub fn limits(&self, problem: &Problem, cases: usize) -> Limits {
        time_limits(problem, self.reference(problem), cases)
    }

    /// The comparison with the reference to record on a submission: `summary`'s fastest runtime
    /// over the reference's, the fastest of its runs too, so that the reference itself is 1×.
    /// Only for an accepted Submit of the whole problem, the one case set the reference was timed
    /// on; `None` otherwise, or without a reference time.
    pub fn ref_ratio(&self, request: &Request<'_>, summary: &Summary) -> Option<f64> {
        let whole = request.mode == Mode::Submit
            && summary.verdict == Verdict::Accepted
            && request.cases.len() == request.problem.cases.len();
        if !whole {
            return None;
        }
        self.reference(request.problem)?
            .ratio(summary.fastest_runtime_ns.or(summary.runtime_ns)?)
    }
}

/// The limits of a run of `cases` cases of `problem`.
///
/// The CPU time is the reference's overhead plus the solution's share, which is the reference's
/// call time × the problem's `time_factor`, but at least [`CASE_FLOOR`] per case; the whole is at
/// most [`CEILING`]. Without a reference time it is [`CEILING`]. The wall clock and memory are as
/// in [`Limits::new`], with the problem's `memory_mb`.
pub fn time_limits(problem: &Problem, reference: Option<&ReferenceTime>, cases: usize) -> Limits {
    let limits = &problem.meta.limits;
    let cpu_time = reference.map_or(CEILING, |reference| {
        // The float cast saturates, and `min` brings it back under the ceiling.
        let scaled = (reference.runtime_ns as f64 * limits.time_factor) as u64;
        let floor = CASE_FLOOR.saturating_mul(u32::try_from(cases).unwrap_or(u32::MAX));
        Duration::from_nanos(scaled)
            .max(floor)
            .saturating_add(Duration::from_nanos(reference.overhead_ns))
            .min(CEILING)
    });
    Limits::new(cpu_time, limits.memory_mb)
}

/// Where a calibration is: step `done + 1` of `total` is about to run.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Progress<'a> {
    pub done: usize,
    pub total: usize,
    pub step: Step<'a>,
}

/// One step of a calibration.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Step<'a> {
    Benchmark,
    /// The reference solution of the problem with this slug.
    Reference(&'a str),
}

/// A finished calibration, and the problems whose reference could not be timed (with why); those
/// are absent from it, so their time limit is [`CEILING`] unless they are timed later.
#[derive(Debug, Clone, PartialEq)]
pub struct Calibrated {
    pub calibration: Calibration,
    pub failed: Vec<(String, String)>,
}

/// Why a calibration, or one measurement of it, gave nothing.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum CalibrationError {
    /// The caller cancelled it.
    Cancelled,
    /// The sandbox, the runtime or the program being timed failed.
    Failed(String),
}

impl fmt::Display for CalibrationError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            CalibrationError::Cancelled => f.write_str("the calibration was cancelled"),
            CalibrationError::Failed(why) => write!(f, "the calibration failed: {why}"),
        }
    }
}

impl std::error::Error for CalibrationError {}

impl From<Untimed> for CalibrationError {
    fn from(untimed: Untimed) -> Self {
        match untimed {
            Untimed::Cancelled => CalibrationError::Cancelled,
            Untimed::Failed(why) => CalibrationError::Failed(why),
        }
    }
}

impl Judge {
    /// What a calibration made now would belong to. The first call starts the bundled Python once.
    pub fn environment(&self) -> Result<Environment, CalibrationError> {
        let detection = self.sandbox().detection();
        let layers: Vec<&str> = Layer::ALL
            .into_iter()
            .filter(|&layer| detection.available(layer))
            .map(Layer::name)
            .collect();
        let cpuinfo = fs::read_to_string("/proc/cpuinfo").unwrap_or_default();
        Ok(Environment {
            format: FORMAT,
            runtime: self.python_version().map_err(CalibrationError::Failed)?,
            cpu: format!("{} {}", std::env::consts::ARCH, cpu_model(&cpuinfo)),
            sandbox: layers.join(", "),
        })
    }

    /// Measures this machine: the benchmark, then the reference solution of each of `problems`.
    ///
    /// It blocks for the whole measurement (seconds) and runs one process at a time, none with
    /// more than `memory_mb` of memory, each pinned to one of `control.cores` (or, with none
    /// given, one of this thread's own). Anything else running beside it slows what it measures, so
    /// a server runs it as a scheduler job that reserves the whole memory budget, which runs
    /// alone, and passes that budget as `memory_mb`. `progress` is called before each step.
    ///
    /// A reference that fails is reported in [`Calibrated::failed`] and the rest go on. A cancel,
    /// or a failure of the benchmark, ends it with an error and nothing to store.
    pub fn calibrate(
        &self,
        problems: &[Problem],
        memory_mb: u64,
        control: &Control<'_>,
        progress: &mut dyn FnMut(Progress<'_>),
    ) -> Result<Calibrated, CalibrationError> {
        let total = problems.len() + 1;
        progress(Progress {
            done: 0,
            total,
            step: Step::Benchmark,
        });
        let environment = self.environment()?;
        let mut watch = Watch::default();
        let benchmark_ns = self.benchmark(memory_mb, control, &mut watch)?;
        let mut calibration = Calibration {
            environment,
            benchmark_ns,
            speed_factor: NOMINAL_NS as f64 / benchmark_ns.max(1) as f64,
            problems: BTreeMap::new(),
            other_work: None,
        };
        let mut failed = Vec::new();
        for (done, problem) in (1..).zip(problems) {
            progress(Progress {
                done,
                total,
                step: Step::Reference(&problem.slug),
            });
            let environment = &calibration.environment;
            let mut one = Watch::new(watch.usable().clone());
            let timed = self.time_watched(environment, problem, memory_mb, control, &mut one, None);
            watch.absorb(&one);
            match timed {
                Ok(time) => {
                    calibration.problems.insert(problem.slug.clone(), time);
                }
                Err(CalibrationError::Cancelled) => return Err(CalibrationError::Cancelled),
                Err(CalibrationError::Failed(why)) => failed.push((problem.slug.clone(), why)),
            }
        }
        calibration.other_work = watch.other_work();
        Ok(Calibrated {
            calibration,
            failed,
        })
    }

    /// The reference time of one problem: what [`calibrate`](Self::calibrate) does for each, for
    /// a problem that has none yet. `environment` is this machine's.
    pub fn time_reference(
        &self,
        environment: &Environment,
        problem: &Problem,
        memory_mb: u64,
        control: &Control<'_>,
    ) -> Result<ReferenceTime, CalibrationError> {
        let mut watch = Watch::default();
        self.time_watched(environment, problem, memory_mb, control, &mut watch, None)
    }

    /// The reference time of one problem whose `earlier` one was measured on a busy machine
    /// ([`ReferenceTime::busy`]). When the machine is still busy it stops after one run, so that
    /// asking each time it is needed costs little, and answers the faster of the two, still busy.
    pub fn retime_reference(
        &self,
        environment: &Environment,
        problem: &Problem,
        earlier: &ReferenceTime,
        memory_mb: u64,
        control: &Control<'_>,
    ) -> Result<ReferenceTime, CalibrationError> {
        let mut watch = Watch::default();
        let earlier = Some(earlier);
        self.time_watched(
            environment,
            problem,
            memory_mb,
            control,
            &mut watch,
            earlier,
        )
    }

    /// Times one problem's reference, watched by `watch`, which has watched nothing yet.
    fn time_watched(
        &self,
        environment: &Environment,
        problem: &Problem,
        memory_mb: u64,
        control: &Control<'_>,
        watch: &mut Watch,
        earlier: Option<&ReferenceTime>,
    ) -> Result<ReferenceTime, CalibrationError> {
        let memory = u64::from(problem.meta.limits.memory_mb).min(memory_mb);
        let limits = Limits::new(CEILING, u32::try_from(memory).unwrap_or(u32::MAX));
        let harness = Harness::for_problem(&problem.meta);
        let cores = timing_cores(control);
        let mut runs = Vec::with_capacity(TIMED_RUNS);
        for run in 0..TIMED_RUNS {
            let job = self.run_job(
                &harness,
                &problem.reference,
                problem.cases.iter().map(|case| case.args.as_slice()),
                &limits,
                problem.cases.len(),
                core_of(&cores, run),
            );
            let watching = watch.start();
            let (timing, _) = self.timed(&job, problem.cases.len(), control.cancel)?;
            watch.end(watching, timing.cpu_time);
            runs.push((timing.runtime_ns, overhead_ns(&timing)));
            if earlier.is_some() && watch.busy() {
                break;
            }
        }
        let (runtime_ns, overhead_ns) = fastest(runs);
        let time = ReferenceTime {
            key: key(environment, problem),
            runtime_ns,
            overhead_ns,
            busy: watch.busy(),
        };
        Ok(match earlier {
            Some(earlier) => time.or_faster(earlier),
            None => time,
        })
    }

    /// The fastest time of the fixed benchmark, in nanoseconds.
    fn benchmark(
        &self,
        memory_mb: u64,
        control: &Control<'_>,
        watch: &mut Watch,
    ) -> Result<u64, CalibrationError> {
        let harness = Harness::new(
            Signature {
                class: "Solution".to_owned(),
                method: "bench".to_owned(),
                params: vec![Param {
                    name: "rounds".to_owned(),
                    ty: ValueType::Int,
                }],
                returns: ReturnType::Value(ValueType::Int),
            },
            false,
        );
        let args = [Json::from(ROUNDS)];
        let limits = Limits::new(CEILING, u32::try_from(memory_mb.min(256)).unwrap_or(256));
        let cores = timing_cores(control);
        // One run, thrown away, warms the caches and the CPU's clock up.
        let mut times = Vec::with_capacity(BENCHMARK_RUNS + 1);
        for run in std::iter::once(0).chain(0..BENCHMARK_RUNS) {
            let job = self.run_job(
                &harness,
                BENCHMARK,
                [args.as_slice()],
                &limits,
                1,
                core_of(&cores, run),
            );
            let watching = watch.start();
            let (timing, report) = self.timed(&job, 1, control.cancel)?;
            watch.end(watching, timing.cpu_time);
            check_answer(&report)?;
            times.push(timing.runtime_ns);
        }
        Ok(fastest(times.split_off(1)))
    }
}

/// The fastest of some timings; 0 of none. Work beside a run only ever slows it, so the fastest
/// is the one least disturbed: a burst that lands in one run leaves the others to be kept, where
/// the median moves once it lands in half of them.
///
/// A reference's run is its call time and its overhead, kept together. The overhead is what the
/// calls' wall clock leaves of the process's CPU time, so a run whose calls waited for a CPU has
/// too little of it, down to none: the least overhead would be the most disturbed run's.
fn fastest<T: Ord + Default>(runs: Vec<T>) -> T {
    runs.into_iter().min().unwrap_or_default()
}

/// The CPUs the timed runs are pinned to, in turn: the caller's, or else those this thread may
/// use. A core has its own speed, and a run that migrates between them takes any time in between:
/// on a laptop CPU, one pinned core repeats within 5% where unpinned runs spread over 25%. Going
/// through the same cores in the same order each time makes calibrations comparable.
fn timing_cores(control: &Control<'_>) -> Vec<usize> {
    if !control.cores.is_empty() {
        return control.cores.to_vec();
    }
    rustix::thread::sched_getaffinity(None)
        .map(|set| {
            (0..rustix::thread::CpuSet::MAX_CPU)
                .filter(|&cpu| set.is_set(cpu))
                .collect()
        })
        .unwrap_or_default()
}

/// The one core of timed run `run`; none (unpinned) when there are no cores to name.
fn core_of(cores: &[usize], run: usize) -> &[usize] {
    match cores.len() {
        0 => &[],
        n => std::slice::from_ref(&cores[run % n]),
    }
}

/// The benchmark did its work: it returned what it always returns.
fn check_answer(report: &Report) -> Result<(), CalibrationError> {
    match report.cases.first().map(|case| &case.outcome) {
        Some(harness::Outcome::Ok { output, .. }) if output.as_u64() == Some(ANSWER) => Ok(()),
        _ => Err(CalibrationError::Failed(
            "the benchmark gave a wrong result".to_owned(),
        )),
    }
}

/// The part of a run that is not the method calls.
fn overhead_ns(timing: &Timing) -> u64 {
    let process = timing.cpu_time.unwrap_or(timing.wall_time);
    u64::try_from(process.as_nanos())
        .unwrap_or(u64::MAX)
        .saturating_sub(timing.runtime_ns)
}

/// The fingerprint a [`ReferenceTime`] is kept under: FNV-1a, so that it means the same in every
/// build.
fn key(environment: &Environment, problem: &Problem) -> String {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    let mut add = |bytes: &[u8]| {
        // The length keeps neighbouring parts from running into each other.
        for &byte in (bytes.len() as u64).to_le_bytes().iter().chain(bytes) {
            hash = (hash ^ u64::from(byte)).wrapping_mul(0x0100_0000_01b3);
        }
    };
    add(&json(environment));
    add(&json(&problem.meta.signature));
    add(&json(&problem.meta.checker));
    // Only when there is one, so that a method problem's fingerprint stays what it was.
    if let Some(design) = &problem.meta.design {
        add(&json(design));
    }
    if let Some(round_trip) = &problem.meta.round_trip {
        add(&json(round_trip));
    }
    add(problem.reference.as_bytes());
    for case in &problem.cases {
        add(&json(&case.args));
    }
    format!("{hash:016x}")
}

fn json(value: &impl Serialize) -> Vec<u8> {
    serde_json::to_vec(value).expect("these always serialise to JSON")
}

/// The CPU's name in `/proc/cpuinfo`: `model name` on x86, the implementer and part numbers on
/// ARM.
fn cpu_model(cpuinfo: &str) -> String {
    let field = |name: &str| {
        cpuinfo.lines().find_map(|line| {
            let (key, value) = line.split_once(':')?;
            (key.trim() == name).then(|| value.trim().to_owned())
        })
    };
    field("model name")
        .or_else(|| {
            let implementer = field("CPU implementer")?;
            let part = field("CPU part")?;
            Some(format!("implementer {implementer} part {part}"))
        })
        .unwrap_or_else(|| "unknown".to_owned())
}
