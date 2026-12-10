//! The harness's `functools.cache` against the C one. A test binary of its own, so no other test
//! competes for the CPU while it measures.
//!
//! The bound of twice C's time is strict while the machine has a CPU to spare, and under
//! `MORECODE_REQUIRE_TIME_BUDGETS` (see `load/mod.rs`).

mod load;

use std::time::Duration;

use load::Budget;
use morecode_judge::harness::{Harness, Outcome, RunOptions, run};
use morecode_judge::pack::{Param, Signature};
use morecode_judge::runtime::Runtime;
use serde_json::json;

#[test]
fn the_cache_is_within_twice_the_c_lru_cache() {
    // A top-down DP over 500 × 500 states, timed against the C `lru_cache` in the same process;
    // the best of several rounds of each, so a busy moment does not decide it. The time is the
    // thread's CPU time: a wait for a CPU is not the cache's, and on a busy machine it fell on one
    // side or the other (ratios from 1.1 to 3.2 by the wall clock, 1.5 to 1.8 by CPU time).
    // Fifteen rounds, as a test passes on one measurement in budget: with five, a cache that is
    // just too slow measured as low as 1.5 now and then.
    let solution = r#"
import functools, gc, time, _functools

def c_cache(f):
    return _functools._lru_cache_wrapper(f, None, False, functools._CacheInfo)

def grid(decorate, n):
    @decorate
    def paths(i, j):
        if i == 0 or j == 0:
            return 1
        return (paths(i - 1, j) + paths(i, j - 1)) % 1_000_000_007
    for i in range(0, n, 50):
        paths(i, i)
    return paths(n - 1, n - 1)

def timed(decorate, n):
    start = time.thread_time()
    grid(decorate, n)
    elapsed = time.thread_time() - start
    gc.collect()
    return elapsed

class Solution:
    def f(self, n):
        assert grid(functools.cache, n) == grid(c_cache, n)
        assert not isinstance(functools.cache(len), _functools._lru_cache_wrapper)
        ours, theirs = [], []
        for _ in range(15):
            ours.append(timed(functools.cache, n))
            theirs.append(timed(c_cache, n))
        return min(ours) / min(theirs)
"#;
    let harness = Harness::new(
        Signature {
            class: "Solution".into(),
            method: "f".into(),
            params: vec![Param {
                name: "n".into(),
                ty: "int".parse().unwrap(),
            }],
            returns: "float".parse().unwrap(),
        },
        false,
    );
    let dir = tempfile::tempdir().unwrap();
    harness
        .prepare(dir.path(), solution, [&[json!(500)][..]])
        .unwrap();
    let runtime = Runtime::resolve().expect("the bundled runtime: run scripts/fetch-runtime.sh");
    // The budget is in seconds of the cache for each second of C's. A shared core or a cold
    // processor cache can still move the ratio on a machine with no CPU to spare; the pure-Python
    // `lru_cache`, the slower cache this guards against, is past both.
    Budget::millis(2000, 3000).assert("the cache, for each second of the C one's", || {
        let options = RunOptions {
            timeout: Some(Duration::from_secs(120)),
            ..RunOptions::default()
        };
        let output = run(Harness::command(&runtime, dir.path()), options).unwrap();
        let report = output.report().unwrap();
        let Outcome::Ok { output: ratio, .. } = &report.cases[0].outcome else {
            panic!("{:?}\n{}", report.cases[0].outcome, output.stderr.text);
        };
        Duration::from_secs_f64(ratio.as_f64().unwrap())
    });
}
