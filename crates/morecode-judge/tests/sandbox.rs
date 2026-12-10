//! The sandbox against real payloads, with the system's `sh` and coreutils.
//!
//! A test whose layer this machine lacks is skipped with the reason printed, unless
//! `MORECODE_REQUIRE_SANDBOX=full` is set (CI sets it), which makes a missing layer a failure.
//! The hostile payloads (a fork bomb, a memory hog) run only when the cgroup layer that bounds
//! them is present: never unconfined.

use std::io::ErrorKind;
use std::net::TcpListener;
use std::os::fd::AsFd;
use std::path::Path;
use std::sync::OnceLock;
use std::time::Duration;

use morecode_judge::sandbox::{BoxFile, Clock, Ending, Job, Layer, Limits, Outcome, Sandbox};

fn detected() -> &'static Sandbox {
    static SANDBOX: OnceLock<Sandbox> = OnceLock::new();
    SANDBOX.get_or_init(|| {
        let sandbox = Sandbox::detect();
        eprintln!("{}", sandbox.detection());
        sandbox
    })
}

fn required() -> bool {
    std::env::var("MORECODE_REQUIRE_SANDBOX").is_ok_and(|level| level == "full")
}

/// The detected sandbox if it has every layer in `needed`; otherwise says why the test is skipped.
fn needs(test: &str, needed: &[Layer]) -> Option<&'static Sandbox> {
    let sandbox = detected();
    for &layer in needed {
        let status = sandbox.detection().layer(layer);
        if !status.available {
            let why = format!("{test}: {} is unavailable: {}", layer.name(), status.detail);
            assert!(!required(), "MORECODE_REQUIRE_SANDBOX=full, but {why}");
            eprintln!("skipped {why}");
            return None;
        }
    }
    let tools = [
        "/bin/sh",
        "/usr/bin/head",
        "/usr/bin/tail",
        "/usr/bin/sleep",
    ];
    if let Some(missing) = tools.iter().find(|tool| !Path::new(tool).exists()) {
        eprintln!("skipped {test}: {missing} is missing");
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
        let rlimits = full
            .without(Layer::Bubblewrap)
            .without(Layer::Cgroup)
            .without(Layer::SeparateUid);
        modes.push(("rlimits alone", rlimits));
    }
    modes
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
        eprintln!("skipped the_home_folder_cannot_be_read: no home folder");
        return;
    };
    let Ok(secret) = tempfile::Builder::new()
        .prefix(".morecode-secret-")
        .tempfile_in(&home)
    else {
        eprintln!("skipped the_home_folder_cannot_be_read: the home folder is not writable");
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
    // Keeps forking until the server kills it; one core at most, by `cpu.max`.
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
        let peak = outcome.usage.peak_memory.expect("memory.peak is read");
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
        // The rlimit counts per process and the cgroup in its own steps: close, not equal.
        if let Some(cpu) = outcome.usage.cpu_time {
            assert!(cpu >= Duration::from_millis(900), "{mode}: {cpu:?}");
        }
        assert!(outcome.usage.wall_time < Duration::from_secs(15), "{mode}");
    }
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
        if !root {
            assert!(!text(&outcome.stdout.bytes).contains("WROTE"), "{mode}");
        }
        assert_eq!(outcome.stdout.bytes.len(), 1000, "{mode}");
        assert!(outcome.stdout.truncated, "{mode}");
        assert!(!outcome.stderr.truncated, "{mode}");
    }
}
