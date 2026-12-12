//! `morecode serve` as a process: `server.json`, the token over a real socket, one server per data
//! directory, and stopping.

use std::fs::File;
use std::io::{BufRead, BufReader, ErrorKind, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Output, Stdio};
use std::time::{Duration, Instant};

use morecode_api::server::ServerInfo;
use morecode_judge::runtime::Runtime;
use tempfile::TempDir;

fn morecode(home: &Path, args: &[&str]) -> Command {
    let mut command = Command::new(env!("CARGO_BIN_EXE_morecode"));
    command
        .env("MORECODE_HOME", home)
        // The starter pack alone, whatever else `packs/` ships.
        .env(
            "MORECODE_PACKS",
            concat!(env!("CARGO_MANIFEST_DIR"), "/../../testdata/starter-only"),
        )
        .args(args);
    command
}

/// A server that is killed if the test fails.
struct Server {
    child: Child,
    info: ServerInfo,
}

impl Drop for Server {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

fn start(home: &Path) -> Server {
    start_with(&mut morecode(home, &["serve"]), home)
}

/// Starts `serve`, a `serve` command on `home`, and waits for it to be listening.
fn start_with(serve: &mut Command, home: &Path) -> Server {
    let mut child = serve.stdout(Stdio::piped()).spawn().unwrap();
    let mut line = String::new();
    BufReader::new(child.stdout.take().unwrap())
        .read_line(&mut line)
        .unwrap();
    let info = ServerInfo::read(home).unwrap().expect("server.json");
    assert_eq!(
        line.trim_end(),
        format!("MoreCode is serving {}/?token={}", info.url(), info.token)
    );
    Server { child, info }
}

/// One HTTP/1.1 request; the connection, with its reply still to be read.
fn send(info: &ServerInfo, request: &str, body: &str, token: Option<&str>) -> TcpStream {
    let mut stream = TcpStream::connect((info.host, info.port)).unwrap();
    stream
        .set_read_timeout(Some(Duration::from_secs(30)))
        .unwrap();
    let auth = token.map_or_else(String::new, |t| format!("Authorization: Bearer {t}\r\n"));
    write!(
        stream,
        "{request} HTTP/1.1\r\nHost: {}:{}\r\n{auth}Content-Type: application/json\r\n\
         Content-Length: {}\r\nConnection: close\r\n\r\n{body}",
        info.host,
        info.port,
        body.len()
    )
    .unwrap();
    stream
}

fn answer(info: &ServerInfo, request: &str, body: &str, token: Option<&str>) -> String {
    let mut reply = String::new();
    send(info, request, body, token)
        .read_to_string(&mut reply)
        .unwrap();
    reply
}

/// Queues a run and returns its id.
fn queue(info: &ServerInfo, path: &str, body: &str) -> u64 {
    let reply = answer(info, &format!("POST {path}"), body, Some(&info.token));
    assert!(reply.starts_with("HTTP/1.1 202"), "{reply}");
    let json = &reply[reply.find("\r\n\r\n").unwrap() + 4..];
    let queued: serde_json::Value = serde_json::from_str(json.trim()).unwrap();
    queued["id"].as_u64().unwrap()
}

/// What `GET /api/machine` answers.
fn machine(info: &ServerInfo) -> serde_json::Value {
    let reply = answer(info, "GET /api/machine", "", Some(&info.token));
    assert!(reply.starts_with("HTTP/1.1 200"), "{reply}");
    let json = &reply[reply.find("\r\n\r\n").unwrap() + 4..];
    serde_json::from_str(json.trim()).unwrap()
}

/// Waits until nothing is queued or running.
fn wait_until_idle(info: &ServerInfo) {
    let deadline = Instant::now() + Duration::from_secs(120);
    loop {
        let reply = answer(info, "GET /api/machine", "", Some(&info.token));
        if reply.contains("\"queued\":0,\"running\":0") {
            return;
        }
        assert!(Instant::now() < deadline, "{reply}");
        std::thread::sleep(Duration::from_millis(50));
    }
}

fn failed(output: Output, saying: &str) {
    assert!(!output.status.success());
    let said = String::from_utf8_lossy(&output.stderr);
    assert!(said.contains(saying), "{said}");
}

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

#[test]
fn serve_writes_a_private_server_json_and_stops_cleanly_with_a_run_going() {
    if !has_runtime() {
        return;
    }
    let tmp = TempDir::new().unwrap();
    let home = tmp.path().join("home");
    let mut server = start(&home);
    let info = server.info.clone();

    assert!(info.host.is_loopback());
    assert_eq!(info.pid, server.child.id());
    assert_eq!(info.token.len(), 64);
    let mode = |name: &str| {
        let meta = std::fs::metadata(home.join(name)).unwrap();
        meta.permissions().mode() & 0o777
    };
    assert_eq!(mode("server.json"), 0o600);
    assert_eq!(mode(""), 0o700);

    let health = |token| answer(&info, "GET /api/health", "", token);
    assert!(health(None).starts_with("HTTP/1.1 401"));
    assert!(health(Some("nope")).starts_with("HTTP/1.1 401"));
    let reply = health(Some(&info.token));
    assert!(reply.starts_with("HTTP/1.1 200"), "{reply}");
    assert!(reply.contains("\"problems\":18"), "{reply}");

    // One server per data directory; the first is untouched by the attempt.
    let second = morecode(&home, &["serve"]).output().unwrap();
    failed(second, "already running");
    assert_eq!(ServerInfo::read(&home).unwrap(), Some(info.clone()));

    // A run that would go on for a while, and someone following it. It waits for the start-up
    // calibration.
    let body = r#"{"slug":"two-sum","code":"import time\nclass Solution:\n    def twoSum(self, nums, target):\n        time.sleep(15)\n"}"#;
    let id = queue(&info, "/api/submissions", body);
    let path = format!("GET /api/runs/{id}/events");
    let mut events = BufReader::new(send(&info, &path, "", Some(&info.token)));
    let mut line = String::new();
    while !line.starts_with("event: started") {
        line.clear();
        assert_ne!(events.read_line(&mut line).unwrap(), 0, "the stream ended");
    }

    let stopping = Instant::now();
    let kill = Command::new("kill")
        .args(["-TERM", &info.pid.to_string()])
        .status()
        .unwrap();
    assert!(kill.success());
    let mut rest = String::new();
    events.read_to_string(&mut rest).unwrap();
    assert!(rest.contains("\"verdict\":\"cancelled\""), "{rest}");
    let status = server.child.wait().unwrap();
    assert!(status.success(), "{status}");
    assert!(stopping.elapsed() < Duration::from_secs(10));
    assert_eq!(ServerInfo::read(&home).unwrap(), None);
}

/// The test stands for a server that holds the data directory and no longer answers: first one
/// that was killed, whose port the kernel closes before its lock, then one that is stopping, which
/// removes `server.json` first.
#[test]
fn serve_waits_for_the_lock_of_a_server_that_does_not_answer() {
    if !has_runtime() {
        return;
    }
    let tmp = TempDir::new().unwrap();
    let home = tmp.path();
    let lock = File::create(home.join("server.lock")).unwrap();
    lock.try_lock().unwrap();
    let dying = TcpListener::bind("127.0.0.1:0").unwrap();
    dying.set_nonblocking(true).unwrap();
    let old = ServerInfo {
        host: "127.0.0.1".parse().unwrap(),
        port: dying.local_addr().unwrap().port(),
        pid: std::process::id(),
        token: "old".to_owned(),
    };
    std::fs::write(
        home.join("server.json"),
        serde_json::to_string(&old).unwrap(),
    )
    .unwrap();

    let child = morecode(home, &["serve"])
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    // Owns the child from here, so a failed assertion kills it.
    let mut server = Server { child, info: old };

    // It asks whether the holder is there, and gets a connection that says nothing.
    let deadline = Instant::now() + Duration::from_secs(60);
    loop {
        match dying.accept() {
            Ok(_) => break,
            Err(error) => assert_eq!(error.kind(), ErrorKind::WouldBlock),
        }
        assert_eq!(server.child.try_wait().unwrap(), None, "serve gave up");
        assert!(Instant::now() < deadline, "serve did not ask");
        std::thread::sleep(Duration::from_millis(10));
    }
    drop(dying);
    std::fs::remove_file(home.join("server.json")).unwrap();
    std::thread::sleep(Duration::from_millis(500));
    assert_eq!(server.child.try_wait().unwrap(), None, "serve gave up");

    drop(lock);
    let mut line = String::new();
    BufReader::new(server.child.stdout.take().unwrap())
        .read_line(&mut line)
        .unwrap();
    assert!(line.starts_with("MoreCode is serving "), "{line}");
    let info = ServerInfo::read(home).unwrap().expect("server.json");
    assert_eq!(info.pid, server.child.id());
}

#[test]
fn only_the_first_start_on_a_data_directory_calibrates() {
    if !has_runtime() {
        return;
    }
    let tmp = TempDir::new().unwrap();
    let body = r#"{"slug":"two-sum","code":""}"#;
    // The calibration is a job like a run, so it takes the first id. One made while other work
    // kept the machine busy is made again at the next start (#107).
    let mut calibrates = true;
    for _ in 0..2 {
        let mut server = start(tmp.path());
        wait_until_idle(&server.info);
        let first_run = if calibrates { 2 } else { 1 };
        assert_eq!(queue(&server.info, "/api/runs", body), first_run);
        wait_until_idle(&server.info);
        calibrates = machine(&server.info)["calibration"]["other_work"]["busy"] == true;
        let kill = Command::new("kill")
            .args(["-TERM", &server.info.pid.to_string()])
            .status()
            .unwrap();
        assert!(kill.success());
        assert!(server.child.wait().unwrap().success());
    }
}

#[test]
fn a_backup_that_fails_is_a_warning_and_the_server_keeps_serving() {
    if !has_runtime() {
        return;
    }
    let tmp = TempDir::new().unwrap();
    let backups = tmp.path().join("backups");
    std::fs::create_dir(&backups).unwrap();
    std::fs::set_permissions(&backups, std::fs::Permissions::from_mode(0o500)).unwrap();
    if std::fs::write(backups.join("probe"), "").is_ok() {
        // Root writes anywhere, so nothing can be made to fail this way.
        eprintln!("skipped: a read-only directory is writable here");
        return;
    }

    let mut child = morecode(tmp.path(), &["serve"])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    let stderr = child.stderr.take().unwrap();
    let mut said = BufReader::new(child.stdout.take().unwrap());
    // Owns the child from here, so a failed assertion kills it.
    let mut line = String::new();
    said.read_line(&mut line).unwrap();
    let server = Server {
        child,
        info: ServerInfo::read(tmp.path()).unwrap().expect("server.json"),
    };

    let (found, warned) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let mut log = Vec::new();
        for line in BufReader::new(stderr).lines().map_while(Result::ok) {
            let warning = line.contains("warning: could not back up your data");
            log.push(line);
            if warning {
                let _ = found.send(log);
                return;
            }
        }
    });
    let log = warned
        .recv_timeout(Duration::from_secs(30))
        .expect("a warning");
    assert!(
        log.iter()
            .any(|line| line.contains("opened the database: new, at schema version")),
        "{log:?}"
    );
    let reply = answer(
        &server.info,
        "GET /api/health",
        "",
        Some(&server.info.token),
    );
    assert!(reply.starts_with("HTTP/1.1 200"), "{reply}");
}

#[test]
fn an_address_others_can_reach_needs_allow_remote() {
    if !has_runtime() {
        return;
    }
    let tmp = TempDir::new().unwrap();
    let refused = morecode(tmp.path(), &["serve", "--host", "0.0.0.0"])
        .output()
        .unwrap();
    failed(refused, "--allow-remote");
    assert_eq!(ServerInfo::read(tmp.path()).unwrap(), None);
}

/// A bundled pack of `count` problems, each a copy of Two Sum.
fn generated_pack(packs: &Path, count: usize) {
    let two_sum =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packs/starter/problems/two-sum");
    let files: Vec<(PathBuf, Vec<u8>)> = ["", "tests"]
        .into_iter()
        .flat_map(|sub| std::fs::read_dir(two_sum.join(sub)).unwrap())
        .map(|entry| entry.unwrap().path())
        .filter(|path| path.is_file())
        .map(|path| {
            let name = path.strip_prefix(&two_sum).unwrap().to_owned();
            (name, std::fs::read(path).unwrap())
        })
        .collect();
    let slugs: Vec<String> = (0..count).map(|n| format!("problem-{n}")).collect();
    for slug in &slugs {
        let problem = packs.join("starter/problems").join(slug);
        std::fs::create_dir_all(problem.join("tests")).unwrap();
        for (name, bytes) in &files {
            std::fs::write(problem.join(name), bytes).unwrap();
        }
    }
    let manifest = format!(
        "format = 1\nname = \"starter\"\nversion = \"0.1.0\"\nlicence = \"MIT\"\n\
         problems = {slugs:?}\n"
    );
    std::fs::write(packs.join("starter/pack.toml"), manifest).unwrap();
}

#[test]
fn a_run_sent_as_a_large_catalog_starts_does_not_wait_for_every_reference() {
    if !has_runtime() {
        return;
    }
    let tmp = TempDir::new().unwrap();
    let packs = tmp.path().join("packs");
    generated_pack(&packs, 500);
    let home = tmp.path().join("home");
    let server = start_with(
        morecode(&home, &["serve"]).env("MORECODE_PACKS", &packs),
        &home,
    );
    let health = answer(
        &server.info,
        "GET /api/health",
        "",
        Some(&server.info.token),
    );
    assert!(health.contains("\"problems\":500"), "{health}");

    let body = r#"{"slug":"problem-250","code":"class Solution:\n    def twoSum(self, nums, target):\n        seen = {}\n        for i, x in enumerate(nums):\n            if target - x in seen:\n                return [seen[target - x], i]\n            seen[x] = i\n"}"#;
    let sent = Instant::now();
    let id = queue(&server.info, "/api/runs", body);
    let events = answer(
        &server.info,
        &format!("GET /api/runs/{id}/events"),
        "",
        Some(&server.info.token),
    );
    let took = sent.elapsed();
    assert!(events.contains("\"verdict\":\"accepted\""), "{events}");
    // The promise is for a machine with nothing else to do, which CI says it is; elsewhere the
    // bound is only far below the time 500 references take.
    let strict = std::env::var_os("MORECODE_REQUIRE_TIME_BUDGETS").is_some_and(|v| !v.is_empty());
    let budget = Duration::from_secs(if strict { 5 } else { 20 });
    eprintln!("the first Run of a 500-problem catalog took {took:.1?}");
    assert!(took < budget, "{took:?}");
}
