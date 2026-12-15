//! The one HTTP client of the CLI and the MCP server: finds the running server through
//! `server.json`, starts one in the background when there is none, calls its routes and follows a
//! run's events.

use std::fs::{self, DirBuilder, File, OpenOptions};
use std::io::{self, BufRead, BufReader, Read, Seek, SeekFrom};
use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt};
use std::os::unix::process::CommandExt;
use std::path::Path;
use std::process::{Command, Stdio};
use std::thread;
use std::time::{Duration, Instant};

use morecode_api::server::{self, ServerInfo};
use morecode_api::{CLIENT_HEADER, TOOL_HEADER};
use serde_json::{Value, json};
use ureq::http::{Method, Request, Response, header};
use ureq::{Agent, Body};

/// Where a server started by a client writes what it has to say, in the data directory.
pub const LOG_FILE: &str = "server.log";

/// A log longer than this is emptied before the next server writes to it.
const LOG_LIMIT: u64 = 1 << 20;

/// How long a server may take to answer after it was started.
const START: Duration = Duration::from_secs(60);

/// How long to go on asking after our server has exited: it does so when another one holds the
/// data directory, which may be slow to answer.
const AFTER_EXIT: Duration = Duration::from_secs(5);

/// How long a server may take to say it is up.
const HEALTH: Duration = Duration::from_secs(5);

/// A response larger than this is not read.
const BODY_LIMIT: u64 = 512 << 20;

/// Why a request did not give what was asked.
#[derive(Debug, thiserror::Error)]
pub enum Error {
    /// The server's own refusal or failure; `message` is written for a person.
    #[error("{message}")]
    Refused {
        status: u16,
        code: String,
        message: String,
    },

    #[error("cannot start the MoreCode server: {0}")]
    Start(String),

    #[error("cannot talk to the MoreCode server: {0}")]
    Connection(String),

    /// An answer this client does not understand: a server of another version.
    #[error("the MoreCode server answered something unexpected: {0}")]
    Unexpected(String),
}

impl Error {
    /// The stable code of the API's error body, or one of the client's own.
    pub fn code(&self) -> &str {
        match self {
            Self::Refused { code, .. } => code,
            Self::Start(_) => "server_not_started",
            Self::Connection(_) => "server_unreachable",
            Self::Unexpected(_) => "unexpected_response",
        }
    }
}

/// `answer`, a wiki page or a roadmap, if it is of the subject `subject` (or none is asked for);
/// `what` names it in the refusal, as "the wiki page `two-pointers`".
pub fn of_subject(answer: Value, subject: Option<&str>, what: &str) -> Result<Value, Error> {
    match (subject, answer["subject"].as_str()) {
        (Some(wanted), Some(found)) if wanted != found => Err(Error::Refused {
            status: 404,
            code: "not_in_subject".to_owned(),
            message: format!("{what} is in the subject `{found}`, not `{wanted}`"),
        }),
        _ => Ok(answer),
    }
}

fn connection(error: impl std::fmt::Display) -> Error {
    Error::Connection(error.to_string())
}

/// Whether to Run (the examples and the user's cases) or Submit (every case).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Judging {
    Run,
    Submit,
}

/// A run that has ended: what `POST` answered, every case event and the `finished` event.
#[derive(Debug, Clone)]
pub struct Judged {
    pub queued: Value,
    pub cases: Vec<Value>,
    pub finished: Value,
}

/// Who a call of `morecode mcp` is for: the MCP client's name and the tool it called. The server
/// keeps the latest as the last use by an agent.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Caller {
    /// The `clientInfo.name` of the MCP client's `initialize`.
    pub client: String,
    pub tool: String,
}

/// The media type of a backup.
const BACKUP_TYPE: &str = "application/vnd.sqlite3";

/// A backup of the user's data, as `GET /api/backup` gave it.
#[derive(Debug, Clone)]
pub struct Backup {
    /// The file name the server suggests, such as `morecode-backup-2026-12-15.db`.
    pub name: String,
    pub bytes: Vec<u8>,
}

/// The file name of a `Content-Disposition: attachment; filename="..."`, when it is a plain one:
/// no folder, nothing hidden.
fn file_name(disposition: &str) -> Option<String> {
    let name = disposition
        .split(';')
        .map(str::trim)
        .find_map(|part| part.strip_prefix("filename="))?
        .trim_matches('"');
    let plain = !name.is_empty()
        && !name.starts_with('.')
        && name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"-_.".contains(&b));
    plain.then(|| name.to_owned())
}

/// A connection to one running server.
pub struct Client {
    info: ServerInfo,
    agent: Agent,
    /// Sent with every call, by `morecode mcp` only.
    caller: Option<Caller>,
}

fn agent() -> Agent {
    Agent::config_builder()
        .http_status_as_error(false)
        // The server is on this machine, and the token must not reach a proxy from the
        // environment.
        .proxy(None)
        .max_redirects(0)
        .timeout_connect(Some(HEALTH))
        .build()
        .into()
}

/// A path of the API from its parts, each percent-encoded: `["drafts", slug]` gives
/// `/api/drafts/{slug}`.
pub fn path(parts: &[&str]) -> String {
    parts.iter().fold("/api".to_owned(), |path, part| {
        format!("{path}/{}", encode(part))
    })
}

fn encode(text: &str) -> String {
    text.bytes()
        .map(|byte| match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                char::from(byte).to_string()
            }
            _ => format!("%{byte:02X}"),
        })
        .collect()
}

impl Client {
    /// The server of this user's data directory, started in the background if it is not
    /// running. Only the `morecode` binary may call this: it starts its own executable.
    pub fn connect() -> Result<Self, Error> {
        let data = server::default_data_dir().map_err(|error| Error::Start(error.to_string()))?;
        match Self::find(&data) {
            Some(client) => Ok(client),
            None => Self::start(&data),
        }
    }

    /// The server running on `data`, if `server.json` names one that answers.
    pub fn find(data: &Path) -> Option<Self> {
        // A file half-written by hand or by another version counts as no server.
        let info = ServerInfo::read(data).ok().flatten()?;
        let client = Self {
            info,
            agent: agent(),
            caller: None,
        };
        client.is_healthy().then_some(client)
    }

    fn is_healthy(&self) -> bool {
        let request = self.request(Method::GET, "/api/health").body(());
        let Ok(request) = request else { return false };
        let request = self
            .agent
            .configure_request(request)
            .timeout_global(Some(HEALTH))
            .build();
        self.agent
            .run(request)
            .is_ok_and(|answer| answer.status() == 200)
    }

    /// Starts `morecode serve` over `data`, detached from this process and its terminal, and
    /// waits until it answers.
    fn start(data: &Path) -> Result<Self, Error> {
        let failed = |what: &str, error: io::Error| Error::Start(format!("{what}: {error}"));
        // As the server would make it: only this user's.
        DirBuilder::new()
            .recursive(true)
            .mode(0o700)
            .create(data)
            .map_err(|error| failed("cannot create the data directory", error))?;
        let (log, from) = open_log(&data.join(LOG_FILE))
            .map_err(|error| failed("cannot open the server's log", error))?;
        let mut child = std::env::current_exe()
            .and_then(|exe| {
                Command::new(exe)
                    .arg("serve")
                    .stdin(Stdio::null())
                    // It prints the token there.
                    .stdout(Stdio::null())
                    .stderr(log)
                    // Out of reach of a Ctrl-C meant for this command.
                    .process_group(0)
                    .spawn()
            })
            .map_err(|error| failed("cannot run morecode serve", error))?;

        let mut deadline = Instant::now() + START;
        let mut exited = false;
        let client = loop {
            if let Some(client) = Self::find(data) {
                break client;
            }
            if !exited && matches!(child.try_wait(), Ok(Some(_))) {
                exited = true;
                deadline = Instant::now() + AFTER_EXIT;
            }
            if Instant::now() >= deadline {
                return Err(Error::Start(said(&data.join(LOG_FILE), from)));
            }
            thread::sleep(Duration::from_millis(50));
        };
        // A long-lived client (MCP) must not keep a zombie of a server that stops later.
        thread::spawn(move || child.wait());
        Ok(client)
    }

    /// The same connection, with `caller` sent with every call. Only `morecode mcp` does this: a
    /// call from the CLI is not an agent's.
    #[must_use]
    pub fn with_caller(mut self, caller: Option<Caller>) -> Self {
        self.caller = caller;
        self
    }

    /// What `server.json` says of this server.
    pub fn info(&self) -> &ServerInfo {
        &self.info
    }

    fn request(&self, method: Method, path: &str) -> ureq::http::request::Builder {
        let request = Request::builder()
            .method(method)
            .uri(format!("{}{path}", self.info.url()))
            .header(header::AUTHORIZATION, format!("Bearer {}", self.info.token));
        match &self.caller {
            // Encoded: a header is visible ASCII, and a client may give any name.
            Some(caller) => request
                .header(CLIENT_HEADER, encode(&caller.client))
                .header(TOOL_HEADER, encode(&caller.tool)),
            None => request,
        }
    }

    fn send(
        &self,
        method: Method,
        path: &str,
        body: Option<&Value>,
    ) -> Result<Response<Body>, Error> {
        let body = body.map(|body| ("application/json", body.to_string().into_bytes()));
        self.send_bytes(method, path, body)
    }

    /// Sends `body`, with its media type, and answers the response if it is a success.
    fn send_bytes(
        &self,
        method: Method,
        path: &str,
        body: Option<(&str, Vec<u8>)>,
    ) -> Result<Response<Body>, Error> {
        let mut request = self.request(method.clone(), path);
        // With no length, ureq sends these chunked even when there is no body, and writes the end
        // of it apart from the headers. A server that has answered by then closes over it, which
        // resets the connection and can lose the answer.
        if body.is_none() && [Method::POST, Method::PUT, Method::PATCH].contains(&method) {
            request = request.header(header::CONTENT_LENGTH, 0);
        }
        let answer = match body {
            Some((media_type, body)) => {
                let request = request
                    .header(header::CONTENT_TYPE, media_type)
                    .header(header::CONTENT_LENGTH, body.len())
                    .body(body)
                    .map_err(connection)?;
                self.agent.run(request)
            }
            None => self.agent.run(request.body(()).map_err(connection)?),
        };
        let answer = answer.map_err(connection)?;
        if answer.status().is_success() {
            return Ok(answer);
        }
        let status = answer.status().as_u16();
        let text = read(answer)?;
        let body: Value = serde_json::from_str(&text).unwrap_or_default();
        Err(Error::Refused {
            status,
            code: body["code"].as_str().unwrap_or("http_error").to_owned(),
            message: body["message"]
                .as_str()
                .map(str::to_owned)
                .unwrap_or_else(|| format!("the server answered {status} {text}")),
        })
    }

    fn call(&self, method: Method, path: &str, body: Option<&Value>) -> Result<Value, Error> {
        let text = read(self.send(method, path, body)?)?;
        if text.trim().is_empty() {
            return Ok(Value::Null);
        }
        serde_json::from_str(&text).map_err(|error| Error::Unexpected(error.to_string()))
    }

    /// `GET path`, with `query` added to it. A route with no body answers `null`.
    pub fn get(&self, path: &str, query: &[(&str, &str)]) -> Result<Value, Error> {
        let query: Vec<String> = query
            .iter()
            .map(|(key, value)| format!("{}={}", encode(key), encode(value)))
            .collect();
        if query.is_empty() {
            self.call(Method::GET, path, None)
        } else {
            self.call(Method::GET, &format!("{path}?{}", query.join("&")), None)
        }
    }

    pub fn post(&self, path: &str, body: &Value) -> Result<Value, Error> {
        self.call(Method::POST, path, Some(body))
    }

    pub fn put(&self, path: &str, body: Option<&Value>) -> Result<Value, Error> {
        self.call(Method::PUT, path, body)
    }

    pub fn patch(&self, path: &str, body: &Value) -> Result<Value, Error> {
        self.call(Method::PATCH, path, Some(body))
    }

    pub fn delete(&self, path: &str) -> Result<Value, Error> {
        self.call(Method::DELETE, path, None)
    }

    /// A backup of all the user's data: the file's bytes and the name the server gives it.
    pub fn backup(&self) -> Result<Backup, Error> {
        let answer = self.send(Method::GET, &path(&["backup"]), None)?;
        let name = answer
            .headers()
            .get(header::CONTENT_DISPOSITION)
            .and_then(|value| value.to_str().ok())
            .and_then(file_name)
            .unwrap_or_else(|| "morecode-backup.db".to_owned());
        let bytes = answer
            .into_body()
            .into_with_config()
            .limit(BODY_LIMIT)
            .read_to_vec()
            .map_err(connection)?;
        if !bytes.starts_with(b"SQLite format 3\0") {
            return Err(Error::Unexpected(
                "the backup is not an SQLite database".to_owned(),
            ));
        }
        Ok(Backup { name, bytes })
    }

    /// Replaces all the user's data with the backup in `bytes`; answers what was restored.
    pub fn restore(&self, bytes: Vec<u8>) -> Result<Value, Error> {
        let answer = self.send_bytes(
            Method::POST,
            &path(&["restore"]),
            Some((BACKUP_TYPE, bytes)),
        )?;
        serde_json::from_str(&read(answer)?).map_err(|error| Error::Unexpected(error.to_string()))
    }

    /// Reads run `id`'s events from the first, calling `each` for every one, and returns the
    /// `finished` event that ends them.
    pub fn follow(&self, id: u64, each: impl FnMut(&Value)) -> Result<Value, Error> {
        let path = path(&["runs", &id.to_string(), "events"]);
        let stream = self.send(Method::GET, &path, None)?;
        events(stream, &format!("run {id}"), each)
    }

    /// Queues a Run or a Submit of `code` and waits for it to end. `queued` is called with the
    /// server's answer (the run's id, to cancel it with), then `each` with every event.
    pub fn judge(
        &self,
        judging: Judging,
        slug: &str,
        code: &str,
        elapsed_seconds: Option<u64>,
        queued: impl FnOnce(&Value),
        mut each: impl FnMut(&Value),
    ) -> Result<Judged, Error> {
        let route = match judging {
            Judging::Run => path(&["runs"]),
            Judging::Submit => path(&["submissions"]),
        };
        let mut body = json!({"slug": slug, "code": code});
        if let Some(seconds) = elapsed_seconds {
            body["elapsed_seconds"] = json!(seconds);
        }
        let answer = self.post(&route, &body)?;
        let id = answer["id"]
            .as_u64()
            .ok_or_else(|| Error::Unexpected(format!("a run with no id: {answer}")))?;
        queued(&answer);
        let mut cases = Vec::new();
        let finished = self.follow(id, |event| {
            if event["event"] == "case" {
                cases.push(event.clone());
            }
            each(event);
        })?;
        Ok(Judged {
            queued: answer,
            cases,
            finished,
        })
    }

    /// Past Runs and Submits with the code that was never run among them, newest first: of `slug`,
    /// or of every problem. At most `limit` in all, 100 when left out, as the routes count. What
    /// was never run is marked `"not_run": true`, and its `id` is one of `/api/not-run`.
    pub fn history(&self, slug: Option<&str>, limit: Option<u32>) -> Result<Value, Error> {
        let limit = limit.unwrap_or(100);
        let count = limit.to_string();
        let mut query = vec![("limit", count.as_str())];
        query.extend(slug.map(|slug| ("slug", slug)));
        let read = |route: &str| match self.get(&path(&[route]), &query)? {
            Value::Array(found) => Ok(found),
            other => Err(Error::Unexpected(format!("no list in {route}: {other}"))),
        };
        let mut found = read("submissions")?;
        for mut one in read("not-run")? {
            one["not_run"] = true.into();
            found.push(one);
        }
        found.sort_by_key(|one| std::cmp::Reverse(one["created_at"].as_i64()));
        found.truncate(limit as usize);
        Ok(found.into())
    }

    /// The topics as the packs spell them, for filters typed in any case. One that no problem
    /// has is left as it is, and so matches nothing.
    pub fn topic_names(&self, wanted: &[String]) -> Result<Vec<String>, Error> {
        if wanted.is_empty() {
            return Ok(Vec::new());
        }
        let problems = self.get(&path(&["problems"]), &[])?;
        let known: Vec<&str> = problems
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|problem| problem["topics"].as_array())
            .flatten()
            .filter_map(Value::as_str)
            .collect();
        Ok(wanted
            .iter()
            .map(|topic| {
                let lower = topic.to_lowercase();
                known
                    .iter()
                    .find(|name| name.to_lowercase() == lower)
                    .map_or_else(|| topic.clone(), |name| (*name).to_owned())
            })
            .collect())
    }
}

/// The server-sent events of `stream`, up to and including `finished`, which is returned.
fn events(stream: Response<Body>, of: &str, mut each: impl FnMut(&Value)) -> Result<Value, Error> {
    let mut lines = BufReader::new(stream.into_body().into_reader()).lines();
    let mut data = String::new();
    loop {
        let Some(line) = lines.next() else {
            return Err(Error::Connection(format!(
                "the events of {of} stopped before it finished"
            )));
        };
        let line = line.map_err(connection)?;
        if let Some(more) = line.strip_prefix("data:") {
            data.push_str(more.strip_prefix(' ').unwrap_or(more));
        } else if line.is_empty() && !data.is_empty() {
            let event: Value = serde_json::from_str(&data)
                .map_err(|error| Error::Unexpected(error.to_string()))?;
            data.clear();
            each(&event);
            if event["event"] == "finished" {
                return Ok(event);
            }
        }
    }
}

fn read(answer: Response<Body>) -> Result<String, Error> {
    answer
        .into_body()
        .into_with_config()
        .limit(BODY_LIMIT)
        .read_to_string()
        .map_err(connection)
}

/// The server's log, to append to, and where what the next server writes will begin.
fn open_log(path: &Path) -> io::Result<(File, u64)> {
    if fs::metadata(path).is_ok_and(|meta| meta.len() > LOG_LIMIT) {
        File::create(path)?;
    }
    let log = OpenOptions::new()
        .append(true)
        .create(true)
        .mode(0o600)
        .open(path)?;
    let from = log.metadata()?.len();
    Ok((log, from))
}

/// What the server that did not come up wrote to its log.
fn said(log: &Path, from: u64) -> String {
    let mut text = String::new();
    if let Ok(mut file) = File::open(log) {
        let _ = file
            .seek(SeekFrom::Start(from))
            .and_then(|_| file.take(4096).read_to_string(&mut text));
    }
    match text.trim() {
        "" => format!("it did not answer; see {}", log.display()),
        said => said.to_owned(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_plain_file_name_is_taken_from_the_server() {
        let name = |text: &str| file_name(text);
        assert_eq!(
            name("attachment; filename=\"morecode-backup-2026-12-15.db\"").as_deref(),
            Some("morecode-backup-2026-12-15.db")
        );
        for other in [
            "attachment",
            "attachment; filename=\"../x.db\"",
            "attachment; filename=\"/etc/x\"",
            "attachment; filename=\".hidden\"",
            "attachment; filename=\"\"",
        ] {
            assert_eq!(name(other), None, "{other}");
        }
    }

    #[test]
    fn a_path_part_cannot_leave_its_place() {
        assert_eq!(path(&["problems"]), "/api/problems");
        assert_eq!(
            path(&["drafts", "../settings?x=1 é"]),
            "/api/drafts/..%2Fsettings%3Fx%3D1%20%C3%A9"
        );
    }
}
