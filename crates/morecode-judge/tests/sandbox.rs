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
use std::time::{Duration, Instant, SystemTime};

use load::{Budget, CpuTime};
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
            // by on a busy machine. The next test stops it while it is still starting.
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

/// A cancel right after Submit can land while the payload is still starting: before it has joined
/// its cgroup, or after that and before it runs (#113). The first stop here is there when the
/// sandbox first asks, as it releases the run; each other one comes a little later, so that
/// together they cover the start-up.
#[test]
fn a_stop_while_the_payload_is_starting_stops_the_run() {
    const STOPS: u32 = 40;
    const APART: Duration = Duration::from_micros(250);
    for (mode, sandbox) in every_mode("a_stop_while_the_payload_is_starting_stops_the_run") {
        for delay in (0..STOPS).map(|stop| APART * stop) {
            let marker = marker(30);
            let job = Job::new("/bin/sleep").arg(&marker).limits(Limits {
                wall_time: Duration::from_secs(20),
                ..Limits::default()
            });
            let first_asked = OnceCell::new();
            let stop = || {
                // Waited for here: the next time the sandbox asks may be a whole tick later.
                while first_asked.get_or_init(Instant::now).elapsed() < delay {
                    std::hint::spin_loop();
                }
                true
            };
            let hooks = Hooks {
                stop: Some(&stop),
                results: None,
            };
            let outcome = sandbox
                .run_with(&job, hooks)
                .unwrap_or_else(|error| panic!("{mode}, stopped after {delay:?}: {error}"));
            assert_eq!(
                outcome.ending,
                Ending::Stopped,
                "{mode}, {delay:?}: {outcome:?}"
            );
            // Killed, but without the cgroup nothing waits for the last of it to be gone.
            let left = sleepers_after(&marker, Duration::from_secs(5));
            assert!(
                left.is_empty(),
                "{mode}, {delay:?}: {left:?} outlived the run"
            );
        }
    }
}

/// The moment at which killing only bubblewrap's process group leaves the payload running (#314):
/// bubblewrap's child has left the group, and has not yet asked to die with bubblewrap. It lasts
/// some tens of microseconds, so each stop here comes when the child is seen to have left. Were the
/// child not killed by itself, about 1 in 5 of these stops would leave the payload.
#[test]
fn a_stop_as_bubblewraps_child_leaves_its_process_group_stops_the_run() {
    let test = "a_stop_as_bubblewraps_child_leaves_its_process_group_stops_the_run";
    let Some(full) = needs(test, &[Layer::Bubblewrap]) else {
        return;
    };
    let sandbox = full.without(Layer::Cgroup);
    for _ in 0..40 {
        let marker = marker(30);
        let job = Job::new("/bin/sleep").arg(&marker);
        let stop = || {
            // Bubblewrap's guard is the only process this thread has started, and bubblewrap the
            // guard's only child.
            let Some(guard) = only_child("/proc/thread-self/children") else {
                return false;
            };
            let Some(bwrap) = only_child(&format!("/proc/{guard}/task/{guard}/children")) else {
                return false;
            };
            let Some(child) = only_child(&format!("/proc/{bwrap}/task/{bwrap}/children")) else {
                return false;
            };
            // Not for long: the child may be waiting for the sandbox, which waits here.
            let asked = Instant::now();
            while asked.elapsed() < Duration::from_millis(20) {
                // The guard's session, which bubblewrap is in.
                if session(child).is_some_and(|session| session != guard) {
                    return true;
                }
            }
            false
        };
        let hooks = Hooks {
            stop: Some(&stop),
            results: None,
        };
        let outcome = sandbox.run_with(&job, hooks).unwrap();
        assert_eq!(outcome.ending, Ending::Stopped, "{outcome:?}");
        let left = sleepers_after(&marker, Duration::from_secs(5));
        assert!(left.is_empty(), "{left:?} outlived the run");
    }
}

/// The one pid a `/proc/…/children` file lists.
fn only_child(children: &str) -> Option<i32> {
    std::fs::read_to_string(children).ok()?.trim().parse().ok()
}

/// The session `pid` is in, from `/proc/<pid>/stat`: the fourth field after the command's name,
/// which is in parentheses and may hold anything.
fn session(pid: i32) -> Option<i32> {
    let stat = std::fs::read_to_string(format!("/proc/{pid}/stat")).ok()?;
    let (_, rest) = stat.rsplit_once(')')?;
    rest.split_whitespace().nth(3)?.parse().ok()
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

/// A shell line that leaves `sleep "$1"` in a session of its own, and returns once it runs.
const LEAVE_A_SLEEPER: &str = r#"setsid sleep "$1" >/dev/null 2>&1 3>&- &
until [ "$(head -c 5 /proc/$!/cmdline 2>/dev/null)" = sleep ]; do sleep 0.01; done
"#;

/// Whether `sandbox` runs its payloads through the cgroup keeper without bubblewrap, where the
/// payload can reach the keeper and the scope.
fn keeper_without_bubblewrap(sandbox: &Sandbox) -> bool {
    let detection = sandbox.detection();
    detection.available(Layer::Cgroup) && !detection.available(Layer::Bubblewrap)
}

#[test]
fn a_payload_that_kills_its_process_group_ends_by_that_signal_and_leaves_nothing() {
    const NAME: &str =
        "a_payload_that_kills_its_process_group_ends_by_that_signal_and_leaves_nothing";
    for (mode, sandbox) in every_mode(NAME) {
        let marker = marker(30);
        let job = sh(&format!("{LEAVE_A_SLEEPER}kill -KILL 0"))
            .arg("sh")
            .arg(&marker);
        let start = Instant::now();
        let outcome = run(&sandbox, &job);
        let took = start.elapsed();
        // Before any wait: with the cgroup nothing of the run is alive once `run` returns.
        let left_at_once = sleepers(&marker);
        let left = sleepers_after(&marker, Duration::from_millis(500));
        assert_eq!(outcome.ending, Ending::Signaled(9), "{mode}: {outcome:?}");
        assert!(took < Duration::from_secs(3), "{mode}: {took:?}");
        if sandbox.detection().available(Layer::Cgroup) {
            assert_eq!(
                left_at_once,
                Vec::<i32>::new(),
                "{mode}: a process survived"
            );
        }
        if contains_escapes(&sandbox) {
            assert_eq!(left, Vec::<i32>::new(), "{mode}: a process survived");
        }
    }
}

#[test]
fn a_payload_that_leaves_its_cgroup_still_meets_the_wall_clock() {
    const NAME: &str = "a_payload_that_leaves_its_cgroup_still_meets_the_wall_clock";
    // Into the keeper's leaf, beside the `run` leaf the limits are written to: only the keeper
    // without bubblewrap shows the payload its cgroup.
    let leave = r#"while IFS= read -r line; do
  case $line in 0::*) group=${line#0::} ;; esac
done < /proc/self/cgroup
case $group in
  */run) echo 0 > "/sys/fs/cgroup$group/../keeper/cgroup.procs" && echo moved ;;
esac
"#;
    for (mode, sandbox) in every_mode(NAME) {
        let marker = marker(30);
        let job = sh(&format!("{leave}{LEAVE_A_SLEEPER}exec sleep \"$1\""))
            .arg("sh")
            .arg(&marker)
            .limits(Limits {
                wall_time: Duration::from_millis(500),
                ..Limits::default()
            });
        let start = Instant::now();
        let outcome = run(&sandbox, &job);
        let took = start.elapsed();
        let left_at_once = sleepers(&marker);
        let left = sleepers_after(&marker, Duration::from_millis(500));
        assert_eq!(
            outcome.ending,
            Ending::TimeLimit(Clock::Wall),
            "{mode}: {outcome:?}"
        );
        assert!(took < Duration::from_secs(3), "{mode}: {took:?}");
        if keeper_without_bubblewrap(&sandbox) {
            assert_eq!(
                text(&outcome.stdout.bytes),
                "moved\n",
                "{mode}: {outcome:?}"
            );
        }
        if sandbox.detection().available(Layer::Cgroup) {
            assert_eq!(
                left_at_once,
                Vec::<i32>::new(),
                "{mode}: a process survived"
            );
        }
        if contains_escapes(&sandbox) {
            assert_eq!(left, Vec::<i32>::new(), "{mode}: a process survived");
        }
    }
}

#[test]
fn a_payload_that_kills_its_keeper_ends_the_run_and_leaves_nothing() {
    const NAME: &str = "a_payload_that_kills_its_keeper_ends_the_run_and_leaves_nothing";
    let Some(sandbox) = needs(NAME, &[Layer::Cgroup]) else {
        return;
    };
    let sandbox = sandbox.without(Layer::Bubblewrap);
    let kill_the_keeper = r#"grep -qF morecode-keeper /proc/$PPID/cmdline || exit 9
kill -KILL $PPID
exec sleep "$1"
"#;
    for signal in ["KILL", "STOP"] {
        let marker = marker(30);
        let job = sh(&format!(
            "{LEAVE_A_SLEEPER}{}",
            kill_the_keeper.replace("KILL", signal)
        ))
        .arg("sh")
        .arg(&marker)
        .limits(Limits {
            wall_time: Duration::from_secs(2),
            ..Limits::default()
        });
        let start = Instant::now();
        let outcome = run(&sandbox, &job);
        let took = start.elapsed();
        let left = sleepers(&marker);
        sleepers_after(&marker, Duration::ZERO);
        // A dead keeper ends the run at once, before the wall clock; a stopped one reports
        // nothing, and the wall clock ends the run.
        let ending = match signal {
            "KILL" => Ending::Signaled(9),
            _ => Ending::TimeLimit(Clock::Wall),
        };
        assert_eq!(outcome.ending, ending, "SIG{signal}: {outcome:?}");
        assert!(took < Duration::from_secs(5), "SIG{signal}: {took:?}");
        assert_eq!(left, Vec::<i32>::new(), "SIG{signal}: a process survived");
    }
}

/// The pids of the processes this one started whose command line holds every one of `words`.
fn children_with(words: &[&str]) -> Vec<i32> {
    let me = std::process::id().to_string();
    let Ok(entries) = std::fs::read_dir("/proc") else {
        return Vec::new();
    };
    entries
        .flatten()
        .filter_map(|entry| {
            let pid: i32 = entry.file_name().to_str()?.parse().ok()?;
            let stat = std::fs::read_to_string(entry.path().join("stat")).ok()?;
            let parent = stat[stat.rfind(')')? + 1..].split_whitespace().nth(1)?;
            let cmdline = std::fs::read(entry.path().join("cmdline")).ok()?;
            let cmdline = String::from_utf8_lossy(&cmdline);
            (parent == me && words.iter().all(|word| cmdline.contains(word))).then_some(pid)
        })
        .collect()
}

#[test]
fn under_bubblewrap_a_keeper_killed_from_outside_is_the_sandboxs_failure() {
    const NAME: &str = "under_bubblewrap_a_keeper_killed_from_outside_is_the_sandboxs_failure";
    // Under bubblewrap the payload cannot reach its keeper, so nothing it did ended it.
    let Some(sandbox) = needs(NAME, &[Layer::Bubblewrap, Layer::Cgroup]) else {
        return;
    };
    let marker = marker(30);
    let job = sh(r#"exec sleep "$1""#).arg("sh").arg(&marker);
    let (outcome, left) = std::thread::scope(|scope| {
        let killer = scope.spawn(|| {
            let deadline = Instant::now() + Duration::from_secs(10);
            while sleepers(&marker).is_empty() && Instant::now() < deadline {
                std::thread::sleep(Duration::from_millis(10));
            }
            let keepers = children_with(&["morecode-keeper", &marker]);
            assert_eq!(keepers.len(), 1, "the keeper: {keepers:?}");
            Command::new("kill")
                .args(["-KILL", &keepers[0].to_string()])
                .status()
                .unwrap();
        });
        let outcome = sandbox.run(&job);
        killer.join().unwrap();
        (outcome, sleepers_after(&marker, Duration::from_millis(500)))
    });
    let error = outcome.expect_err("a keeper killed from outside is not the payload's ending");
    assert!(error.to_string().contains("keeper"), "{error}");
    assert_eq!(left, Vec::<i32>::new(), "a process survived");
}

/// A shell line that sets `$scope` to the run's scope, or exits 9 when the payload is not in the
/// keeper's `run` leaf.
const FIND_THE_SCOPE: &str = r#"while IFS= read -r line; do
  case $line in 0::*) group=/sys/fs/cgroup${line#0::} ;; esac
done < /proc/self/cgroup
case $group in */run) scope=${group%/run} ;; *) exit 9 ;; esac
"#;

/// Prints when the payload started. On a busy machine systemd can take seconds to start a scope,
/// which is no part of a run's limits, so a run is timed from here: see [`since`].
const SAY_WHEN: &str = "date +%s%N\n";

/// How long after the time `said` by [`SAY_WHEN`] `ended` is.
fn since(said: Option<&str>, ended: SystemTime) -> Duration {
    let started = said
        .and_then(|said| said.parse().ok())
        .map(Duration::from_nanos)
        .unwrap_or_else(|| panic!("the payload says when it started, not {said:?}"));
    ended
        .duration_since(SystemTime::UNIX_EPOCH + started)
        .unwrap_or_default()
}

/// Whether a run with a wall clock of 1.5 s ended on time, `took` being [`since`] its start and
/// `before` the CPUs' time when it was asked for. Strict unless the machine had no CPU to spare
/// (see `load`), and never tried again: a throttle lifted only now and then is a failure. One
/// never lifted holds a run for the 10 s the server waits, past the looser bound too.
fn on_time(took: Duration, before: Option<CpuTime>) -> bool {
    let spare = before
        .zip(CpuTime::now())
        .is_none_or(|(start, end)| load::had_a_cpu_to_spare(start, end));
    let required = std::env::var_os("MORECODE_REQUIRE_TIME_BUDGETS").is_some_and(|v| !v.is_empty());
    Budget::millis(2500, 8000).holds(took, spare, required)
}

/// Whether the scope at `scope` is removed within a while of its run: by systemd, or by the
/// server once systemd has given up on it (`SYSTEMD_REMOVES_WITHIN`, 5 s).
fn removed(scope: &Path) -> bool {
    let deadline = Instant::now() + Duration::from_secs(15);
    while scope.exists() && Instant::now() < deadline {
        std::thread::sleep(Duration::from_millis(20));
    }
    !scope.exists()
}

#[test]
fn a_payload_that_locks_its_scopes_files_still_meets_its_limits_and_leaves_nothing() {
    const NAME: &str =
        "a_payload_that_locks_its_scopes_files_still_meets_its_limits_and_leaves_nothing";
    let Some(sandbox) = needs(NAME, &[Layer::Cgroup]) else {
        return;
    };
    // Only without bubblewrap does the payload see its cgroup, which belongs to its user.
    let sandbox = sandbox.without(Layer::Bubblewrap);
    let sleep = r#"exec sleep "$1""#;
    let hog = "head -c 134217728 /dev/zero | tail -c 134217728 > /dev/null; echo survived";
    let busy = "while :; do :; done";
    // What the payload makes unreadable and unwritable, then what it does.
    let cases = [
        ("cgroup.kill", sleep, Ending::TimeLimit(Clock::Wall)),
        (".", sleep, Ending::TimeLimit(Clock::Wall)),
        ("cgroup.events", "exit 0", Ending::Exited(0)),
        ("cgroup.events", sleep, Ending::TimeLimit(Clock::Wall)),
        ("cgroup.freeze", sleep, Ending::TimeLimit(Clock::Wall)),
        ("run", sleep, Ending::TimeLimit(Clock::Wall)),
        ("run/memory.events", hog, Ending::MemoryLimit),
        ("run/memory.peak", hog, Ending::MemoryLimit),
        ("run/cpu.stat", busy, Ending::TimeLimit(Clock::Cpu)),
    ];
    for (file, then, ending) in cases {
        let marker = marker(30);
        let job = sh(&format!(
            "{FIND_THE_SCOPE}echo \"$scope\"\n{SAY_WHEN}{LEAVE_A_SLEEPER}chmod 0 \"$scope/{file}\" || exit 8\n{then}\n"
        ))
        .arg("sh")
        .arg(&marker)
        .limits(Limits {
            memory: 32 << 20,
            // Roomy for the CPU limit to come first, on a busy machine too.
            wall_time: Duration::from_millis(match ending {
                Ending::TimeLimit(Clock::Cpu) => 10_000,
                _ => 1500,
            }),
            cpu_time: Duration::from_secs(1),
            ..Limits::default()
        });
        let before = CpuTime::now();
        let outcome = run(&sandbox, &job);
        let ended = SystemTime::now();
        let left = sleepers(&marker);
        sleepers_after(&marker, Duration::ZERO);
        assert_eq!(outcome.ending, ending, "{file}: {outcome:?}");
        let stdout = text(&outcome.stdout.bytes);
        let mut lines = stdout.lines();
        let scope = Path::new(lines.next().expect("the payload names its scope"));
        let took = since(lines.next(), ended);
        assert!(on_time(took, before), "{file}: {took:?}");
        assert_eq!(left, Vec::<i32>::new(), "{file}: a process survived");
        // systemd removes the empty scope, which it can only do once it may read it again.
        assert!(removed(scope), "{file}: {} is left", scope.display());
    }
}

#[test]
fn a_payload_that_throttles_its_scope_still_ends_on_time_and_leaves_nothing() {
    const NAME: &str = "a_payload_that_throttles_its_scope_still_ends_on_time_and_leaves_nothing";
    let Some(sandbox) = needs(NAME, &[Layer::Cgroup]) else {
        return;
    };
    // Only without bubblewrap does the payload see its cgroup, which belongs to its user.
    let sandbox = sandbox.without(Layer::Bubblewrap);
    // Fifty spinners, then a thousandth of a core for them: once killed, they would need minutes
    // of the wall clock to get the CPU to end. They wait on a pipe until the throttle is written:
    // spinning at once, they would starve the shell that writes it.
    let spin = r#"gate="${TMPDIR:?}/gate"
mkfifo "$gate" && exec 6<>"$gate" || exit 8
pids=
i=0
while [ $i -lt 50 ]; do
  (read -r _ <&6; while :; do :; done) &
  pids="$pids $!"
  i=$((i + 1))
done
"#;
    let release = r#"i=0
while [ $i -lt 50 ]; do echo; i=$((i + 1)); done >&6
"#;
    let own = r#"mkdir "$scope/hog" && echo +cpu > "$scope/hog/cgroup.subtree_control" &&
mkdir "$scope/hog/spin" || exit 8
for pid in $pids; do echo "$pid" > "$scope/hog/spin/cgroup.procs" || exit 8; done
echo "1000 1000000" > "$scope/hog/spin/cpu.max" || exit 8
echo 1 > "$scope/hog/cpu.idle"
"#;
    // A hundred levels down, the top one locked: the server walks the scope one descriptor at a
    // time, and unlocks what it must enter.
    let deep = r#"d="$scope/deep"
mkdir "$d" || exit 8
i=0
while [ $i -lt 100 ]; do
  echo +cpu > "$d/cgroup.subtree_control" && mkdir "$d/n" || exit 8
  d="$d/n"
  i=$((i + 1))
done
for pid in $pids; do echo "$pid" > "$d/cgroup.procs" || exit 8; done
echo "1000 1000000" > "$d/cpu.max" || exit 8
chmod 0 "$scope/deep"
"#;
    // Readable but not searchable: the directory opens, and then refuses everything inside it.
    let unsearchable = r#"mkdir "$scope/hog" || exit 8
for pid in $pids; do echo "$pid" > "$scope/hog/cgroup.procs" || exit 8; done
echo "1000 1000000" > "$scope/hog/cpu.max" || exit 8
chmod 400 "$scope/hog" || exit 8
"#;
    let below_unsearchable = r#"mkdir "$scope/hog" "$scope/hog/in" || exit 8
for pid in $pids; do echo "$pid" > "$scope/hog/in/cgroup.procs" || exit 8; done
echo "1000 1000000" > "$scope/hog/cpu.max" || exit 8
chmod 600 "$scope/hog" || exit 8
"#;
    let decoys = r#"i=0
while [ $i -lt 20 ]; do mkdir "$scope/d$i" && chmod 400 "$scope/d$i" || exit 8; i=$((i + 1)); done
echo "1000 1000000" > "$scope/run/cpu.max" || exit 8
"#;
    // Forty writers that never stop throttling: a write in flight when the scope is killed still
    // completes, after the server's first lift. Every core, and room for them, first.
    let writers = r#"echo max > "$scope/pids.max" && echo max > "$scope/run/pids.max" &&
echo "max 100000" > "$scope/cpu.max" && echo "max 100000" > "$scope/run/cpu.max" &&
mkdir "$scope/hog" || exit 8
for pid in $pids; do echo "$pid" > "$scope/hog/cgroup.procs" || exit 8; done
echo "1000 1000000" > "$scope/hog/cpu.max" || exit 8
RELEASE
i=0
while [ $i -lt 40 ]; do
  (while :; do echo "1000 1000000" > "$scope/hog/cpu.max"; done) &
  i=$((i + 1))
done
while :; do echo "1000 1000000" > "$scope/hog/cpu.max"; done
"#
    .replace("RELEASE", release);
    // Where the payload throttles its processes.
    let cases = [
        (
            "the scope",
            r#"echo "1000 1000000" > "$scope/cpu.max" || exit 8"#,
        ),
        (
            "run",
            r#"echo "1000 1000000" > "$scope/run/cpu.max" || exit 8"#,
        ),
        ("a cgroup of its own", own),
        ("a cgroup a hundred levels down, locked", deep),
        (
            "a cgroup of its own, readable but not searchable",
            unsearchable,
        ),
        ("below a cgroup it cannot search", below_unsearchable),
        ("run, behind twenty unsearchable cgroups", decoys),
        ("a cgroup forty writers keep throttling", &writers),
    ];
    for (target, throttle) in cases {
        let marker = marker(30);
        let job = sh(&format!(
            "{FIND_THE_SCOPE}echo \"$scope\"\n{SAY_WHEN}{LEAVE_A_SLEEPER}{spin}{throttle}\n{release}while :; do :; done\n"
        ))
        .arg("sh")
        .arg(&marker)
        .limits(Limits {
            wall_time: Duration::from_millis(1500),
            cpu_time: Duration::from_secs(5),
            ..Limits::default()
        });
        let before = CpuTime::now();
        let outcome = run(&sandbox, &job);
        let ended = SystemTime::now();
        let left = sleepers(&marker);
        sleepers_after(&marker, Duration::ZERO);
        assert_eq!(
            outcome.ending,
            Ending::TimeLimit(Clock::Wall),
            "{target}: {outcome:?}"
        );
        let stdout = text(&outcome.stdout.bytes);
        let mut lines = stdout.lines();
        let scope = Path::new(lines.next().expect("the payload names its scope"));
        let took = since(lines.next(), ended);
        assert!(on_time(took, before), "{target}: {took:?}");
        assert_eq!(left, Vec::<i32>::new(), "{target}: a process survived");
        assert!(removed(scope), "{target}: {} is left", scope.display());
    }
}

/// The pids of the processes whose command line holds `marker`. Read from every thread: a process
/// whose main thread has ended shows none itself.
fn processes_with(marker: &str) -> Vec<i32> {
    let threads = |pid: i32| std::fs::read_dir(format!("/proc/{pid}/task"));
    let holds = |thread: std::fs::DirEntry| {
        std::fs::read(thread.path().join("cmdline"))
            .is_ok_and(|line| String::from_utf8_lossy(&line).contains(marker))
    };
    let Ok(entries) = std::fs::read_dir("/proc") else {
        return Vec::new();
    };
    entries
        .flatten()
        .filter_map(|entry| entry.file_name().to_str()?.parse().ok())
        .filter(|&pid| threads(pid).is_ok_and(|threads| threads.flatten().any(holds)))
        .collect()
}

/// A process whose main thread ends with the `exit` system call, not `exit_group`: the thread
/// group's leader ends and its other threads live on. `cgroup.kill` signals the exited leader,
/// which passes the signal to no other thread. `THEN` is what the payload does first, `KEEP` what
/// its other thread does once the leader has ended.
const ENDS_ITS_MAIN_THREAD: &str = r#"import ctypes, os, sys, threading, time
print(time.time_ns(), flush=True)

def scope():
    """The run's scope, seen only from the keeper's `run` leaf without bubblewrap."""
    with open("/proc/self/cgroup") as f:
        group = f.read().strip().rsplit("::", 1)[1]
    found = "/sys/fs/cgroup" + group[: -len("/run")]
    if group.endswith("/run") and os.path.basename(found).startswith("morecode-run-"):
        return found

def spinners(count, memory):
    """`count` spinners, each holding `memory` bytes, held on a pipe until `hold` is written."""
    read, hold = os.pipe()
    pids = []
    for _ in range(count):
        pid = os.fork()
        if pid == 0:
            mine = bytearray(memory)
            for page in range(0, memory, 4096):
                mine[page] = 1
            os.read(read, 1)
            while True:
                pass
        pids.append(pid)
    return pids, hold

THEN

def keep():
    while True:
        KEEP

threading.Thread(target=keep, daemon=True).start()
time.sleep(0.2)
ctypes.CDLL(None).syscall(SYS_EXIT, 0)
"#;

#[test]
fn a_payload_whose_main_thread_ends_still_ends_on_time_and_leaves_nothing() {
    const NAME: &str = "a_payload_whose_main_thread_ends_still_ends_on_time_and_leaves_nothing";
    let Some(sandbox) = needs(NAME, &[Layer::Cgroup]) else {
        return;
    };
    let Some(runtime) = runtime(NAME) else {
        return;
    };
    // Its other thread sleeps: before the fix, `run` returned `Err` after 12 s, and the thread
    // lived on in its scope, with every core once the throttles were lifted.
    let sleeps = ("", "time.sleep(1)");
    // Its other thread throttles the cgroups of killed spinners again as soon as one is lifted,
    // until the server kills it. (Only then: every write of `cpu.max` refills the cgroup's quota,
    // so a thread that wrote it without end would let the spinners run.) The server walks a
    // cgroup's children from the last its listing names, so it lifts the cgroups named after `run`
    // before it reaches the thread in `run`: the thread throttles them again at once, and only a
    // second lift frees them.
    let throttles = (
        r#"found = scope()
pids, hold = spinners(48, 3 << 20)
limits = []
if found:
    for i in range(16):
        os.mkdir(f"{found}/hog{i}")
    listed = os.listdir(found)
    first = [n for n in listed if n.startswith("hog") and listed.index(n) > listed.index("run")]
    for i, name in enumerate(first):
        for pid in pids[i::len(first)]:
            with open(f"{found}/{name}/cgroup.procs", "w") as f:
                f.write(str(pid))
        limits.append(os.open(f"{found}/{name}/cpu.max", os.O_RDWR))
    print("throttling" if limits else "no cgroup comes first", flush=True)
os.write(hold, b"x" * len(pids))"#,
        r#"for limit in limits:
            try:
                if os.pread(limit, 64, 0) != b"1000 1000000\n":
                    os.pwrite(limit, b"1000 1000000", 0)
            except OSError:
                pass
        if not limits:
            time.sleep(1)"#,
    );
    for (what, (then, keep)) in [("sleeps", sleeps), ("throttles", throttles)] {
        let payload = ENDS_ITS_MAIN_THREAD
            .replace("THEN", then)
            .replace("KEEP", keep)
            .replace("SYS_EXIT", &libc::SYS_exit.to_string());
        for (mode, sandbox) in [
            ("detected", sandbox.clone()),
            ("cgroup alone", sandbox.without(Layer::Bubblewrap)),
        ] {
            let marker = format!("morecode-marker-{}", marker(0));
            let job = Job::new(runtime.python())
                .args(["-I", "-c", &payload, &marker])
                .read_only(runtime.root())
                .limits(Limits {
                    wall_time: Duration::from_millis(1500),
                    cpu_time: Duration::from_secs(5),
                    ..Limits::default()
                });
            let before = CpuTime::now();
            let outcome = sandbox.run(&job);
            let ended = SystemTime::now();
            let left = processes_with(&marker);
            for pid in &left {
                let _ = Command::new("kill")
                    .args(["-KILL", &pid.to_string()])
                    .status();
            }
            let outcome = outcome.unwrap_or_else(|error| panic!("{what}, {mode}: {error}"));
            assert_eq!(
                outcome.ending,
                Ending::TimeLimit(Clock::Wall),
                "{what}, {mode}: {outcome:?}"
            );
            let stdout = text(&outcome.stdout.bytes);
            let mut lines = stdout.lines();
            let took = since(lines.next(), ended);
            assert!(on_time(took, before), "{what}, {mode}: {took:?}");
            if what == "throttles" && keeper_without_bubblewrap(&sandbox) {
                assert_eq!(lines.next(), Some("throttling"), "{mode}: {outcome:?}");
            }
            assert_eq!(
                left,
                Vec::<i32>::new(),
                "{what}, {mode}: a process survived"
            );
        }
    }
}

/// A Python payload that names its scope on its first line of output, then runs `THEN`, with
/// `scope` the scope's path. Only without bubblewrap does the payload see its cgroup; elsewhere it
/// prints nothing and exits 9.
const IN_ITS_SCOPE: &str = r#"import os, sys, time
with open("/proc/self/cgroup") as f:
    group = f.read().strip().rsplit("::", 1)[1]
scope = "/sys/fs/cgroup" + group[: -len("/run")]
if not group.endswith("/run") or not os.path.basename(scope).startswith("morecode-run-"):
    sys.exit(9)
print(scope, flush=True)
THEN
"#;

#[test]
fn a_payload_that_makes_thousands_of_cgroups_is_ended_at_once() {
    const NAME: &str = "a_payload_that_makes_thousands_of_cgroups_is_ended_at_once";
    let Some(sandbox) = needs(NAME, &[Layer::Cgroup]) else {
        return;
    };
    let Some(runtime) = runtime(NAME) else {
        return;
    };
    let sandbox = sandbox.without(Layer::Bubblewrap);
    // Sixty thousand cgroups fit in the payload's memory in about two seconds. The server once
    // looked into every one of them for the killed spinner it had to lift, again and again until
    // the spinner ended: an 8 s run returned after 10.3 s.
    let payload = IN_ITS_SCOPE.replace(
        "THEN",
        r#"os.mkdir(scope + "/hog")
pid = os.fork()
if pid == 0:
    while True:
        pass
for file, value in ("cgroup.procs", str(pid)), ("cpu.max", "1000 1000000"):
    with open(f"{scope}/hog/{file}", "w") as f:
        f.write(value)
print("throttled", flush=True)
hog = os.open(scope + "/hog", os.O_RDONLY)
for i in range(60000):
    os.mkdir(str(i), dir_fd=hog)
print("made", flush=True)
time.sleep(60)"#,
    );
    let job = Job::new(runtime.python())
        .args(["-I", "-c", &payload])
        .read_only(runtime.root())
        .limits(Limits {
            wall_time: Duration::from_secs(8),
            cpu_time: Duration::from_secs(8),
            ..Limits::default()
        });
    let outcome = run(&sandbox, &job);
    // What ended it is the payload's doing, not a limit nor the sandbox's failure.
    assert_eq!(outcome.ending, Ending::Signaled(9), "{outcome:?}");
    let stdout = text(&outcome.stdout.bytes);
    let mut lines = stdout.lines();
    let scope = Path::new(lines.next().expect("the payload names its scope"));
    assert_eq!(lines.collect::<Vec<_>>(), ["throttled"], "{outcome:?}");
    assert!(removed(scope), "{} is left", scope.display());
}

#[test]
fn a_chain_of_cgroups_leaves_no_scope_behind() {
    const NAME: &str = "a_chain_of_cgroups_leaves_no_scope_behind";
    let Some(sandbox) = needs(NAME, &[Layer::Cgroup]) else {
        return;
    };
    let Some(runtime) = runtime(NAME) else {
        return;
    };
    let sandbox = sandbox.without(Layer::Bubblewrap);
    // systemd gives up on a scope with a chain of a hundred cgroups in it, and its unit goes with
    // its directory left behind.
    let chain = r#"fd = os.open(scope, os.O_RDONLY)
for _ in range(100):
    os.mkdir("d", dir_fd=fd)
    fd = os.open("d", os.O_RDONLY, dir_fd=fd)"#;
    for (then, ending) in [
        (chain.to_owned(), Ending::Exited(0)),
        (
            format!("{chain}\ntime.sleep(60)"),
            Ending::TimeLimit(Clock::Wall),
        ),
    ] {
        let payload = IN_ITS_SCOPE.replace("THEN", &then);
        let job = Job::new(runtime.python())
            .args(["-I", "-c", &payload])
            .read_only(runtime.root())
            .limits(Limits {
                wall_time: Duration::from_millis(1500),
                ..Limits::default()
            });
        let outcome = run(&sandbox, &job);
        assert_eq!(outcome.ending, ending, "{outcome:?}");
        let stdout = text(&outcome.stdout.bytes);
        let scope = Path::new(stdout.lines().next().expect("the payload names its scope"));
        assert!(removed(scope), "{ending:?}: {} is left", scope.display());
        let unit = scope.file_name().unwrap().to_str().unwrap();
        assert_eq!(active_units(unit), "", "{ending:?}: the unit is left");
    }
}

/// Set on a copy of this test binary that plays a server the test kills.
const DIE_MODE: &str = "MORECODE_TEST_DIE_MODE";
const DIE_MARKER: &str = "MORECODE_TEST_DIE_MARKER";

#[test]
fn a_server_that_dies_takes_its_payloads_with_it() {
    const NAME: &str = "a_server_that_dies_takes_its_payloads_with_it";
    if let (Ok(mode), Ok(marker)) = (std::env::var(DIE_MODE), std::env::var(DIE_MARKER)) {
        // The server: runs `sleep` until it is killed. Where the payload can reach its scope (the
        // cgroup without bubblewrap), it first locks the files the keeper's cleanup needs, and
        // leaves a process outside `run` that locks the scope again as soon as it is unlocked.
        let (_, sandbox) = every_mode(NAME)
            .into_iter()
            .find(|(name, _)| *name == mode)
            .expect("the mode exists");
        let lock = r#"while IFS= read -r line; do
  case $line in 0::*) group=/sys/fs/cgroup${line#0::} ;; esac
done < /proc/self/cgroup
case $group in
  */run)
    scope=${group%/run}
    chmod 0 "$scope/cgroup.kill" "$scope/cgroup.events"
    (echo 0 > "$scope/keeper/cgroup.procs" && while :; do chmod 0 "$scope"; done) >/dev/null 2>&1 &
    until [ ! -x "$scope" ]; do sleep 0.01; done
    ;;
esac
"#;
        let job = sh(&format!(r#"{lock}exec sleep "$1""#))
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
        let units = format!("morecode-run-{}-*", server.id());
        server.kill().unwrap();
        server.wait().unwrap();
        // Long enough for a busy machine: what the cleanup misses lives on for good.
        let left = sleepers_after(&marker, Duration::from_secs(15));
        assert_eq!(
            left,
            Vec::<i32>::new(),
            "{mode}: the payload outlived its server"
        );
        // And systemd can remove the scope: its unit ends.
        let deadline = Instant::now() + Duration::from_secs(15);
        let mut active = active_units(&units);
        while !active.is_empty() && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(50));
            active = active_units(&units);
        }
        assert_eq!(active, "", "{mode}: the scope is left");
    }
}

#[test]
fn a_server_that_dies_takes_a_payload_whose_main_thread_ended_with_it() {
    const NAME: &str = "a_server_that_dies_takes_a_payload_whose_main_thread_ended_with_it";
    if let Ok(marker) = std::env::var(DIE_MARKER) {
        // The server: runs the payload until it is killed.
        let sandbox = needs(NAME, &[Layer::Cgroup]).expect("checked by the test");
        let runtime = runtime(NAME).expect("checked by the test");
        let payload = ENDS_ITS_MAIN_THREAD
            .replace("THEN", "")
            .replace("KEEP", "time.sleep(1)")
            .replace("SYS_EXIT", &libc::SYS_exit.to_string());
        let job = Job::new(runtime.python())
            .args(["-I", "-c", &payload, &marker])
            .read_only(runtime.root())
            .limits(Limits {
                wall_time: Duration::from_secs(60),
                ..Limits::default()
            });
        let _ = sandbox.without(Layer::Bubblewrap).run(&job);
        return;
    }
    if needs(NAME, &[Layer::Cgroup]).is_none() || runtime(NAME).is_none() {
        return;
    }
    let marker = format!("morecode-marker-{}", marker(0));
    let mut server = Command::new(std::env::current_exe().unwrap())
        .args(["--exact", NAME, "--test-threads=1"])
        .env(DIE_MARKER, &marker)
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
        .unwrap();
    // Alone once its main thread has ended: the process itself has no command line then.
    let alone = || {
        processes_with(&marker).into_iter().find(|pid| {
            std::fs::read(format!("/proc/{pid}/cmdline")).is_ok_and(|line| line.is_empty())
        })
    };
    let wait_for = |wait: Duration, done: &dyn Fn() -> bool| {
        let deadline = Instant::now() + wait;
        while !done() && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(20));
        }
        done()
    };
    let ready = wait_for(Duration::from_secs(15), &|| alone().is_some());
    let units = format!("morecode-run-{}-*", server.id());
    server.kill().unwrap();
    server.wait().unwrap();
    assert!(ready, "the payload's main thread never ended");
    let gone = wait_for(Duration::from_secs(10), &|| {
        processes_with(&marker).is_empty()
    });
    for pid in processes_with(&marker) {
        let _ = Command::new("kill")
            .args(["-KILL", &pid.to_string()])
            .status();
    }
    assert!(gone, "the payload outlived its server");
    let ended = wait_for(Duration::from_secs(10), &|| active_units(&units).is_empty());
    assert!(ended, "the scope is left: {}", active_units(&units));
}

/// The server dies at points across a run's first milliseconds, with bubblewrap alone (#321).
/// Bubblewrap's child asks to die with bubblewrap only once it has started the payload; were
/// bubblewrap killed before that, as the server's death signal kills it, the payload would run on.
/// Without the guard, the tries from about 1.8 ms to 3.2 ms after the server says the run starts
/// leave it running (a debug build on an idle machine: 9 to 20 of them, every time).
#[test]
fn a_server_that_dies_as_a_run_starts_leaves_nothing_with_bubblewrap_alone() {
    const NAME: &str = "a_server_that_dies_as_a_run_starts_leaves_nothing_with_bubblewrap_alone";
    const STARTS: &str = "morecode-test-the-run-starts";
    const TRIES: u32 = 64;
    const ACROSS: Duration = Duration::from_millis(8);
    if let Ok(marker) = std::env::var(DIE_MARKER) {
        // The server: says when it starts the run, then runs it until it is killed.
        let sandbox = needs(NAME, &[Layer::Bubblewrap])
            .expect("checked by the test")
            .without(Layer::Cgroup);
        let job = Job::new("/bin/sleep").arg(&marker);
        let mut stdout = std::io::stdout();
        writeln!(stdout, "{STARTS}").unwrap();
        stdout.flush().unwrap();
        let _ = sandbox.run(&job);
        return;
    }
    if needs(NAME, &[Layer::Bubblewrap]).is_none() {
        return;
    }
    let mut left_by = Vec::new();
    for try_ in 0..TRIES {
        let after = ACROSS * try_ / TRIES;
        let marker = marker(30);
        let mut server = Command::new(std::env::current_exe().unwrap())
            .args(["--exact", NAME, "--test-threads=1", "--nocapture"])
            .env(DIE_MARKER, &marker)
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::null())
            .spawn()
            .unwrap();
        let mut said = std::io::BufReader::new(server.stdout.take().unwrap());
        let mut line = String::new();
        // The harness has written "test <name> ... " on the same line.
        while !line.trim_end().ends_with(STARTS) {
            line.clear();
            let read = std::io::BufRead::read_line(&mut said, &mut line).unwrap();
            assert_ne!(read, 0, "the server ended before the run");
        }
        let starts = Instant::now();
        while starts.elapsed() < after {
            std::hint::spin_loop();
        }
        server.kill().unwrap();
        server.wait().unwrap();
        // Bubblewrap and its child carry the marker on their command lines, as the payload does.
        let deadline = Instant::now() + Duration::from_secs(5);
        while !processes_with(&marker).is_empty() && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(20));
        }
        let left = processes_with(&marker);
        for pid in &left {
            let _ = Command::new("kill")
                .args(["-KILL", &pid.to_string()])
                .status();
        }
        if !left.is_empty() {
            left_by.push(after);
        }
    }
    assert!(
        left_by.is_empty(),
        "a server killed this long after it started the run left it running: {left_by:?}"
    );
}

/// The user manager's units matching `pattern` that are still loaded, one per line.
fn active_units(pattern: &str) -> String {
    Command::new("systemctl")
        .args([
            "--user",
            "list-units",
            "--all",
            "--plain",
            "--no-legend",
            pattern,
        ])
        .output()
        .map(|out| text(&out.stdout).trim().to_owned())
        .unwrap_or_default()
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
