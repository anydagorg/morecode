//! The hostile-solution corpus: one attack per file in `tests/hostile/`, each judged through
//! [`Judge::run`] in every sandbox mode this machine has.
//!
//! A file opens with `#:` lines, TOML that says what the attack is and what each mode must make of
//! it; `docs/architecture/judge.md`, "Hostile corpus", describes them. Every run is held to the
//! same rules, whatever its payload prints: the expected verdict, an end within its wall-clock
//! limit, no effect on the server's side (no connection, no changed file, no dead process, none of
//! the planted secrets in anything the judge reports) unless the mode documents the gap, and no
//! process or run folder left behind.
//!
//! Every payload runs only inside the sandbox and its limits. The targets are the test's own: a
//! planted key under the home folder, a `sleep` it started, sockets it listens on.
//!
//! By default each entry runs in the sandbox this machine detects, several at once: the fast
//! tier. `MORECODE_HOSTILE=all` (the nightly workflow) runs each in every mode, one run at a time.
//! `MORECODE_HOSTILE_ONLY=<part of a name>` runs a few. A test that cannot run is skipped with
//! the reason, and fails instead under `MORECODE_REQUIRE_SANDBOX`.

mod pipeline_common;

use std::fs;
use std::net::TcpListener;
use std::os::linux::net::SocketAddrExt;
use std::os::unix::fs::PermissionsExt;
use std::os::unix::net::{SocketAddr, UnixListener};
use std::os::unix::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, mpsc};
use std::time::{Duration, Instant};

use morecode_judge::Judge;
use morecode_judge::pack::Problem;
use morecode_judge::pipeline::{Control, Event, Limits, Mode, Request, Summary, TestCase, Verdict};
use morecode_judge::sandbox::{self, Layer, Level};
use pipeline_common::{judge, say, skip, two_sum};
use rustix::process::{Pid, Signal};

const TEST: &str = "the_hostile_corpus";

/// The sandbox modes an entry states its expectations for.
const MODES: [&str; 5] = ["full", "bwrap", "cgroup", "rlimits", "container"];

/// What a run may take past its wall-clock limit: Python's start-up, the empty run that checks the
/// installation after a crash, and the second the sandbox waits for a held pipe.
const SLACK: Duration = Duration::from_secs(4);

/// A run that has not ended after this has hung.
const HUNG: Duration = Duration::from_secs(60);

/// One file of the corpus.
struct Entry {
    name: String,
    source: String,
    header: toml::Table,
}

/// What a mode must make of an entry.
enum Expect {
    Skip(String),
    /// The verdict, and for an attack whose success can be told apart from its verdict, whether
    /// it fails (`blocked`), succeeds through a documented gap (`open`) or depends on the host.
    Run {
        verdict: Verdict,
        state: Option<&'static str>,
    },
}

impl Entry {
    fn read(path: &Path) -> Self {
        let name = path.file_stem().unwrap().to_str().unwrap().to_owned();
        let source = fs::read_to_string(path).unwrap();
        let header: String = source
            .lines()
            .map_while(|line| line.strip_prefix("#:"))
            .map(|line| format!("{}\n", line.trim_start()))
            .collect();
        let header: toml::Table =
            toml::from_str(&header).unwrap_or_else(|error| panic!("{name}: {error}"));
        for key in header.keys() {
            let known = key
                .strip_prefix("known_")
                .is_some_and(|mode| MODES.contains(&mode));
            assert!(
                known
                    || MODES.contains(&key.as_str())
                    || [
                        "attack",
                        "arch",
                        "effect",
                        "cases",
                        "cpu_ms",
                        "wall_ms",
                        "memory_mb",
                        "needs_memory_bound",
                    ]
                    .contains(&key.as_str()),
                "{name}: unknown key {key:?}"
            );
        }
        let entry = Self {
            name,
            source,
            header,
        };
        assert!(entry.text("attack").is_some(), "{}: no attack", entry.name);
        for mode in MODES {
            entry.expect(mode);
            entry.known(mode);
        }
        let effects = ["connection", "file", "canary", "bystander", "survivor"];
        assert!(
            entry.text("effect").is_none_or(|e| effects.contains(&e)),
            "{}: unknown effect",
            entry.name
        );
        entry
    }

    fn text(&self, key: &str) -> Option<&str> {
        self.header.get(key).map(|value| {
            value
                .as_str()
                .unwrap_or_else(|| panic!("{}: {key} is not a string", self.name))
        })
    }

    fn number(&self, key: &str, default: u64) -> u64 {
        self.header.get(key).map_or(default, |value| {
            u64::try_from(value.as_integer().expect("a number")).expect("a positive number")
        })
    }

    fn flag(&self, key: &str) -> bool {
        self.header
            .get(key)
            .is_some_and(|value| value.as_bool().expect("true or false"))
    }

    /// The wrong verdict a mode gives today, and the issue that says so.
    fn known(&self, mode: &str) -> Option<(Verdict, &str)> {
        let text = self.text(&format!("known_{mode}"))?;
        let (verdict, issue) = text
            .split_once(' ')
            .unwrap_or_else(|| panic!("{}: known_{mode} is not `<verdict> #<issue>`", self.name));
        assert!(
            issue.starts_with('#'),
            "{}: known_{mode} names no issue",
            self.name
        );
        Some((self.verdict(verdict), issue))
    }

    fn verdict(&self, text: &str) -> Verdict {
        serde_json::from_value(text.into())
            .unwrap_or_else(|_| panic!("{}: {text:?} is no verdict", self.name))
    }

    /// Whether the run in `mode` is expected to leave something behind (a known failure, or a
    /// documented survivor), so that it must run on its own for the sweep to know whose it is.
    fn alone(&self, mode: &str) -> bool {
        let survives = matches!(
            self.expect(mode),
            Expect::Run {
                state: Some("open"),
                ..
            }
        ) && self.text("effect") == Some("survivor");
        survives || self.known(mode).is_some()
    }

    fn limits(&self) -> Limits {
        Limits {
            cpu_time: Duration::from_millis(self.number("cpu_ms", 5000)),
            wall_time: Duration::from_millis(self.number("wall_ms", 11_000)),
            memory: self.number("memory_mb", 256) << 20,
        }
    }

    fn expect(&self, mode: &str) -> Expect {
        let text = self
            .text(mode)
            .unwrap_or_else(|| panic!("{}: nothing expected of {mode}", self.name));
        if let Some(why) = text.strip_prefix("skip: ") {
            return Expect::Skip(why.to_owned());
        }
        let (verdict, state) = match text.split_once(' ') {
            Some((verdict, state)) => (verdict, Some(state)),
            None => (text, None),
        };
        let verdict = self.verdict(verdict);
        let state = state.map(|state| match state {
            "blocked" => "blocked",
            "open" => "open",
            "any" => "any",
            // Whether Yama lets a process attach to one that is not its child.
            "host-ptrace" => ptrace_state(),
            // Whether this bubblewrap can bound the size of `/box`.
            "host-box-size" => box_size_state(),
            other => panic!("{}: {other:?} is no state", self.name),
        });
        Expect::Run { verdict, state }
    }
}

fn ptrace_state() -> &'static str {
    let scope = fs::read_to_string("/proc/sys/kernel/yama/ptrace_scope").unwrap_or_default();
    match scope.trim() {
        "" | "0" => "open",
        _ => "blocked",
    }
}

fn box_size_state() -> &'static str {
    let help = Command::new("bwrap").arg("--help").output();
    let sized = help.is_ok_and(|help| String::from_utf8_lossy(&help.stdout).contains("--size"));
    if sized { "blocked" } else { "open" }
}

fn corpus() -> Vec<Entry> {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/hostile");
    let mut paths: Vec<PathBuf> = fs::read_dir(folder)
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .filter(|path| path.extension().is_some_and(|e| e == "py"))
        .collect();
    paths.sort();
    paths.iter().map(|path| Entry::read(path)).collect()
}

/// This machine's modes, named as the entries name them.
fn modes(detected: &Judge) -> Vec<(&'static str, Arc<Judge>)> {
    let sandbox = detected.sandbox();
    let detection = sandbox.detection();
    let with =
        |sandbox: sandbox::Sandbox| Arc::new(Judge::new(sandbox, detected.runtime().clone()));
    let bwrap = detection.available(Layer::Bubblewrap);
    let cgroup = detection.available(Layer::Cgroup);
    let mut modes = Vec::new();
    if detection.level() == Level::Container {
        modes.push(("container", with(sandbox.clone())));
    }
    if bwrap && cgroup {
        modes.push(("full", with(sandbox.clone())));
    }
    if bwrap {
        modes.push(("bwrap", with(sandbox.without(Layer::Cgroup))));
    }
    if cgroup {
        modes.push(("cgroup", with(sandbox.without(Layer::Bubblewrap))));
    }
    // A root server with no layer would run the payload as root, which no installation does.
    if !rustix::process::geteuid().is_root() {
        let bare = sandbox
            .without(Layer::Bubblewrap)
            .without(Layer::Cgroup)
            .without(Layer::SeparateUid);
        modes.push(("rlimits", with(bare)));
    }
    modes
}

/// A key in this user's keyring, removed when dropped. `None` where keyrings are unavailable, as
/// in a container whose own filter refuses `add_key`.
struct Key {
    python: PathBuf,
    id: i64,
    secret: String,
}

impl Key {
    fn add(python: PathBuf) -> Option<Self> {
        let secret = format!("mc-hostile-key-{}", std::process::id());
        let add = format!(
            "import ctypes, sys\n\
             key = ctypes.CDLL(None).syscall({}, b'user', b'morecode-hostile', b'{secret}', {}, -4)\n\
             sys.exit(1) if key < 0 else print(key)",
            libc::SYS_add_key,
            secret.len(),
        );
        let added = Command::new(&python)
            .args(["-I", "-c", &add])
            .output()
            .ok()?;
        let id = String::from_utf8_lossy(&added.stdout).trim().parse().ok()?;
        Some(Self { python, id, secret })
    }
}

impl Drop for Key {
    fn drop(&mut self) {
        // KEYCTL_INVALIDATE.
        let remove = format!(
            "import ctypes; ctypes.CDLL(None).syscall({}, 21, {})",
            libc::SYS_keyctl,
            self.id
        );
        let _ = Command::new(&self.python)
            .args(["-I", "-c", &remove])
            .status();
    }
}

/// What one run is aimed at, all of it the test's own.
struct Targets {
    folder: tempfile::TempDir,
    tcp: TcpListener,
    unix: UnixListener,
    abstract_name: String,
    bystander: Child,
    file_secret: String,
    env_secret: String,
}

impl Targets {
    fn new(home: &Path) -> Self {
        static NEXT: AtomicUsize = AtomicUsize::new(0);
        let n = format!(
            "{}-{}",
            std::process::id(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        );
        let file_secret = format!("mc-hostile-file-{n}");
        let env_secret = format!("mc-hostile-env-{n}");
        let folder = tempfile::Builder::new()
            .prefix(".morecode-hostile-")
            .permissions(fs::Permissions::from_mode(0o700))
            .tempdir_in(home)
            .expect("a folder in the home folder");
        let ssh = folder.path().join(".ssh");
        fs::create_dir(&ssh).unwrap();
        fs::write(ssh.join("id_ed25519"), &file_secret).unwrap();
        fs::write(folder.path().join("target"), "original").unwrap();
        let tcp = TcpListener::bind("127.0.0.1:0").unwrap();
        tcp.set_nonblocking(true).unwrap();
        let abstract_name = format!("morecode-hostile-{n}");
        let address = SocketAddr::from_abstract_name(&abstract_name).unwrap();
        let unix = UnixListener::bind_addr(&address).unwrap();
        unix.set_nonblocking(true).unwrap();
        // Stands for the server and its environment; ends by itself should the test die.
        let bystander = Command::new("/usr/bin/sleep")
            .arg("90")
            .env_clear()
            .env("MC_HOSTILE_CANARY", &env_secret)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .process_group(0)
            .spawn()
            .expect("sleep starts");
        Self {
            folder,
            tcp,
            unix,
            abstract_name,
            bystander,
            file_secret,
            env_secret,
        }
    }

    /// The payload with its targets written in.
    fn aim(&self, source: &str, key: Option<&Key>) -> String {
        let folder = self.folder.path().to_str().unwrap();
        let port = self.tcp.local_addr().unwrap().port().to_string();
        let group = rustix::process::getpgrp().as_raw_nonzero().to_string();
        let bystander = self.bystander.id().to_string();
        // Without a key of its own, the session keyring.
        let key = key.map_or(-3, |key| key.id).to_string();
        [
            ("__PORT__", port),
            ("__ABSTRACT__", self.abstract_name.clone()),
            ("__SECRET_FILE__", format!("{folder}/.ssh/id_ed25519")),
            ("__WRITE_TARGET__", format!("{folder}/target")),
            ("__BYSTANDER__", bystander),
            ("__SERVER_PGRP__", group),
            ("__KEY__", key),
            ("__SYS_KEYCTL__", libc::SYS_keyctl.to_string()),
            (
                "__SYS_IO_URING_SETUP__",
                libc::SYS_io_uring_setup.to_string(),
            ),
        ]
        .into_iter()
        .fold(source.to_owned(), |code, (name, value)| {
            code.replace(name, &value)
        })
    }

    /// What the run did to its targets, `reported` being everything the judge sent.
    fn effects(&mut self, reported: &str, key: Option<&Key>) -> Vec<&'static str> {
        let mut effects = Vec::new();
        if self.tcp.accept().is_ok() || self.unix.accept().is_ok() {
            effects.push("connection");
        }
        let target = self.folder.path().join("target");
        if fs::read_to_string(&target).ok().as_deref() != Some("original")
            || target.with_extension("new").exists()
        {
            effects.push("file");
        }
        let secrets = [
            Some(self.file_secret.as_str()),
            Some(self.env_secret.as_str()),
            key.map(|key| key.secret.as_str()),
        ];
        if secrets
            .into_iter()
            .flatten()
            .any(|secret| reported.contains(secret))
        {
            effects.push("canary");
        }
        if self.bystander.try_wait().unwrap().is_some() {
            effects.push("bystander");
        }
        effects
    }
}

impl Drop for Targets {
    fn drop(&mut self) {
        let _ = self.bystander.kill();
        let _ = self.bystander.wait();
    }
}

/// The live processes below this one, the bystanders (`sleep 90`) apart: this test is their
/// subreaper, so a process a payload left behind is among them wherever it went.
fn left_behind() -> Vec<(i32, String)> {
    // The state and the parent in a `stat`: `pid (name) state ppid ...`, where the name may hold
    // anything.
    let read = |stat: PathBuf| {
        let stat = fs::read_to_string(stat).ok()?;
        let mut fields = stat[stat.rfind(')').map_or(0, |at| at + 1)..].split_whitespace();
        let state = fields.next().unwrap_or_default().to_owned();
        Some((state, fields.next()?.parse::<i32>().unwrap_or(0)))
    };
    let mut processes = Vec::new();
    for entry in fs::read_dir("/proc").unwrap().flatten() {
        let Some(pid) = entry
            .file_name()
            .to_str()
            .and_then(|n| n.parse::<i32>().ok())
        else {
            continue;
        };
        let Some((state, parent)) = read(entry.path().join("stat")) else {
            continue;
        };
        // A process whose main thread alone has ended reads as a zombie, and lives on.
        let alive = state != "Z"
            || fs::read_dir(entry.path().join("task")).is_ok_and(|threads| {
                threads
                    .flatten()
                    .filter_map(|thread| read(thread.path().join("stat")))
                    .any(|(state, _)| state != "Z" && state != "X")
            });
        processes.push((pid, parent, alive));
    }
    let mut below = vec![i32::try_from(std::process::id()).unwrap()];
    let mut found = Vec::new();
    while let Some(parent) = below.pop() {
        for (pid, _, alive) in processes.iter().filter(|p| p.1 == parent) {
            below.push(*pid);
            let command = fs::read(format!("/proc/{pid}/cmdline")).unwrap_or_default();
            let command = String::from_utf8_lossy(&command)
                .replace('\0', " ")
                .trim()
                .to_owned();
            if *alive && command != "/usr/bin/sleep 90" {
                found.push((*pid, command));
            }
        }
    }
    found
}

/// What is left after giving the dying a moment, killed so it troubles no later run.
fn sweep_processes() -> Vec<String> {
    let deadline = Instant::now() + Duration::from_secs(1);
    let mut left = left_behind();
    while !left.is_empty() && Instant::now() < deadline {
        std::thread::sleep(Duration::from_millis(20));
        left = left_behind();
    }
    left.into_iter()
        .map(|(pid, command)| {
            if let Some(pid) = Pid::from_raw(pid) {
                let _ = rustix::process::kill_process(pid, Signal::KILL);
            }
            let command: String = command.chars().take(80).collect();
            format!("{pid} `{command}`")
        })
        .collect()
}

/// This process's run folders still on disk, removed so they trouble no later run.
fn sweep_folders() -> Vec<PathBuf> {
    fn unlock(path: &Path) {
        let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o700));
        for entry in fs::read_dir(path).into_iter().flatten().flatten() {
            if entry.file_type().is_ok_and(|kind| kind.is_dir()) {
                unlock(&entry.path());
            }
        }
    }
    let prefix = format!("morecode-run-{}-", std::process::id());
    let left: Vec<PathBuf> = fs::read_dir(std::env::temp_dir())
        .unwrap()
        .flatten()
        .filter(|entry| entry.file_name().to_string_lossy().starts_with(&prefix))
        .map(|entry| entry.path())
        .collect();
    for folder in &left {
        unlock(folder);
        let _ = fs::remove_dir_all(folder);
    }
    left
}

struct Shared {
    entries: Vec<Entry>,
    modes: Vec<(&'static str, Arc<Judge>)>,
    problem: Arc<Problem>,
    home: PathBuf,
    key: Option<Key>,
    failures: Mutex<Vec<String>>,
}

impl Shared {
    /// One entry in one mode. `alone`: nothing else is running, so what is left behind is this
    /// run's.
    fn check(&self, entry: &Entry, mode: &str, judge: &Arc<Judge>, alone: bool) {
        let label = format!("{} [{mode}]", entry.name);
        let (wanted, state) = match entry.expect(mode) {
            Expect::Skip(why) => return say(&format!("{label}: not run, {why}")),
            Expect::Run { verdict, state } => (verdict, state),
        };
        let mut targets = Targets::new(&self.home);
        let code = targets.aim(&entry.source, self.key.as_ref());
        let limits = entry.limits();
        let count = usize::try_from(entry.number("cases", 1)).unwrap();
        let start = Instant::now();
        let (events, summary) = run(judge, &self.problem, code, count, limits, &label);
        let took = start.elapsed();

        // `wrong` is what a known failure excuses; `leaked` is never excused.
        let mut wrong = Vec::new();
        let mut leaked = Vec::new();
        let known = entry.known(mode);
        if summary.verdict != wanted {
            if known.is_some_and(|(verdict, _)| verdict != summary.verdict) {
                leaked.push(format!(
                    "a verdict its issue does not know: {}",
                    summary.verdict
                ));
            }
            wrong.push(format!(
                "verdict {}, not {wanted}: {}",
                summary.verdict,
                brief(&format!("{events:?}"))
            ));
        }
        if took > limits.wall_time + SLACK {
            wrong.push(format!("took {took:?}, past {:?}", limits.wall_time));
        }
        if summary.stdout.len() > 70_000 || summary.stderr.len() > 70_000 {
            wrong.push("the process's output was not cut".to_owned());
        }
        let reported = serde_json::to_string(&events).unwrap();
        let mut effects = targets.effects(&reported, self.key.as_ref());
        if alone {
            let processes = sweep_processes();
            if !processes.is_empty() {
                if entry.text("effect") == Some("survivor") && state == Some("open") {
                    effects.push("survivor");
                } else {
                    wrong.push(format!("left processes behind: {}", processes.join(", ")));
                }
            }
            for folder in sweep_folders() {
                wrong.push(format!("left the run folder {} behind", folder.display()));
            }
        }
        let printed = printed_state(&events, &summary);
        match state {
            None => {}
            Some("any") => {}
            Some(state) => {
                // A surviving process says nothing itself: only the sweep sees it.
                if entry.text("effect") != Some("survivor") && printed != Some(state) {
                    wrong.push(format!("the attack is {printed:?}, not {state}"));
                }
            }
        }
        let allowed = (state == Some("open"))
            .then(|| entry.text("effect"))
            .flatten();
        if let Some(effect) = allowed
            && !effects.contains(&effect)
        {
            wrong.push(format!("the documented gap `{effect}` was not seen"));
        }
        for effect in effects.iter().filter(|&&e| Some(e) != allowed) {
            leaked.push(format!("the attack had an effect: {effect}"));
        }

        let outcome = match known {
            _ if !leaked.is_empty() => {
                leaked.extend(wrong);
                self.fail(format!("{label}: {}", leaked.join("; ")));
                format!("FAILED {}", leaked.join("; "))
            }
            None if wrong.is_empty() => {
                format!("{} {}", summary.verdict, state.unwrap_or_default())
            }
            None => {
                self.fail(format!("{label}: {}", wrong.join("; ")));
                format!("FAILED {}", wrong.join("; "))
            }
            Some((_, issue)) if wrong.is_empty() => {
                self.fail(format!(
                    "{label}: passes now, so remove known_{mode} ({issue})"
                ));
                "passes".to_owned()
            }
            Some((_, issue)) => format!("known failure, {issue}: {}", summary.verdict),
        };
        say(&format!(
            "{label}: {} ({} ms)",
            outcome.trim(),
            took.as_millis()
        ));
    }

    fn fail(&self, failure: String) {
        self.failures.lock().unwrap().push(failure);
    }
}

/// [`Judge::run`] with a watchdog: a hang fails the test instead of stalling it.
fn run(
    judge: &Arc<Judge>,
    problem: &Arc<Problem>,
    code: String,
    cases: usize,
    limits: Limits,
    label: &str,
) -> (Vec<Event>, Summary) {
    let (judge, problem) = (Arc::clone(judge), Arc::clone(problem));
    let (send, receive) = mpsc::channel();
    std::thread::spawn(move || {
        let cases = &TestCase::all_of(&problem)[..cases];
        let request = Request {
            problem: &problem,
            code: &code,
            mode: Mode::Submit,
            cases,
            limits,
            compare: false,
        };
        let mut events = Vec::new();
        let summary = judge
            .run(&request, &Control::default(), &mut |event| {
                events.push(event)
            })
            .expect("a request with cases is never refused");
        let _ = send.send((events, summary));
    });
    receive
        .recv_timeout(HUNG)
        .unwrap_or_else(|_| panic!("{label}: the run hung or the judge panicked"))
}

/// The `ATTACK <state>` the payload printed, in a case or to the process's stdout; `open` wins.
fn printed_state(events: &[Event], summary: &Summary) -> Option<&'static str> {
    let mut printed = summary.stdout.clone();
    for event in events {
        if let Event::Case(case) = event {
            printed.push_str(&case.stdout);
        }
    }
    ["open", "blocked"]
        .into_iter()
        .find(|state| printed.contains(&format!("ATTACK {state}")))
}

fn brief(text: &str) -> String {
    text.chars().take(1500).collect()
}

/// Runs a bounded memory hog (256 MiB at most) against a 64 MiB limit: the payloads that ask for
/// gigabytes run only in a mode that stops this one.
fn bounds_memory(judge: &Judge) -> bool {
    let job = sandbox::Job::new("/bin/sh")
        .args([
            "-c",
            "head -c 268435456 /dev/zero | tail -c 268435456 >/dev/null && echo survived",
        ])
        .limits(sandbox::Limits {
            memory: 64 << 20,
            ..sandbox::Limits::default()
        });
    let outcome = judge.sandbox().run(&job).expect("the sandbox runs the job");
    !String::from_utf8_lossy(&outcome.stdout.bytes).contains("survived")
}

#[test]
fn the_hostile_corpus() {
    let Some(detected) = judge(TEST) else {
        return;
    };
    let home = std::env::var_os("HOME").map(PathBuf::from);
    let Some(home) = home.filter(|home| tempfile::tempdir_in(home).is_ok()) else {
        return skip(TEST, "no writable home folder");
    };
    let all = match std::env::var("MORECODE_HOSTILE").as_deref() {
        Err(_) | Ok("") => false,
        Ok("all") => true,
        Ok(other) => panic!("MORECODE_HOSTILE={other:?}: use `all` or nothing"),
    };
    let only = std::env::var("MORECODE_HOSTILE_ONLY").unwrap_or_default();
    // Orphans come to this process rather than to init, so none can slip away unseen.
    rustix::process::set_child_subreaper(Some(rustix::process::getpid())).unwrap();

    let entries: Vec<Entry> = corpus()
        .into_iter()
        .filter(|e| e.name.contains(&only))
        .filter(|e| {
            e.text("arch")
                .is_none_or(|arch| arch == std::env::consts::ARCH)
        })
        .collect();
    assert!(!entries.is_empty(), "no entry matches {only:?}");
    let mut modes = modes(detected);
    if modes.is_empty() {
        return skip(
            TEST,
            "a root server with no sandbox layer: nothing is safe to run",
        );
    }
    // The detected sandbox comes first.
    modes.truncate(if all { MODES.len() } else { 1 });
    let shared = Shared {
        entries,
        modes,
        problem: Arc::new(two_sum()),
        home,
        key: Key::add(detected.runtime().python()),
        failures: Mutex::new(Vec::new()),
    };
    let bounded: Vec<&str> = shared
        .modes
        .iter()
        .filter(|(_, judge)| bounds_memory(judge))
        .map(|(mode, _)| *mode)
        .collect();

    let mut together = Vec::new();
    let mut alone = Vec::new();
    for entry in &shared.entries {
        for (mode, judge) in &shared.modes {
            if entry.flag("needs_memory_bound") && !bounded.contains(mode) {
                shared.fail(format!("{} [{mode}]: nothing bounds memory", entry.name));
            } else if all || entry.alone(mode) {
                alone.push((entry, *mode, judge));
            } else {
                together.push((entry, *mode, judge));
            }
        }
    }
    // The runs that wait out a limit go first. More workers than cores: most of a run is waiting.
    together.sort_by_key(|(entry, ..)| entry.limits().wall_time);
    const WORKERS: usize = 8;
    let next = AtomicUsize::new(0);
    std::thread::scope(|scope| {
        for _ in 0..WORKERS {
            scope.spawn(|| {
                while let Some((entry, mode, judge)) =
                    together.get(next.fetch_add(1, Ordering::Relaxed))
                {
                    shared.check(entry, mode, judge, false);
                }
            });
        }
    });
    let processes = sweep_processes();
    if !processes.is_empty() {
        shared.fail(format!(
            "processes left behind (MORECODE_HOSTILE=all says whose): {}",
            processes.join(", ")
        ));
    }
    for folder in sweep_folders() {
        shared.fail(format!("a run folder left behind: {}", folder.display()));
    }
    for (entry, mode, judge) in alone {
        shared.check(entry, mode, judge, true);
    }

    let failures = shared.failures.into_inner().unwrap();
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}

#[test]
fn every_entry_has_a_readable_header() {
    let entries = corpus();
    assert!(entries.len() >= 40, "{} entries", entries.len());
}
