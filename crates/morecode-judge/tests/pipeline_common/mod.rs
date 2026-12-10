//! What the pipeline tests share: the judge of this machine, the Two Sum fixture, and a run that
//! checks the order of its events.
//!
//! A test that cannot run here is skipped with the reason on stderr. `MORECODE_REQUIRE_SANDBOX`
//! (`full` or `container`) turns a skip into a failure, as in `tests/sandbox.rs`.

#![allow(dead_code)]

use std::io::Write;
use std::path::Path;
use std::sync::OnceLock;
use std::time::Duration;

use morecode_judge::pack::{self, Problem};
use morecode_judge::pipeline::{
    Control, Event, Judge, Limits, Mode, Request, Summary, TestCase, Verdict,
};
use morecode_judge::runtime::Runtime;
use morecode_judge::sandbox::{Layer, Level, Sandbox};

/// Writes to the real stderr: `eprintln!` is captured by the test harness and never shown.
pub fn say(text: &str) {
    let _ = writeln!(std::io::stderr(), "{}", text.trim_end());
}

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

/// What `MORECODE_REQUIRE_SANDBOX` asks for, if anything.
pub fn required() -> Option<Level> {
    match std::env::var("MORECODE_REQUIRE_SANDBOX").as_deref() {
        Err(_) | Ok("") => None,
        Ok("full") => Some(Level::Full),
        Ok("container") => Some(Level::Container),
        Ok(other) => panic!(
            "MORECODE_REQUIRE_SANDBOX={other:?} is not a level: use `full`, `container` or nothing"
        ),
    }
}

/// Skips a test, or fails it when `MORECODE_REQUIRE_SANDBOX` is set.
pub fn skip(test: &str, why: &str) {
    if let Some(level) = required() {
        panic!("MORECODE_REQUIRE_SANDBOX={level:?}, but {test} cannot run: {why}");
    }
    say(&format!("skipped {test}: {why}"));
}

/// The judge of this machine: the detected sandbox and the bundled runtime. `None` (and the
/// test skipped) without the runtime, or with a sandbox below what `MORECODE_REQUIRE_SANDBOX`
/// asks for.
pub fn judge(test: &str) -> Option<&'static Judge> {
    static JUDGE: OnceLock<Result<Judge, String>> = OnceLock::new();
    let judge = JUDGE.get_or_init(|| {
        let runtime = Runtime::resolve().map_err(|error| {
            format!("no bundled runtime ({error}); run scripts/fetch-runtime.sh")
        })?;
        let sandbox = Sandbox::detect();
        say(&sandbox.detection().to_string());
        Ok(Judge::new(sandbox, runtime))
    });
    match judge {
        Ok(judge) => {
            let level = judge.sandbox().detection().level();
            if let Some(wanted) = required()
                && level != wanted
            {
                skip(test, &format!("the sandbox is {level:?}, not {wanted:?}"));
                return None;
            }
            Some(judge)
        }
        Err(why) => {
            skip(test, why);
            None
        }
    }
}

/// Whether the judge measures memory and bounds it with the cgroup layer.
pub fn has_cgroup(judge: &Judge) -> bool {
    judge.sandbox().detection().available(Layer::Cgroup)
}

pub fn two_sum() -> Problem {
    let pack = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/example");
    pack::load_problem(&pack, "two-sum").unwrap_or_else(|errors| panic!("{errors:#?}"))
}

pub const TWO_SUM: &str = "\
class Solution:
    def twoSum(self, nums: list[int], target: int) -> list[int]:
        seen = {}
        for i, x in enumerate(nums):
            if target - x in seen:
                return [seen[target - x], i]
            seen[x] = i
        return []
";

/// Limits roomy enough for any correct answer here, tight enough to end a loop soon.
pub fn limits() -> Limits {
    Limits::new(Duration::from_secs(2), 256)
}

/// Runs `code` on `cases` and returns the events and the summary, having checked the events'
/// order: `Started` first, cases in order from 0, exactly one `Finished`, last, equal to the
/// summary.
pub fn run_with(
    judge: &Judge,
    problem: &Problem,
    code: &str,
    mode: Mode,
    cases: &[TestCase],
    limits: Limits,
    control: &Control<'_>,
) -> (Vec<Event>, Summary) {
    let request = Request {
        problem,
        code,
        mode,
        cases,
        limits,
    };
    let mut events = Vec::new();
    let summary = judge
        .run(&request, control, &mut |event| events.push(event))
        .expect("a request with cases is never refused");
    assert!(
        matches!(events.first(), Some(Event::Started { total }) if *total == cases.len()),
        "{events:#?}"
    );
    assert_eq!(
        events.last(),
        Some(&Event::Finished(summary.clone())),
        "{events:#?}"
    );
    let finished = events
        .iter()
        .filter(|e| matches!(e, Event::Finished(_)))
        .count();
    assert_eq!(finished, 1, "{events:#?}");
    for (i, case) in cases_of(&events).into_iter().enumerate() {
        assert_eq!(case.index, i, "{events:#?}");
    }
    (events, summary)
}

pub fn run(
    judge: &Judge,
    problem: &Problem,
    code: &str,
    mode: Mode,
    cases: &[TestCase],
) -> (Vec<Event>, Summary) {
    run_with(
        judge,
        problem,
        code,
        mode,
        cases,
        limits(),
        &Control::default(),
    )
}

pub fn cases_of(events: &[Event]) -> Vec<&morecode_judge::pipeline::CaseReport> {
    events
        .iter()
        .filter_map(|event| match event {
            Event::Case(case) => Some(case),
            _ => None,
        })
        .collect()
}

/// Every case's verdict, in order.
pub fn verdicts(events: &[Event]) -> Vec<Verdict> {
    cases_of(events).iter().map(|case| case.verdict).collect()
}
