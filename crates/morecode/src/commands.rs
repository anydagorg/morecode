//! What each command does: call the routes, then print the answer for a person or, with
//! `--json`, as the server gave it.

use std::fmt::Display;
use std::io::{self, IsTerminal, Read, Write};
use std::path::{self, Path};
use std::process::ExitCode;
use std::time::{SystemTime, UNIX_EPOCH};

use morecode::cli::{
    Case, Command, Config, Draft, Filters, Listing, Mcp, Pack, QuizCommand, Review, SetCommand,
    StudyCommand, Verdict, WikiCommand,
};
use morecode::client::{self, Client, Judged, Judging, path};
use morecode::files;
use morecode::topics;
use serde_json::{Map, Value, json};

use crate::render;

/// The exit code of a refused or failed request.
pub const FAILED: u8 = 1;
/// The exit code of a submit whose verdict is not Accepted.
const REJECTED: u8 = 2;

/// Why a command stopped.
#[derive(Debug, thiserror::Error)]
pub enum Failure {
    #[error(transparent)]
    Server(#[from] client::Error),

    /// Something wrong on this side: a file, an argument.
    #[error("{0}")]
    Local(String),
}

impl Failure {
    /// As the API writes its errors.
    pub fn to_json(&self) -> Value {
        let code = match self {
            Self::Server(error) => error.code(),
            Self::Local(_) => "invalid_argument",
        };
        json!({"code": code, "message": self.to_string()})
    }
}

/// The choices `words` name by their letters, `A` (0) to `F` (5), in any case: one letter each,
/// in one word or several, with spaces and commas ignored.
fn choices(words: &[String]) -> Result<Vec<u32>, Failure> {
    words
        .iter()
        .flat_map(|word| word.chars())
        .filter(|ch| !ch.is_whitespace() && *ch != ',')
        .map(|ch| match ch.to_ascii_uppercase() {
            letter @ 'A'..='F' => Ok(u32::from(letter) - u32::from('A')),
            _ => Err(Failure::Local(format!(
                "`{ch}` is not a choice: give each by its letter, A to F"
            ))),
        })
        .collect()
}

/// Writes to stdout exactly `text`. A reader that has gone away, as `head` does, ends the command
/// quietly.
pub fn out(text: impl Display) {
    let mut stdout = io::stdout().lock();
    if write!(stdout, "{text}")
        .and_then(|()| stdout.flush())
        .is_err()
    {
        std::process::exit(0);
    }
}

fn line(text: impl Display) {
    out(format_args!("{text}\n"));
}

/// Progress and warnings, which are not part of the answer.
fn note(text: impl Display) {
    let _ = writeln!(io::stderr(), "{text}");
}

struct Session {
    client: Client,
    json: bool,
}

impl Session {
    /// The server's answer as JSON, or the lines `human` makes of it.
    fn show(&self, answer: &Value, human: impl FnOnce(&Value) -> String) {
        if self.json {
            print_json(answer);
        } else {
            line(human(answer));
        }
    }
}

/// Now, in milliseconds since the Unix epoch, as the server writes times.
fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |since| since.as_millis() as i64)
}

/// The subject of a deck a command names: System design when left out, as flashcards are its
/// practice (S7).
fn deck_subject(subject: Option<morecode::cli::Subject>) -> &'static str {
    subject.map_or("system-design", |subject| subject.as_str())
}

fn print_json(value: &Value) {
    line(format_args!("{value:#}"));
}

/// The contents of a file, or of stdin for `-`.
fn code(file: &Path) -> Result<String, Failure> {
    let read = if file == Path::new("-") {
        let mut text = String::new();
        io::stdin().read_to_string(&mut text).map(|_| text)
    } else {
        std::fs::read_to_string(file)
    };
    read.map_err(|error| Failure::Local(format!("cannot read {}: {error}", file.display())))
}

fn argument(name: &str, text: &str) -> Result<Value, Failure> {
    serde_json::from_str(text)
        .map_err(|error| Failure::Local(format!("{name} is not valid JSON: {error}")))
}

/// Does what a command other than `serve`, `doctor` and `mcp` (with no subcommand) asks.
pub fn execute(command: Command, json: bool) -> Result<ExitCode, Failure> {
    // Read before connecting, so a wrong argument starts nothing.
    let prepared = Prepared::of(&command)?;
    let session = Session {
        client: Client::connect()?,
        json,
    };
    let client = &session.client;
    match command {
        Command::Serve { .. } | Command::Doctor | Command::Mcp { command: None } => {
            unreachable!("main handles these")
        }
        Command::Mcp {
            command: Some(Mcp::Setup { agent }),
        } => {
            let agents = client.get(&path(&["agents"]), &[])?;
            session.show(&agents, |it| {
                render::agents(it, agent.map(|agent| agent.id()), now_ms())
            });
        }
        Command::Problems(listing) => problems(&session, listing)?,
        Command::Pick(filters) => {
            let names = client.topic_names(&filters.topic)?;
            let picked = client.get(&path(&["pick"]), &query(&filters, &names))?;
            session.show(&picked, render::picked);
        }
        Command::Show {
            slug,
            hints,
            solution,
            topics,
        } => {
            let problem = client.get(&path(&["problems", &slug]), &[])?;
            session.show(&problem, |it| render::problem(it, hints, solution, topics));
            if hints && problem["hints"].as_array().is_some_and(|it| !it.is_empty()) {
                note_opened(client, &slug, &json!({"what": "hint"}));
            }
            if solution {
                note_opened(client, &slug, &json!({"what": "solution"}));
            }
        }
        Command::Draft(command) => draft(&session, command, prepared)?,
        Command::Lint { file } => lint(&session, &file, &prepared.code())?,
        Command::Fmt { file, write } => format(&session, &file, write, prepared.code())?,
        Command::Run { slug, .. } => {
            return judge(&session, Judging::Run, &slug, &prepared.code(), None);
        }
        Command::Submit { slug, elapsed, .. } => {
            return judge(&session, Judging::Submit, &slug, &prepared.code(), elapsed);
        }
        Command::SolveTimes { slug } => solve_times(&session, &slug)?,
        Command::Cancel { id } => {
            client.delete(&path(&["runs", &id.to_string()]))?;
            session.show(&Value::Null, |_| format!("cancelled run {id}"));
        }
        Command::History {
            slug,
            id,
            not_run,
            limit,
        } => history(&session, slug, id, not_run, limit)?,
        Command::Review { slug, command } => review(&session, slug, command)?,
        Command::Case(command) => cases(&session, command, prepared)?,
        Command::Progress => {
            let progress = client.get(&path(&["progress"]), &[])?;
            session.show(&progress, render::progress);
        }
        Command::Stats => {
            let stats = client.get(&path(&["stats"]), &[])?;
            session.show(&stats, render::stats);
        }
        Command::Today => {
            let today = client.get(&path(&["today"]), &[])?;
            session.show(&today, |it| render::today(it, now_ms()));
        }
        Command::Activity { weeks } => {
            let weeks = weeks.map(|weeks| weeks.to_string());
            let query: Vec<(&str, &str)> = weeks
                .iter()
                .map(|weeks| ("weeks", weeks.as_str()))
                .collect();
            let found = client.get(&path(&["activity"]), &query)?;
            session.show(&found, render::activity);
        }
        Command::Sets => {
            let found = client.get(&path(&["sets"]), &[])?;
            session.show(&found, render::sets);
        }
        Command::Set(command) => sets(&session, command)?,
        Command::Path { subject } => {
            let query: Vec<(&str, &str)> = subject
                .iter()
                .map(|subject| ("subject", subject.as_str()))
                .collect();
            let path = client.get(&path(&["path"]), &query)?;
            session.show(&path, render::path);
        }
        Command::Subjects => {
            let subjects = client.get(&path(&["subjects"]), &[])?;
            session.show(&subjects, render::subjects);
        }
        Command::Decks { subject, due } => {
            let query: Vec<(&str, &str)> = subject
                .iter()
                .map(|subject| ("subject", subject.as_str()))
                .chain(due.then_some(("due", "true")))
                .collect();
            let decks = client.get(&path(&["decks"]), &query)?;
            session.show(&decks, render::decks);
        }
        Command::Deck { topic, subject } => {
            let deck = client.get(&path(&["decks", deck_subject(subject), &topic]), &[])?;
            session.show(&deck, render::deck);
        }
        Command::Study {
            command: Some(StudyCommand::Due { subject }),
            ..
        } => {
            let started = client.post(
                &path(&["card-sessions"]),
                &json!({"subject": deck_subject(subject)}),
            )?;
            session.show(&started, render::card_session);
        }
        Command::Study {
            command: Some(StudyCommand::Show { session: id }),
            ..
        } => {
            let found = client.get(&path(&["card-sessions", &id.to_string()]), &[])?;
            session.show(&found, render::card_session);
        }
        Command::Study {
            command:
                Some(StudyCommand::Answer {
                    session: id,
                    card,
                    verdict,
                }),
            ..
        } => {
            let answer = json!({"card": card, "right": verdict == Verdict::Right});
            let answered = client.post(
                &path(&["card-sessions", &id.to_string(), "answers"]),
                &answer,
            )?;
            session.show(&answered, render::card_answered);
        }
        Command::Study {
            topic: Some(topic),
            subject,
            all,
            part,
            command: None,
        } => {
            let route = path(&["decks", deck_subject(subject), &topic, "sessions"]);
            let mut body = json!({"every_card": all});
            if let Some(part) = part {
                body["part"] = Value::String(part);
            }
            let started = client.post(&route, &body)?;
            session.show(&started, render::card_session);
        }
        Command::Study {
            topic: None,
            command: None,
            ..
        } => unreachable!("clap requires a topic or a subcommand"),
        Command::Quizzes { subject, topic } => {
            let query: Vec<(&str, &str)> = subject
                .iter()
                .map(|it| ("subject", it.as_str()))
                .chain(topic.iter().map(|it| ("topic", it.as_str())))
                .collect();
            let quizzes = client.get(&path(&["quizzes"]), &query)?;
            session.show(&quizzes, render::quizzes);
        }
        Command::Quiz(QuizCommand::Show { slug }) => {
            let quiz = client.get(&path(&["quizzes", &slug]), &[])?;
            session.show(&quiz, render::quiz);
        }
        Command::Quiz(QuizCommand::Check {
            slug,
            number,
            choice,
        }) => {
            let [choice] = choices(&[choice])?[..] else {
                return Err(Failure::Local("give one letter for the choice".to_owned()));
            };
            let body = json!({"number": number, "choice": choice});
            let checked = client.post(&path(&["quizzes", &slug, "check"]), &body)?;
            session.show(&checked, render::quiz_check);
        }
        Command::Quiz(QuizCommand::Take { slug, answers }) => {
            let body = json!({"answers": choices(&answers)?});
            let result = client.post(&path(&["quizzes", &slug, "attempts"]), &body)?;
            session.show(&result, render::quiz_result);
        }
        Command::Star { slug } => {
            let star = client.put(&path(&["stars", &slug]), None)?;
            session.show(&star, |_| format!("starred {slug}"));
        }
        Command::Unstar { slug } => {
            let star = client.delete(&path(&["stars", &slug]))?;
            session.show(&star, |_| format!("unstarred {slug}"));
        }
        Command::Config(command) => config(&session, command)?,
        Command::Backup { file, force } => backup(&session, file.as_deref(), force)?,
        Command::Restore { file, .. } => {
            let restored = client.restore(prepared.backup())?;
            session.show(&restored, |it| render::restored(&file, it));
        }
        Command::Reset { .. } => {
            let reset = client.reset()?;
            session.show(&reset, render::reset);
        }
        Command::Machine => {
            let machine = client.get(&path(&["machine"]), &[])?;
            session.show(&machine, render::machine);
        }
        Command::Wiki {
            command: Some(WikiCommand::Read { slug, undo }),
            ..
        } => {
            let route = path(&["wiki", &slug, "read"]);
            let answer = if undo {
                client.delete(&route)?
            } else {
                client.put(&route, None)?
            };
            session.show(&answer, render::lesson_read);
        }
        Command::Wiki {
            slug: None,
            text,
            subject,
            ..
        } => {
            let query: Vec<(&str, &str)> = text
                .iter()
                .map(|it| ("text", it.as_str()))
                .chain(subject.iter().map(|it| ("subject", it.as_str())))
                .collect();
            let pages = client.get(&path(&["wiki"]), &query)?;
            session.show(&pages, render::wiki);
        }
        Command::Wiki {
            slug: Some(slug), ..
        } => {
            let page = client.get(&path(&["wiki", &slug]), &[])?;
            session.show(&page, |it| render::wiki_page(it, now_ms()));
        }
        Command::New {
            slug,
            title,
            difficulty,
            topics,
        } => {
            let mut new = Map::new();
            new.insert("slug".into(), slug.into());
            new.insert("topics".into(), topics.into());
            if let Some(title) = title {
                new.insert("title".into(), title.into());
            }
            if let Some(difficulty) = difficulty {
                new.insert("difficulty".into(), difficulty.as_str().into());
            }
            let created = client.post(&path(&["problems"]), &new.into())?;
            session.show(&created, render::created);
        }
        Command::Pack(Pack::Check { path: directory }) => {
            // The server may have another working directory.
            let directory = path::absolute(&directory).map_err(|error| {
                Failure::Local(format!("cannot read {}: {error}", directory.display()))
            })?;
            let name = directory.to_str().ok_or_else(|| {
                Failure::Local(format!("{} is not valid UTF-8", directory.display()))
            })?;
            let report = client.post(&path(&["packs", "check"]), &json!({"path": name}))?;
            session.show(&report, |it| render::pack_report(&directory, it));
            if report["valid"] != true {
                return Ok(ExitCode::from(FAILED));
            }
        }
    }
    Ok(ExitCode::SUCCESS)
}

/// What a command reads from this side: its code file, the JSON of a case, or a backup.
#[derive(Default)]
struct Prepared {
    code: Option<String>,
    case: Option<Value>,
    backup: Option<Vec<u8>>,
}

impl Prepared {
    fn of(command: &Command) -> Result<Self, Failure> {
        let mut prepared = Self::default();
        match command {
            Command::Lint { file }
            | Command::Fmt { file, .. }
            | Command::Run { file, .. }
            | Command::Submit { file, .. }
            | Command::Draft(Draft::Set { file, .. }) => prepared.code = Some(code(file)?),
            Command::Case(Case::Add {
                input, expected, ..
            }) => {
                let input = argument("--input", input)?;
                if !input.is_array() {
                    return Err(Failure::Local(
                        "--input is a JSON array with one value per parameter".to_owned(),
                    ));
                }
                let mut case = Map::new();
                case.insert("input".into(), input);
                if let Some(expected) = expected {
                    case.insert("expected".into(), argument("--expected", expected)?);
                }
                prepared.case = Some(case.into());
            }
            Command::Backup {
                file: Some(file),
                force: false,
            } if file != Path::new("-") && file.exists() => {
                return Err(Failure::Local(format!(
                    "{} is there already; add --force to replace it",
                    file.display()
                )));
            }
            Command::Restore { file, yes } => {
                let stdin = file == Path::new("-");
                if !yes {
                    confirm_restore(stdin)?;
                }
                prepared.backup = Some(bytes(file)?);
            }
            Command::Reset { yes: false } => confirm_reset()?,
            _ => {}
        }
        Ok(prepared)
    }

    fn code(self) -> String {
        self.code.expect("read for every command that takes code")
    }

    fn backup(self) -> Vec<u8> {
        self.backup.expect("read for restore")
    }
}

/// The bytes of a file, or of stdin for `-`.
fn bytes(file: &Path) -> Result<Vec<u8>, Failure> {
    let read = if file == Path::new("-") {
        let mut bytes = Vec::new();
        io::stdin().read_to_end(&mut bytes).map(|_| bytes)
    } else {
        std::fs::read(file)
    };
    read.map_err(|error| Failure::Local(format!("cannot read {}: {error}", file.display())))
}

/// Asks on the terminal whether to replace all the data. Without one to ask on, or when stdin is
/// the backup, the answer is no.
fn confirm_restore(stdin_is_backup: bool) -> Result<(), Failure> {
    let refused = |why: &str| {
        Failure::Local(format!(
            "a restore replaces all your data, and {why}; add --yes to go on"
        ))
    };
    if stdin_is_backup {
        return Err(refused(
            "the backup comes on standard input, so there is no asking",
        ));
    }
    if !io::stdin().is_terminal() {
        return Err(refused("standard input is not a terminal to ask on"));
    }
    let _ = write!(
        io::stderr(),
        "This replaces all your progress, history, drafts, stars, cases, review dates and \
         settings with the backup's. Your data as it is now is copied first. Go on? [y/N] "
    );
    let mut answer = String::new();
    io::stdin()
        .read_line(&mut answer)
        .map_err(|error| Failure::Local(format!("cannot read the answer: {error}")))?;
    match answer.trim().to_lowercase().as_str() {
        "y" | "yes" => Ok(()),
        _ => Err(Failure::Local("nothing was restored".to_owned())),
    }
}

/// Asks on the terminal to type `RESET` before all the progress is cleared. Without a terminal to
/// ask on, the answer is no.
fn confirm_reset() -> Result<(), Failure> {
    if !io::stdin().is_terminal() {
        return Err(Failure::Local(
            "a reset clears all your progress, and standard input is not a terminal to ask on; \
             add --yes to go on"
                .to_owned(),
        ));
    }
    let _ = write!(
        io::stderr(),
        "This clears all your solutions, submissions, drafts, reviews and dates, stars, cases and \
         read marks. Your settings stay, and your data as it is now is copied first. \
         Type RESET to go on: "
    );
    let mut answer = String::new();
    io::stdin()
        .read_line(&mut answer)
        .map_err(|error| Failure::Local(format!("cannot read the answer: {error}")))?;
    if answer.trim() == "RESET" {
        Ok(())
    } else {
        Err(Failure::Local("nothing was reset".to_owned()))
    }
}

/// Writes a backup to `file` (stdout for `-`), or to the name the server gives it here.
fn backup(session: &Session, file: Option<&Path>, force: bool) -> Result<(), Failure> {
    let backup = session.client.backup()?;
    if file == Some(Path::new("-")) {
        let mut stdout = io::stdout().lock();
        return stdout
            .write_all(&backup.bytes)
            .and_then(|()| stdout.flush())
            .map_err(|error| Failure::Local(format!("cannot write the backup: {error}")));
    }
    let file = file.map_or_else(|| Path::new(&backup.name).to_owned(), Path::to_owned);
    files::write_new(&file, &backup.bytes, force).map_err(|error| match error.kind() {
        io::ErrorKind::AlreadyExists => Failure::Local(format!(
            "{} is there already; add --force to replace it",
            file.display()
        )),
        _ => Failure::Local(format!("cannot write {}: {error}", file.display())),
    })?;
    let written = json!({"path": file.display().to_string(), "bytes": backup.bytes.len()});
    session.show(&written, |_| {
        format!(
            "backed up your data to {} ({})",
            file.display(),
            render::megabytes(backup.bytes.len() as u64)
        )
    });
    Ok(())
}

/// The query of `filters`, whose topics the server calls `topics`.
fn query<'a>(filters: &'a Filters, topics: &'a [String]) -> Vec<(&'a str, &'a str)> {
    let mut query: Vec<(&str, &str)> = Vec::new();
    if let Some(text) = &filters.text {
        query.push(("text", text));
    }
    query.extend(
        filters
            .difficulty
            .iter()
            .map(|it| ("difficulty", it.as_str())),
    );
    query.extend(topics.iter().map(|it| ("topic", it.as_str())));
    query.extend(filters.status.iter().map(|it| ("status", it.as_str())));
    if filters.starred {
        query.push(("starred", "true"));
    }
    if let Some(set) = &filters.set {
        query.push(("set", set));
    }
    query
}

fn problems(session: &Session, listing: Listing) -> Result<(), Failure> {
    let Listing {
        filters,
        sort,
        topics,
    } = listing;
    let names = session.client.topic_names(&filters.topic)?;
    let mut query = query(&filters, &names);
    if let Some(sort) = sort {
        query.push(("sort", sort.as_str()));
    }
    let found = session.client.get(&path(&["problems"]), &query)?;
    session.show(&found, |it| render::problems(it, topics));
    Ok(())
}

fn sets(session: &Session, command: SetCommand) -> Result<(), Failure> {
    let client = &session.client;
    match command {
        SetCommand::Show { id, topics } => {
            let set = topics::read_set(client, &id, topics || session.json)?;
            session.show(&set, |it| render::set(it, topics));
        }
    }
    Ok(())
}

fn draft(session: &Session, command: Draft, prepared: Prepared) -> Result<(), Failure> {
    let client = &session.client;
    match command {
        Draft::Get { slug } => {
            let draft = client.get(&path(&["drafts", &slug]), &[])?;
            if session.json {
                print_json(&draft);
            } else {
                // The code exactly, so that redirecting it gives the file back.
                out(draft["code"].as_str().unwrap_or_default());
            }
        }
        Draft::Set { slug, .. } => {
            let body = json!({"code": prepared.code()});
            let draft = client.put(&path(&["drafts", &slug]), Some(&body))?;
            session.show(&draft, |_| format!("saved the draft of {slug}"));
        }
        Draft::Reset { slug } => {
            let draft = client.delete(&path(&["drafts", &slug]))?;
            session.show(&draft, |_| format!("{slug} is back to its starter code"));
        }
    }
    Ok(())
}

/// How long each accepted submission of a problem took, oldest first, with the best.
fn solve_times(session: &Session, slug: &str) -> Result<(), Failure> {
    let found = session
        .client
        .get(&path(&["problems", slug, "solve-times"]), &[])?;
    session.show(&found, |it| render::solve_times(it, now_ms()));
    Ok(())
}

fn lint(session: &Session, file: &Path, code: &str) -> Result<(), Failure> {
    let answer = session
        .client
        .post(&path(&["lint"]), &json!({"code": code}))?;
    let name = if file == Path::new("-") {
        "<stdin>".to_owned()
    } else {
        file.display().to_string()
    };
    session.show(&answer, |it| render::diagnostics(it, &name, code));
    Ok(())
}

fn format(session: &Session, file: &Path, write: bool, code: String) -> Result<(), Failure> {
    let answer = session
        .client
        .post(&path(&["format"]), &json!({"code": code}))?;
    let formatted = answer["code"]
        .as_str()
        .ok_or_else(|| client::Error::Unexpected(format!("no formatted code: {answer}")))?;
    let write = write && file != Path::new("-");
    if write {
        std::fs::write(file, formatted)
            .map_err(|error| Failure::Local(format!("cannot write {}: {error}", file.display())))?;
    }
    if session.json {
        print_json(&answer);
    } else if write {
        line(format_args!("formatted {}", file.display()));
    } else {
        out(formatted);
    }
    Ok(())
}

/// Runs or submits, showing each case as it ends on stderr and the result on stdout.
fn judge(
    session: &Session,
    judging: Judging,
    slug: &str,
    code: &str,
    elapsed_seconds: Option<u64>,
) -> Result<ExitCode, Failure> {
    let client = &session.client;
    // For the parameters' names, and what a failing case has to say.
    let problem = client.get(&path(&["problems", slug]), &[])?;
    let quiet = session.json;
    let terminal = io::stderr().is_terminal();
    let mut total = 0;
    let judged = client.judge(
        judging,
        slug,
        code,
        elapsed_seconds,
        |queued| {
            total = queued["total"].as_u64().unwrap_or(0);
            if quiet {
                return;
            }
            let id = &queued["id"];
            note(format_args!("run {id} (morecode cancel {id} stops it)"));
            for skipped in queued["skipped"].as_array().into_iter().flatten() {
                note(format_args!(
                    "your case #{} was left out: {}",
                    skipped["id"],
                    skipped["reason"].as_str().unwrap_or("it no longer fits")
                ));
            }
        },
        |event| {
            if quiet {
                return;
            }
            match event["event"].as_str() {
                // Position 0 is next, and is sent for a run that starts at once too.
                Some("queued") if event["position"].as_u64() > Some(0) => note(format_args!(
                    "waiting for a worker, {} ahead",
                    event["position"]
                )),
                // Not worth a line of a log: it is gone in a moment.
                Some("step") if terminal => {
                    if let Some(step) = event["step"].as_str().and_then(render::step) {
                        let _ = write!(io::stderr(), "\r\x1b[K{step}");
                    }
                }
                Some("case") => {
                    let case = render::case_progress(event);
                    if terminal {
                        // One line that follows the run.
                        let _ = write!(io::stderr(), "\r\x1b[K{case}");
                    } else {
                        note(case);
                    }
                }
                Some("finished") if terminal => {
                    let _ = write!(io::stderr(), "\r\x1b[K");
                }
                _ => {}
            }
        },
    )?;

    let verdict = judged.finished["verdict"].as_str().unwrap_or_default();
    if session.json {
        let Judged {
            queued,
            cases,
            finished,
        } = &judged;
        let mut result = queued.clone();
        result["cases"] = cases.clone().into();
        result["finished"] = finished.clone();
        print_json(&result);
    } else {
        // The CLI's time is the one it was given, and only an accepted Submit shows it.
        let spent = elapsed_seconds
            .filter(|seconds| *seconds > 0 && judging == Judging::Submit && verdict == "accepted");
        line(render::result(slug, &problem, &judged, spent));
        if let Some(error) = judged.finished["record_error"].as_str() {
            note(format_args!("this run is not in the history: {error}"));
        }
    }
    Ok(match (judging, verdict) {
        (_, "accepted") => ExitCode::SUCCESS,
        (Judging::Submit, _) => ExitCode::from(REJECTED),
        // A Run that was judged did what was asked, whatever it found.
        (Judging::Run, "cancelled" | "internal_error") => ExitCode::from(FAILED),
        (Judging::Run, _) => ExitCode::SUCCESS,
    })
}

/// Tells the review queue that the user opened something that can give the problem away. It is not
/// what the command was for, so a failure says nothing.
fn note_opened(client: &Client, slug: &str, what: &Value) {
    let _ = client.post(&path(&["reviews", slug, "opened"]), what);
}

fn review(session: &Session, slug: Option<String>, command: Option<Review>) -> Result<(), Failure> {
    let client = &session.client;
    match (command, slug) {
        (Some(Review::Set { slug, date }), _) => {
            let body = json!({"date": date});
            let review = client.put(&path(&["reviews", &slug]), Some(&body))?;
            session.show(&review, |it| render::review(it, now_ms()));
        }
        (Some(Review::Start { slug }), _) => {
            let started = client.post(&path(&["reviews", &slug, "start"]), &Value::Null)?;
            session.show(&started, |it| render::review_started(it, now_ms()));
        }
        (None, Some(slug)) => {
            let review = client.get(&path(&["reviews", &slug]), &[])?;
            session.show(&review, |it| render::review(it, now_ms()));
        }
        (None, None) => {
            let reviews = client.get(&path(&["reviews"]), &[])?;
            session.show(&reviews, render::reviews);
        }
    }
    Ok(())
}

fn history(
    session: &Session,
    slug: Option<String>,
    id: Option<i64>,
    not_run: Option<i64>,
    limit: Option<u32>,
) -> Result<(), Failure> {
    let client = &session.client;
    if let Some(id) = id {
        let submission = client.get(&path(&["submissions", &id.to_string()]), &[])?;
        // A problem that has left its pack keeps its history, without parameter names.
        let slug = submission["slug"].as_str().unwrap_or_default();
        let problem = client
            .get(&path(&["problems", slug]), &[])
            .unwrap_or_default();
        session.show(&submission, |it| render::submission(it, &problem));
        note_opened(
            client,
            slug,
            &json!({"what": "submission", "submission": id}),
        );
        return Ok(());
    }
    if let Some(id) = not_run {
        let code = client.get(&path(&["not-run", &id.to_string()]), &[])?;
        session.show(&code, |it| render::not_run(it, now_ms()));
        let slug = code["slug"].as_str().unwrap_or_default();
        note_opened(client, slug, &json!({"what": "submission", "not_run": id}));
        return Ok(());
    }
    let found = client.history(slug.as_deref(), limit)?;
    session.show(&found, |it| render::history(it, now_ms()));
    Ok(())
}

fn cases(session: &Session, command: Case, prepared: Prepared) -> Result<(), Failure> {
    let client = &session.client;
    match command {
        Case::List { slug } => {
            let found = client.get(&path(&["problems", &slug, "cases"]), &[])?;
            let problem = client.get(&path(&["problems", &slug]), &[])?;
            session.show(&found, |it| render::cases(it, &problem));
        }
        Case::Add { slug, .. } => {
            let body = prepared.case.expect("read for `case add`");
            let added = client.post(&path(&["problems", &slug, "cases"]), &body)?;
            session.show(&added, |it| format!("added case #{}", it["id"]));
        }
        Case::Keep {
            slug,
            number,
            submission,
        } => {
            let submission = match submission {
                Some(id) => id,
                None => client.get(&path(&["submissions"]), &[("slug", &slug), ("limit", "1")])?[0]
                    ["id"]
                    .as_i64()
                    .ok_or_else(|| {
                        Failure::Local(format!("there is no run of `{slug}` to keep a case from"))
                    })?,
            };
            let kept = client
                .post(
                    &path(&["problems", &slug, "cases"]),
                    &json!({"submission": submission, "index": number - 1}),
                )
                .map_err(|error| renumbered(error, number, submission))?;
            session.show(&kept, |it| format!("kept as case #{}", it["id"]));
        }
        Case::Rm { slug, id } => {
            client.delete(&path(&["problems", &slug, "cases", &id.to_string()]))?;
            session.show(&Value::Null, |_| format!("deleted case #{id}"));
        }
    }
    Ok(())
}

/// The server counts a run's cases from 0; a person, and this command, from 1.
fn renumbered(error: client::Error, number: u32, run: i64) -> client::Error {
    let client::Error::Refused {
        status,
        code,
        message,
    } = error
    else {
        return error;
    };
    let message = match code.as_str() {
        "unknown_case" => format!("run #{run} has no case {number}"),
        "case_passed" => format!("case {number} of run #{run} passed: only a failing one is kept"),
        "case_without_input" => {
            format!("case {number} of run #{run} was recorded without its input")
        }
        _ => message,
    };
    client::Error::Refused {
        status,
        code,
        message,
    }
}

fn config(session: &Session, command: Config) -> Result<(), Failure> {
    let client = &session.client;
    match command {
        Config::Get { key: None } => {
            let settings = client.get(&path(&["settings"]), &[])?;
            session.show(&settings, render::settings);
        }
        Config::Get { key: Some(key) } => {
            let settings = client.get(&path(&["settings"]), &[])?;
            let value = settings
                .get(&key)
                .ok_or_else(|| Failure::Local(format!("there is no setting `{key}`")))?;
            session.show(value, render::setting);
        }
        Config::Set { key, value } => {
            // The server says what is allowed; a theme is a name even when it reads as JSON.
            let value = match (key.as_str(), value.as_str()) {
                ("blind" | "remember_place" | "timer_on_typing", "on") => Value::Bool(true),
                ("blind" | "remember_place" | "timer_on_typing", "off") => Value::Bool(false),
                ("theme" | "primary", _) => Value::String(value),
                // Subjects, as one word or several with commas; `none` unfolds every section.
                ("folded_sections", "none") => Value::Array(Vec::new()),
                // Decks or topics, as `<subject>/<topic>`, one or several with commas; `none` folds
                // them all.
                ("open_decks" | "open_topics", "none") => Value::Array(Vec::new()),
                ("open_decks" | "open_topics", list) if !list.starts_with('[') => Value::Array(
                    list.split(',')
                        .map(|one| Value::String(one.trim().to_owned()))
                        .collect(),
                ),
                ("folded_sections", list) if !list.starts_with('[') => Value::Array(
                    list.split(',')
                        .map(|one| Value::String(one.trim().to_owned()))
                        .collect(),
                ),
                _ => serde_json::from_str(&value).unwrap_or(Value::String(value)),
            };
            let mut change = Map::new();
            change.insert(key.clone(), value);
            let settings = client.patch(&path(&["settings"]), &change.into())?;
            session.show(&settings, |it| {
                format!("{key} = {}", render::setting(&it[&key]))
            });
        }
    }
    Ok(())
}
