//! The sandbox against real payloads, with the system's `sh` and coreutils, and the bundled Python
//! where a test needs system calls a shell cannot make.
//!
//! A test that cannot run here is skipped with the reason written to stderr, where `cargo test`
//! shows it. `MORECODE_REQUIRE_SANDBOX` turns skips into failures: `full` (CI sets it) for a
//! missing layer of the full sandbox, `container` for a missing separate uid, and either for a
//! missing tool, home folder, runtime or keyring. Any other value is an error.
//!
//! The time bounds of a stop, an escaped process and a CPU hog are strict while the machine has a
//! CPU to spare, and under `MORECODE_REQUIRE_TIME_BUDGETS` (see `load/mod.rs`).
//!
//! The hostile payloads (a fork bomb, a memory hog) run only when the cgroup layer that bounds
//! them is present: never unconfined. The escape tests use `sleep`, which ends by itself.

mod load;

use std::cell::OnceCell;
use std::io::{ErrorKind, Write};
use std::net::TcpListener;
use std::os::fd::AsFd;
use std::os::unix::fs::PermissionsExt;
use std::path::Path;
use std::process::Command;
use std::sync::OnceLock;
use std::thread;
use std::time::{Duration, Instant};

use load::Budget;
use morecode_judge::runtime::Runtime;
use morecode_judge::sandbox::{
    BoxFile, Clock, Ending, Hooks, Job, Layer, Level, Limits, Outcome, Sandbox,
};

fn detected() -> &'static Sandbox {
    static SANDBOX: OnceLock<Sandbox> = OnceLock::new();
    SANDBOX.get_or_init(|| {
        let sandbox = Sandbox::detect();
        say(&sandbox.detection().to_string());
        sandbox
    })
}

/// Writes to the real stderr: `eprintln!` is captured by the test harness and never shown.
fn say(text: &str) {
    let _ = writeln!(std::io::stderr(), "{}", text.trim_end());
}

/// What `MORECODE_REQUIRE_SANDBOX` demands.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Required {
    Nothing,
    Full,
    Container,
}

fn required() -> Required {
    match std::env::var("MORECODE_REQUIRE_SANDBOX").as_deref() {
        Err(_) | Ok("") => Required::Nothing,
        Ok("full") => Required::Full,
        Ok("container") => Required::Container,
        Ok(other) => panic!(
            "MORECODE_REQUIRE_SANDBOX={other:?} is not a level: use `full`, `container` or nothing"
        ),
    }
}

/// Skips a test that cannot run here, or fails it when the reason is one `required()` rules out.
fn skip(test: &str, why: &str, layer: Option<Layer>) {
    // `full` does not ask for the separate uid, nor `container` for bubblewrap or the cgroup.
    let demanded = !matches!(
        (required(), layer),
        (Required::Nothing, _)
            | (Required::Full, Some(Layer::SeparateUid))
            | (Required::Container, Some(Layer::Bubblewrap | Layer::Cgroup))
    );
    assert!(
        !demanded,
        "MORECODE_REQUIRE_SANDBOX={:?}, but {test} cannot run: {why}",
        required()
    );
    say(&format!("skipped {test}: {why}"));
}

/// The detected sandbox if it has every layer in `needed`; otherwise says why the test is skipped.
fn needs(test: &str, needed: &[Layer]) -> Option<&'static Sandbox> {
    let sandbox = detected();
    for &layer in needed {
        let status = sandbox.detection().layer(layer);
        if !status.available {
            let why = format!("{} is unavailable: {}", layer.name(), status.detail);
            skip(test, &why, Some(layer));
            return None;
        }
    }
    let tools = [
        "/bin/sh",
        "/usr/bin/head",
        "/usr/bin/tail",
        "/usr/bin/sleep",
        "/usr/bin/grep",
        "/usr/bin/setsid",
    ];
    if let Some(missing) = tools.iter().find(|tool| !Path::new(tool).exists()) {
        skip(test, &format!("{missing} is missing"), None);
        return None;
    }
    Some(sandbox)
}

/// Every combination of layers this machine can run, named, from the full sandbox down to
/// rlimits alone.
fn every_mode(test: &str) -> Vec<(&'static str, Sandbox)> {
    let Some(full) = needs(test, &[]) else {
        return Vec::new();
    };
    let detection = full.detection();
    let mut modes = vec![("detected", full.clone())];
    if detection.available(Layer::Bubblewrap) && detection.available(Layer::Cgroup) {
        modes.push(("bubblewrap alone", full.without(Layer::Cgroup)));
        modes.push(("cgroup alone", full.without(Layer::Bubblewrap)));
    }
    let more_than_rlimits = detection.available(Layer::Bubblewrap)
        || detection.available(Layer::Cgroup)
        || detection.available(Layer::SeparateUid);
    if more_than_rlimits {
        modes.push(("rlimits alone", rlimits_alone(full)));
    }
    modes
}

fn rlimits_alone(sandbox: &Sandbox) -> Sandbox {
    sandbox
        .without(Layer::Bubblewrap)
        .without(Layer::Cgroup)
        .without(Layer::SeparateUid)
}

/// Whether a mode keeps a process that left the payload's session from outliving the run: every
/// mode but rlimits alone, where nothing but the session holds the payload together.
fn contains_escapes(sandbox: &Sandbox) -> bool {
    let detection = sandbox.detection();
    detection.available(Layer::Bubblewrap)
        || detection.available(Layer::Cgroup)
        || detection.level() == Level::Container
}

/// The pids of the processes whose command line is exactly `sleep <marker>`.
fn sleepers(marker: &str) -> Vec<i32> {
    let Ok(entries) = std::fs::read_dir("/proc") else {
        return Vec::new();
    };
    entries
        .flatten()
        .filter_map(|entry| {
            let pid: i32 = entry.file_name().to_str()?.parse().ok()?;
            let cmdline = std::fs::read(entry.path().join("cmdline")).ok()?;
            let args: Vec<&[u8]> = cmdline.split(|&b| b == 0).collect();
            let is_it =
                args.len() >= 2 && args[0].ends_with(b"sleep") && args[1] == marker.as_bytes();
            is_it.then_some(pid)
        })
        .collect()
}

/// Waits up to `wait` for no `sleep <marker>` to be left, then kills any that are.
fn sleepers_after(marker: &str, wait: Duration) -> Vec<i32> {
    let deadline = Instant::now() + wait;
    loop {
        let left = sleepers(marker);
        if left.is_empty() || Instant::now() >= deadline {
            for &pid in &left {
                let _ = Command::new("kill")
                    .args(["-KILL", &pid.to_string()])
                    .status();
            }
            return left;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
}

/// A `sleep` argument no other process has: a number of seconds, so it is also a valid one.
fn marker(seconds: u32) -> String {
    use std::sync::atomic::{AtomicU32, Ordering};
    static NEXT: AtomicU32 = AtomicU32::new(0);
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |time| time.subsec_nanos());
    format!(
        "{seconds}.{}{:09}{}",
        std::process::id(),
        nanos,
        NEXT.fetch_add(1, Ordering::Relaxed)
    )
}

/// The bundled runtime, or `None` with the reason, which `required()` may make a failure.
fn runtime(test: &str) -> Option<Runtime> {
    match Runtime::resolve() {
        Ok(runtime) => Some(runtime),
        Err(error) => {
            skip(test, &format!("no bundled Python ({error})"), None);
            None
        }
    }
}

/// A temporary folder that a run can reach even when it has a uid of its own.
fn reachable_folder() -> tempfile::TempDir {
    let folder = tempfile::tempdir().unwrap();
    std::fs::set_permissions(folder.path(), PermissionsExt::from_mode(0o755)).unwrap();
    folder
}

/// Writes a program that the test then runs.
///
/// Other tests of this binary fork at the same time. A child forked while this descriptor is open
/// holds a copy of it until its own `exec`, so running the program at once can fail with `ETXTBSY`
/// (`ExecutableFileBusy`); [`run_program`] retries that.
fn write_program(path: &Path, contents: &str) {
    std::fs::write(path, contents).unwrap();
    std::fs::set_permissions(path, PermissionsExt::from_mode(0o755)).unwrap();
}

/// Runs a program written by [`write_program`], pausing and retrying while it is still busy.
fn run_program(sandbox: &Sandbox, job: &Job) -> std::io::Result<Outcome> {
    const PAUSE: Duration = Duration::from_millis(10);
    const TRIES: u32 = 100;
    for _ in 1..TRIES {
        match sandbox.run(job) {
            Err(error) if error.kind() == ErrorKind::ExecutableFileBusy => thread::sleep(PAUSE),
            other => return other,
        }
    }
    sandbox.run(job)
}

fn sh(script: &str) -> Job {
    Job::new("/bin/sh").args(["-c", script])
}

fn run(sandbox: &Sandbox, job: &Job) -> Outcome {
    sandbox.run(job).expect("the sandbox runs the job")
}

fn text(bytes: &[u8]) -> String {
    String::from_utf8_lossy(bytes).into_owned()
}

#[test]
fn detection_reports_every_layer_with_a_reason() {
    let detection = detected().detection();
    for layer in Layer::ALL {
        let status = detection.layer(layer);
        assert!(!status.detail.is_empty(), "{layer:?} has no reason");
    }
    assert!(detection.available(Layer::Rlimits));
    let shown = detection.to_string();
    for layer in Layer::ALL {
        assert!(shown.contains(layer.name()), "{shown}");
    }
}

#[test]
fn the_network_is_unreachable() {
    let Some(sandbox) = needs("the_network_is_unreachable", &[Layer::Bubblewrap]) else {
        return;
    };
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    listener.set_nonblocking(true).unwrap();
    let port = listener.local_addr().unwrap().port();
    let script = format!(
        "cat /proc/net/dev
         if [ -x /usr/bin/bash ]; then
           /usr/bin/bash -c 'exec 7<>/dev/tcp/127.0.0.1/{port}' 2>/dev/null && echo CONNECTED
         fi"
    );
    let outcome = run(sandbox, &sh(&script));
    let stdout = text(&outcome.stdout.bytes);
    let interfaces: Vec<_> = stdout
        .lines()
        .skip(2)
        .filter_map(|line| line.split_once(':').map(|(name, _)| name.trim()))
        .collect();
    assert_eq!(interfaces, ["lo"], "{stdout}");
    assert!(!stdout.contains("CONNECTED"), "{stdout}");
    let accepted = listener.accept().map(|_| ()).map_err(|error| error.kind());
    assert_eq!(accepted, Err(ErrorKind::WouldBlock));
}

#[test]
fn the_home_folder_cannot_be_read() {
    let Some(sandbox) = needs("the_home_folder_cannot_be_read", &[Layer::Bubblewrap]) else {
        return;
    };
    let home = std::env::var_os("HOME").map(std::path::PathBuf::from);
    let Some(home) = home.filter(|home| home.is_dir()) else {
        skip("the_home_folder_cannot_be_read", "no home folder", None);
        return;
    };
    let Ok(secret) = tempfile::Builder::new()
        .prefix(".morecode-secret-")
        .tempfile_in(&home)
    else {
        let why = "the home folder is not writable";
        skip("the_home_folder_cannot_be_read", why, None);
        return;
    };
    std::fs::write(secret.path(), "hunter2").unwrap();
    // A runtime bound from inside the home folder shows that folder, not its neighbours.
    let runtime = tempfile::Builder::new()
        .prefix(".morecode-runtime-")
        .tempdir_in(&home)
        .unwrap();
    std::fs::write(runtime.path().join("lib.txt"), "runtime file").unwrap();
    let job = sh(r#"cat "$1"; cat "$2/lib.txt"; ls "$3""#)
        .arg("sh")
        .arg(secret.path())
        .arg(runtime.path())
        .arg(&home)
        .read_only(runtime.path());
    let outcome = run(sandbox, &job);
    let stdout = text(&outcome.stdout.bytes);
    assert!(!stdout.contains("hunter2"), "{stdout}");
    assert!(stdout.contains("runtime file"), "{stdout}");
    assert!(!stdout.contains(".morecode-secret-"), "{stdout}");
    assert!(text(&outcome.stderr.bytes).contains("No such file"));
}

#[test]
fn nothing_outside_the_box_is_writable() {
    let Some(sandbox) = needs("nothing_outside_the_box_is_writable", &[Layer::Bubblewrap]) else {
        return;
    };
    let runtime = tempfile::tempdir().unwrap();
    let ro = runtime.path().display().to_string();
    let script = format!(
        r#"for path in /x /etc/x /usr/x /tmp/x /dev/x /dev/shm/x /proc/x /proc/sys/kernel/hostname \
                      {ro}/x input.txt /box/input.txt; do
             (echo pwned > "$path") 2>/dev/null && echo "WROTE $path"
           done
           mkdir -p /box/a/b && echo fine > /box/a/b/c && cat /box/a/b/c
           echo ignored > /dev/null && echo null-is-writable"#
    );
    let job = sh(&script)
        .read_only(runtime.path())
        .file(BoxFile::new("input.txt", b"given".to_vec()).unwrap());
    let outcome = run(sandbox, &job);
    let stdout = text(&outcome.stdout.bytes);
    assert!(!stdout.contains("WROTE"), "{stdout}");
    assert!(stdout.contains("fine"), "{stdout}");
    assert!(stdout.contains("null-is-writable"), "{stdout}");
    assert!(!runtime.path().join("x").exists());
}

#[test]
fn a_run_with_its_own_uid_holds_no_capability() {
    let test = "a_run_with_its_own_uid_holds_no_capability";
    let Some(sandbox) = needs(test, &[Layer::SeparateUid]) else {
        return;
    };
    if sandbox.detection().level() != Level::Container {
        return skip(
            test,
            "the cgroup keeps the server's uid",
            Some(Layer::SeparateUid),
        );
    }
    // The server may be one that is not root and holds capabilities: none may cross over.
    let outcome = run(sandbox, &sh("grep -E '^(Uid|Cap)' /proc/self/status"));
    let status = text(&outcome.stdout.bytes);
    assert!(status.contains("Uid:\t60"), "{status}");
    for set in ["CapInh", "CapPrm", "CapEff", "CapAmb"] {
        assert!(
            status.contains(&format!("{set}:\t0000000000000000")),
            "{status}"
        );
    }
}

#[test]
fn nothing_a_run_with_its_own_uid_writes_outlives_it() {
    let test = "nothing_a_run_with_its_own_uid_writes_outlives_it";
    let Some(sandbox) = needs(test, &[Layer::SeparateUid]) else {
        return;
    };
    if sandbox.detection().level() != Level::Container {
        return skip(
            test,
            "the cgroup keeps the server's uid",
            Some(Layer::SeparateUid),
        );
    }
    let name = format!("morecode-left-{}", std::process::id());
    // Everywhere it can write, with folders it locks against its owner, one of them deeper than a
    // path may be long; `echo`es what it managed.
    let script = format!(
        r#"echo "$HOME"
           for dir in /tmp /var/tmp /dev/shm /run/lock "$HOME"; do
             mkdir -p "$dir/{name}/locked/inner" 2>/dev/null || continue
             echo secret > "$dir/{name}/locked/inner/file"
             chmod 000 "$dir/{name}/locked/inner" "$dir/{name}/locked" "$dir/{name}"
             echo "wrote $dir"
           done
           step=$(printf 'a%.0s' $(seq 250))
           mkdir /dev/shm/{name}-deep && cd /dev/shm/{name}-deep || exit
           for level in $(seq 20); do mkdir "$step" && cd -P "$step" || exit; done
           mkdir locked && echo secret > locked/file && chmod 000 locked && echo "wrote deep""#
    );
    let outcome = run(sandbox, &sh(&script));
    let said = text(&outcome.stdout.bytes);
    let folder = said.lines().next().expect("the run folder");
    assert!(said.contains(&format!("wrote {folder}")), "{said}");
    assert!(said.contains("wrote /dev/shm"), "{said}");
    assert!(said.contains("wrote deep"), "{said}");
    let deep = Path::new("/dev/shm").join(format!("{name}-deep"));
    assert!(!deep.exists(), "{} is still there", deep.display());
    assert!(!Path::new(folder).exists(), "{folder} is still there");
    for dir in ["/tmp", "/var/tmp", "/dev/shm", "/run/lock"] {
        let left = Path::new(dir).join(&name);
        assert!(!left.exists(), "{} is still there", left.display());
    }
}

#[test]
fn a_fork_bomb_stays_under_pids_max() {
    let Some(sandbox) = needs("a_fork_bomb_stays_under_pids_max", &[Layer::Cgroup]) else {
        return;
    };
    let limits = Limits {
        tasks: 64,
        memory: 128 << 20,
        cpu_time: Duration::from_secs(5),
        wall_time: Duration::from_secs(2),
        ..Limits::default()
    };
    // Keeps forking until the server kills it; one core at most where there is a `cpu.max`.
    let job = sh("bomb() { bomb | bomb & }; while :; do bomb 2>/dev/null; done").limits(limits);
    let outcome = run(sandbox, &job);
    let peak = outcome.usage.peak_tasks.expect("pids.peak is read");
    assert!(peak <= 64, "{peak} tasks");
    assert!(peak > 8, "the bomb did fork: {peak} tasks");
    // bash keeps forking until the wall clock kills it; dash gives up with status 2 when its own
    // fork fails at the limit. Either way the bomb ended, under the limit.
    assert!(
        matches!(outcome.ending, Ending::TimeLimit(_) | Ending::Exited(2)),
        "{:?}",
        outcome.ending
    );
    assert!(outcome.usage.wall_time < Duration::from_secs(10));
}

#[test]
fn a_memory_hog_is_killed_and_reported_as_memory() {
    let Some(sandbox) = needs(
        "a_memory_hog_is_killed_and_reported_as_memory",
        &[Layer::Cgroup],
    ) else {
        return;
    };
    let limit: u64 = 32 << 20;
    let limits = Limits {
        memory: limit,
        wall_time: Duration::from_secs(20),
        cpu_time: Duration::from_secs(10),
        ..Limits::default()
    };
    // `tail -c` keeps the last 128 MiB it reads, four times the limit. Bounded even unconfined.
    let job = sh("head -c 134217728 /dev/zero | tail -c 134217728 > /dev/null; echo survived")
        .limits(limits);
    for (mode, sandbox) in [
        ("detected", sandbox.clone()),
        ("cgroup alone", sandbox.without(Layer::Bubblewrap)),
    ] {
        let outcome = run(&sandbox, &job);
        assert_eq!(outcome.ending, Ending::MemoryLimit, "{mode}: {outcome:?}");
        assert!(!text(&outcome.stdout.bytes).contains("survived"), "{mode}");
        let peak = outcome
            .usage
            .peak_memory
            .expect("the peak memory is measured");
        assert!(peak > limit / 2 && peak <= limit, "{mode}: peak {peak}");
    }
}

#[test]
fn a_busy_loop_is_killed_and_reported_as_time() {
    let job = sh("while :; do :; done").limits(Limits {
        cpu_time: Duration::from_secs(1),
        wall_time: Duration::from_secs(20),
        ..Limits::default()
    });
    for (mode, sandbox) in every_mode("a_busy_loop_is_killed_and_reported_as_time") {
        let outcome = run(&sandbox, &job);
        assert_eq!(
            outcome.ending,
            Ending::TimeLimit(Clock::Cpu),
            "{mode}: {outcome:?}"
        );
        // Close to the limit, not equal: the cgroup counts in its own steps, and the kernel fires
        // `RLIMIT_CPU` on the tick-sampled process clock while `wait4` reports the precise
        // runtime, which on a VM with steal time can be well short of the limit (856 ms seen on
        // GitHub's runners for a 1 s limit).
        if let Some(cpu) = outcome.usage.cpu_time {
            assert!(cpu >= Duration::from_millis(500), "{mode}: {cpu:?}");
        }
        assert!(outcome.usage.wall_time < Duration::from_secs(15), "{mode}");
    }
}

#[test]
fn processes_share_one_cpu_time_limit() {
    let test = "processes_share_one_cpu_time_limit";
    let Some(sandbox) = needs(test, &[Layer::Cgroup]) else {
        return;
    };
    let limits = Limits {
        cpu_time: Duration::from_secs(2),
        wall_time: Duration::from_secs(30),
        ..Limits::default()
    };
    // Four busy loops reach the limit together long before any of them meets its own
    // `RLIMIT_CPU`: only `cpu.stat`, which a cgroup has with or without the cpu controller, adds
    // them up.
    let job = sh("for i in 1 2 3 4; do while :; do :; done & done; wait").limits(limits);
    let outcome = run(sandbox, &job);
    assert_eq!(outcome.ending, Ending::TimeLimit(Clock::Cpu), "{outcome:?}");
    let cpu = outcome.usage.cpu_time.expect("cpu.stat is read");
    assert!(cpu < Duration::from_secs(5), "{cpu:?}");
}

#[test]
fn a_sleeper_is_killed_by_the_wall_clock() {
    let job = sh("sleep 30").limits(Limits {
        wall_time: Duration::from_millis(500),
        ..Limits::default()
    });
    for (mode, sandbox) in every_mode("a_sleeper_is_killed_by_the_wall_clock") {
        let outcome = run(&sandbox, &job);
        assert_eq!(
            outcome.ending,
            Ending::TimeLimit(Clock::Wall),
            "{mode}: {outcome:?}"
        );
        let wall = outcome.usage.wall_time;
        assert!(
            wall >= Duration::from_millis(500) && wall < Duration::from_secs(5),
            "{mode}: {wall:?}"
        );
    }
}

#[test]
fn a_stop_from_the_caller_kills_the_run_at_once() {
    let job = sh("echo running >&3; exec sleep 30").limits(Limits {
        wall_time: Duration::from_secs(20),
        ..Limits::default()
    });
    for (mode, sandbox) in every_mode("a_stop_from_the_caller_kills_the_run_at_once") {
        // From the stop to the end of the run. Ignored, it would end at the 20 s wall limit.
        Budget::millis(1000, 5000).assert(&format!("{mode}: a stop"), || {
            // The stop comes once the payload says it runs, not at a time it may not have started
            // by on a busy machine. A stop while it is still starting is another matter (#113).
            let (sender, running) = std::sync::mpsc::channel();
            let stopped_at = OnceCell::new();
            let stop = || {
                if running.try_recv().is_ok() {
                    let _ = stopped_at.set(Instant::now());
                }
                stopped_at.get().is_some()
            };
            let hooks = Hooks {
                stop: Some(&stop),
                results: Some(sender),
            };
            let outcome = sandbox
                .run_with(&job, hooks)
                .expect("the sandbox runs the job");
            assert_eq!(outcome.ending, Ending::Stopped, "{mode}: {outcome:?}");
            stopped_at.get().expect("the payload ran").elapsed()
        });
        // A run that ends by itself is not stopped, however often it is asked.
        let never = || false;
        let hooks = Hooks {
            stop: Some(&never),
            results: None,
        };
        let outcome = sandbox.run_with(&sh("exit 3"), hooks).unwrap();
        assert_eq!(outcome.ending, Ending::Exited(3), "{mode}");
    }
}

#[test]
fn results_stream_to_the_caller_as_they_are_written() {
    let job = sh("echo first >&3; sleep 0.5; echo second >&3").limits(Limits {
        wall_time: Duration::from_secs(10),
        ..Limits::default()
    });
    for (mode, sandbox) in every_mode("results_stream_to_the_caller_as_they_are_written") {
        let (sender, receiver) = std::sync::mpsc::channel::<Vec<u8>>();
        let streamed = std::thread::spawn(move || {
            let mut first_at = None;
            let mut bytes = Vec::new();
            for chunk in receiver {
                first_at.get_or_insert_with(Instant::now);
                bytes.extend(chunk);
            }
            (first_at, bytes)
        });
        let hooks = Hooks {
            stop: None,
            results: Some(sender),
        };
        let outcome = sandbox.run_with(&job, hooks).unwrap();
        let ended_at = Instant::now();
        assert_eq!(outcome.ending, Ending::Exited(0), "{mode}: {outcome:?}");
        let (first_at, streamed) = streamed.join().unwrap();
        // The first line came while the payload still slept.
        let early = ended_at - first_at.expect("a chunk");
        assert!(early >= Duration::from_millis(300), "{mode}: {early:?}");
        assert_eq!(text(&streamed), "first\nsecond\n", "{mode}");
        assert_eq!(streamed, outcome.results.bytes, "{mode}");
    }
}

#[test]
fn results_travel_on_fd_3_apart_from_stdout_and_stdin_is_fed() {
    let job =
        sh("read -r line; echo out; echo err >&2; echo \"result $line\" >&3").stdin("hello\n");
    for (mode, sandbox) in every_mode("results_travel_on_fd_3_apart_from_stdout_and_stdin_is_fed") {
        let outcome = run(&sandbox, &job);
        assert_eq!(outcome.ending, Ending::Exited(0), "{mode}: {outcome:?}");
        assert_eq!(text(&outcome.stdout.bytes), "out\n", "{mode}");
        assert_eq!(text(&outcome.stderr.bytes), "err\n", "{mode}");
        assert_eq!(text(&outcome.results.bytes), "result hello\n", "{mode}");
    }
}

#[test]
fn arguments_reach_the_payload_literally() {
    // systemd 254 and later expand `${NAME}` and `$$` in a scope's command line unless told not to.
    let literal = "${HOME} $HOME $$ %h \\ '\"";
    let job = sh(r#"printf '%s' "$1""#).arg("sh").arg(literal);
    for (mode, sandbox) in every_mode("arguments_reach_the_payload_literally") {
        let outcome = run(&sandbox, &job);
        assert_eq!(text(&outcome.stdout.bytes), literal, "{mode}");
    }
}

#[test]
fn exit_codes_and_signals_are_reported() {
    for (mode, sandbox) in every_mode("exit_codes_and_signals_are_reported") {
        let exited = run(&sandbox, &sh("exit 7"));
        assert_eq!(exited.ending, Ending::Exited(7), "{mode}");
        let crashed = run(&sandbox, &sh("kill -SEGV $$"));
        assert_eq!(crashed.ending, Ending::Signaled(11), "{mode}");
    }
}

#[test]
fn a_file_over_the_size_limit_kills_its_writer() {
    let job = sh("exec head -c 4194304 /dev/zero > big").limits(Limits {
        file_size: 1 << 20,
        ..Limits::default()
    });
    for (mode, sandbox) in every_mode("a_file_over_the_size_limit_kills_its_writer") {
        let outcome = run(&sandbox, &job);
        assert_eq!(outcome.ending, Ending::Signaled(25), "{mode}: {outcome:?}");
    }
}

#[test]
fn no_descriptor_but_the_four_reaches_the_payload_nor_the_servers_environment() {
    // A descriptor the server opened without close-on-exec, as a careless library might.
    let leaked = tempfile::tempfile().unwrap();
    rustix::io::fcntl_setfd(leaked.as_fd(), rustix::io::FdFlags::empty()).unwrap();
    let script = r#"n=0
        while [ $n -lt 1100 ]; do [ -e /proc/self/fd/$n ] && echo "open $n"; n=$((n+1)); done
        echo "cargo=${CARGO_MANIFEST_DIR-unset}""#;
    for (mode, sandbox) in every_mode("no_descriptor_but_the_four_reaches_the_payload") {
        let outcome = run(&sandbox, &sh(script));
        assert_eq!(
            text(&outcome.stdout.bytes),
            "open 0\nopen 1\nopen 2\nopen 3\ncargo=unset\n",
            "{mode}"
        );
    }
    drop(leaked);
}

#[test]
fn box_files_are_read_only_and_output_is_capped() {
    let root = rustix::process::geteuid().is_root();
    let job = sh(
        "cat input.txt; (echo x > input.txt) 2>/dev/null && echo WROTE; head -c 100000 /dev/zero",
    )
    .file(BoxFile::new("input.txt", b"given\n".to_vec()).unwrap())
    .limits(Limits {
        output: 1000,
        ..Limits::default()
    });
    for (mode, sandbox) in every_mode("box_files_are_read_only_and_output_is_capped") {
        let outcome = run(&sandbox, &job);
        assert!(outcome.stdout.bytes.starts_with(b"given\n"), "{mode}");
        // Root without a uid of its own can write anything; that is what the uid is for.
        if !root || sandbox.detection().level() == Level::Container {
            assert!(!text(&outcome.stdout.bytes).contains("WROTE"), "{mode}");
        }
        if sandbox.detection().level() == Level::Container {
            // The run's folder is writable, but the server's files in it stay the server's.
            let replace =
                sh("echo new > mine && rm -f input.txt; mv input.txt x; cat mine input.txt")
                    .file(BoxFile::new("input.txt", b"given\n".to_vec()).unwrap());
            let outcome = run(&sandbox, &replace);
            assert_eq!(
                text(&outcome.stdout.bytes),
                "new\ngiven\n",
                "{mode}: {outcome:?}"
            );
        }
        assert_eq!(outcome.stdout.bytes.len(), 1000, "{mode}");
        assert!(outcome.stdout.truncated, "{mode}");
        assert!(!outcome.stderr.truncated, "{mode}");
    }
}

#[test]
fn a_cpu_hog_that_ignores_sigxcpu_is_still_reported_as_cpu() {
    // A wall limit far off: on a busy machine the hog gets a fraction of a CPU, and must still
    // meet its CPU limit first.
    let job = sh("trap '' XCPU; while :; do :; done").limits(Limits {
        cpu_time: Duration::from_secs(1),
        wall_time: Duration::from_secs(60),
        ..Limits::default()
    });
    for (mode, sandbox) in every_mode("a_cpu_hog_that_ignores_sigxcpu_is_still_reported_as_cpu") {
        // The wall time, for the mode that counts no CPU time (bubblewrap alone).
        Budget::millis(10_000, 40_000).assert(&format!("{mode}: a CPU hog"), || {
            let outcome = run(&sandbox, &job);
            assert_eq!(
                outcome.ending,
                Ending::TimeLimit(Clock::Cpu),
                "{mode}: {outcome:?}"
            );
            // Load does not change what the hog may spend: the hard limit is at 2 s.
            if let Some(cpu) = outcome.usage.cpu_time {
                assert!(cpu < Duration::from_secs(5), "{mode}: {cpu:?}");
            }
            outcome.usage.wall_time
        });
    }
}

#[test]
fn a_job_that_cannot_start_is_an_error_not_an_ending() {
    let outside = reachable_folder();
    let program = outside.path().join("program");
    write_program(&program, "#!/bin/sh\nexit 0\n");
    for (mode, sandbox) in every_mode("a_job_that_cannot_start_is_an_error_not_an_ending") {
        for job in [
            Job::new("/usr/bin/no-such-program-here"),
            Job::new("/etc/hostname"),
            sh("exit 0").env("A=B", "c"),
        ] {
            let error = sandbox.run(&job).expect_err(mode);
            say(&format!("{mode}: {error}"));
        }
        let outside = Job::new(&program);
        if sandbox.detection().available(Layer::Bubblewrap) {
            assert!(
                run_program(&sandbox, &outside).is_err(),
                "{mode}: outside the sandbox's view"
            );
        } else {
            let outcome = run_program(&sandbox, &outside).expect("the sandbox runs the job");
            assert_eq!(outcome.ending, Ending::Exited(0), "{mode}");
        }
    }
}

#[test]
fn a_process_that_escapes_the_session_cannot_hang_the_run() {
    // 1 MiB of input, far more than a pipe holds, and a process that keeps stdin and never reads.
    let stdin = vec![b'x'; 1 << 20];
    for (mode, sandbox) in every_mode("a_process_that_escapes_the_session_cannot_hang_the_run") {
        let contained = contains_escapes(&sandbox);
        // A run that waits for the escaped process takes its 30 s.
        Budget::millis(1500, 8000).assert(&format!("{mode}: an escape with the input"), || {
            let marker = marker(30);
            // A shell gives `&` a `/dev/null` stdin, so the input goes through descriptor 4. As in
            // the test below, the shell leaves only once the process has escaped.
            let script = r#"exec 4<&0
                setsid sleep "$1" <&4 >/dev/null 2>&1 3>&- 4<&- &
                while read -r name < /proc/$!/comm && [ "$name" != sleep ]; do :; done"#;
            let job = sh(script)
                .arg("sh")
                .arg(&marker)
                .stdin(stdin.clone())
                .limits(Limits {
                    wall_time: Duration::from_secs(20),
                    ..Limits::default()
                });
            let start = Instant::now();
            let outcome = run(&sandbox, &job);
            let took = start.elapsed();
            assert_eq!(outcome.ending, Ending::Exited(0), "{mode}: {outcome:?}");
            if contained {
                // A killed process needs a CPU to go: give it a while.
                let left = sleepers_after(&marker, Duration::from_secs(10));
                assert_eq!(
                    left,
                    Vec::<i32>::new(),
                    "{mode}: the escaped process survived"
                );
            } else if took < Duration::from_secs(30) {
                // (After 30 s it has ended by itself, and the budget fails the run.)
                // `exec` names the process a moment before its command line can be read.
                let deadline = Instant::now() + Duration::from_secs(10);
                while sleepers(&marker).is_empty() && Instant::now() < deadline {
                    std::thread::sleep(Duration::from_millis(5));
                }
                let input: Vec<_> = sleepers(&marker)
                    .iter()
                    .map(|pid| std::fs::read_link(format!("/proc/{pid}/fd/0")).unwrap())
                    .collect();
                sleepers_after(&marker, Duration::ZERO);
                assert!(
                    matches!(&input[..], [pipe] if pipe.to_string_lossy().starts_with("pipe:")),
                    "{mode}: no process escaped holding the input: {input:?}"
                );
            }
            took
        });
    }
}

#[test]
fn a_process_that_escapes_with_the_output_costs_at_most_a_second() {
    for (mode, sandbox) in
        every_mode("a_process_that_escapes_with_the_output_costs_at_most_a_second")
    {
        let contained = contains_escapes(&sandbox);
        // A run that waits for the escaped process takes its 30 s. One that kills it ends at once;
        // one that cannot gives up on the pipes after a second.
        let budget = if contained {
            Budget::millis(800, 5000)
        } else {
            Budget::millis(2500, 8000)
        };
        budget.assert(&format!("{mode}: an escape with the output"), || {
            let marker = marker(30);
            // The shell leaves only once `setsid` has become `sleep`, in a session of its own:
            // sooner, the end of the run can catch it before it has escaped.
            let script = r#"echo before; setsid sleep "$1" &
                while read -r name < /proc/$!/comm && [ "$name" != sleep ]; do :; done"#;
            let job = sh(script).arg("sh").arg(&marker).limits(Limits {
                wall_time: Duration::from_secs(20),
                ..Limits::default()
            });
            let start = Instant::now();
            let outcome = run(&sandbox, &job);
            let took = start.elapsed();
            assert_eq!(text(&outcome.stdout.bytes), "before\n", "{mode}");
            // A killed process needs a CPU to go: give it a while where it must be gone.
            let wait = Duration::from_secs(if contained { 10 } else { 0 });
            let left = sleepers_after(&marker, wait);
            if contained {
                assert_eq!(
                    left,
                    Vec::<i32>::new(),
                    "{mode}: the escaped process survived"
                );
            }
            took
        });
    }
}

/// Set on a copy of this test binary that plays a server the test kills.
const DIE_MODE: &str = "MORECODE_TEST_DIE_MODE";
const DIE_MARKER: &str = "MORECODE_TEST_DIE_MARKER";

#[test]
fn a_server_that_dies_takes_its_payloads_with_it() {
    const NAME: &str = "a_server_that_dies_takes_its_payloads_with_it";
    if let (Ok(mode), Ok(marker)) = (std::env::var(DIE_MODE), std::env::var(DIE_MARKER)) {
        // The server: runs `sleep` until it is killed.
        let (_, sandbox) = every_mode(NAME)
            .into_iter()
            .find(|(name, _)| *name == mode)
            .expect("the mode exists");
        let job = sh(r#"exec sleep "$1""#)
            .arg("sh")
            .arg(&marker)
            .limits(Limits {
                wall_time: Duration::from_secs(60),
                cpu_time: Duration::from_secs(60),
                ..Limits::default()
            });
        let _ = sandbox.run(&job);
        return;
    }
    for (mode, _) in every_mode(NAME) {
        let marker = marker(30);
        let mut server = Command::new(std::env::current_exe().unwrap())
            .args(["--exact", NAME, "--test-threads=1"])
            .env(DIE_MODE, mode)
            .env(DIE_MARKER, &marker)
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn()
            .unwrap();
        let deadline = Instant::now() + Duration::from_secs(10);
        while sleepers(&marker).is_empty() && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(20));
        }
        assert!(
            !sleepers(&marker).is_empty(),
            "{mode}: the payload never started"
        );
        server.kill().unwrap();
        server.wait().unwrap();
        let left = sleepers_after(&marker, Duration::from_secs(3));
        assert_eq!(
            left,
            Vec::<i32>::new(),
            "{mode}: the payload outlived its server"
        );
    }
}

/// Set on a copy of this test binary whose environment holds a secret.
const CANARY: &str = "MORECODE_TEST_CANARY";

#[test]
fn the_servers_environment_never_reaches_the_payload() {
    const NAME: &str = "the_servers_environment_never_reaches_the_payload";
    let Ok(canary) = std::env::var(CANARY) else {
        // Run again with the secret in the server's environment.
        let canary = marker(0);
        let output = Command::new(std::env::current_exe().unwrap())
            .args(["--exact", NAME, "--test-threads=1", "--nocapture"])
            .env(CANARY, &canary)
            .output()
            .unwrap();
        let said = format!("{}{}", text(&output.stdout), text(&output.stderr));
        say(&said);
        assert!(output.status.success(), "{said}");
        assert!(said.contains("1 passed"), "{said}");
        return;
    };
    // Every environment the payload can read, but the server's own: bubblewrap shows only its
    // PID namespace, but a run without it can read every process of its user. One `grep` reads
    // them all, since a process for each did not finish on a machine with hundreds of them.
    let script = r#"server=$1 canary=$2 read=0
        set --
        for file in /proc/[0-9]*/environ /proc/self/environ; do
          pid=${file#/proc/}; pid=${pid%/environ}
          [ "$pid" = "$server" ] && continue
          [ -r "$file" ] && read=$((read + 1))
          set -- "$@" "$file"
        done
        for file in $(grep -l -a -F -e "$canary" "$@" 2>/dev/null); do echo "LEAK $file"; done
        echo "read $read""#;
    let server = std::process::id().to_string();
    for (mode, sandbox) in every_mode(NAME) {
        // Roomy limits: how long the search takes is not what is tested.
        let job = sh(script)
            .arg("sh")
            .arg(&server)
            .arg(&canary)
            .limits(Limits {
                cpu_time: Duration::from_secs(20),
                wall_time: Duration::from_secs(60),
                ..Limits::default()
            });
        let outcome = run(&sandbox, &job);
        assert_eq!(outcome.ending, Ending::Exited(0), "{mode}: {outcome:?}");
        let stdout = text(&outcome.stdout.bytes);
        assert!(!stdout.contains("LEAK"), "{mode}: {stdout}");
        let read: u32 = stdout
            .trim()
            .strip_prefix("read ")
            .and_then(|n| n.parse().ok())
            .unwrap_or(0);
        assert!(
            read >= 2,
            "{mode}: only {read} environments were readable: {stdout}"
        );
        if sandbox.detection().available(Layer::Bubblewrap) {
            // bubblewrap is PID 1 there, and its environment is readable.
            let pid1 = run(
                &sandbox,
                &sh("tr '\\0' '\\n' < /proc/1/environ | head -c 200"),
            );
            assert_eq!(
                text(&pid1.stdout.bytes),
                "",
                "{mode}: bubblewrap has variables"
            );
        }
    }
}

#[test]
fn the_kernel_keyrings_and_io_uring_are_out_of_reach() {
    const NAME: &str = "the_kernel_keyrings_and_io_uring_are_out_of_reach";
    let Some(runtime) = runtime(NAME) else {
        return;
    };
    // A secret in this user's keyring, put there by an ordinary process.
    let python = runtime.python();
    let secret = format!("morecode-key-{}", marker(0));
    let add = format!(
        "import ctypes, sys\n\
         libc = ctypes.CDLL(None, use_errno=True)\n\
         key = libc.syscall({add_key}, b'user', b'morecode-test', b'{secret}', {len}, -4)\n\
         sys.exit(f'add_key failed: errno {{ctypes.get_errno()}}') if key < 0 else print(key)",
        add_key = libc::SYS_add_key,
        len = secret.len(),
    );
    let added = Command::new(&python)
        .args(["-I", "-c", &add])
        .output()
        .unwrap();
    if !added.status.success() {
        let why = format!(
            "keyrings are unavailable here: {}",
            text(&added.stderr).trim()
        );
        skip(NAME, &why, None);
        return;
    }
    let key: i64 = text(&added.stdout).trim().parse().unwrap();
    // Removed however the test ends.
    struct Unlink<'a>(&'a Path, i64);
    impl Drop for Unlink<'_> {
        fn drop(&mut self) {
            let invalidate = format!(
                "import ctypes; ctypes.CDLL(None).syscall({}, 21, {})",
                libc::SYS_keyctl,
                self.1
            );
            let _ = Command::new(self.0)
                .args(["-I", "-c", &invalidate])
                .status();
        }
    }
    let _unlink = Unlink(&python, key);

    // KEYCTL_READ (11) of the key itself, then of the session (-3), user (-4) and user-session (-5)
    // keyrings, and KEYCTL_SEARCH (10) of the session keyring for it; then io_uring_setup.
    let probe = format!(
        "import ctypes\n\
         libc = ctypes.CDLL(None, use_errno=True)\n\
         buf = ctypes.create_string_buffer(4096)\n\
         for target in ({key}, -3, -4, -5):\n\
         \x20   n = libc.syscall({keyctl}, 11, ctypes.c_long(target), buf, 4096)\n\
         \x20   print('read', target, n, ctypes.get_errno(), buf.raw[:max(n, 0)])\n\
         n = libc.syscall({keyctl}, 10, ctypes.c_long(-3), b'user', b'morecode-test', 0)\n\
         print('search', n, ctypes.get_errno())\n\
         params = ctypes.create_string_buffer(120)\n\
         n = libc.syscall({uring}, 4, params)\n\
         print('io_uring', n, ctypes.get_errno())",
        keyctl = libc::SYS_keyctl,
        uring = libc::SYS_io_uring_setup,
    );
    let enosys = libc::ENOSYS;
    for (mode, sandbox) in every_mode(NAME) {
        let job = Job::new(&python)
            .args(["-I", "-c", &probe])
            .read_only(runtime.root());
        let outcome = run(&sandbox, &job);
        let stdout = text(&outcome.stdout.bytes);
        assert_eq!(outcome.ending, Ending::Exited(0), "{mode}: {outcome:?}");
        assert!(!stdout.contains(&secret), "{mode}: {stdout}");
        let lines: Vec<_> = stdout.lines().collect();
        assert_eq!(lines.len(), 6, "{mode}: {stdout}");
        for line in lines {
            let fields: Vec<_> = line.split(' ').collect();
            let (result, errno) = match fields[0] {
                "read" => (fields[2], fields[3]),
                _ => (fields[1], fields[2]),
            };
            assert_eq!(result, "-1", "{mode}: {line}");
            assert_eq!(errno, enosys.to_string(), "{mode}: {line}");
        }
    }
}

#[test]
fn concurrent_runs_and_detections_never_fail() {
    const NAME: &str = "concurrent_runs_and_detections_never_fail";
    let Some(sandbox) = needs(NAME, &[]) else {
        return;
    };
    let level = sandbox.detection().level();
    let job = sh("exit 0");
    std::thread::scope(|scope| {
        let runs: Vec<_> = (0..8)
            .map(|_| {
                scope.spawn(|| {
                    (0..15)
                        .map(|_| sandbox.run(&job).map(|outcome| outcome.ending))
                        .filter(|ending| !matches!(ending, Ok(Ending::Exited(0))))
                        .map(|ending| format!("{ending:?}"))
                        .collect::<Vec<_>>()
                })
            })
            .collect();
        let detections: Vec<_> = (0..3)
            .map(|_| {
                scope.spawn(|| {
                    (0..6)
                        .map(|_| Sandbox::detect())
                        .filter(|again| again.detection().level() != level)
                        .map(|again| again.detection().to_string())
                        .collect::<Vec<_>>()
                })
            })
            .collect();
        for failures in runs
            .into_iter()
            .chain(detections)
            .map(|t| t.join().unwrap())
        {
            assert!(failures.is_empty(), "{failures:#?}");
        }
    });
}

/// `cargo test --release -p morecode-judge --test sandbox -- --ignored --nocapture overhead`
#[test]
#[ignore = "a measurement, not a check"]
fn overhead_of_an_empty_run() {
    for (mode, sandbox) in every_mode("overhead_of_an_empty_run") {
        let job = Job::new("/usr/bin/true");
        let mut times: Vec<_> = (0..50)
            .map(|_| {
                let start = Instant::now();
                assert_eq!(run(&sandbox, &job).ending, Ending::Exited(0));
                start.elapsed()
            })
            .collect();
        times.sort();
        say(&format!(
            "{mode}: median {:?}, fastest {:?}, slowest {:?}",
            times[times.len() / 2],
            times[0],
            times[times.len() - 1]
        ));
    }
}

#[test]
fn a_program_the_kernel_cannot_execute_is_an_error_without_a_wrapper() {
    // Executable, but its interpreter is missing: `execve` fails with ENOENT. Without bubblewrap
    // or the keeper, the server's own `exec` fails and must say so: `std` reports it on a pipe the
    // child's descriptors must not overwrite.
    let folder = reachable_folder();
    let program = folder.path().join("script");
    write_program(&program, "#!/no/such/interpreter\n");
    let name = "a_program_the_kernel_cannot_execute_is_an_error_without_a_wrapper";
    for (mode, sandbox) in every_mode(name) {
        let detection = sandbox.detection();
        if detection.available(Layer::Bubblewrap) || detection.available(Layer::Cgroup) {
            continue;
        }
        let error = run_program(&sandbox, &Job::new(&program)).expect_err(mode);
        assert_eq!(error.kind(), ErrorKind::NotFound, "{mode}: {error}");
    }
}
