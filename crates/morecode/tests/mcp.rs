//! `morecode mcp` as an agent's client sees it: JSON-RPC on stdin and stdout, against a server on a
//! temporary data directory, which the first tool call starts.
//!
//! The server needs the bundled runtime. Without it those tests are skipped with the reason on
//! stderr; `MORECODE_REQUIRE_SANDBOX` turns the skip into a failure, as in the judge's tests.

mod past;

use std::collections::{BTreeSet, HashMap};
use std::io::{BufRead, BufReader, Write};
use std::net::TcpStream;
use std::path::Path;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError};
use std::thread;
use std::time::{Duration, Instant};

use morecode_api::server::ServerInfo;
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
        time.sleep(60)
";

const MERGE_INTERVALS: &str = "class Solution:
    def merge(self, intervals):
        merged = []
        for start, end in sorted(intervals):
            if merged and start <= merged[-1][1]:
                merged[-1][1] = max(merged[-1][1], end)
            else:
                merged.append([start, end])
        return merged
";

/// How long one answer may take: a Submit, with a server to start first.
const PATIENCE: Duration = Duration::from_secs(120);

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

/// A data directory, and whatever server was started on it, stopped at the end.
struct Home {
    dir: TempDir,
}

impl Home {
    fn new() -> Self {
        Self {
            dir: TempDir::new().unwrap(),
        }
    }

    fn path(&self) -> &Path {
        self.dir.path()
    }

    fn server(&self) -> Option<ServerInfo> {
        ServerInfo::read(self.path()).ok().flatten()
    }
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

/// An MCP client of one `morecode mcp` process.
struct Mcp {
    child: Child,
    stdin: Option<ChildStdin>,
    /// Every line of its stdout, which must all be protocol messages.
    messages: Receiver<Value>,
    /// Answers read while waiting for another.
    early: HashMap<u64, Value>,
    next: u64,
}

impl Drop for Mcp {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

impl Mcp {
    /// A process on `home`, past the handshake.
    fn start(home: &Home) -> (Self, Value) {
        let mut child = Command::new(env!("CARGO_BIN_EXE_morecode"))
            .env("MORECODE_HOME", home.path())
            // The starter pack alone, whatever else `packs/` ships.
            .env(
                "MORECODE_PACKS",
                concat!(env!("CARGO_MANIFEST_DIR"), "/../../testdata/starter-only"),
            )
            .arg("mcp")
            .current_dir(home.path())
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
            .unwrap();
        let stdout = BufReader::new(child.stdout.take().unwrap());
        let (sender, messages) = mpsc::channel();
        thread::spawn(move || {
            for line in stdout.lines() {
                let line = line.unwrap();
                let message = serde_json::from_str(&line)
                    .unwrap_or_else(|error| panic!("not a message: {error}: {line:?}"));
                if sender.send(message).is_err() {
                    break;
                }
            }
        });
        let mut mcp = Self {
            stdin: child.stdin.take(),
            child,
            messages,
            early: HashMap::new(),
            next: 0,
        };
        let id = mcp.request(
            "initialize",
            json!({
                "protocolVersion": "2025-06-18",
                "capabilities": {},
                "clientInfo": {"name": "test", "version": "0"},
            }),
        );
        let initialized = mcp.response(id)["result"].clone();
        mcp.send(json!({"jsonrpc": "2.0", "method": "notifications/initialized"}));
        (mcp, initialized)
    }

    fn send(&mut self, message: Value) {
        let stdin = self.stdin.as_mut().unwrap();
        writeln!(stdin, "{message}").unwrap();
        stdin.flush().unwrap();
    }

    /// Sends a request and gives its id, without waiting.
    fn request(&mut self, method: &str, params: Value) -> u64 {
        self.next += 1;
        let id = self.next;
        self.send(json!({"jsonrpc": "2.0", "id": id, "method": method, "params": params}));
        id
    }

    fn response(&mut self, id: u64) -> Value {
        loop {
            if let Some(response) = self.early.remove(&id) {
                return response;
            }
            let message = self.messages.recv_timeout(PATIENCE).expect("an answer");
            if let Some(answered) = message["id"].as_u64() {
                self.early.insert(answered, message);
            }
        }
    }

    fn start_call(&mut self, tool: &str, arguments: Value) -> u64 {
        self.request("tools/call", json!({"name": tool, "arguments": arguments}))
    }

    /// What a call answered: whether it is an error, and its JSON.
    fn finish_call(&mut self, id: u64) -> (bool, Value) {
        let response = self.response(id);
        let result = &response["result"];
        let text = result["content"][0]["text"]
            .as_str()
            .unwrap_or_else(|| panic!("{response}"));
        let value = serde_json::from_str(text).unwrap_or_else(|_| Value::from(text));
        (result["isError"] == true, value)
    }

    fn call(&mut self, tool: &str, arguments: Value) -> (bool, Value) {
        let id = self.start_call(tool, arguments);
        self.finish_call(id)
    }

    /// A call that must succeed.
    fn ok(&mut self, tool: &str, arguments: Value) -> Value {
        let (is_error, value) = self.call(tool, arguments.clone());
        assert!(!is_error, "{tool} {arguments}: {value}");
        value
    }

    /// The `{code, message}` of a call that must be refused.
    fn refused(&mut self, tool: &str, arguments: Value) -> Value {
        let (is_error, value) = self.call(tool, arguments.clone());
        assert!(is_error, "{tool} {arguments}: {value}");
        value
    }

    /// Closes stdin, as a client does when it is done: the process ends, and so does its output,
    /// which the server it started must not be holding open.
    fn close(mut self) {
        drop(self.stdin.take());
        loop {
            match self.messages.recv_timeout(Duration::from_secs(10)) {
                Ok(_) => {}
                Err(RecvTimeoutError::Disconnected) => break,
                Err(RecvTimeoutError::Timeout) => panic!("stdout stayed open"),
            }
        }
        assert!(self.child.wait().unwrap().success());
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

fn slugs(problems: &Value) -> Vec<&str> {
    problems
        .as_array()
        .unwrap()
        .iter()
        .map(|problem| problem["slug"].as_str().unwrap())
        .collect()
}

fn wait_until(what: &str, mut done: impl FnMut() -> bool) {
    let deadline = Instant::now() + Duration::from_secs(60);
    while !done() {
        assert!(Instant::now() < deadline, "{what}");
        thread::sleep(Duration::from_millis(20));
    }
}

#[test]
fn the_tools_are_those_of_the_parity_file_with_schemas_and_descriptions() {
    let home = Home::new();
    let (mut mcp, initialized) = Mcp::start(&home);
    assert_eq!(initialized["serverInfo"]["name"], "morecode");
    assert!(initialized["capabilities"]["tools"].is_object());
    assert!(
        initialized["instructions"]
            .as_str()
            .unwrap()
            .contains("slug")
    );

    let id = mcp.request("tools/list", json!({}));
    let listed = mcp.response(id)["result"]["tools"].clone();
    let listed = listed.as_array().unwrap();

    let parity = concat!(env!("CARGO_MANIFEST_DIR"), "/../../docs/parity.json");
    let parity: Value = serde_json::from_str(&std::fs::read_to_string(parity).unwrap()).unwrap();
    let wanted: BTreeSet<&str> = parity["features"]
        .as_array()
        .unwrap()
        .iter()
        .flat_map(|feature| feature["mcp"].as_array().unwrap())
        .map(|name| name.as_str().unwrap())
        .collect();
    let served: BTreeSet<&str> = listed
        .iter()
        .map(|tool| tool["name"].as_str().unwrap())
        .collect();
    assert_eq!(served, wanted);
    assert_eq!(morecode::mcp::tools().len(), served.len());

    for tool in listed {
        let name = &tool["name"];
        assert!(tool["description"].as_str().unwrap().len() > 20, "{name}");
        assert_eq!(tool["inputSchema"]["type"], "object", "{name}");
    }
    mcp.close();
    // Listing needs no server.
    assert_eq!(home.server(), None);
}

/// Step 8 of the wave 1 checklist: an agent lists the unsolved Medium problems and submits one.
#[test]
fn an_agent_lists_the_unsolved_medium_problems_and_submits_one() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let (mut mcp, _) = Mcp::start(&home);
    let unsolved_medium = json!({"difficulty": ["medium"], "status": ["todo", "attempted"]});

    let before = mcp.ok("list_problems", unsolved_medium.clone());
    assert!(home.server().is_some(), "the first call started a server");
    assert!(slugs(&before).contains(&"merge-intervals"));
    assert!(!slugs(&before).contains(&"two-sum"));
    assert!(
        before
            .as_array()
            .unwrap()
            .iter()
            .all(|problem| problem["difficulty"] == "medium" && problem["status"] != "solved")
    );

    let problem = mcp.ok("get_problem", json!({"slug": "merge-intervals"}));
    assert!(problem["statement"].is_string());
    assert!(problem["starter"].as_str().unwrap().contains("def merge"));
    assert_eq!(problem.get("hints"), None);
    assert_eq!(problem.get("solution"), None);
    assert_eq!(problem.get("images"), None);
    // How many cases a Submit checks, as the route says it.
    assert!(problem["case_count"].as_u64().unwrap() >= 3, "{problem}");

    let judged = mcp.ok(
        "submit_solution",
        json!({"slug": "merge-intervals", "code": MERGE_INTERVALS}),
    );
    assert_eq!(judged["finished"]["verdict"], "accepted", "{judged}");
    assert_eq!(judged["finished"]["passed"], judged["total"]);
    assert_eq!(judged["cases"], json!([]));

    let after = mcp.ok("list_problems", unsolved_medium);
    assert!(!slugs(&after).contains(&"merge-intervals"));
    assert_eq!(
        after.as_array().unwrap().len(),
        before.as_array().unwrap().len() - 1
    );

    // The issue's own words: Two Sum to Accepted.
    let judged = mcp.ok(
        "submit_solution",
        json!({"slug": "two-sum", "code": TWO_SUM}),
    );
    assert_eq!(judged["finished"]["verdict"], "accepted", "{judged}");

    let progress = mcp.ok("get_progress", json!({}));
    assert_eq!(progress["solved"], 2);
    assert_eq!(slugs(&progress["problems"]).len(), 2);
    mcp.close();
}

#[test]
fn run_history_and_cases_are_one_loop() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let (mut mcp, _) = Mcp::start(&home);

    let ran = mcp.ok("run_code", json!({"slug": "two-sum", "code": FIRST_TWO}));
    assert_eq!(ran["finished"]["verdict"], "wrong_answer", "{ran}");
    assert_eq!(ran["cases"].as_array().unwrap().len(), 3);
    assert_eq!(ran["cases"][0]["verdict"], "accepted");
    assert_eq!(ran["cases"][0].get("input"), None);
    // Counted from 0, here and where a case is kept.
    assert_eq!(ran["cases"][1]["index"], 1);
    assert_eq!(ran["cases"][1]["expected"], json!([1, 2]));
    let run = &ran["finished"]["submission"];

    let refused = mcp.refused(
        "add_test_case",
        json!({"slug": "two-sum", "submission": run, "index": 0}),
    );
    assert_eq!(refused["code"], "case_passed");
    let kept = mcp.ok(
        "add_test_case",
        json!({"slug": "two-sum", "submission": run, "index": 1}),
    );
    assert_eq!(kept["origin"], "kept");
    assert_eq!(kept["expected"], json!([1, 2]));
    let typed = mcp.ok(
        "add_test_case",
        json!({"slug": "two-sum", "input": [[5, 5], 10]}),
    );
    assert_eq!(typed["origin"], "typed");
    assert_eq!(typed["expected"], Value::Null);
    let cases = mcp.ok("list_test_cases", json!({"slug": "two-sum"}));
    assert_eq!(cases.as_array().unwrap().len(), 2);
    assert_eq!(
        mcp.ok(
            "delete_test_case",
            json!({"slug": "two-sum", "id": typed["id"]})
        ),
        json!({"deleted": typed["id"]})
    );

    let rejected = mcp.ok(
        "submit_solution",
        json!({"slug": "two-sum", "code": FIRST_TWO}),
    );
    assert_eq!(rejected["finished"]["verdict"], "wrong_answer");
    assert_eq!(rejected["cases"].as_array().unwrap().len(), 1);
    assert_ne!(rejected["cases"][0]["verdict"], "accepted");

    let history = mcp.ok("list_submissions", json!({"slug": "two-sum"}));
    assert_eq!(history.as_array().unwrap().len(), 2);
    assert_eq!(history[0]["mode"], "submit");
    let newest = mcp.ok("list_submissions", json!({"limit": 1}));
    assert_eq!(newest.as_array().unwrap().len(), 1);
    let one = mcp.ok("get_submission", json!({"id": run}));
    assert_eq!(one["code"], FIRST_TWO);
    assert_eq!(one["cases"][1]["index"], 1);
    assert_eq!(
        mcp.refused("get_submission", json!({"id": 99}))["code"],
        "unknown_submission"
    );

    assert_eq!(
        mcp.refused("submit_solution", json!({"slug": "nope", "code": ""}))["code"],
        "unknown_problem"
    );
    mcp.close();
}

#[test]
fn an_agent_lists_starts_and_moves_reviews_and_reading_hints_is_no_struggle() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    past::solved(home.path(), &[("two-sum", 2)], "half an idea");
    let (mut mcp, _) = Mcp::start(&home);
    let two_sum = json!({"slug": "two-sum"});

    let found = mcp.ok("list_reviews", json!({}));
    assert_eq!(found["today"][0]["problem"]["slug"], "two-sum", "{found}");
    assert_eq!(
        (&found["coming"], &found["mastered"]),
        (&json!([]), &json!([]))
    );
    let one = mcp.ok("list_reviews", two_sum.clone());
    assert_eq!(one["state"], "due");
    assert_eq!(
        (&one["step"], &one["if_passed"]),
        (&json!(0), &json!({"kind": "next_step", "days": 3}))
    );

    let started = mcp.ok("start_review", two_sum.clone());
    assert_eq!(
        (&started["started"], &started["not_run"]),
        (&json!(true), &json!(1))
    );
    assert_eq!(mcp.ok("start_review", two_sum.clone())["started"], false);
    let listed = mcp.ok("list_submissions", two_sum.clone());
    assert_eq!(
        (&listed[0]["id"], &listed[0]["not_run"]),
        (&json!(1), &json!(true))
    );
    let kept = mcp.ok("get_submission", json!({"id": 1, "not_run": true}));
    assert_eq!(kept["code"], "half an idea");
    assert_eq!(mcp.ok("get_submission", json!({"id": 1}))["code"], "pass");

    // To coach, an agent reads what the user has not opened.
    mcp.ok(
        "get_problem",
        json!({"slug": "two-sum", "hints": true, "solution": true}),
    );
    mcp.ok(
        "submit_solution",
        json!({"slug": "two-sum", "code": TWO_SUM}),
    );
    let after = mcp.ok("list_reviews", two_sum.clone());
    assert_eq!(
        (&after["days"], &after["step"], &after["struggles"]),
        (&json!(3), &json!(1), &json!([]))
    );

    let set = json!({"slug": "two-sum", "date": "never"});
    assert_eq!(mcp.ok("set_review", set)["state"], "never");
    let wrong = json!({"slug": "two-sum", "date": "0d"});
    assert_eq!(
        mcp.refused("set_review", wrong)["code"],
        "invalid_review_date"
    );
    mcp.close();
}

#[test]
fn submit_solution_takes_a_solve_time_and_get_solve_times_reads_it() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let (mut mcp, _) = Mcp::start(&home);
    let two_sum = json!({"slug": "two-sum"});
    let times = |mcp: &mut Mcp| mcp.ok("get_solve_times", two_sum.clone());

    assert_eq!(times(&mut mcp), json!({"times": [], "best": null}));

    // A failed Submit's time is dropped.
    let failed = mcp.ok(
        "submit_solution",
        json!({"slug": "two-sum", "code": FIRST_TWO, "elapsed_seconds": 300}),
    );
    assert_eq!(failed["finished"]["verdict"], "wrong_answer");
    assert_eq!(times(&mut mcp), json!({"times": [], "best": null}));

    let slow = mcp.ok(
        "submit_solution",
        json!({"slug": "two-sum", "code": TWO_SUM, "elapsed_seconds": 300}),
    );
    let slow = slow["finished"]["submission"].as_i64().unwrap();
    let fast = mcp.ok(
        "submit_solution",
        json!({"slug": "two-sum", "code": TWO_SUM, "elapsed_seconds": 120}),
    );
    let fast = fast["finished"]["submission"].as_i64().unwrap();
    let same = mcp.ok(
        "submit_solution",
        json!({"slug": "two-sum", "code": TWO_SUM, "elapsed_seconds": 120}),
    );
    let same = same["finished"]["submission"].as_i64().unwrap();

    let found = times(&mut mcp);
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
    assert_eq!(
        mcp.ok("get_submission", json!({"id": fast}))["solve_time_seconds"],
        120,
        "the submission answers it too"
    );

    let refused = mcp.refused(
        "submit_solution",
        json!({
            "slug": "two-sum",
            "code": TWO_SUM,
            "elapsed_seconds": 7 * 24 * 60 * 60 + 1,
        }),
    );
    assert_eq!(refused["code"], "invalid_body");
    mcp.close();
}

#[test]
fn a_tool_call_is_the_last_use_by_an_agent_and_a_command_is_not() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let (mut mcp, _) = Mcp::start(&home);
    let last_use = || {
        morecode::client::Client::find(home.path())
            .unwrap()
            .get("/api/agents", &[])
            .unwrap()["last_use"]
            .clone()
    };

    let before = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_millis() as i64;
    mcp.ok("list_problems", json!({}));
    let used = last_use();
    // The name the client gave in its `initialize`.
    assert_eq!(used["client"], "test", "{used}");
    assert_eq!(used["tool"], "list_problems");
    assert!(used["at"].as_i64().unwrap() >= before, "{used}");

    // A run waits for its verdict in a task of its own, which still says who it is for.
    let judged = mcp.ok("run_code", json!({"slug": "two-sum", "code": TWO_SUM}));
    assert_eq!(judged["finished"]["verdict"], "accepted", "{judged}");
    assert_eq!(last_use()["tool"], "run_code");

    // A refused call is a use too; a command is not.
    mcp.refused("get_problem", json!({"slug": "no-such-problem"}));
    let output = Command::new(env!("CARGO_BIN_EXE_morecode"))
        .env("MORECODE_HOME", home.path())
        .args(["problems", "--json"])
        .output()
        .unwrap();
    assert!(output.status.success());
    let used = last_use();
    assert_eq!(used["tool"], "get_problem", "{used}");
    assert_eq!(used["client"], "test");
    mcp.close();
}

#[test]
fn stats_are_the_same_numbers_from_the_route_the_command_and_the_tool() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let (mut mcp, _) = Mcp::start(&home);

    let command = || -> Value {
        let output = Command::new(env!("CARGO_BIN_EXE_morecode"))
            .env("MORECODE_HOME", home.path())
            .env(
                "MORECODE_PACKS",
                concat!(env!("CARGO_MANIFEST_DIR"), "/../../testdata/starter-only"),
            )
            .args(["stats", "--json"])
            .output()
            .unwrap();
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        serde_json::from_slice(&output.stdout).unwrap()
    };
    let route = || {
        morecode::client::Client::find(home.path())
            .unwrap()
            .get("/api/stats", &[])
            .unwrap()
    };

    let empty_tool = mcp.ok("get_stats", json!({}));
    assert_eq!(empty_tool["solved"], 0);
    assert_eq!(empty_tool["total"], 18);
    assert_eq!(empty_tool["weeks"].as_array().unwrap().len(), 12);
    assert_eq!(empty_tool, route());
    assert_eq!(empty_tool, command());

    let judged = mcp.ok(
        "submit_solution",
        json!({"slug": "two-sum", "code": TWO_SUM, "elapsed_seconds": 90}),
    );
    assert_eq!(judged["finished"]["verdict"], "accepted", "{judged}");
    let tool = mcp.ok("get_stats", json!({}));
    assert_eq!(tool["solved"], 1);
    assert_eq!(tool["weeks"].as_array().unwrap().last().unwrap()["new"], 1);
    let arrays = tool["topics"]
        .as_array()
        .unwrap()
        .iter()
        .find(|topic| topic["name"] == "Arrays & Hashing")
        .unwrap();
    assert_eq!(arrays["usual_time_seconds"], 90.0);
    assert_eq!(tool, route());
    assert_eq!(tool, command());
    mcp.close();
}

#[test]
fn today_is_the_same_from_the_route_the_command_and_the_tool() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let (mut mcp, _) = Mcp::start(&home);

    let command = || -> Value {
        let output = Command::new(env!("CARGO_BIN_EXE_morecode"))
            .env("MORECODE_HOME", home.path())
            .env(
                "MORECODE_PACKS",
                concat!(env!("CARGO_MANIFEST_DIR"), "/../../testdata/starter-only"),
            )
            .args(["today", "--json"])
            .output()
            .unwrap();
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        serde_json::from_slice(&output.stdout).unwrap()
    };
    let route = || {
        morecode::client::Client::find(home.path())
            .unwrap()
            .get("/api/today", &[])
            .unwrap()
    };

    let empty = mcp.ok("get_today", json!({}));
    assert_eq!(empty["areas"][0]["id"], "algorithms");
    assert_eq!(empty["areas"][0]["total"], 18);
    assert_eq!(
        empty["areas"][0]["steps"],
        json!([]),
        "no path, nothing yet"
    );
    assert_eq!(empty, route());
    assert_eq!(empty, command());

    mcp.ok("save_draft", json!({"slug": "two-sum", "code": "x = 1"}));
    let tool = mcp.ok("get_today", json!({}));
    let step = &tool["areas"][0]["steps"][0];
    assert_eq!(step["kind"], "continue");
    assert_eq!(step["problem"]["slug"], "two-sum");
    assert!(step["draft_saved_at"].is_i64());
    assert_eq!(tool, route());
    assert_eq!(tool, command());

    let judged = mcp.ok(
        "submit_solution",
        json!({"slug": "two-sum", "code": TWO_SUM, "elapsed_seconds": 90}),
    );
    assert_eq!(judged["finished"]["verdict"], "accepted", "{judged}");
    let tool = mcp.ok("get_today", json!({}));
    assert_eq!(
        tool["areas"][0]["steps"],
        json!([]),
        "solved: the step goes"
    );
    assert_eq!(tool["areas"][0]["solved_this_week"], 1);
    assert_eq!(tool, route());
    mcp.close();
}

#[test]
fn activity_is_the_same_from_the_route_the_command_and_the_tool() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let (mut mcp, _) = Mcp::start(&home);

    let command = |extra: &[&str]| -> Value {
        let output = Command::new(env!("CARGO_BIN_EXE_morecode"))
            .env("MORECODE_HOME", home.path())
            .env(
                "MORECODE_PACKS",
                concat!(env!("CARGO_MANIFEST_DIR"), "/../../testdata/starter-only"),
            )
            .args(["activity", "--json"])
            .args(extra)
            .output()
            .unwrap();
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        serde_json::from_slice(&output.stdout).unwrap()
    };
    let route = |query: &[(&str, &str)]| {
        morecode::client::Client::find(home.path())
            .unwrap()
            .get("/api/activity", query)
            .unwrap()
    };

    let empty = mcp.ok("get_activity", json!({}));
    assert_eq!(empty["days"].as_array().unwrap().len(), 112);
    assert_eq!(
        empty["streak"],
        json!({"current": 0, "longest": 0, "today_done": false})
    );
    assert_eq!(empty, route(&[]));
    assert_eq!(empty, command(&[]));

    let judged = mcp.ok(
        "submit_solution",
        json!({"slug": "two-sum", "code": TWO_SUM, "elapsed_seconds": 90}),
    );
    assert_eq!(judged["finished"]["verdict"], "accepted", "{judged}");
    let tool = mcp.ok("get_activity", json!({"weeks": 3}));
    let days = tool["days"].as_array().unwrap();
    assert_eq!(days.len(), 21);
    assert_eq!(days.last().unwrap()["solved"], 1, "{tool}");
    assert_eq!(
        tool["streak"],
        json!({"current": 1, "longest": 1, "today_done": true})
    );
    assert_eq!(tool, route(&[("weeks", "3")]));
    assert_eq!(tool, command(&["--weeks", "3"]));

    let refused = mcp.refused("get_activity", json!({"weeks": 54}));
    assert_eq!(refused["code"], "invalid_weeks", "{refused}");
    mcp.close();
}

#[test]
fn drafts_stars_settings_the_machine_and_packs() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let (mut mcp, _) = Mcp::start(&home);
    let two_sum = json!({"slug": "two-sum"});

    let starter = mcp.ok("get_draft", two_sum.clone());
    assert_eq!(starter["saved_at"], Value::Null);
    mcp.ok("save_draft", json!({"slug": "two-sum", "code": "x = 1"}));
    assert_eq!(mcp.ok("get_draft", two_sum.clone())["code"], "x = 1");
    assert_eq!(
        mcp.ok("reset_draft", two_sum.clone())["code"],
        starter["code"]
    );

    assert_eq!(mcp.ok("star_problem", two_sum.clone())["starred"], true);
    // A topic in any case, as the CLI takes it.
    let starred = mcp.ok(
        "list_problems",
        json!({"starred": true, "text": "two sum", "sort": "title"}),
    );
    assert_eq!(slugs(&starred), ["two-sum"]);
    let sliding = mcp.ok("list_problems", json!({"topics": ["sliding window"]}));
    assert_eq!(slugs(&sliding), ["longest-substring"]);
    assert_eq!(mcp.ok("unstar_problem", two_sum.clone())["starred"], false);
    let read = mcp.ok(
        "get_problem",
        json!({"slug": "two-sum", "hints": true, "solution": true}),
    );
    assert!(read["hints"].is_array() && read["solution"].is_string());

    let settings = mcp.ok("get_settings", json!({}));
    assert_eq!(settings["theme"], "system");
    assert_eq!(settings["primary"], "green");
    let blue = mcp.ok("update_settings", json!({"primary": "blue"}));
    assert_eq!(blue["primary"], "blue");
    assert_eq!(blue["theme"], "system");
    assert_eq!(mcp.ok("get_settings", json!({}))["primary"], "blue");
    assert_eq!(
        mcp.refused("update_settings", json!({"primary": "teal"}))["code"],
        "invalid_primary"
    );
    assert_eq!(mcp.ok("get_settings", json!({}))["primary"], "blue");
    assert_eq!(settings["remember_place"], true);
    let off = mcp.ok("update_settings", json!({"remember_place": false}));
    assert_eq!(off["remember_place"], false);
    assert_eq!(off["theme"], "system");
    assert_eq!(mcp.ok("get_settings", json!({}))["remember_place"], false);
    assert_eq!(settings["timer_on_typing"], true);
    let timer = mcp.ok("update_settings", json!({"timer_on_typing": false}));
    assert_eq!(timer["timer_on_typing"], false);
    assert_eq!(timer["remember_place"], false);
    assert_eq!(mcp.ok("get_settings", json!({}))["timer_on_typing"], false);
    assert_eq!(settings["open_decks"], json!([]));
    let open = mcp.ok(
        "update_settings",
        json!({"open_decks": ["system-design/foundations"]}),
    );
    assert_eq!(open["open_decks"], json!(["system-design/foundations"]));
    assert_eq!(settings["open_topics"], json!(null));
    let open = mcp.ok(
        "update_settings",
        json!({"open_topics": ["system-design/foundations"]}),
    );
    assert_eq!(open["open_topics"], json!(["system-design/foundations"]));
    let sizes = json!({"code_size_px": 18, "app_text_percent": 125});
    let changed = mcp.ok("update_settings", sizes);
    assert_eq!(changed["code_size_px"], 18);
    assert_eq!(changed["app_text_percent"], 125);
    assert_eq!(changed["theme"], "system");
    assert_eq!(
        mcp.refused("update_settings", json!({"code_size_px": 9}))["code"],
        "invalid_code_size_px"
    );
    assert!(mcp.ok("get_machine", json!({}))["cores"].as_u64() >= Some(1));

    let created = mcp.ok(
        "create_problem",
        json!({"slug": "my-sum", "difficulty": "hard", "topics": ["Trees", "Math"]}),
    );
    assert_eq!(created["pack"], "local");
    // The main topic first, as written, and found under either.
    let order = json!(["Trees", "Math"]);
    for topic in ["trees", "math"] {
        let found = mcp.ok(
            "list_problems",
            json!({"text": "my-sum", "topics": [topic]}),
        );
        assert_eq!(found[0]["topics"], order, "{topic}");
    }
    let read = mcp.ok("get_problem", json!({"slug": "my-sum"}));
    assert_eq!(read["topics"], order);
    // Relative to where the MCP server runs, not to where `serve` does.
    let report = mcp.ok("check_pack", json!({"path": "packs/local"}));
    assert_eq!(report["valid"], true, "{report}");
    assert_eq!(
        mcp.refused("check_pack", json!({"path": "/no/such/pack"}))["code"],
        "no_such_directory"
    );

    // A misspelt argument is not silently ignored.
    let wrong = mcp.refused("get_draft", json!({"slug": "two-sum", "slog": 1}));
    assert!(wrong.to_string().contains("slog"), "{wrong}");
    assert_eq!(
        mcp.refused("get_draft", json!({"slug": "nope"}))["code"],
        "unknown_problem"
    );
    mcp.close();
}

#[test]
fn a_run_is_cancelled_by_its_tool_or_by_giving_up_the_call() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let (mut mcp, _) = Mcp::start(&home);
    // The server numbers its jobs; learn where it is.
    let first = mcp.ok("run_code", json!({"slug": "two-sum", "code": TWO_SUM}));
    let next = first["id"].as_u64().unwrap() + 1;
    let asleep = json!({"slug": "two-sum", "code": ASLEEP});
    let running = |mcp: &mut Mcp| mcp.ok("get_machine", json!({}))["load"]["running"].clone();

    // `cancel_run`, while the submit is still being waited for.
    let submit = mcp.start_call("submit_solution", asleep.clone());
    wait_until("the run starts", || running(&mut mcp) == 1);
    assert_eq!(
        mcp.ok("cancel_run", json!({"id": next})),
        json!({"cancelled": next})
    );
    let (_, judged) = mcp.finish_call(submit);
    assert_eq!(judged["finished"]["verdict"], "cancelled", "{judged}");
    assert_eq!(
        mcp.refused("cancel_run", json!({"id": next}))["code"],
        "run_finished"
    );

    // A client that gives up its call: the run does not go on holding the worker.
    let submit = mcp.start_call("run_code", asleep);
    wait_until("the run starts", || running(&mut mcp) == 1);
    let given_up = Instant::now();
    mcp.send(json!({
        "jsonrpc": "2.0",
        "method": "notifications/cancelled",
        "params": {"requestId": submit},
    }));
    wait_until("the run stops", || running(&mut mcp) == 0);
    assert!(given_up.elapsed() < Duration::from_secs(8));

    // A client that goes away while it waits: the process does not stay for the verdict.
    mcp.start_call("run_code", json!({"slug": "two-sum", "code": ASLEEP}));
    wait_until("the run starts", || running(&mut mcp) == 1);
    mcp.close();
}

#[test]
fn a_server_that_was_killed_is_started_again_and_a_closed_client_leaves_it() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let (mut mcp, _) = Mcp::start(&home);
    mcp.ok("get_settings", json!({}));
    let first = home.server().unwrap();

    let killed = Command::new("kill")
        .args(["-KILL", &first.pid.to_string()])
        .status()
        .unwrap();
    assert!(killed.success());
    wait_until("the server is gone", || {
        TcpStream::connect((first.host, first.port)).is_err()
    });
    mcp.ok("get_settings", json!({}));
    let second = home.server().unwrap();
    assert_ne!(second.pid, first.pid);

    mcp.close();
    assert!(TcpStream::connect((second.host, second.port)).is_ok());
}

#[test]
fn code_is_linted_and_formatted() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let (mut mcp, _) = Mcp::start(&home);

    // `𝑥` is two of the units a span counts in, and one column.
    let lint = mcp.ok("lint_code", json!({"code": "x = '𝑥'; y = missing\n"}));
    let found = lint["diagnostics"]
        .as_array()
        .unwrap()
        .iter()
        .find(|diagnostic| diagnostic["code"] == "F821")
        .unwrap_or_else(|| panic!("{lint}"));
    assert_eq!(found["line"], 1);
    assert_eq!(found["column"], 14);
    assert_eq!(
        mcp.ok("format_code", json!({"code": "x=1"})),
        json!({"code": "x = 1\n"})
    );
    assert_eq!(
        mcp.refused("format_code", json!({"code": "def f(:"}))["code"],
        "syntax_error"
    );
    mcp.close();
}

#[test]
fn an_agent_reads_the_wiki() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    // The judge's example pack, as a user pack: two pages that link to each other.
    let example =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../morecode-judge/tests/fixtures/example");
    copy_dir(&example, &home.path().join("packs/example"));
    let (mut mcp, _) = Mcp::start(&home);

    let all = mcp.ok("list_wiki_pages", json!({}));
    assert_eq!(slugs(&all), ["hash-map-lookup", "two-pointers"]);
    let found = mcp.ok("list_wiki_pages", json!({"text": "hash map"}));
    assert_eq!(slugs(&found), ["hash-map-lookup"]);

    let problem = mcp.ok("get_problem", json!({"slug": "two-sum"}));
    assert_eq!(slugs(&problem["wiki"]), ["hash-map-lookup", "two-pointers"]);
    let page = mcp.ok("get_wiki_page", json!({"slug": "hash-map-lookup"}));
    assert!(page["markdown"].as_str().unwrap().contains("## Template"));
    assert_eq!(page.get("images"), None);
    // The captions of the visuals, and not their data.
    let markdown = page["markdown"].as_str().unwrap();
    assert!(markdown.contains("\n2. Enter `3`. It can't answer yet: go to its left child.\n"));
    assert!(!markdown.contains(".json"), "{markdown}");
    assert_eq!(page.get("visuals"), None);
    assert_eq!(slugs(&page["backlinks"]), ["two-pointers"]);
    assert_eq!(
        mcp.refused("get_wiki_page", json!({"slug": "nope"}))["code"],
        "unknown_page"
    );
    mcp.close();
}

#[test]
fn an_agent_marks_a_page_read_and_takes_the_mark_away() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let example =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../morecode-judge/tests/fixtures/example");
    copy_dir(&example, &home.path().join("packs/example"));
    let (mut mcp, _) = Mcp::start(&home);

    let marked = mcp.ok("mark_read", json!({"slug": "two-pointers"}));
    assert_eq!(
        (&marked["slug"], &marked["read"]),
        (&json!("two-pointers"), &json!(true))
    );
    let at = marked["read_at"].as_i64().expect("it says when");
    let page = mcp.ok("get_wiki_page", json!({"slug": "two-pointers"}));
    assert_eq!(
        (&page["read"], &page["read_at"]),
        (&json!(true), &json!(at))
    );
    let all = mcp.ok("list_wiki_pages", json!({}));
    assert_eq!(all[0]["read"], false);
    assert_eq!(all[1]["read"], true);
    // Marked again, it keeps its day.
    let again = mcp.ok("mark_read", json!({"slug": "two-pointers", "read": true}));
    assert_eq!(again["read_at"], at);

    let unmarked = mcp.ok("mark_read", json!({"slug": "two-pointers", "read": false}));
    assert_eq!(
        unmarked,
        json!({"slug": "two-pointers", "read": false, "read_at": null})
    );
    assert_eq!(
        mcp.ok("get_wiki_page", json!({"slug": "two-pointers"}))["read"],
        false
    );
    assert_eq!(
        mcp.refused("mark_read", json!({"slug": "nope"}))["code"],
        "unknown_page"
    );
    mcp.close();
}

#[test]
fn an_agent_reads_the_learning_path_and_marks_a_lesson_read() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    // The checkout's NeetCode path and lessons, in a user pack with no problems of its own.
    let pack = home.path().join("packs/learn");
    std::fs::create_dir_all(pack.join("problems")).unwrap();
    let manifest = "format = 1\nname = \"learn\"\nversion = \"0.1.0\"\nlicence = \"MIT\"\n";
    std::fs::write(pack.join("pack.toml"), manifest).unwrap();
    let shipped = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packs/neetcode-150");
    for dir in ["roadmaps", "wiki"] {
        copy_dir(&shipped.join(dir), &pack.join(dir));
    }
    let (mut mcp, _) = Mcp::start(&home);

    let path = mcp.ok("get_path", json!({}));
    assert_eq!(path["total"], 20);
    assert_eq!(path["done"], 0);
    assert_eq!(path["current"], "big-o");
    let topics = path["topics"].as_array().unwrap();
    assert_eq!(topics[0]["group"], "Foundations");
    assert_eq!(topics[19]["group"], "Extras");
    assert_eq!(topics[0]["state"], "not_started");
    assert_eq!(topics[0]["lesson"]["parts"][0]["slug"], "big-o");

    mcp.ok("mark_read", json!({"slug": "big-o"}));
    let path = mcp.ok("get_path", json!({}));
    assert_eq!(path["topics"][0]["state"], "done");
    assert_eq!(path["current"], "python-for-interviews");

    let listed = mcp.ok("list_problems", json!({"sort": "path"}));
    assert!(!listed.as_array().unwrap().is_empty());
    mcp.close();
}

/// The order the API, CLI and app tests ask for too.
#[test]
fn an_agent_gets_a_topics_pages_in_order_starting_with_its_overview() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let fixtures = Path::new(env!("CARGO_MANIFEST_DIR")).join("../morecode-judge/tests/fixtures");
    for pack in ["example", "wiki-topics"] {
        copy_dir(&fixtures.join(pack), &home.path().join("packs").join(pack));
    }
    let (mut mcp, _) = Mcp::start(&home);

    let all = mcp.ok("list_wiki_pages", json!({}));
    assert_eq!(
        slugs(&all),
        [
            "big-o",
            "trees",
            "depth-first",
            "binary-search-trees",
            "two-pointers",
            "hash-map-lookup"
        ]
    );
    assert_eq!(all[1]["overview"], "One root, two children each");
    let page = mcp.ok("get_wiki_page", json!({"slug": "depth-first"}));
    assert_eq!(page["previous"]["slug"], "trees");
    assert_eq!(page["next"]["slug"], "binary-search-trees");
    mcp.close();
}

#[test]
fn an_agent_reads_a_packs_set_and_an_unknown_one_is_refused() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let (mut mcp, _) = Mcp::start(&home);
    // A pack's set: each new problem makes the server read the packs again.
    mcp.ok("create_problem", json!({"slug": "mine"}));
    let sets = home.path().join("packs/local/sets");
    std::fs::create_dir_all(&sets).unwrap();
    std::fs::write(
        sets.join("fixture.toml"),
        "title = \"Fixture\"\ndescription = \"\"\nproblems = [\"two-sum\", \"mine\"]\n",
    )
    .unwrap();
    mcp.ok("create_problem", json!({"slug": "mine-too"}));

    let all = mcp.ok("list_sets", json!({}));
    let all = all.as_array().unwrap();
    let of = |id: &str| all.iter().find(|set| set["id"] == id).unwrap();
    assert_eq!(of("fixture")["pack"], "local");
    let set = mcp.ok("get_set", json!({"id": "fixture"}));
    assert_eq!(set["title"], "Fixture");
    assert_eq!(slugs(&set["sections"][0]["problems"]), ["two-sum", "mine"]);
    let found = mcp.ok("list_problems", json!({"set": "fixture"}));
    assert_eq!(slugs(&found), ["two-sum", "mine"]);

    let refused = mcp.refused("get_set", json!({"id": "my-1"}));
    assert_eq!(refused["code"], "unknown_set");
    mcp.close();
}

#[test]
fn an_agent_is_not_told_hidden_topics_unless_it_asks() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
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
    let (mut mcp, _) = Mcp::start(&home);

    // Off: the routes' answers.
    let problem = mcp.ok("get_problem", json!({"slug": "two-sum"}));
    assert_eq!(problem["topics_hidden"], false);
    assert_eq!(problem["topics"], json!(["Arrays & Hashing"]));
    assert!(problem["wiki"].is_array());
    let set = mcp.ok("get_set", json!({"id": "fixture"}));
    assert_eq!(set["sections"][0]["title"], "Windows");
    let one = json!({"set": "fixture", "difficulty": ["medium"]});
    assert_eq!(
        mcp.ok("pick_problem", one)["topics"],
        json!(["Sliding Window"])
    );

    let settings = mcp.ok("update_settings", json!({"blind": true}));
    assert_eq!(settings["blind"], true);

    let listed = mcp.ok("list_problems", json!({"set": "fixture"}));
    assert_eq!(
        slugs(&listed),
        ["climbing-stairs", "two-sum", "longest-substring"]
    );
    let set = mcp.ok("get_set", json!({"id": "fixture"}));
    assert_eq!(set["sections"].as_array().unwrap().len(), 1);
    assert_eq!(set["sections"][0]["title"], Value::Null);
    assert_eq!(slugs(&set["sections"][0]["problems"]), slugs(&listed));
    let problem = mcp.ok("get_problem", json!({"slug": "two-sum"}));
    let picked = mcp.ok("pick_problem", json!({"set": "fixture"}));
    assert!(slugs(&listed).contains(&picked["slug"].as_str().unwrap()));
    // A problem that is not solved has a review too, without a date.
    let review = mcp.ok("list_reviews", json!({"slug": "two-sum"}));
    assert_eq!(review["state"], "unsolved");
    let started = mcp.ok("start_review", json!({"slug": "two-sum"}));
    assert_eq!(started["started"], false);
    for answer in [&listed, &set, &problem, &picked, &review, &started] {
        let text = answer.to_string();
        assert!(text.contains("\"topics_hidden\":true"), "{text}");
        for word in [
            "\"topics\"",
            "\"wiki\"",
            "Hashing",
            "Sliding",
            "Windows",
            "\"position\":2",
        ] {
            assert!(!text.contains(word), "{word} is in {text}");
        }
    }

    let shown = json!({"slug": "two-sum", "show_topics": true});
    let problem = mcp.ok("get_problem", shown);
    assert_eq!(problem["topics"], json!(["Arrays & Hashing"]));
    assert!(!problem["wiki"].as_array().unwrap().is_empty());
    let listed = mcp.ok(
        "list_problems",
        json!({"show_topics": true, "text": "two-sum"}),
    );
    assert_eq!(listed[0]["topics"], json!(["Arrays & Hashing"]));
    let set = mcp.ok("get_set", json!({"id": "fixture", "show_topics": true}));
    assert_eq!(set["sections"][0]["title"], "Windows");
    assert_eq!(
        set["sections"][0]["problems"][0]["topics"],
        json!(["Sliding Window"])
    );

    let solution = json!({"slug": "two-sum", "code": TWO_SUM});
    let judged = mcp.ok("submit_solution", solution);
    assert_eq!(judged["finished"]["verdict"], "accepted");
    let problem = mcp.ok("get_problem", json!({"slug": "two-sum"}));
    assert_eq!(problem["topics"], json!(["Arrays & Hashing"]));
    assert_eq!(
        mcp.refused("pick_problem", json!({"text": "two-sum"}))["code"],
        "nothing_to_pick"
    );
    // Its review is of a solved problem, so it has its topics.
    let reviews = mcp.ok("list_reviews", json!({}));
    assert_eq!(
        reviews["coming"][0]["problem"]["topics"],
        json!(["Arrays & Hashing"])
    );
}

#[test]
fn an_agent_backs_up_and_restores_the_users_data() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let (mut mcp, _) = Mcp::start(&home);
    let two_sum = json!({"slug": "two-sum"});
    let starred = |mcp: &mut Mcp| {
        let found = mcp.ok("list_problems", json!({"starred": true}));
        slugs(&found)
            .into_iter()
            .map(str::to_owned)
            .collect::<Vec<_>>()
    };
    mcp.ok("star_problem", two_sum.clone());

    // A relative path is taken from where the MCP server runs: here, the home.
    let written = mcp.ok("create_backup", json!({"path": "mine.db"}));
    let file = home.path().join("mine.db");
    assert_eq!(written["path"], file.to_str().unwrap());
    assert!(
        std::fs::read(&file)
            .unwrap()
            .starts_with(b"SQLite format 3\0")
    );
    let refused = mcp.refused("create_backup", json!({"path": "mine.db"}));
    assert_eq!(refused["code"], "file_exists");

    mcp.ok("unstar_problem", two_sum);
    assert!(starred(&mut mcp).is_empty());
    let restored = mcp.ok("restore_backup", json!({"path": file.to_str().unwrap()}));
    assert!(
        restored["before_restore"]
            .as_str()
            .unwrap()
            .contains("/backups/morecode-before-restore-"),
        "{restored}"
    );
    assert_eq!(starred(&mut mcp), ["two-sum"]);

    let refused = mcp.refused("restore_backup", json!({"path": "nowhere.db"}));
    assert_eq!(refused["code"], "invalid_argument");
    std::fs::write(home.path().join("junk.db"), "junk").unwrap();
    let refused = mcp.refused("restore_backup", json!({"path": "junk.db"}));
    assert_eq!(refused["code"], "not_a_backup");
    mcp.close();
}

#[test]
fn an_agent_resets_the_progress_only_with_the_confirmation() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let (mut mcp, _) = Mcp::start(&home);
    let starred = |mcp: &mut Mcp| {
        let found = mcp.ok("list_problems", json!({"starred": true}));
        slugs(&found)
            .into_iter()
            .map(str::to_owned)
            .collect::<Vec<_>>()
    };
    mcp.ok("star_problem", json!({"slug": "two-sum"}));

    for confirm in ["", "reset", "yes"] {
        let refused = mcp.refused("reset_progress", json!({"confirm": confirm}));
        assert_eq!(refused["code"], "confirmation_required", "{confirm:?}");
    }
    assert_eq!(starred(&mut mcp), ["two-sum"]);

    let reset = mcp.ok("reset_progress", json!({"confirm": "RESET"}));
    let copy = reset["before_reset"].as_str().unwrap();
    assert!(copy.contains("/backups/morecode-before-reset-"), "{reset}");
    assert!(starred(&mut mcp).is_empty());

    mcp.ok("restore_backup", json!({"path": copy}));
    assert_eq!(starred(&mut mcp), ["two-sum"]);
    mcp.close();
}

#[test]
fn an_agent_studies_a_deck_with_the_user_and_a_wrong_card_comes_back() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let sample =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../testdata/dev-packs/system-design");
    copy_dir(&sample, &home.path().join("packs/system-design"));
    let (mut mcp, _) = Mcp::start(&home);
    let decks = mcp.ok("list_decks", json!({}));
    assert_eq!(decks.as_array().unwrap().len(), 4);
    assert_eq!(decks[2]["topic"], "caching");
    assert_eq!(mcp.ok("list_decks", json!({"due": true})), json!([]));
    let deck = mcp.ok("get_deck", json!({"topic": "caching"}));
    assert_eq!(deck["deck"]["cards"], 5);
    assert_eq!(deck["cards"][0]["id"], "when-to-cache");
    let refused = mcp.refused("start_card_session", json!({"topic": "caching"}));
    assert_eq!(refused["code"], "nothing_due");
    // Its lesson parts, in the lesson's order, and a session of one of them.
    let parts: Vec<&str> = deck["deck"]["parts"]
        .as_array()
        .unwrap()
        .iter()
        .map(|part| part["slug"].as_str().unwrap())
        .collect();
    assert_eq!(parts, ["caching", "cache-invalidation", "cache-eviction"]);
    let refused = mcp.refused(
        "start_card_session",
        json!({"topic": "caching", "part": "sharding", "every_card": true}),
    );
    assert_eq!(refused["code"], "unknown_part");
    let part = mcp.ok(
        "start_card_session",
        json!({"topic": "caching", "part": "cache-invalidation", "every_card": true}),
    );
    assert_eq!(part["part"]["slug"], "cache-invalidation");
    assert_eq!(part["left"], json!(["time-to-live", "write-through"]));

    let session = mcp.ok(
        "start_card_session",
        json!({"topic": "requirements", "every_card": true}),
    );
    let id = session["id"].as_i64().unwrap();
    assert_eq!(session["next"], "requirements-first");
    let wrong = mcp.ok(
        "answer_card",
        json!({"session": id, "card": "requirements-first", "right": false}),
    );
    assert_eq!(wrong["card"]["state"], "due");
    assert_eq!(wrong["session"]["left"][3], "requirements-first");
    let mut next = wrong["session"]["next"].clone();
    while let Some(card) = next.as_str() {
        let answered = mcp.ok(
            "answer_card",
            json!({"session": id, "card": card, "right": true}),
        );
        next = answered["session"]["next"].clone();
    }
    let over = mcp.ok("get_card_session", json!({"session": id}));
    assert_eq!(
        (&over["over"], &over["right"], &over["wrong"]),
        (&json!(true), &json!(4), &json!(1))
    );
    let refused = mcp.refused(
        "answer_card",
        json!({"session": id, "card": "requirements-first", "right": true}),
    );
    assert_eq!(refused["code"], "session_over");
    let path = mcp.ok("get_path", json!({"subject": "system-design"}));
    assert_eq!(
        (&path["topics"][0]["known"], &path["topics"][0]["cards"]),
        (&json!(4), &json!(4))
    );
    assert_eq!(path["topics"][0]["state"], "in_progress");
    mcp.close();
}

#[test]
fn an_agent_studies_every_due_card_of_the_section_in_one_session() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let sample =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../testdata/dev-packs/system-design");
    copy_dir(&sample, &home.path().join("packs/system-design"));
    let (mut mcp, _) = Mcp::start(&home);
    let refused = mcp.refused("start_due_card_session", json!({}));
    assert_eq!(refused["code"], "nothing_due");
    for (topic, card) in [("caching", "lru"), ("requirements", "seconds-a-day")] {
        let session = mcp.ok(
            "start_card_session",
            json!({"topic": topic, "every_card": true}),
        );
        mcp.ok(
            "answer_card",
            json!({"session": session["id"], "card": card, "right": false}),
        );
    }
    let session = mcp.ok(
        "start_due_card_session",
        json!({"subject": "system-design"}),
    );
    assert_eq!(session["deck"], Value::Null);
    assert_eq!(session["left"], json!(["seconds-a-day", "lru"]));
    assert_eq!(session["cards"][1]["topic_name"], "Caching");
    let id = session["id"].clone();
    for card in ["seconds-a-day", "lru"] {
        mcp.ok(
            "answer_card",
            json!({"session": id, "card": card, "right": true}),
        );
    }
    assert_eq!(
        mcp.ok("get_card_session", json!({"session": id}))["over"],
        true
    );
    assert_eq!(mcp.ok("list_decks", json!({"due": true})), json!([]));
    mcp.close();
}

#[test]
fn subjects_and_the_path_and_wiki_of_one_are_the_routes() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let (mut mcp, _) = Mcp::start(&home);
    let subjects = mcp.ok("list_subjects", json!({}));
    assert_eq!(subjects.as_array().unwrap().len(), 1);
    assert_eq!(subjects[0]["id"], "algorithms");
    let refused = mcp.refused("get_path", json!({"subject": "system-design"}));
    assert_eq!(refused["code"], "unknown_subject");
    mcp.close();

    // The sample pack as a user pack: a pack of System design, wherever it is installed.
    let home = Home::new();
    let sample =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../testdata/dev-packs/system-design");
    copy_dir(&sample, &home.path().join("packs/system-design"));
    let (mut mcp, _) = Mcp::start(&home);
    let subjects = mcp.ok("list_subjects", json!({}));
    assert_eq!(subjects[1]["id"], "system-design");
    assert_eq!(subjects[1]["name"], "System design");
    assert_eq!(subjects[1]["topics"], 4);

    let path = mcp.ok("get_path", json!({"subject": "system-design"}));
    assert_eq!(path["subject"], "system-design");
    assert_eq!(path["current"], "requirements");
    assert_eq!(mcp.ok("get_path", json!({}))["subject"], "algorithms");
    let pages = mcp.ok(
        "list_wiki_pages",
        json!({"subject": "system-design", "text": "cach"}),
    );
    assert_eq!(
        slugs(&pages),
        ["caching", "cache-invalidation", "cache-eviction"]
    );
    assert_eq!(mcp.ok("list_wiki_pages", json!({})), json!([]));
    mcp.close();
}

/// The sample pack's quiz, through MCP: listed, read without its answers, one answer checked,
/// and two attempts, the second past the pass line. Its right answers are 0 1 2 0 1 2 1 0 2 1.
#[test]
fn an_agent_lists_reads_checks_and_submits_a_quiz() {
    if !has_runtime() {
        return;
    }
    let home = Home::new();
    let sample =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../testdata/dev-packs/system-design");
    copy_dir(&sample, &home.path().join("packs/system-design"));
    let (mut mcp, _) = Mcp::start(&home);
    let listed = mcp.ok("list_quizzes", json!({"subject": "system-design"}));
    assert_eq!(listed[0]["slug"], "choosing-a-cache");
    assert_eq!(listed[0]["best"], Value::Null);
    assert_eq!(mcp.ok("list_quizzes", json!({"topic": "CACHING"})), listed);
    assert_eq!(
        mcp.ok("list_quizzes", json!({"subject": "algorithms"})),
        json!([])
    );

    let quiz = mcp.ok("get_quiz", json!({"slug": "choosing-a-cache"}));
    assert_eq!(quiz["questions"].as_array().unwrap().len(), 10);
    assert!(quiz["questions"][0].get("why").is_none());

    let checked = mcp.ok(
        "check_quiz_answer",
        json!({"slug": "choosing-a-cache", "number": 3, "choice": 2}),
    );
    assert_eq!(checked["right"], true);
    assert_eq!(checked["part"], "requirements#what-it-must-be");

    let seven = mcp.ok(
        "submit_quiz",
        json!({"slug": "choosing-a-cache", "answers": [1, 2, 0, 0, 1, 2, 1, 0, 2, 1]}),
    );
    assert_eq!(seven["attempt"]["score"], 7);
    assert_eq!(seven["attempt"]["passed"], false);
    let eight = mcp.ok(
        "submit_quiz",
        json!({"slug": "choosing-a-cache", "answers": [1, 2, 2, 0, 1, 2, 1, 0, 2, 1]}),
    );
    assert_eq!(eight["attempt"]["score"], 8);
    assert_eq!(eight["attempt"]["passed"], true);
    assert_eq!(eight["new_best"], true);
    assert_eq!(eight["quiz"]["attempts"], 2);

    let refused = mcp.refused(
        "submit_quiz",
        json!({"slug": "choosing-a-cache", "answers": [0]}),
    );
    assert_eq!(refused["code"], "invalid_answers");
    let refused = mcp.refused("get_quiz", json!({"slug": "nope"}));
    assert_eq!(refused["code"], "unknown_quiz");
    mcp.close();
}

/// Data engineering and Machine learning through every tool that takes a subject, beside a pack of
/// System design whose topics have the same names. With no `subject`, a deck is still System
/// design's.
#[test]
fn each_subject_answers_on_every_tool_that_takes_a_subject() {
    if !has_runtime() {
        return;
    }
    /// A subject's place in `list_subjects`, its id and name, the prefix of its slugs, the second
    /// part of its Foundations lesson, and the cards of its Foundations deck.
    struct Case {
        place: usize,
        subject: &'static str,
        name: &'static str,
        prefix: &'static str,
        second: &'static str,
        cards: &'static [&'static str],
    }
    let cases = [
        Case {
            place: 2,
            subject: "data-engineering",
            name: "Data engineering",
            prefix: "de",
            second: "columns",
            cards: &["de-source", "de-column", "de-row"],
        },
        Case {
            place: 3,
            subject: "machine-learning",
            name: "Machine learning",
            prefix: "ml",
            second: "features",
            cards: &["ml-example", "ml-split", "ml-leak", "ml-scale"],
        },
    ];
    for Case {
        place,
        subject,
        name,
        prefix,
        second,
        cards,
    } in cases
    {
        let home = Home::new();
        let packs = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../testdata/same-topics");
        copy_dir(&packs, &home.path().join("packs"));
        let (mut mcp, _) = Mcp::start(&home);

        let subjects = mcp.ok("list_subjects", json!({}));
        assert_eq!(subjects[place]["id"], subject);
        assert_eq!(subjects[place]["name"], name);
        let path = mcp.ok("get_path", json!({"subject": subject}));
        assert_eq!(path["subject"], subject);
        assert_eq!(path["current"], "foundations");
        let pages = mcp.ok("list_wiki_pages", json!({"subject": subject}));
        assert_eq!(
            slugs(&pages),
            [
                format!("{prefix}-foundations"),
                format!("{prefix}-{second}"),
                format!("{prefix}-case-studies")
            ]
        );
        let decks = mcp.ok("list_decks", json!({"subject": subject}));
        assert_eq!(decks.as_array().unwrap().len(), 2);
        let topic = json!({"topic": "foundations"});
        let deck = mcp.ok(
            "get_deck",
            json!({"topic": "foundations", "subject": subject}),
        );
        assert_eq!(deck["deck"]["cards"], cards.len());
        assert_eq!(mcp.ok("get_deck", topic)["deck"]["cards"], 2);
        let quizzes = mcp.ok(
            "list_quizzes",
            json!({"subject": subject, "topic": "Foundations"}),
        );
        assert_eq!(slugs(&quizzes), [format!("{prefix}-basics")]);

        let session = mcp.ok(
            "start_card_session",
            json!({"topic": "foundations", "subject": subject, "every_card": true}),
        );
        assert_eq!(session["subject"], subject);
        mcp.ok(
            "answer_card",
            json!({"session": session["id"], "card": cards[0], "right": false}),
        );
        let refused = mcp.refused("start_due_card_session", json!({}));
        assert_eq!(refused["code"], "nothing_due");
        let due = mcp.ok("start_due_card_session", json!({"subject": subject}));
        assert_eq!(due["left"], json!([cards[0]]));
        mcp.close();
    }
}
