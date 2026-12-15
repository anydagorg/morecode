//! Loading 500 bundled problems, as the server does before it answers, stays quick in a release
//! build: the plan's cold start is under 1.5 s for the whole app. In a binary of its own, so that
//! no other test competes with it for the processor.
//!
//! The problems have the cases that make a real pack big, so a load that reads them is several
//! times over the budget. A debug build parses TOML many times slower, so there the budget is only
//! a coarse guard. CI runs this test in a release build too.
//!
//! The first load is timed after the fixture is written out, and its store lives in memory: either
//! would otherwise put the disk's backlog of those 10,000 files in the measurement. What is timed
//! is the load itself: hashing and reading the packs, and writing the index.

mod catalog_common;

use std::time::{Duration, Instant};

use catalog_common::{World, write};

const PROBLEMS: usize = 500;
const CASES: usize = 20;

#[test]
fn loading_500_bundled_problems_takes_under_250_ms() {
    const BUDGET: Duration = if cfg!(debug_assertions) {
        Duration::from_secs(2)
    } else {
        Duration::from_millis(250)
    };
    let world = World::new_for_timing();
    let pack = world.bundled().join("starter");
    write(
        pack.join("pack.toml"),
        "format = 1\nname = \"starter\"\nversion = \"0.1.0\"\nlicence = \"MIT\"\nsubject = \"algorithms\"\n",
    );
    // About 5 kB a case, 100 kB a problem: a quarter of the bundled packs' average.
    let numbers: Vec<String> = (100_000..100_700).map(|n| n.to_string()).collect();
    let case = format!("{{\"args\": [[{}]], \"expected\": 0}}", numbers.join(","));
    let python = "class Solution:\n    def f(self, n: list[int]) -> int:\n        return 0\n";
    for i in 0..PROBLEMS {
        let dir = pack.join(format!("problems/problem-{i:04}"));
        write(
            dir.join("meta.toml"),
            "title = \"Zero\"\ndifficulty = \"Easy\"\ntopics = [\"Math\"]\n\
             [signature]\nmethod = \"f\"\nreturns = \"int\"\n\
             params = [{ name = \"n\", type = \"list[int]\" }]\n",
        );
        write(dir.join("problem.md"), "Return 0.\n");
        write(dir.join("hints.md"), "## Hint 1\n\nZero.\n");
        write(dir.join("solution.md"), "Return 0.\n");
        write(dir.join("reference.py"), python);
        write(dir.join("starter.py"), python);
        for n in 1..=CASES {
            write(dir.join(format!("tests/{n:03}.json")), &case);
        }
    }

    // Write the fixture out before the clock starts: the first start writes the index, and neither
    // that write nor the pack reads may wait for the disk to finish with the files just written.
    world.flush();

    // The first start writes the index; a later one finds it written.
    let timed = || {
        let started = Instant::now();
        let catalog = world.load();
        let took = started.elapsed();
        assert_eq!(catalog.len(), PROBLEMS);
        assert_eq!(catalog.diagnostics(), []);
        took
    };
    let first = timed();
    let mut later: Vec<Duration> = (0..5).map(|_| timed()).collect();
    later.sort();
    let median = later[later.len() / 2];
    println!("{PROBLEMS} problems: first load {first:?}, later loads: median {median:?}");
    assert!(first < BUDGET, "first load {first:?}");
    assert!(median < BUDGET, "later loads: median {median:?}");

    // The cases are valid: the load was not quick for leaving the problems out.
    assert!(world.load().problem("problem-0499").unwrap().is_some());
}
