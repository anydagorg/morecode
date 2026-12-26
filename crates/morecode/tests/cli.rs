//! Every command, as a process, against a server on a temporary data directory, which the first
//! command starts.
//!
//! The server needs the bundled runtime. Without it those tests are skipped with the reason on
//! stderr; `MORECODE_REQUIRE_SANDBOX` turns the skip into a failure, as in the judge's tests.

mod past;

use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Command, Output, Stdio};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use morecode_api::server::ServerInfo;
use morecode_judge::pack::Subject;
use morecode_judge::runtime::Runtime;
use serde_json::{Value, json};
use tempfile::TempDir;

const TWO_SUM: &str = "class Solution:
    def twoSum(self, nums, target):
        seen = {}
        for i, x in enumerate(nums):
            if target - x in seen:
                return [seen[target - x], i]
            seen[x] = i
";

/// Right only when the answer is the first two positions: not for the second example.
const FIRST_TWO: &str = "class Solution:
    def twoSum(self, nums, target):
        return [0, 1]
";

const ASLEEP: &str = "import time
class Solution:
    def twoSum(self, nums, target):
        time.sleep(15)
";

fn has_runtime() -> bool {
    let found = Runtime::resolve();
    if let Err(error) = &found {
        assert!(
            std::env::var_os("MORECODE_REQUIRE_SANDBOX").is_none_or(|v| v.is_empty()),
            "{error}"
        );
        eprintln!("skipped: {error}");
    }
    found.is_ok()
}

/// A data directory, and whatever server a command started on it, stopped at the end.
struct Home {
    dir: TempDir,
    /// The bundled packs directory the server reads. By default it holds the starter pack alone,
    /// whatever else `packs/` ships.
    packs: PathBuf,
}

impl Drop for Home {
    fn drop(&mut self) {
        let Some(info) = self.server() else { return };
        // A stand-in server of a test is this very process.
        if info.pid == std::process::id() {
            return;
        }
        let _ = Command::new("kill")
            .args(["-TERM", &info.pid.to_string()])
            .status();
        let deadline = Instant::now() + Duration::from_secs(10);
        while self.server().is_some() && Instant::now() < deadline {
            thread::sleep(Duration::from_millis(20));
        }
    }
}

fn stdout(output: &Output) -> String {
    String::from_utf8_lossy(&output.stdout).into_owned()
}

fn stderr(output: &Output) -> String {
    String::from_utf8_lossy(&output.stderr).into_owned()
}

impl Home {
    fn new() -> Self {
        Self {
            dir: TempDir::new().unwrap(),
            packs: Path::new(env!("CARGO_MANIFEST_DIR")).join("../../testdata/starter-only"),
        }
    }

    /// Adds the checkout's NeetCode path, with no lessons, in a user pack with no problems of its
    /// own. Before the first command, which starts the server.
    fn with_the_neetcode_topics(self) -> Self {
        let pack = self.path().join("packs/learn");
        std::fs::create_dir_all(pack.join("problems")).unwrap();
        std::fs::create_dir_all(pack.join("roadmaps")).unwrap();
        let manifest = "format = 1\nname = \"learn\"\nversion = \"0.1.0\"\nlicence = \"MIT\"\n";
        std::fs::write(pack.join("pack.toml"), manifest).unwrap();
        let shipped = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../packs/neetcode-150/roadmaps/neetcode.toml");
        std::fs::copy(shipped, pack.join("roadmaps/neetcode.toml")).unwrap();
        self
    }

    /// Adds the checkout's NeetCode path and lessons, in a user pack with no problems of its own,
    /// so the learning path is the shipped one over the starter pack's problems.
    fn with_the_neetcode_path(self) -> Self {
        let home = self.with_the_neetcode_topics();
        let shipped = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packs/neetcode-150/wiki");
        copy_dir(&shipped, &home.path().join("packs/learn/wiki"));
        home
    }

    fn path(&self) -> &Path {
        self.dir.path()
    }

    fn server(&self) -> Option<ServerInfo> {
        ServerInfo::read(self.path()).ok().flatten()
    }

    /// Writes `text` to a file of this home, for a command to read.
    fn file(&self, name: &str, text: &str) -> String {
        let path: PathBuf = self.path().join(name);
        std::fs::write(&path, text).unwrap();
        path.to_str().unwrap().to_owned()
    }

    fn command(&self, args: &[&str]) -> assert_cmd::Command {
        let mut command = assert_cmd::Command::new(env!("CARGO_BIN_EXE_morecode"));
        command
            .env("MORECODE_HOME", self.path())
            .env("MORECODE_PACKS", &self.packs)
            .args(args)
            .timeout(Duration::from_secs(120));
        command
    }

    fn output(&self, args: &[&str]) -> Output {
        self.command(args).output().unwrap()
    }

    /// The stdout of a command that must exit with `code`.
    fn exits(&self, code: i32, args: &[&str]) -> String {
        let output = self.output(args);
        assert_eq!(
            output.status.code(),
            Some(code),
            "{args:?}\nstdout: {}\nstderr: {}",
            stdout(&output),
            stderr(&output)
        );
        stdout(&output)
    }

    fn ok(&self, args: &[&str]) -> String {
        self.exits(0, args)
    }

    fn json(&self, args: &[&str]) -> Value {
        let text = self.ok(&[args, &["--json"]].concat());
        serde_json::from_str(&text).unwrap_or_else(|error| panic!("{error}: {text:?}"))
    }

    /// What a command that must fail says.
    fn refused(&self, args: &[&str]) -> String {
        let output = self.output(args);
        assert_eq!(output.status.code(), Some(1), "{args:?}: {output:?}");
        stderr(&output)
    }
}

fn copy_dir(from: &Path, to: &Path) {
    std::fs::create_dir_all(to).unwrap();
    for entry in std::fs::read_dir(from).unwrap() {
        let entry = entry.unwrap();
        let (from, to) = (entry.path(), to.join(entry.file_name()));
        if entry.file_type().unwrap().is_dir() {
            copy_dir(&from, &to);
        } else {
            std::fs::copy(from, to).unwrap();
        }
    }
}

fn contains(text: &str, parts: &[&str]) {
    for part in parts {
        assert!(text.contains(part), "`{part}` is not in:\n{text}");
    }
}

#[test]
fn a_command_starts_the_server_and_the_next_one_finds_it() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    assert_eq!(home.server(), None);

    let all = home.json(&["problems"]);
    assert_eq!(all.as_array().unwrap().len(), 18);
    let first = home.server().expect("a server was started");
    home.ok(&["problems"]);
    assert_eq!(home.server(), Some(first.clone()));

    // A server that was killed leaves its server.json behind.
    let killed = Command::new("kill")
        .args(["-KILL", &first.pid.to_string()])
        .status()
        .unwrap();
    assert!(killed.success());
    while TcpStream::connect((first.host, first.port)).is_ok() {
        thread::sleep(Duration::from_millis(10));
    }
    home.ok(&["problems"]);
    let second = home.server().unwrap();
    assert_ne!(second.pid, first.pid);
}

#[test]
fn a_server_that_cannot_start_says_why() {
    let home = Home::new();

    let output = home
        .command(&["problems"])
        .env("MORECODE_PACKS", home.path().join("nowhere"))
        .output()
        .unwrap();

    assert_eq!(output.status.code(), Some(1));
    contains(
        &stderr(&output),
        &["cannot start the MoreCode server", "morecode:"],
    );
}

#[test]
fn problems_are_filtered_listed_and_shown() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();

    // The plan's own words: the topic is written in any case.
    let listed = home.ok(&[
        "problems",
        "--difficulty",
        "medium",
        "--topic",
        "sliding window",
    ]);
    assert_eq!(listed, "  ·  longest-substring  Medium\n");
    let found = home.json(&["problems", "two sum", "--difficulty", "EASY"]);
    assert_eq!(found[0]["slug"], "two-sum");
    assert_eq!(home.json(&["problems", "--status", "solved"]), json!([]));
    assert_eq!(home.json(&["problems", "--topic", "no such"]), json!([]));
    let by_title = home.json(&["problems", "--sort", "title"]);
    assert_eq!(by_title.as_array().unwrap().len(), 18);

    contains(&home.ok(&["star", "two-sum"]), &["starred two-sum"]);
    assert_eq!(
        home.ok(&["problems", "--starred"]),
        "  ·  two-sum  Easy  ★\n"
    );
    assert_eq!(home.json(&["unstar", "two-sum"])["starred"], false);
    contains(
        &home.ok(&["problems", "--starred"]),
        &["no problem matches"],
    );

    let shown = home.ok(&["show", "two-sum"]);
    contains(
        &shown,
        &[
            "Two Sum (two-sum)",
            "Solution.twoSum(nums: list[int], target: int) -> list[int]",
            "--hints",
        ],
    );
    assert!(!shown.contains("Hint 1"), "{shown}");
    contains(
        &home.ok(&["show", "two-sum", "--hints", "--solution"]),
        &["Hint 1"],
    );
    let json = home.json(&["show", "two-sum"]);
    assert!(json["statement"].is_string());
    // How many cases a Submit checks, in the JSON and in the line of facts.
    let cases = json["case_count"]
        .as_u64()
        .unwrap_or_else(|| panic!("{json}"));
    assert!(cases > 3, "{json}");
    let counted = format!(" · {cases} cases");
    contains(&shown, &[counted.as_str()]);

    contains(
        &home.refused(&["show", "nope"]),
        &["morecode: there is no problem `nope`"],
    );
    let refused: Value = serde_json::from_str(&home.refused(&["star", "nope", "--json"])).unwrap();
    assert_eq!(refused["code"], "unknown_problem");
}

#[test]
fn the_path_lists_the_topics_in_their_groups_and_follows_reading_and_solving() {
    if !has_runtime() {
        return;
    }
    let home = Home::new().with_the_neetcode_path();
    // A topic's line, not the title's, which names the current one too.
    let row = |shown: &str, topic: &str| -> String {
        let found = shown
            .lines()
            .find(|l| l.contains(topic) && !l.contains("Learning path"));
        found.expect(topic).to_owned()
    };

    // A fresh store: 20 topics in seven groups, none started, the first one current.
    let shown = home.ok(&["path"]);
    contains(
        &shown,
        &["Learning path: 0 of 20 topics done, now 1. Big-O"],
    );
    let groups = [
        "Foundations",
        "Core patterns",
        "Data structures",
        "Search and graphs",
        "Ranges and choices",
        "Dynamic programming",
        "Extras",
    ];
    contains(&shown, &groups);
    let at: Vec<usize> = groups.iter().map(|g| shown.find(g).unwrap()).collect();
    assert!(at.is_sorted(), "{shown}");
    assert_eq!(
        shown.lines().filter(|l| l.contains(". ")).count(),
        // The title, which names the current topic, and the 20 topics.
        21,
        "{shown}"
    );
    let big_o = row(&shown, "1. Big-O");
    assert!(
        big_o.starts_with("  ▶") && big_o.contains("not started") && big_o.contains("no problems"),
        "{big_o:?}"
    );
    let arrays = shown
        .lines()
        .find(|l| l.contains("3. Arrays & Hashing"))
        .unwrap();
    assert!(
        arrays.starts_with("  ·") && arrays.ends_with("0/3 solved"),
        "{arrays:?}"
    );

    // Reading Big-O's one page makes it done, and Python for interviews the current topic.
    contains(&home.ok(&["wiki", "read", "big-o"]), &["marked big-o read"]);
    let shown = home.ok(&["path"]);
    contains(
        &shown,
        &["1 of 20 topics done, now 2. Python for interviews"],
    );
    let big_o = row(&shown, "1. Big-O");
    assert!(
        big_o.starts_with("  ✓") && big_o.contains("lesson read"),
        "{big_o:?}"
    );

    // Solving a problem of a topic starts it, and it is then the current topic.
    let file = home.file("right.py", TWO_SUM);
    home.ok(&["submit", "two-sum", &file]);
    let shown = home.ok(&["path"]);
    let arrays = row(&shown, "3. Arrays & Hashing");
    assert!(
        arrays.starts_with("  ▶")
            && arrays.contains("in progress")
            && arrays.ends_with("1/3 solved"),
        "{arrays:?}"
    );

    let json = home.json(&["path"]);
    assert_eq!(json["current"], "arrays-and-hashing");
    assert_eq!(json["done"], 1);
    assert_eq!(json["topics"].as_array().unwrap().len(), 20);

    // The problems list in the same order.
    let listed = home.json(&["problems", "--sort", "path"]);
    let on_the_path: Vec<&str> = json["topics"]
        .as_array()
        .unwrap()
        .iter()
        .flat_map(|t| t["problems"].as_array().unwrap())
        .map(|p| p["slug"].as_str().unwrap())
        .collect();
    let listed: Vec<&str> = listed
        .as_array()
        .unwrap()
        .iter()
        .map(|p| p["slug"].as_str().unwrap())
        .collect();
    assert_eq!(listed, on_the_path);
}

#[test]
fn a_problem_of_two_topics_keeps_their_order_and_counts_under_the_first() {
    if !has_runtime() {
        return;
    }
    let home = Home::new().with_the_neetcode_topics();
    let arrays = "Arrays & Hashing";
    let total = |topic: &str| -> u64 {
        let path = home.json(&["path"]);
        let found = path["topics"]
            .as_array()
            .unwrap()
            .iter()
            .find(|t| t["name"] == topic);
        found.expect(topic)["total"].as_u64().unwrap()
    };
    let before = (total("Trees"), total(arrays));
    home.ok(&["new", "two-ways", "--topic", "Trees", "--topic", arrays]);

    contains(
        &home.ok(&["show", "two-ways"]),
        &["Easy · Trees, Arrays & Hashing"],
    );
    for topic in ["trees", "arrays & hashing"] {
        let found = home.json(&["problems", "two-ways", "--topic", topic]);
        assert_eq!(found[0]["topics"], json!(["Trees", arrays]), "{topic}");
    }
    assert_eq!((total("Trees"), total(arrays)), (before.0 + 1, before.1));
}

#[test]
fn drafts_are_kept() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let starter = home.ok(&["draft", "get", "two-sum"]);
    contains(&starter, &["class Solution"]);

    // No newline is added to what `draft get` prints.
    let file = home.file("draft.py", "x = 1");
    contains(&home.ok(&["draft", "set", "two-sum", &file]), &["saved"]);
    assert_eq!(home.ok(&["draft", "get", "two-sum"]), "x = 1");
    home.command(&["draft", "set", "two-sum", "-"])
        .write_stdin("y = 2\n")
        .assert()
        .success();
    assert_eq!(home.json(&["draft", "get", "two-sum"])["code"], "y = 2\n");
    home.ok(&["draft", "reset", "two-sum"]);
    assert_eq!(home.ok(&["draft", "get", "two-sum"]), starter);
    contains(
        &home.refused(&["draft", "set", "two-sum", "/no/such/file"]),
        &["cannot read /no/such/file"],
    );
}

#[test]
fn reviews_are_listed_started_and_moved() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    // A first solve comes back the next day: two-sum's was two days ago, the other's just now.
    let solved = [("two-sum", 2), ("longest-substring", 0)];
    past::solved(home.path(), &solved, "half an idea");
    assert_eq!(
        home.ok(&["review"]),
        "To review today\n  two-sum            Easy    Day 1  1 day late  if you pass: back in 3 days\n\
         Next\n  \
         longest-substring  Medium  Day 1  tomorrow    if you pass: back in 3 days\n"
    );
    contains(
        &home.ok(&["review", "two-sum"]),
        &[
            "two-sum is to review: 1 day late",
            "on Day 1; if you pass: back in 3 days",
            "last solved 2 days ago in 18:40, with a struggle: it took long",
        ],
    );
    contains(
        &home.ok(&["review", "start", "longest-substring"]),
        &["nothing changed", "comes back tomorrow"],
    );

    contains(
        &home.ok(&["review", "start", "two-sum"]),
        &["back to its starter code", "morecode history --not-run 1"],
    );
    contains(&home.ok(&["draft", "get", "two-sum"]), &["class Solution"]);
    let again = home.json(&["review", "start", "two-sum"]);
    assert_eq!(again["started"], false);
    contains(
        &home.ok(&["history", "two-sum"]),
        &["Not run (--not-run 1)", "Accepted"],
    );
    let listed = home.json(&["history", "two-sum"]);
    assert_eq!(listed[0]["not_run"], true, "{listed}");
    assert_eq!(listed[1]["verdict"], "accepted");
    assert_eq!(
        home.json(&["history", "--limit", "1"])
            .as_array()
            .unwrap()
            .len(),
        1
    );

    // Hints, the solution and older code: each is noted, and the solve then is a struggle.
    home.ok(&["show", "two-sum"]);
    home.ok(&["show", "two-sum", "--hints"]);
    home.ok(&["show", "two-sum", "--solution"]);
    contains(
        &home.ok(&["history", "--not-run", "1"]),
        &["Not run", "half an idea"],
    );
    let file = home.file("right.py", TWO_SUM);
    home.ok(&["submit", "two-sum", &file]);
    // After Accepted it changes nothing.
    home.ok(&["history", "--id", "1"]);
    let after = home.json(&["review", "two-sum"]);
    assert_eq!(
        after["struggles"],
        json!(["hint", "solution", "older_code"])
    );
    assert_eq!((&after["days"], &after["step"]), (&json!(1), &json!(0)));

    contains(
        &home.ok(&["review", "set", "two-sum", "1d"]),
        &["two-sum comes back tomorrow (set by hand)"],
    );
    contains(
        &home.ok(&["review", "set", "two-sum", "never"]),
        &["two-sum never comes back"],
    );
    assert_eq!(
        home.json(&["review", "set", "two-sum", "auto"])["state"],
        "coming"
    );
    contains(&home.ok(&["review"]), &["Nothing to review today\nNext\n"]);
    contains(
        &home.refused(&["review", "set", "two-sum", "soon"]),
        &["`soon` is no date"],
    );
    contains(
        &home.refused(&["review", "set", "merge-intervals", "3d"]),
        &["not solved yet"],
    );
    contains(
        &home.ok(&["review", "merge-intervals"]),
        &["not solved yet"],
    );
    home.refused(&["history", "--not-run", "9"]);
}

#[test]
fn run_submit_history_and_cases_are_one_loop() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let wrong = home.file("wrong.py", FIRST_TWO);
    let right = home.file("right.py", TWO_SUM);
    contains(&home.ok(&["history"]), &["nothing run yet"]);
    contains(
        &home.refused(&["case", "keep", "two-sum", "1"]),
        &["there is no run of `two-sum`"],
    );

    // A Run reports every case, and a failing one is still a success of the command.
    let ran = home.output(&["run", "two-sum", &wrong]);
    assert_eq!(ran.status.code(), Some(0), "{ran:?}");
    contains(
        &stdout(&ran),
        &[
            "  Wrong answer  2/3 cases",
            "  case 2  nums = [1,3,4], target = 7   got [0,1]   expected [1,2]",
            "  keep it: morecode case keep two-sum 2",
        ],
    );
    // Each case as it ends, apart from the answer.
    contains(
        &stderr(&ran),
        &["morecode cancel ", "✓ case 1", "✗ case 2", "✓ case 3"],
    );

    contains(
        &home.refused(&["case", "keep", "two-sum", "1"]),
        &["case 1 of run #1 passed"],
    );
    contains(
        &home.refused(&["case", "keep", "two-sum", "9"]),
        &["run #1 has no case 9"],
    );
    assert_eq!(
        home.ok(&["case", "keep", "two-sum", "2"]),
        "kept as case #1\n"
    );
    let added = home.json(&[
        "case",
        "add",
        "two-sum",
        "--input",
        "[[5, 5], 10]",
        "--expected",
        "[0, 1]",
    ]);
    assert_eq!(added["origin"], "typed");
    contains(
        &home.ok(&["case", "list", "two-sum"]),
        &[
            "#1  nums = [1,3,4], target = 7  expects [1,2]  kept",
            "#2  nums = [5,5], target = 10",
        ],
    );
    contains(
        &home.refused(&["case", "add", "two-sum", "--input", "7"]),
        &["JSON array"],
    );
    contains(
        &home.refused(&["case", "add", "two-sum", "--input", "["]),
        &["--input is not valid JSON"],
    );
    contains(
        &home.refused(&["case", "add", "two-sum", "--input", "[1]"]),
        &["morecode:"],
    );
    contains(&home.ok(&["case", "rm", "two-sum", "2"]), &["deleted"]);
    contains(&home.refused(&["case", "rm", "two-sum", "2"]), &["2"]);
    assert_eq!(
        home.json(&["case", "list", "two-sum"])
            .as_array()
            .unwrap()
            .len(),
        1
    );

    // Run now includes the user's case; a submission that fails is exit code 2.
    contains(
        &home.ok(&["run", "two-sum", &wrong]),
        &["2/4 cases", "case 4 (yours)"],
    );
    let rejected = home.exits(2, &["submit", "two-sum", &wrong]);
    contains(&rejected, &["Wrong answer", "keep it:"]);

    let accepted = home.output(&["submit", "two-sum", &right, "--elapsed", "1122"]);
    assert_eq!(accepted.status.code(), Some(0), "{accepted:?}");
    contains(
        &stdout(&accepted),
        &["  Accepted  ", "× the reference · solved in 18:42"],
    );
    contains(&stderr(&accepted), &["✓ case 1"]);

    // It works, but costs far more than the reference: not accepted.
    let slow = home.file(
        "slow.py",
        &TWO_SUM.replacen("):\n", "):\n        sum(range(5_000_000))\n", 1),
    );
    contains(
        &home.exits(2, &["submit", "two-sum", &slow]),
        &[
            "  Works, but too slow  ",
            "Your logic is right",
            "× the CPU time of the reference solution (limit 50×)",
        ],
    );

    let judged = home.json(&["submit", "two-sum", &right]);
    assert_eq!(judged["finished"]["verdict"], "accepted");
    let ratio = judged["finished"]["ref_ratio"].as_f64().expect("compared");
    let id = judged["finished"]["submission"].to_string();
    assert_eq!(home.json(&["history", "--id", &id])["ref_ratio"], ratio);
    contains(&home.ok(&["history", "--id", &id]), &["× ref"]);
    let total = judged["total"].as_u64().unwrap() as usize;
    assert_eq!(judged["cases"].as_array().unwrap().len(), total);
    let quiet = home.output(&["run", "two-sum", &right, "--json"]);
    assert_eq!(
        stderr(&quiet),
        "",
        "--json prints nothing beside the answer"
    );

    let history = home.ok(&["history", "two-sum"]);
    contains(
        &history,
        &[
            "#7  two-sum  run     Accepted",
            "#1  two-sum  run",
            "just now",
        ],
    );
    let newest = home.json(&["history", "--limit", "2"]);
    assert_eq!(newest.as_array().unwrap().len(), 2);
    assert_eq!(newest[1]["mode"], "submit");
    contains(
        &home.ok(&["history", "--id", "1"]),
        &["#1  two-sum", "case 2  nums = [1,3,4]", "return [0, 1]"],
    );
    assert_eq!(home.json(&["history", "--id", "1"])["code"], FIRST_TWO);
    contains(&home.refused(&["history", "--id", "99"]), &["99"]);
    contains(&home.refused(&["history", "nope"]), &["nope"]);

    contains(&history, &["× ref"]);
    contains(
        &home.ok(&["progress"]),
        &["1 solved · 0 attempted · 17 not started", "✓  two-sum"],
    );
    assert_eq!(home.json(&["progress"])["solved"], 1);

    let broken = home.file("broken.py", "def f(:\n");
    contains(
        &home.exits(2, &["submit", "two-sum", &broken]),
        &["Syntax error", "on line 1"],
    );
    contains(
        &home.refused(&["submit", "nope", &right]),
        &["there is no problem `nope`"],
    );
}

#[test]
fn submit_takes_a_solve_time_and_solve_times_reads_it_oldest_first() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let right = home.file("right.py", TWO_SUM);
    let wrong = home.file("wrong.py", FIRST_TWO);
    let times = |home: &Home| home.json(&["solve-times", "two-sum"]);

    assert_eq!(
        home.ok(&["solve-times", "two-sum"]),
        "  no accepted submission carried a time\n"
    );
    // A time with a verdict that is not Accepted is dropped.
    home.exits(2, &["submit", "two-sum", &wrong, "--elapsed", "300"]);
    assert_eq!(times(&home), json!({"times": [], "best": null}));

    let slow = home.json(&["submit", "two-sum", &right, "--elapsed", "300"]);
    let slow = slow["finished"]["submission"].as_i64().unwrap();
    let fast = home.json(&["submit", "two-sum", &right, "--elapsed", "120"]);
    let fast = fast["finished"]["submission"].as_i64().unwrap();
    let same = home.json(&["submit", "two-sum", &right, "--elapsed", "120"]);
    let same = same["finished"]["submission"].as_i64().unwrap();

    let found = times(&home);
    let recorded: Vec<(i64, u64)> = found["times"]
        .as_array()
        .unwrap()
        .iter()
        .map(|time| {
            (
                time["submission"].as_i64().unwrap(),
                time["seconds"].as_u64().unwrap(),
            )
        })
        .collect();
    assert_eq!(recorded, [(slow, 300), (fast, 120), (same, 120)]);
    assert_eq!(found["best"]["submission"], fast, "the earliest of a tie");

    contains(
        &home.ok(&["solve-times", "two-sum"]),
        &["#", "05:00", "02:00", "best"],
    );
    contains(
        &home.refused(&["solve-times", "nope"]),
        &["there is no problem `nope`"],
    );
}

#[test]
fn stats_say_nothing_solved_yet_and_then_show_the_numbers() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    assert_eq!(home.ok(&["stats"]), "Nothing solved yet.\n");
    let empty = home.json(&["stats"]);
    assert_eq!(empty["solved"], 0);
    assert_eq!(empty["total"], 18);
    assert_eq!(empty["weeks"].as_array().unwrap().len(), 12);
    assert!(
        empty["weeks"]
            .as_array()
            .unwrap()
            .iter()
            .all(|week| week["new"] == 0 && week["reviewed"] == 0)
    );

    let right = home.file("right.py", TWO_SUM);
    home.ok(&["submit", "two-sum", &right, "--elapsed", "90"]);
    let shown = home.ok(&["stats"]);
    contains(
        &shown,
        &[
            "Solved 1 of 18",
            "Easy 1 of 6",
            "Last 12 weeks",
            "this week",
            "Topics to work on",
            "Not ranked yet (under three solved):",
            "Arrays & Hashing",
        ],
    );
    let stats = home.json(&["stats"]);
    assert_eq!(stats["solved"], 1);
    assert_eq!(stats["weeks"].as_array().unwrap().last().unwrap()["new"], 1);
    let arrays = stats["topics"]
        .as_array()
        .unwrap()
        .iter()
        .find(|topic| topic["name"] == "Arrays & Hashing")
        .unwrap();
    assert_eq!(arrays["total"], 3, "under its main topic only");
    assert_eq!(arrays["solved"], 1);
    assert_eq!(arrays["right_first_time"], 1);
    assert_eq!(arrays["usual_time_seconds"], 90.0);
    assert_eq!(arrays["ranked"], false);
}

#[test]
fn today_shows_the_steps_in_order_and_the_json_is_the_routes() {
    if !has_runtime() {
        return;
    }
    let home = Home::new().with_the_neetcode_topics();
    let empty = home.json(&["today"]);
    let area = &empty["areas"][0];
    assert_eq!(
        (&area["id"], &area["total"]),
        (&json!("algorithms"), &json!(18))
    );
    let steps = area["steps"].as_array().unwrap();
    assert_eq!(steps.len(), 1, "{empty}");
    assert_eq!(steps[0]["kind"], "next_topic");
    assert_eq!(steps[0]["topic"], "Arrays & Hashing");
    let shown = home.ok(&["today"]);
    contains(
        &shown,
        &[
            "Algorithms: 0 of 18 solved, 0 this week",
            "1. Next topic: Arrays & Hashing, 0 of 3 solved",
        ],
    );

    let file = home.file("draft.py", "x = 1");
    home.ok(&["draft", "set", "two-sum", &file]);
    let shown = home.ok(&["today"]);
    contains(
        &shown,
        &[
            "1. Continue: two-sum (Easy), draft saved just now",
            "2. Next topic: Arrays & Hashing",
        ],
    );
    let json = home.json(&["today"]);
    assert_eq!(json["areas"][0]["steps"][0]["kind"], "continue");
    assert_eq!(json["areas"][0]["steps"][0]["problem"]["slug"], "two-sum");

    let right = home.file("right.py", TWO_SUM);
    home.ok(&["submit", "two-sum", &right, "--elapsed", "90"]);
    let shown = home.ok(&["today"]);
    contains(&shown, &["1 of 18 solved, 1 this week", "1. Next topic"]);
    assert!(!shown.contains("Continue"), "{shown}");
}

#[test]
fn activity_draws_the_weeks_and_the_streak_and_the_json_is_the_routes() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let example =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../morecode-judge/tests/fixtures/example");
    copy_dir(&example, &home.path().join("packs/example"));

    let empty = home.json(&["activity"]);
    assert_eq!(empty["days"].as_array().unwrap().len(), 112, "{empty}");
    assert_eq!(
        empty["streak"],
        json!({"current": 0, "longest": 0, "today_done": false})
    );
    let shown = home.ok(&["activity"]);
    contains(
        &shown,
        &[
            "Last 16 weeks",
            "Mon  ",
            "Sun  ",
            "0 solved, 0 reviewed, 0 read, 0 cards, 0 quizzes",
            "Streak: 0 days, longest 0 days; nothing done today",
        ],
    );
    // Nothing is shaded in the grid; the key shows the shades.
    let grid: String = shown.lines().skip(1).take(7).collect();
    assert!(!grid.contains(['░', '▒', '▓', '█']), "{shown}");

    let right = home.file("right.py", TWO_SUM);
    home.ok(&["submit", "two-sum", &right]);
    home.ok(&["wiki", "read", "two-pointers"]);
    let json = home.json(&["activity", "--weeks", "2"]);
    let days = json["days"].as_array().unwrap();
    assert_eq!(days.len(), 14);
    let today = days.last().unwrap();
    assert_eq!(
        (&today["solved"], &today["reviewed"], &today["read"]),
        (&json!(1), &json!(0), &json!(1))
    );
    assert_eq!(
        json["streak"],
        json!({"current": 1, "longest": 1, "today_done": true})
    );
    let shown = home.ok(&["activity", "--weeks", "2"]);
    contains(
        &shown,
        &[
            "Last 2 weeks",
            "▒",
            "1 solved, 0 reviewed, 1 read",
            "Streak: 1 day, longest 1 day; done today",
        ],
    );
    assert_eq!(
        shown.matches('▒').count(),
        2,
        "the heat map and its key:\n{shown}"
    );
    assert_eq!(
        home.json(&["activity"])["days"].as_array().unwrap().len(),
        112
    );
    for weeks in ["0", "54"] {
        let failed = home.output(&["activity", "--weeks", weeks]);
        assert_eq!(failed.status.code(), Some(1), "{failed:?}");
        contains(&stderr(&failed), &["--weeks"]);
    }
}

#[test]
fn a_run_is_cancelled_from_another_terminal() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let asleep = home.file("asleep.py", ASLEEP);

    let mut finished = String::new();
    for (command, exit) in [("submit", 2), ("run", 1)] {
        let mut going = Command::new(env!("CARGO_BIN_EXE_morecode"))
            .env("MORECODE_HOME", home.path())
            .env("MORECODE_PACKS", &home.packs)
            .args([command, "two-sum", &asleep])
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .unwrap();
        let mut said = BufReader::new(going.stderr.take().unwrap());
        let mut first = String::new();
        said.read_line(&mut first).unwrap();
        // The server numbers its jobs; take the id as the command gives it.
        let id = first.split_whitespace().nth(1).unwrap().to_owned();
        assert_eq!(first, format!("run {id} (morecode cancel {id} stops it)\n"));

        let started = Instant::now();
        assert_eq!(home.ok(&["cancel", &id]), format!("cancelled run {id}\n"));
        // Read to the end first, so the command never waits for a full pipe.
        said.read_to_string(&mut String::new()).unwrap();
        let output = going.wait_with_output().unwrap();
        assert!(started.elapsed() < Duration::from_secs(10));
        assert_eq!(output.status.code(), Some(exit), "{command}");
        contains(&stdout(&output), &["Cancelled"]);
        finished = id;
    }

    contains(&home.refused(&["cancel", &finished]), &["already finished"]);
    contains(
        &home.refused(&["cancel", "999"]),
        &["there is no run `999`"],
    );
}

#[test]
fn settings_and_the_machine() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();

    contains(
        &home.ok(&["config", "get"]),
        &[
            "theme",
            "system",
            "primary",
            "green",
            "code_size_px",
            "app_text_percent",
            "remember_place",
            "timer_on_typing",
            "open_decks",
            "open_topics",
        ],
    );
    assert_eq!(home.ok(&["config", "get", "theme"]), "system\n");
    // Where you left off is kept unless it is turned off.
    assert_eq!(home.ok(&["config", "get", "remember_place"]), "true\n");
    for (word, told) in [("off", "false"), ("on", "true"), ("false", "false")] {
        assert_eq!(
            home.ok(&["config", "set", "remember_place", word]),
            format!("remember_place = {told}\n")
        );
        assert_eq!(
            home.ok(&["config", "get", "remember_place"]),
            format!("{told}\n")
        );
    }
    home.refused(&["config", "set", "remember_place", "maybe"]);
    assert_eq!(home.ok(&["config", "get", "remember_place"]), "false\n");
    // The timer starts when you type, unless it is turned off.
    assert_eq!(home.ok(&["config", "get", "timer_on_typing"]), "true\n");
    assert_eq!(
        home.ok(&["config", "set", "timer_on_typing", "off"]),
        "timer_on_typing = false\n"
    );
    assert_eq!(home.ok(&["config", "get", "timer_on_typing"]), "false\n");
    home.refused(&["config", "set", "timer_on_typing", "maybe"]);
    assert_eq!(
        home.ok(&["config", "set", "timer_on_typing", "on"]),
        "timer_on_typing = true\n"
    );
    // The sidebar has no sections to fold: the setting is gone.
    for refused in [
        &["config", "get", "folded_sections"][..],
        &["config", "set", "folded_sections", "none"],
    ] {
        contains(&home.refused(refused), &["folded_sections"]);
    }
    assert_eq!(
        home.json(&["config", "set", "theme", "paper"])["theme"],
        "paper"
    );
    assert_eq!(home.ok(&["config", "get", "primary"]), "green\n");
    assert_eq!(
        home.ok(&["config", "set", "primary", "purple"]),
        "primary = purple\n"
    );
    assert_eq!(home.ok(&["config", "get", "primary"]), "purple\n");
    contains(
        &home.refused(&["config", "set", "primary", "teal"]),
        &["primary"],
    );
    assert_eq!(home.ok(&["config", "get", "primary"]), "purple\n");
    assert_eq!(
        home.ok(&["config", "set", "code_size_px", "16"]),
        "code_size_px = 16\n"
    );
    contains(
        &home.refused(&["config", "set", "app_text_percent", "120"]),
        &["90, 100, 110, 125 or 150"],
    );
    // The server picks the run limits itself.
    contains(
        &home.refused(&["config", "set", "workers", "2"]),
        &["workers"],
    );
    contains(
        &home.refused(&["config", "set", "nonsense", "1"]),
        &["nonsense"],
    );
    contains(
        &home.refused(&["config", "get", "nonsense"]),
        &["there is no setting `nonsense`"],
    );

    contains(
        &home.ok(&["machine"]),
        &["cores", "a Submit runs alone", "sandbox: "],
    );
    assert!(home.json(&["machine"])["cores"].as_u64().unwrap() >= 1);
}

#[test]
fn mcp_setup_prints_each_agent_or_one_and_its_json_is_the_route() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    // The first command starts the server, with this environment.
    let output = home
        .command(&["mcp", "setup"])
        .env_remove("APPIMAGE")
        .output()
        .unwrap();
    assert!(output.status.success(), "{}", stderr(&output));
    let all = stdout(&output);
    contains(
        &all,
        &[
            "Claude Code\n",
            "    claude mcp add --scope user morecode -- morecode mcp\n",
            "OpenCode\n",
            "    opencode mcp add --global morecode -- morecode mcp\n",
            "in its `opencode.json`",
            "Other\n",
            "\"mcpServers\"",
            "No agent has used MoreCode yet.",
        ],
    );
    assert!(!all.contains("AppImage"), "{all}");

    let one = home.ok(&["mcp", "setup", "--agent", "opencode"]);
    assert!(one.starts_with("OpenCode\n"), "{one}");
    for absent in ["Claude Code", "Other", "No agent"] {
        assert!(!one.contains(absent), "{one}");
    }

    let route = morecode::client::Client::find(home.path())
        .unwrap()
        .get("/api/agents", &[])
        .unwrap();
    assert_eq!(home.json(&["mcp", "setup"]), route);
    assert_eq!(home.json(&["mcp", "setup", "--agent", "other"]), route);
    // No command is an agent's use.
    assert_eq!(route["last_use"], Value::Null);
    assert!(route.get("link").is_none(), "{route}");

    contains(
        &home.refused(&["mcp", "setup", "--agent", "codex"]),
        &["claude-code, opencode, other"],
    );
}

#[test]
fn mcp_setup_from_an_appimage_starts_with_its_link() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let output = home
        .command(&["mcp", "setup"])
        .env("APPIMAGE", "/home/me/Apps/MoreCode-0.4.0.AppImage")
        .output()
        .unwrap();
    assert!(output.status.success(), "{}", stderr(&output));

    assert!(
        stdout(&output).starts_with(
            "First, link this AppImage as the `morecode` command:\n    \
             mkdir -p ~/.local/bin\n    \
             ln -sf '/home/me/Apps/MoreCode-0.4.0.AppImage' ~/.local/bin/morecode\n\n\
             Claude Code\n"
        ),
        "{}",
        stdout(&output)
    );
}

#[test]
fn a_new_problem_and_checking_a_pack() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();

    let created = home.ok(&[
        "new",
        "my-sum",
        "--title",
        "My Sum",
        "--difficulty",
        "hard",
        "--topic",
        "Math",
    ]);
    contains(
        &created,
        &["created my-sum in ", "packs/local/problems/my-sum"],
    );
    contains(
        &home.ok(&["show", "my-sum"]),
        &["My Sum (my-sum)", "Hard · Math"],
    );
    contains(
        &home.refused(&["new", "two-sum"]),
        &["there already is a problem `two-sum`"],
    );

    // Relative to where the command is typed, not to where the server runs.
    home.command(&["pack", "check", "packs/local"])
        .current_dir(home.path())
        .assert()
        .success();
    let report = home.json(&[
        "pack",
        "check",
        home.path().join("packs/local").to_str().unwrap(),
    ]);
    assert_eq!(report["valid"], true);

    std::fs::create_dir(home.path().join("empty")).unwrap();
    let empty = home.path().join("empty");
    let bad = home.exits(1, &["pack", "check", empty.to_str().unwrap()]);
    contains(&bad, &["is not a valid pack", "pack.toml"]);
    contains(
        &home.refused(&["pack", "check", "/no/such/pack"]),
        &["is not a directory"],
    );
}

#[test]
fn lint_points_at_the_line_and_column_and_fmt_formats() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    // `😀` is two of the units a span counts in, and one column.
    let code = "x = 1\ny = '😀'; import os\n";
    let file = home.file("code.py", code);

    contains(
        &home.ok(&["lint", &file]),
        &[&format!(
            "{file}:2:17: F401 `os` imported but unused\n  fix: Remove unused import: `os`\n"
        )],
    );
    // The server's answer, with its own offsets.
    let answer = home.json(&["lint", &file]);
    let unused = answer["diagnostics"]
        .as_array()
        .unwrap()
        .iter()
        .find(|diagnostic| diagnostic["code"] == "F401")
        .unwrap();
    assert_eq!(unused["span"], json!({"from": 23, "to": 25}));
    assert!(unused["line"].is_null(), "unchanged: {unused}");

    let piped = home
        .command(&["lint", "-"])
        .write_stdin("missing\n")
        .output()
        .unwrap();
    contains(&stdout(&piped), &["<stdin>:1:1: F821 "]);
    let clean = home.file("clean.py", "x = 1\n");
    assert_eq!(home.ok(&["lint", &clean]), "  no problem found\n");

    // Printed, and the file is left alone until `--write`.
    let untidy = home.file("untidy.py", "x=1\n");
    assert_eq!(home.ok(&["fmt", &untidy]), "x = 1\n");
    assert_eq!(std::fs::read_to_string(&untidy).unwrap(), "x=1\n");
    contains(&home.ok(&["fmt", &untidy, "--write"]), &["formatted "]);
    assert_eq!(std::fs::read_to_string(&untidy).unwrap(), "x = 1\n");
    let broken = home.file("broken.py", "def f(:\n");
    contains(&home.refused(&["fmt", &broken]), &["morecode: "]);
}

/// A server that answers each route with what a test gives, and remembers what it was sent.
struct StandIn {
    home: Home,
    requests: Arc<Mutex<Vec<String>>>,
}

fn stand_in(answers: fn(&str) -> String) -> StandIn {
    let home = Home::new();
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let info = ServerInfo {
        host: "127.0.0.1".parse().unwrap(),
        port: listener.local_addr().unwrap().port(),
        pid: std::process::id(),
        token: "stand-in-token".to_owned(),
    };
    home.file("server.json", &serde_json::to_string(&info).unwrap());
    let requests = Arc::new(Mutex::new(Vec::new()));
    let seen = Arc::clone(&requests);
    thread::spawn(move || {
        for stream in listener.incoming() {
            let mut reader = BufReader::new(stream.unwrap());
            let mut head = String::new();
            while !head.ends_with("\r\n\r\n") {
                if reader.read_line(&mut head).unwrap() == 0 {
                    break;
                }
            }
            let lower = head.to_lowercase();
            // Closing over bytes not read resets the connection, so a body must say its length.
            assert!(!lower.contains("transfer-encoding:"), "chunked: {head}");
            let length = lower
                .lines()
                .find_map(|line| line.strip_prefix("content-length:").map(str::to_owned))
                .map_or(0, |value| value.trim().parse().unwrap());
            let mut body = vec![0; length];
            reader.read_exact(&mut body).unwrap();
            let route = head.split(" HTTP/").next().unwrap().to_owned();
            let answer = answers(&route);
            seen.lock()
                .unwrap()
                .push(format!("{head}{}", String::from_utf8(body).unwrap()));
            let _ = write!(
                reader.get_mut(),
                "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\
                 Connection: close\r\n\r\n{answer}",
                answer.len()
            );
        }
    });
    StandIn { home, requests }
}

/// A request with no body: a `PUT`.
#[test]
fn a_request_with_nothing_to_send_says_its_length_is_0() {
    let stand = stand_in(|_| "{\"slug\":\"two-sum\",\"starred\":true}".to_owned());

    stand.home.ok(&["star", "two-sum"]);

    let requests = stand.requests.lock().unwrap();
    let asked = requests
        .iter()
        .find(|request| request.starts_with("PUT /api/stars/two-sum "))
        .unwrap();
    contains(&asked.to_lowercase(), &["content-length: 0"]);
}

#[test]
fn a_proxy_in_the_environment_never_sees_the_token() {
    let stand = stand_in(|_| "[]".to_owned());

    stand
        .home
        .command(&["history"])
        .env("http_proxy", "http://127.0.0.1:1")
        .env("HTTP_PROXY", "http://127.0.0.1:1")
        .env("ALL_PROXY", "http://127.0.0.1:1")
        .assert()
        .success();
}

#[test]
fn a_wrong_command_line_is_exit_code_1_and_help_is_0() {
    let home = Home::new();

    for args in [
        &["bogus"][..],
        &["submit"],
        &["case", "keep", "two-sum", "0"],
        &["problems", "--difficulty", "trivial"],
        &["history", "two-sum", "--id", "1"],
    ] {
        home.exits(1, args);
    }
    contains(&home.ok(&["--help"]), &["problems", "submit", "Exit codes"]);
    home.ok(&["case", "--help"]);
    // None of these started a server.
    assert_eq!(home.server(), None);
}

#[test]
fn the_wiki_is_listed_searched_and_read() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    // The judge's example pack, as a user pack: two pages that link to each other.
    let example =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../morecode-judge/tests/fixtures/example");
    copy_dir(&example, &home.path().join("packs/example"));

    assert_eq!(
        home.ok(&["wiki"]),
        "  hash-map-lookup  Hash map lookup  Arrays & Hashing\n  \
         two-pointers     Two pointers     Two Pointers\n"
    );
    assert_eq!(
        home.ok(&["wiki", "--text", "point"]),
        "  two-pointers  Two pointers  Two Pointers\n"
    );
    contains(
        &home.ok(&["wiki", "--text", "nothing"]),
        &["no wiki page matches"],
    );
    assert_eq!(home.json(&["wiki"])[0]["slug"], "hash-map-lookup");

    let shown = home.ok(&["wiki", "two-pointers"]);
    contains(
        &shown,
        &[
            "Two pointers (two-pointers)\nTwo Pointers\n\nWalk a sorted list",
            "(wiki:hash-map-lookup)",
            "\n\nProblems\n  ·  two-sum  Easy\n",
            "\n\nLinked from\n  hash-map-lookup  Hash map lookup",
        ],
    );
    // Captions take the place of what a terminal cannot draw; `--json` has the data itself.
    contains(
        &shown,
        &[
            "in abcbad** (an animation, 12 steps)\n\n1. Start with an empty window.",
            "\n12. The longest stretch without a repeat is `cbad`, 4 letters.",
            "shrinks** (a drawing)\n\nA fixed window keeps",
        ],
    );
    assert!(!shown.contains(".json"), "{shown}");
    let page = home.json(&["wiki", "two-pointers"]);
    assert!(page["visuals"]["visuals/longest-window.json"]["visual"]["steps"].is_array());
    assert_eq!(page["problems"][0]["status"], "todo");
    assert_eq!(page["backlinks"][0]["slug"], "hash-map-lookup");
    contains(
        &home.ok(&["show", "two-sum"]),
        &["Wiki: hash-map-lookup, two-pointers"],
    );

    contains(
        &home.refused(&["wiki", "nope"]),
        &["morecode: there is no wiki page `nope`"],
    );
    let refused: Value = serde_json::from_str(&home.refused(&["wiki", "nope", "--json"])).unwrap();
    assert_eq!(refused["code"], "unknown_page");
}

#[test]
fn a_wiki_page_is_marked_read_and_unmarked() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let example =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../morecode-judge/tests/fixtures/example");
    copy_dir(&example, &home.path().join("packs/example"));

    assert_eq!(
        home.ok(&["wiki", "read", "two-pointers"]),
        "marked two-pointers read\n"
    );
    assert_eq!(
        home.ok(&["wiki"]),
        "  hash-map-lookup  Hash map lookup  Arrays & Hashing\n  \
         two-pointers     Two pointers     Two Pointers        read\n"
    );
    contains(
        &home.ok(&["wiki", "two-pointers"]),
        &["Two pointers (two-pointers)\nTwo Pointers\nRead just now\n\nWalk a sorted list"],
    );
    let page = home.json(&["wiki", "two-pointers"]);
    assert_eq!(page["read"], true);
    let at = page["read_at"].as_i64().expect("it says when");
    // Marking it again keeps its day.
    let again = home.json(&["wiki", "read", "two-pointers"]);
    assert_eq!(again["read_at"], at);

    assert_eq!(
        home.ok(&["wiki", "read", "two-pointers", "--undo"]),
        "unmarked two-pointers\n"
    );
    let page = home.json(&["wiki", "two-pointers"]);
    assert_eq!(
        (&page["read"], &page["read_at"]),
        (&json!(false), &json!(null))
    );
    assert_eq!(home.ok(&["wiki"]).matches("read").count(), 0);

    contains(
        &home.refused(&["wiki", "read", "nope"]),
        &["morecode: there is no wiki page `nope`"],
    );
}

/// The order the API, MCP and app tests ask for too.
#[test]
fn the_wiki_lists_a_topics_pages_in_order_starting_with_its_overview() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let fixtures = Path::new(env!("CARGO_MANIFEST_DIR")).join("../morecode-judge/tests/fixtures");
    for pack in ["example", "wiki-topics"] {
        copy_dir(&fixtures.join(pack), &home.path().join("packs").join(pack));
    }
    assert_eq!(
        home.ok(&["wiki"]),
        "  big-o                Big-O\n  \
         trees                Trees                Trees             One root, two children each\n  \
         depth-first          Depth-first          Trees\n  \
         binary-search-trees  Binary search trees  Trees\n  \
         two-pointers         Two pointers         Two Pointers\n  \
         hash-map-lookup      Hash map lookup      Arrays & Hashing\n"
    );
    contains(
        &home.ok(&["wiki", "depth-first"]),
        &["\n\nPrevious: trees\nNext: binary-search-trees\n"],
    );
    contains(&home.ok(&["wiki", "trees"]), &["\n\nNext: depth-first\n"]);
    contains(
        &home.ok(&["show", "maximum-depth-of-binary-tree"]),
        &["Wiki: trees, depth-first, binary-search-trees"],
    );
}

#[test]
fn sets_are_listed_and_read() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    // A pack's set: each `new` makes the server read the packs again.
    home.ok(&["new", "mine"]);
    let sets = home.path().join("packs/local/sets");
    std::fs::create_dir_all(&sets).unwrap();
    std::fs::write(
        sets.join("fixture.toml"),
        "title = \"Fixture\"\ndescription = \"Two packs.\"\n\
         [[sections]]\ntitle = \"First\"\nproblems = [\"two-sum\", \"mine\"]\n",
    )
    .unwrap();
    home.ok(&["new", "mine-too"]);

    let listed = home.ok(&["sets"]);
    contains(&listed, &["fixture", "Fixture", "local"]);
    let shown = home.ok(&["set", "show", "fixture"]);
    contains(
        &shown,
        &[
            "Fixture  (fixture, local)",
            "Two packs.",
            "First",
            "0/2 solved",
            "two-sum",
            "mine",
        ],
    );
    let json = home.json(&["set", "show", "fixture"]);
    assert_eq!(json["sections"][0]["problems"][0]["slug"], "two-sum");
    assert_eq!(json["pack"], "local");
    let found = home.json(&["problems", "--set", "fixture"]);
    assert_eq!(found.as_array().unwrap().len(), 2);
    contains(&home.refused(&["set", "show", "nope"]), &["no set `nope`"]);

    // The commands that made and changed your own sets are gone.
    contains(
        &home.refused(&["set", "new", "x"]),
        &["unrecognized subcommand", "new"],
    );
}

#[test]
fn hidden_topics_are_left_out_until_solved_or_asked_for() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    // Wiki pages about Two Sum, and a set whose sections and order say what is what.
    let example =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../morecode-judge/tests/fixtures/example");
    let pack = home.path().join("packs/example");
    copy_dir(&example, &pack);
    std::fs::create_dir_all(pack.join("sets")).unwrap();
    std::fs::write(
        pack.join("sets/fixture.toml"),
        "title = \"Fixture\"\ndescription = \"\"\n\
         [[sections]]\ntitle = \"Windows\"\nproblems = [\"longest-substring\", \"two-sum\"]\n\
         [[sections]]\ntitle = \"Steps\"\nproblems = [\"climbing-stairs\"]\n",
    )
    .unwrap();

    let of_set = ["problems", "--set", "fixture"];
    assert_eq!(home.ok(&["config", "get", "blind"]), "false\n");
    assert_eq!(
        home.ok(&of_set),
        "  ·  longest-substring  Medium\n  ·  two-sum            Easy\n  ·  climbing-stairs    Easy\n"
    );
    contains(
        &home.ok(&["show", "two-sum"]),
        &["Easy · Arrays & Hashing · ", "Wiki: "],
    );
    contains(
        &home.ok(&["set", "show", "fixture"]),
        &["\n\n  Windows\n", "\n\n  Steps\n"],
    );

    for (word, told) in [("true", "true"), ("off", "false"), ("on", "true")] {
        assert_eq!(
            home.ok(&["config", "set", "blind", word]),
            format!("blind = {told}\n")
        );
    }
    home.refused(&["config", "set", "blind", "maybe"]);

    assert_eq!(
        home.ok(&of_set),
        "  ·  climbing-stairs    Easy      topic hidden\n  \
         ·  two-sum            Easy      topic hidden\n  \
         ·  longest-substring  Medium    topic hidden\n"
    );
    let sorted = home.ok(&["problems", "--set", "fixture", "--sort", "title"]);
    assert!(sorted.starts_with("  ·  climbing-stairs    Easy      topic hidden\n  ·  longest"));
    assert_eq!(
        home.ok(&["problems", "--topic", "sliding window"]),
        "  ·  longest-substring  Medium    topic hidden\n"
    );
    assert_eq!(
        home.ok(&["problems", "--topic", "sliding window", "--topics"]),
        "  ·  longest-substring  Medium    Sliding Window\n"
    );

    let shown = home.ok(&["show", "two-sum"]);
    contains(&shown, &["Easy · topic hidden · not started", "--topics"]);
    for word in ["Hashing", "Wiki", "hash-map-lookup", "(wiki:"] {
        assert!(!shown.contains(word), "{word} is in:\n{shown}");
    }
    contains(
        &home.ok(&["show", "two-sum", "--topics"]),
        &["Easy · Arrays & Hashing · ", "Wiki: hash-map-lookup"],
    );

    assert_eq!(
        home.ok(&["set", "show", "fixture"]),
        "  Fixture  (fixture, example)\n  0/3 solved   Easy 0/2   Medium 0/1\n\n  \
         ·  climbing-stairs    Easy      topic hidden\n  \
         ·  two-sum            Easy      topic hidden\n  \
         ·  longest-substring  Medium    topic hidden\n"
    );
    contains(
        &home.ok(&["set", "show", "fixture", "--topics"]),
        &["\n\n  Windows\n    1  ·  longest-substring  Medium    Sliding Window\n"],
    );

    // JSON is the route's answer, whole.
    let set = home.json(&["set", "show", "fixture"]);
    assert_eq!(set["sections"][0]["title"], "Windows");
    let problem = home.json(&["show", "two-sum"]);
    assert_eq!(problem["topics_hidden"], true);
    assert_eq!(problem["topics"], json!(["Arrays & Hashing"]));

    let file = home.file("sol.py", TWO_SUM);
    home.ok(&["submit", "two-sum", &file]);
    contains(
        &home.ok(&of_set),
        &["  Arrays & Hashing\n", "topic hidden\n"],
    );
    contains(
        &home.ok(&["show", "two-sum"]),
        &["Arrays & Hashing · solved", "Wiki: hash-map-lookup"],
    );
}

#[test]
fn pick_names_an_unsolved_problem_that_passes_the_filters() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    assert_eq!(
        home.ok(&["pick", "sum", "--difficulty", "easy"]),
        "  Two Sum  Easy  two-sum\n"
    );
    assert_eq!(
        home.json(&[
            "pick",
            "--topic",
            "sliding window",
            "--difficulty",
            "medium"
        ])["slug"],
        "longest-substring"
    );
    contains(
        &home.refused(&["pick", "--status", "solved"]),
        &["is solved, or none passes"],
    );
}

#[test]
fn a_backup_is_written_and_restored_from_a_file_and_through_pipes() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    home.ok(&["star", "two-sum"]);
    let starred = || home.ok(&["problems", "--starred"]);
    let at_backup = starred();

    // The server's name for it, in the working directory.
    let output = home
        .command(&["backup"])
        .current_dir(home.path())
        .output()
        .unwrap();
    assert!(output.status.success(), "{output:?}");
    let said = stdout(&output);
    let name = said
        .strip_prefix("backed up your data to ")
        .and_then(|rest| rest.split(' ').next())
        .unwrap_or_else(|| panic!("{said}"));
    assert!(
        name.starts_with("morecode-backup-") && name.ends_with(".db"),
        "{said}"
    );
    let file = home.path().join(name);
    assert!(
        std::fs::read(&file)
            .unwrap()
            .starts_with(b"SQLite format 3\0")
    );

    // Never over a file, unless asked.
    let named = file.to_str().unwrap();
    contains(
        &home.refused(&["backup", named]),
        &["is there already; add --force"],
    );
    let written = home.json(&["backup", named, "--force"]);
    assert_eq!(written["path"], named);
    assert!(written["bytes"].as_u64().unwrap() > 0);

    // To stdout, as `docker exec` would.
    let piped = home.command(&["backup", "-"]).output().unwrap();
    assert!(piped.status.success());
    assert!(piped.stdout.starts_with(b"SQLite format 3\0"));

    home.ok(&["unstar", "two-sum"]);
    home.ok(&["star", "3sum"]);
    assert_ne!(starred(), at_backup);

    // Not on a terminal, a restore needs --yes; then nothing changed.
    contains(&home.refused(&["restore", named]), &["add --yes"]);
    let restored = home.ok(&["restore", named, "--yes"]);
    contains(
        &restored,
        &[
            &format!("restored your data from {named}: "),
            "Your data as it was before is in ",
            "/backups/morecode-before-restore-",
        ],
    );
    assert_eq!(starred(), at_backup);

    // From stdin.
    home.ok(&["unstar", "two-sum"]);
    contains(&home.refused(&["restore", "-"]), &["add --yes"]);
    let from_stdin = home
        .command(&["restore", "-", "--yes", "--json"])
        .write_stdin(piped.stdout)
        .output()
        .unwrap();
    assert!(from_stdin.status.success(), "{from_stdin:?}");
    let answer: Value = serde_json::from_slice(&from_stdin.stdout).unwrap();
    assert_eq!(answer["from_version"], answer["schema_version"]);
    assert_eq!(starred(), at_backup);

    let junk = home.file("junk.db", "not a backup");
    let refused: Value =
        serde_json::from_str(&home.refused(&["restore", &junk, "--yes", "--json"])).unwrap();
    assert_eq!(refused["code"], "not_a_backup");
    assert_eq!(starred(), at_backup);
}

#[test]
fn a_reset_clears_the_progress_after_a_copy_that_restore_takes() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    home.ok(&["star", "two-sum"]);
    home.ok(&["config", "set", "theme", "paper"]);
    let starred = || home.ok(&["problems", "--starred"]);
    let at_start = starred();
    assert!(at_start.contains("two-sum"), "{at_start}");

    // Not on a terminal to type RESET on, it needs --yes; then nothing changed.
    contains(&home.refused(&["reset"]), &["add --yes"]);
    assert_eq!(starred(), at_start);

    let said = home.ok(&["reset", "--yes"]);
    contains(
        &said,
        &[
            "cleared all your progress: ",
            "Your settings and sets stay.",
            "/backups/morecode-before-reset-",
            "morecode restore ",
        ],
    );
    assert!(!starred().contains("two-sum"));
    contains(&home.ok(&["config", "get", "theme"]), &["paper"]);

    // The copy is a backup.
    let reset = home.json(&["reset", "--yes"]);
    assert!(reset["before_reset"].as_str().unwrap().ends_with(".db"));
    let first = said
        .split("Your data as it was before is in ")
        .nth(1)
        .and_then(|rest| rest.split(';').next())
        .unwrap_or_else(|| panic!("{said}"));
    home.ok(&["restore", first, "--yes"]);
    assert_eq!(starred(), at_start);
}

#[test]
fn subjects_list_algorithms_alone_without_the_sample_pack() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let subjects = home.json(&["subjects"]);
    let ids: Vec<&str> = subjects
        .as_array()
        .unwrap()
        .iter()
        .map(|subject| subject["id"].as_str().unwrap())
        .collect();
    assert_eq!(ids, ["algorithms"]);
    assert!(
        home.ok(&["subjects"])
            .starts_with("  Algorithms  algorithms  ")
    );
    let refused: Value =
        serde_json::from_str(&home.refused(&["path", "--subject", "system-design", "--json"]))
            .unwrap();
    assert_eq!(refused["code"], "unknown_subject");
}

/// How many pages a pack's `wiki/` holds.
fn pages_in(wiki: &Path) -> usize {
    std::fs::read_dir(wiki)
        .unwrap()
        .filter(|entry| entry.as_ref().unwrap().path().extension() == Some("md".as_ref()))
        .count()
}

/// How many topics a learning path's file names.
fn topics_in(roadmap: &Path) -> usize {
    let file = std::fs::read_to_string(roadmap).unwrap();
    file.lines().filter(|line| *line == "[[topics]]").count()
}

/// The shipped packs of a subject other than Algorithms and System design, as `(subject, pack)`,
/// in the order the subjects are listed: `packs/<subject>-core/`, read from each `pack.toml`.
fn lesson_packs(packs: &Path) -> Vec<(String, String)> {
    let mut found: Vec<(String, String)> = std::fs::read_dir(packs)
        .unwrap()
        .filter_map(|entry| {
            let dir = entry.unwrap().path();
            let manifest = std::fs::read_to_string(dir.join("pack.toml")).ok()?;
            let subject = manifest
                .lines()
                .find_map(|line| line.strip_prefix("subject = "))?
                .trim_matches('"')
                .to_owned();
            let name = dir.file_name()?.to_str()?.to_owned();
            (!["algorithms", "system-design"].contains(&subject.as_str()))
                .then_some((subject, name))
        })
        .collect();
    found.sort_by_key(|(subject, _)| {
        let subject = Subject::parse(subject).unwrap_or_else(|| panic!("no subject `{subject}`"));
        Subject::ALL.iter().position(|known| *known == subject)
    });
    found
}

/// A debug build, with no `$MORECODE_PACKS`, loads the checkout's packs and its sample pack.
#[test]
fn a_debug_build_teaches_the_subjects_of_the_shipped_packs_and_the_sample_pack() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let run = |args: &[&str]| {
        let output = home
            .command(args)
            .env_remove("MORECODE_PACKS")
            .output()
            .unwrap();
        assert!(output.status.success(), "{args:?}: {}", stderr(&output));
        stdout(&output)
    };
    let subjects: Value = serde_json::from_str(&run(&["subjects", "--json"])).unwrap();
    assert_eq!(subjects[1]["id"], "system-design", "{subjects}");
    assert_eq!(
        subjects[1]["packs"],
        json!(["system-design-core", "system-design"])
    );
    // Every page of both packs, however many the shipped one has by now.
    let checkout = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
    let shipped = pages_in(&checkout.join("packs/system-design-core/wiki"));
    let count = shipped + pages_in(&checkout.join("testdata/dev-packs/system-design/wiki"));
    // The columns are as wide as the longest subject, so only the words are compared.
    let listed = run(&["subjects"]);
    let words = listed.split_whitespace().collect::<Vec<_>>().join(" ");
    contains(
        &words,
        &[&format!(
            "System design system-design 0 of 2 topics done, 0 of {count} pages read"
        )],
    );

    // Every other shipped pack teaches a subject of its own, after it in the order of the subjects,
    // with the topics and pages written so far.
    let lessons = lesson_packs(&checkout.join("packs"));
    assert_eq!(
        subjects.as_array().unwrap().len(),
        2 + lessons.len(),
        "{subjects}"
    );
    for ((subject, pack), listed) in lessons.iter().zip(&subjects.as_array().unwrap()[2..]) {
        assert_eq!(listed["id"], subject.as_str(), "{subjects}");
        assert_eq!(listed["packs"], json!([pack]));
        let dir = checkout.join("packs").join(pack);
        assert_eq!(listed["pages"], pages_in(&dir.join("wiki")));
        assert_eq!(
            listed["topics"],
            topics_in(&dir.join("roadmaps").join(format!("{subject}.toml")))
        );
    }

    // The bundled pack's path comes before the sample pack's.
    let path = run(&["path", "--subject", "system-design"]);
    contains(
        &path,
        &[
            "  Learning path of System design: 0 of 2 topics done, now 1. Foundations",
            "\n\n  Foundations\n",
            "1. Foundations   not started  lesson not read",
            "\n\n  Case studies\n",
            "2. Case studies  not started  lesson not read",
        ],
    );
    let pages: Value =
        serde_json::from_str(&run(&["wiki", "--subject", "system-design", "--json"])).unwrap();
    assert_eq!(pages.as_array().unwrap().len(), count);
    assert_eq!(pages[0]["subject"], "system-design");
    assert_eq!(pages[0]["slug"], "foundations");
    // Left out, the subject is Algorithms.
    let algorithms: Value = serde_json::from_str(&run(&["wiki", "--json"])).unwrap();
    assert!(
        algorithms
            .as_array()
            .unwrap()
            .iter()
            .all(|page| page["subject"] == "algorithms")
    );
}

/// Flashcards: the decks, a deck, and a session studied to its end, a wrong card coming back.
#[test]
fn a_deck_is_studied_with_study_and_a_wrong_card_comes_back() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    // The sample pack as a user pack: a pack of System design, wherever it is installed.
    let sample =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../testdata/dev-packs/system-design");
    copy_dir(&sample, &home.path().join("packs/system-design"));

    contains(
        &home.ok(&["decks"]),
        &[
            "  Requirements       requirements       System design  4 cards  new",
            "\n  Caching            caching            System design  5 cards  new",
        ],
    );
    assert!(home.ok(&["decks", "--due"]).contains("no decks"));
    let deck = home.ok(&["deck", "load-balancing"]);
    contains(
        &deck,
        &[
            "Load balancing (load-balancing) · System design · 3 cards · new",
            "\n\n3. When is least connections better than round robin?  (least-connections)\n   \
             When some requests take much longer than others",
            "\n   new · from Choosing a server",
        ],
    );
    let refused = home.refused(&["study", "load-balancing"]);
    assert!(
        refused.contains("no card of `load-balancing` is due"),
        "{refused}"
    );
    assert!(
        home.refused(&["deck", "sharding"])
            .contains("there is no deck of `sharding`")
    );

    let started = home.ok(&["study", "load-balancing", "--all"]);
    contains(
        &started,
        &[
            "Session 1 of Load balancing: 0 of 3 right, 3 left, 0 wrong answers",
            "\n\n1. What does a load balancer do?  (load-balancer)",
            "\n\nRight: back tomorrow. Wrong: again before the session ends.\n  \
             morecode study answer 1 load-balancer right|wrong",
        ],
    );
    contains(
        &home.ok(&["study", "answer", "1", "load-balancer", "wrong"]),
        &[
            "load-balancer: wrong, it comes back before the session ends\n",
            "Session 1 of Load balancing: 0 of 3 right, 3 left, 1 wrong answer",
            "(health-checks)",
        ],
    );
    home.ok(&["study", "answer", "1", "health-checks", "right"]);
    let right = home.ok(&["study", "answer", "1", "least-connections", "right"]);
    contains(
        &right,
        &[
            "least-connections: right, back tomorrow\n",
            "1 left",
            "(load-balancer)",
        ],
    );
    assert!(
        home.refused(&["study", "answer", "1", "health-checks", "right"])
            .contains("is not a card left in session 1")
    );
    let over = home.ok(&["study", "answer", "1", "load-balancer", "right"]);
    contains(
        &over,
        &["Session 1 of Load balancing is over: 3 of 3 right, 1 wrong answer. 3 of 3 cards known."],
    );
    assert_eq!(home.json(&["study", "show", "1"])["over"], true);
    let decks = home.json(&["decks", "--subject", "system-design"]);
    assert_eq!(decks[1]["known"], 3);
    contains(
        &home.ok(&["path", "--subject", "system-design"]),
        &["2. Load balancing     in progress  lesson not read  1 min  3/3 known"],
    );
    // Three cards, one of them twice: a light square in the heat map (and in its key).
    let shown = home.ok(&["activity"]);
    contains(
        &shown,
        &[
            "0 read, 3 cards, 0 quizzes",
            "Streak: 1 day, longest 1 day; done today",
        ],
    );
    assert_eq!(shown.matches('░').count(), 2, "{shown}");
}

/// A deck's lesson parts: `deck` lists them with their counts, and `study --part` studies one.
#[test]
fn study_part_studies_the_cards_of_one_lesson_part() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let sample =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../testdata/dev-packs/system-design");
    copy_dir(&sample, &home.path().join("packs/system-design"));
    contains(
        &home.ok(&["deck", "caching"]),
        &[
            "Caching (caching) · System design · 5 cards · new\n\nParts\n",
            "\n  Caching                 caching             1 card   new",
            "\n  Keeping a cache fresh   cache-invalidation  2 cards  new",
            "\n  When the cache is full  cache-eviction      1 card   new",
        ],
    );
    assert!(
        home.refused(&["study", "caching", "--part", "sharding", "--all"])
            .contains("no card of `caching` comes from the part `sharding`")
    );
    assert!(
        home.refused(&["study", "caching", "--part", "cache-invalidation"])
            .contains("no card of the part `cache-invalidation` of `caching` is due")
    );
    contains(
        &home.ok(&["study", "caching", "--part", "cache-invalidation", "--all"]),
        &[
            "Session 1 of Caching · Keeping a cache fresh: 0 of 2 right, 2 left, 0 wrong answers",
            "(time-to-live)",
        ],
    );
    let session = home.json(&["study", "show", "1"]);
    assert_eq!(session["part"]["slug"], "cache-invalidation");
    assert_eq!(session["left"], json!(["time-to-live", "write-through"]));
    home.ok(&["study", "answer", "1", "time-to-live", "right"]);
    contains(
        &home.ok(&["study", "answer", "1", "write-through", "right"]),
        &[
            "Session 1 of Caching · Keeping a cache fresh is over: 2 of 2 right, 0 wrong answers. 2 of 2 cards known.",
        ],
    );
    contains(
        &home.ok(&["deck", "caching"]),
        &["\n  Keeping a cache fresh   cache-invalidation  2 cards  2 of 2 known"],
    );
    // Which decks are open on Cards & quizzes is a setting.
    assert_eq!(
        home.ok(&["config", "set", "open_decks", "system-design/caching"]),
        "open_decks = [\"system-design/caching\"]\n"
    );
    assert_eq!(
        home.ok(&["config", "set", "open_decks", "none"]),
        "open_decks = []\n"
    );
    // So is which topics are open on Learn.
    assert_eq!(home.ok(&["config", "get", "open_topics"]), "null\n");
    assert_eq!(
        home.ok(&["config", "set", "open_topics", "system-design/caching"]),
        "open_topics = [\"system-design/caching\"]\n"
    );
    assert_eq!(
        home.ok(&["config", "set", "open_topics", "none"]),
        "open_topics = []\n"
    );
}

/// `study due`: every due card of the section in one session, deck by deck in the path's order.
#[test]
fn study_due_studies_every_due_card_of_the_section() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let sample =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../testdata/dev-packs/system-design");
    copy_dir(&sample, &home.path().join("packs/system-design"));
    assert!(
        home.refused(&["study", "due"])
            .contains("no card of System design is due")
    );
    home.ok(&["study", "caching", "--all"]);
    home.ok(&["study", "answer", "1", "when-to-cache", "wrong"]);
    home.ok(&["study", "load-balancing", "--all"]);
    home.ok(&["study", "answer", "2", "load-balancer", "wrong"]);

    contains(
        &home.ok(&["study", "due", "--subject", "system-design"]),
        &[
            "Session 3 of the due cards of System design: 0 of 2 right, 2 left, 0 wrong answers",
            "\n\nLoad balancing\n\n1. What does a load balancer do?  (load-balancer)",
            "morecode study answer 3 load-balancer right|wrong",
        ],
    );
    contains(
        &home.ok(&["study", "answer", "3", "load-balancer", "right"]),
        &[
            "load-balancer: right, back tomorrow\n",
            "\n\nCaching\n\n2. ",
            "(when-to-cache)",
        ],
    );
    contains(
        &home.ok(&["study", "answer", "3", "when-to-cache", "right"]),
        &["Session 3 of the due cards of System design is over: 2 of 2 right, 0 wrong answers."],
    );
    assert_eq!(home.json(&["study", "show", "3"])["deck"], Value::Null);
    assert!(home.ok(&["decks", "--due"]).contains("no decks"));
}

/// The sample pack's quiz, from the CLI: listed, read, one answer checked, then taken twice, 7 of
/// 10 then 8 of 10, the pass line. Its right answers are `ABCABCBACB`.
#[test]
fn a_quiz_is_listed_read_checked_and_taken() {
    if !has_runtime() {
        return;
    }
    // The sample pack as a user pack, beside the starter pack.
    let home = Home::new();
    let sample =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../testdata/dev-packs/system-design");
    copy_dir(&sample, &home.path().join("packs/system-design"));
    contains(
        &home.ok(&["quizzes"]),
        &["  choosing-a-cache  Choosing a cache  Caching · System design  10 questions  not taken"],
    );
    assert_eq!(
        home.ok(&["quizzes", "--topic", "requirements"]),
        "  no quiz matches\n"
    );

    let shown = home.ok(&["quiz", "show", "choosing-a-cache"]);
    contains(
        &shown,
        &[
            "Choosing a cache (choosing-a-cache)\nCaching · 10 questions · not taken · passed at \
             8 of 10",
            "\n\n1. What does a cache keep?\n   A. A copy of what is read often, nearer to the \
             reader\n   B. The only copy of the data\n",
            "morecode quiz take choosing-a-cache <a letter each>",
        ],
    );
    assert!(!shown.contains("A cache holds copies"), "the answers show");

    contains(
        &home.ok(&["quiz", "check", "choosing-a-cache", "2", "a"]),
        &[
            "Not quite: the answer is B.\nA copy pays for itself",
            "Read more: morecode wiki caching\n",
        ],
    );
    assert!(
        home.ok(&["quiz", "check", "choosing-a-cache", "2", "B"])
            .starts_with("Right.\n")
    );

    let seven = home.ok(&["quiz", "take", "choosing-a-cache", "BCAABCBACB"]);
    contains(
        &seven,
        &[
            "7 of 10, not passed. Best 7 of 10.",
            "\n\n✕ 1. B, but the answer is A\n    A cache holds copies",
            "\n\n✓ 4. A\n",
        ],
    );
    let eight = home.ok(&["quiz", "take", "choosing-a-cache", "B C C A B C B A C B"]);
    assert!(
        eight.starts_with("8 of 10, passed. Best 8 of 10, passed (a new best)."),
        "{eight}"
    );
    let listed = home.json(&["quizzes", "--subject", "system-design"]);
    assert_eq!(listed[0]["attempts"], 2);
    assert_eq!(listed[0]["best"]["score"], 8);
    assert_eq!(listed[0]["passed"], true);

    // Answers that do not fit are refused, here or by the server.
    contains(
        &home.refused(&["quiz", "take", "choosing-a-cache", "ABZ"]),
        &["`Z` is not a choice: give each by its letter, A to F"],
    );
    contains(
        &home.refused(&["quiz", "take", "choosing-a-cache", "ABC"]),
        &["the quiz has 10 questions, and 3 answers were given"],
    );
    contains(
        &home.refused(&["quiz", "show", "nope"]),
        &["there is no quiz `nope`"],
    );
    assert_eq!(home.json(&["quizzes"])[0]["attempts"], 2);
}

/// A subject whose pack of the same topics sits beside System design's: its id, its name, the prefix
/// of its slugs, the second part of its Foundations lesson, and the cards of its Foundations deck.
const OTHER_SUBJECTS: [(&str, &str, &str, &str, &[&str]); 2] = [
    (
        "data-engineering",
        "Data engineering",
        "de",
        "columns",
        &["de-source", "de-column", "de-row"],
    ),
    (
        "machine-learning",
        "Machine learning",
        "ml",
        "features",
        &["ml-example", "ml-split", "ml-leak", "ml-scale"],
    ),
];

/// Data engineering and Machine learning through every command that takes a subject, beside a pack
/// of System design whose topics have the same names. With no `--subject`, a deck is still System
/// design's.
#[test]
fn each_subject_answers_on_every_command_that_takes_a_subject() {
    if !has_runtime() {
        return;
    }
    for (id, name, prefix, second, cards) in OTHER_SUBJECTS {
        let home = Home::new();
        let packs = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../testdata/same-topics");
        copy_dir(&packs, &home.path().join("packs"));
        let data = ["--subject", id];
        let of = |args: &[&'static str]| [args, &data[..]].concat();
        let count = cards.len();

        contains(
            &home.ok(&["subjects"]),
            &[&format!(
                "\n  {name}  {id}  0 of 2 topics done, 0 of 3 pages read"
            )],
        );
        contains(
            &home.ok(&of(&["path"])),
            &[&format!(
                "  Learning path of {name}: 0 of 2 topics done, now 1. Foundations"
            )],
        );
        contains(
            &home.ok(&of(&["wiki"])),
            &[
                &format!("{prefix}-{second}"),
                &format!("{prefix}-case-studies"),
            ],
        );
        let decks = home.json(&of(&["decks"]));
        assert_eq!(decks.as_array().unwrap().len(), 2);
        assert_eq!(decks[0]["cards"], count);
        contains(
            &home.ok(&of(&["deck", "foundations"])),
            &[&format!(
                "Foundations (foundations) · {name} · {count} cards · new"
            )],
        );
        contains(
            &home.ok(&["deck", "foundations"]),
            &["Foundations (foundations) · System design · 2 cards · new"],
        );
        let quizzes = home.json(&of(&["quizzes", "--topic", "foundations"]));
        assert_eq!(quizzes.as_array().unwrap().len(), 1);
        contains(
            &home.ok(&["quiz", "show", &format!("{prefix}-basics")]),
            &[&format!("\nFoundations · {name} · 1 question")],
        );

        // A session says which Foundations it is of, and what is due is its subject's alone.
        contains(
            &home.ok(&of(&["study", "foundations", "--all"])),
            &[&format!(
                "Session 1 of Foundations · {name}: 0 of {count} right"
            )],
        );
        contains(
            &home.ok(&["study", "foundations", "--all"]),
            &["Session 2 of Foundations: 0 of 2 right"],
        );
        home.ok(&["study", "answer", "1", cards[0], "wrong"]);
        assert!(
            home.refused(&["study", "due"])
                .contains("no card of System design is due")
        );
        contains(
            &home.ok(&of(&["study", "due"])),
            &[&format!(
                "Session 3 of the due cards of {name}: 0 of 1 right"
            )],
        );
        contains(&home.ok(&["today"]), &[name]);
    }
}
