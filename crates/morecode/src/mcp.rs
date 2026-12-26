//! The MCP server (`morecode mcp`), over stdio. Every tool calls an HTTP route through
//! [`crate::client`]; none reads the store. Tools answer with JSON text, and a refusal with the
//! API's `{code, message}` marked as an error.
//!
//! A run's cases are counted from 0, as the API counts them (the CLI shows them from 1): the
//! `index` a tool reports is the `index` that `add_test_case` takes.

mod shape;

use std::error::Error;
use std::path;

use rmcp::handler::server::wrapper::Parameters;
use rmcp::model::{CallToolResult, ContentBlock};
use rmcp::schemars::{self, JsonSchema};
use rmcp::service::RequestContext;
use rmcp::{RoleServer, ServiceExt, tool, tool_handler, tool_router};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use tokio::sync::oneshot;

use crate::client::{self, Caller, Client, Judging, path};
use crate::files;
use crate::topics;
use crate::visuals::page_markdown;

/// The name of every tool the server offers, from the same list it serves.
pub fn tools() -> Vec<String> {
    Server::tool_router()
        .list_all()
        .into_iter()
        .map(|tool| tool.name.into_owned())
        .collect()
}

/// Serves MCP on stdin and stdout until the client closes them. Only the `morecode` binary may
/// call this: a tool starts `serve` from its own executable when it is not running.
pub fn serve() -> Result<(), Box<dyn Error>> {
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()?;
    let served = runtime.block_on(async {
        let service = Server.serve(rmcp::transport::io::stdio_pipes()).await?;
        service.waiting().await?;
        Ok(())
    });
    // A call still waiting for a verdict must not keep the process after its client has gone.
    runtime.shutdown_background();
    served
}

tokio::task_local! {
    /// The MCP client and the tool of the call being answered, sent with each route it calls.
    static CALLER: Caller;
}

/// The name of a client that gave none in its `initialize`.
const UNNAMED: &str = "unknown";

/// The caller of the tool call being answered, if any: a task spawned from it has none unless it
/// is given it with [`CALLER`]'s `scope`.
fn caller() -> Option<Caller> {
    CALLER.try_with(Caller::clone).ok()
}

/// Runs `work` with the server, off the async runtime: the client blocks. Each call finds the
/// server again, so one that was restarted (or stopped, and is started again) is no matter.
async fn blocking<T: Send + 'static>(
    work: impl FnOnce(&Client) -> Result<T, client::Error> + Send + 'static,
) -> Result<T, client::Error> {
    let caller = caller();
    tokio::task::spawn_blocking(move || work(&Client::connect()?.with_caller(caller)))
        .await
        .unwrap_or_else(|panic| Err(client::Error::Unexpected(panic.to_string())))
}

fn answer(value: &Value) -> CallToolResult {
    CallToolResult::success(vec![ContentBlock::text(value.to_string())])
}

fn refusal(code: &str, message: impl ToString) -> CallToolResult {
    let body = json!({"code": code, "message": message.to_string()});
    CallToolResult::error(vec![ContentBlock::text(body.to_string())])
}

fn reply(result: Result<Value, client::Error>) -> CallToolResult {
    match result {
        Ok(value) => answer(&value),
        Err(error) => refusal(error.code(), &error),
    }
}

/// One route's answer.
async fn call(
    work: impl FnOnce(&Client) -> Result<Value, client::Error> + Send + 'static,
) -> CallToolResult {
    reply(blocking(work).await)
}

/// One route's answer, without the topics of the problems in it that are hidden.
async fn call_hiding(
    work: impl FnOnce(&Client) -> Result<Value, client::Error> + Send + 'static,
) -> CallToolResult {
    call(move |client| {
        let mut answer = work(client)?;
        topics::hide_all(&mut answer);
        Ok(answer)
    })
    .await
}

/// Queues a Run or a Submit and waits for its verdict. A client that cancels the call cancels the
/// run too.
async fn judge(
    judging: Judging,
    slug: String,
    code: String,
    elapsed_seconds: Option<u64>,
    context: RequestContext<RoleServer>,
) -> CallToolResult {
    let (queued, id) = oneshot::channel();
    let work = blocking(move |client| {
        let started = |answer: &Value| {
            let _ = queued.send(answer["id"].as_u64());
        };
        client.judge(judging, &slug, &code, elapsed_seconds, started, |_| {})
    });
    // A task of its own, so it goes on while the cancellation is watched: it keeps the caller.
    let mut judged = match caller() {
        Some(caller) => tokio::spawn(CALLER.scope(caller, work)),
        None => tokio::spawn(work),
    };
    let judged = tokio::select! {
        judged = &mut judged => judged,
        () = context.ct.cancelled() => {
            // No id: the run was refused, and there is nothing to stop.
            if let Ok(Some(id)) = id.await {
                let run = path(&["runs", &id.to_string()]);
                // It may have just ended.
                let _ = blocking(move |client| client.delete(&run)).await;
            }
            judged.await
        }
    };
    let submit = judging == Judging::Submit;
    reply(
        judged
            .unwrap_or_else(|panic| Err(client::Error::Unexpected(panic.to_string())))
            .map(|it| shape::judged(&it.queued, it.cases, it.finished, submit)),
    )
}

#[derive(Deserialize, Serialize, JsonSchema, Clone, Copy)]
#[serde(rename_all = "lowercase")]
enum Difficulty {
    Easy,
    Medium,
    Hard,
}

#[derive(Deserialize, Serialize, JsonSchema, Clone, Copy)]
#[serde(rename_all = "lowercase")]
enum Status {
    /// Not started.
    Todo,
    Attempted,
    Solved,
}

#[derive(Deserialize, Serialize, JsonSchema, Clone, Copy)]
#[serde(rename_all = "lowercase")]
enum Sort {
    Pack,
    Title,
    Difficulty,
    /// The order of `set`.
    Set,
    /// The learning path's order, as `get_path` has the topics.
    Path,
}

/// What a pack teaches, as `list_subjects` names it.
#[derive(Deserialize, Serialize, JsonSchema, Clone, Copy)]
#[serde(rename_all = "kebab-case")]
enum Subject {
    Algorithms,
    SystemDesign,
    DataEngineering,
    MachineLearning,
}

/// An enum above as the query writes it.
fn word(value: impl Serialize) -> String {
    match serde_json::to_value(value) {
        Ok(Value::String(word)) => word,
        _ => unreachable!("a unit variant is a string"),
    }
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Filters {
    /// Words of the title, or part of the slug.
    text: Option<String>,
    /// Any of these.
    #[serde(default)]
    difficulty: Vec<Difficulty>,
    /// Any of these topics, in any case, such as `Sliding Window`, whether a problem's main topic or
    /// another of its topics.
    #[serde(default)]
    topics: Vec<String>,
    /// Any of these. Unsolved is `["todo", "attempted"]`.
    #[serde(default)]
    status: Vec<Status>,
    /// Only the starred ones.
    #[serde(default)]
    starred: bool,
    /// Only a set's problems, by its id from `list_sets`.
    set: Option<String>,
    /// The set's order with `set`, else the pack's own order, when left out; the easiest first,
    /// then by title, while the user hides topics (the setting `blind`).
    sort: Option<Sort>,
    /// Include the topics of the problems whose topics are hidden. They give the approach away:
    /// ask only when wanted.
    #[serde(default)]
    show_topics: bool,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct PickFrom {
    /// Words of the title, or part of the slug.
    text: Option<String>,
    /// Any of these.
    #[serde(default)]
    difficulty: Vec<Difficulty>,
    /// Any of these topics, in any case, as `list_problems` takes them.
    #[serde(default)]
    topics: Vec<String>,
    /// Any of these; a solved problem is never picked.
    #[serde(default)]
    status: Vec<Status>,
    /// Only the starred ones.
    #[serde(default)]
    starred: bool,
    /// Only a set's problems, by its id from `list_sets`.
    set: Option<String>,
}

impl PickFrom {
    /// The filters as the routes take them.
    fn query(self, client: &Client) -> Result<Vec<(&'static str, String)>, client::Error> {
        let mut query = Vec::new();
        query.extend(self.text.map(|it| ("text", it)));
        query.extend(
            self.difficulty
                .into_iter()
                .map(|it| ("difficulty", word(it))),
        );
        let topics = client.topic_names(&self.topics)?;
        query.extend(topics.into_iter().map(|it| ("topic", it)));
        query.extend(self.status.into_iter().map(|it| ("status", word(it))));
        if self.starred {
            query.push(("starred", "true".to_owned()));
        }
        query.extend(self.set.map(|it| ("set", it)));
        Ok(query)
    }
}

/// `query` as the client sends it.
fn borrowed<'a>(query: &'a [(&'a str, String)]) -> Vec<(&'a str, &'a str)> {
    query
        .iter()
        .map(|(key, value)| (*key, value.as_str()))
        .collect()
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct WikiFilter {
    /// Words of the topic and the title, or part of the slug.
    text: Option<String>,
    /// The subject whose pages to list; `algorithms` when left out.
    subject: Option<Subject>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct PathOf {
    /// The subject whose path to see; `algorithms` when left out.
    subject: Option<Subject>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct DecksOf {
    /// Only this subject's decks; every subject's when left out.
    subject: Option<Subject>,
    /// Only the decks with a card due.
    #[serde(default)]
    due: bool,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct DeckOf {
    /// The topic as a slug, as `list_decks` gives it, such as `caching`.
    topic: String,
    /// The deck's subject; `system-design` when left out.
    subject: Option<Subject>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct StudyDeck {
    /// The topic as a slug, as `list_decks` gives it, such as `caching`.
    topic: String,
    /// The deck's subject; `system-design` when left out.
    subject: Option<Subject>,
    /// Every card of the deck (or of `part`); only the due ones when left out (refused with
    /// `nothing_due` when none is).
    #[serde(default)]
    every_card: bool,
    /// Only the cards of this lesson part, a wiki page's slug as the deck's `parts` give it, such
    /// as `networking`; the whole deck when left out.
    part: Option<String>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct StudyDue {
    /// The section's subject; `system-design` when left out.
    subject: Option<Subject>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct CardSessionId {
    /// The session's `id`, as `start_card_session` gives it.
    session: i64,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct CardAnswer {
    /// The session's `id`, as `start_card_session` gives it.
    session: i64,
    /// The card's `id`: one the session has `left`, usually its `next`.
    card: String,
    /// Whether the user got it right, as they say: never judge it for them.
    right: bool,
}

/// A deck's subject: System design when left out, as flashcards are its practice.
fn deck_subject(subject: Option<Subject>) -> String {
    subject.map_or_else(|| "system-design".to_owned(), word)
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Page {
    /// The wiki page, such as `sliding-window`.
    slug: String,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct MarkRead {
    /// The wiki page, such as `sliding-window`.
    slug: String,
    /// `false` takes the page's read mark away; `true` when left out.
    read: Option<bool>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct QuizFilter {
    /// Only this subject's quizzes; every subject's when left out.
    subject: Option<Subject>,
    /// Only the quizzes on this topic, named in any case, such as `Caching`.
    topic: Option<String>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Quiz {
    /// The quiz, such as `choosing-a-cache`.
    slug: String,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct QuizAnswer {
    /// The quiz, such as `choosing-a-cache`.
    slug: String,
    /// The question, from 1.
    number: u32,
    /// The choice picked: its index in the question's `choices`, from 0.
    choice: u32,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct QuizAttempt {
    /// The quiz, such as `choosing-a-cache`.
    slug: String,
    /// One per question, in order: the index of the choice picked in its `choices`, from 0.
    answers: Vec<u32>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Slug {
    /// The problem, such as `two-sum`.
    slug: String,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Read {
    /// The problem, such as `two-sum`.
    slug: String,
    /// Include the hints. They give the approach away: ask only when wanted.
    #[serde(default)]
    hints: bool,
    /// Include the solution article. It spoils the problem: ask only when wanted.
    #[serde(default)]
    solution: bool,
    /// Include the topics and the wiki pages even when they are hidden (`topics_hidden`). They
    /// give the approach away: ask only when wanted.
    #[serde(default)]
    show_topics: bool,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Solution {
    /// The problem, such as `two-sum`.
    slug: String,
    /// The whole Python file: the class of the problem's signature with its method (a design
    /// problem's class with its constructor and the `design` methods; a round trip's with its
    /// two methods).
    code: String,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct SubmitSolution {
    /// The problem, such as `two-sum`.
    slug: String,
    /// The whole Python file, as `run_code` takes it.
    code: String,
    /// The workspace timer's elapsed seconds. Kept only when the submission is accepted.
    elapsed_seconds: Option<u64>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Code {
    /// Python source.
    code: String,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Run {
    /// The `id` a run answers with.
    id: u64,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct ActivityWeeks {
    /// How many weeks back, 1 to 53; 16 when left out.
    weeks: Option<u32>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct History {
    /// Only this problem's.
    slug: Option<String>,
    /// The newest this many; 100 when left out.
    limit: Option<u32>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Submission {
    /// The `id` in `list_submissions`, or `finished.submission` of a run.
    id: i64,
    /// True for an entry that `list_submissions` marks `not_run`: code that was never run.
    #[serde(default)]
    not_run: bool,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct ReviewFilter {
    /// Only this problem's review, whether it has a date or not.
    slug: Option<String>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct ReviewDate {
    /// The problem, such as `two-sum`.
    slug: String,
    /// Days from today such as `3d`, a day such as `2027-01-04`, `never`, or `auto` to go back to
    /// what MoreCode works out.
    date: String,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct NewCase {
    /// The problem, such as `two-sum`.
    slug: String,
    /// To type a case in: one JSON value per parameter, in the signature's order (a design
    /// problem's last one is `calls`, a list of calls such as `[["push", 1], ["getMin"]]`).
    input: Option<Vec<Value>>,
    /// The right answer for `input`; left out, a Run asks the reference solution.
    expected: Option<Value>,
    /// To keep a failing case instead: the recorded run it is in (`finished.submission`).
    submission: Option<i64>,
    /// With `submission`: that case's `index`, counted from 0.
    index: Option<u32>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct OwnCase {
    /// The problem, such as `two-sum`.
    slug: String,
    /// The `id` in `list_test_cases`.
    id: i64,
}

#[derive(Deserialize, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct SettingsUpdate {
    /// `system`, or the name of a theme.
    #[serde(skip_serializing_if = "Option::is_none")]
    theme: Option<String>,
    /// The colour of the main buttons, progress and the open tab: `green`, `blue`, `purple`,
    /// `rose` or `graphite`.
    #[serde(skip_serializing_if = "Option::is_none")]
    primary: Option<String>,
    /// The size of the text in the code editor, in pixels: from 10 to 28.
    #[serde(skip_serializing_if = "Option::is_none")]
    code_size_px: Option<u32>,
    /// The size of all other text in the app, in percent: 90, 100, 110, 125 or 150.
    #[serde(skip_serializing_if = "Option::is_none")]
    app_text_percent: Option<u32>,
    /// Hide a problem's topics until the user has solved it, everywhere: in the app, the command
    /// line and these tools.
    #[serde(skip_serializing_if = "Option::is_none")]
    blind: Option<bool>,
    /// Open the app where the user left off after a restart: the list's set and filters, the
    /// lesson and the open problem. Off, it keeps none and opens on the list.
    #[serde(skip_serializing_if = "Option::is_none")]
    remember_place: Option<bool>,
    /// Start the solve timer on the first change to the code of a problem, when it is not already
    /// running or paused. Off, it starts only from its button.
    #[serde(skip_serializing_if = "Option::is_none")]
    timer_on_typing: Option<bool>,
    /// The decks of Cards & quizzes to keep open into their lesson parts, each as `<subject>/<topic
    /// slug>` (`system-design/foundations`), replacing the list; `[]` folds every one.
    #[serde(skip_serializing_if = "Option::is_none")]
    open_decks: Option<Vec<String>>,
    /// The topics of Learn to keep open into their lesson parts, each as `<subject>/<topic slug>`
    /// (`system-design/foundations`), replacing the list; `[]` folds every one.
    #[serde(skip_serializing_if = "Option::is_none")]
    open_topics: Option<Vec<String>>,
}

#[derive(Deserialize, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct NewProblem {
    /// Lowercase words joined by hyphens; it names the problem everywhere.
    slug: String,
    /// Made from the slug when left out.
    #[serde(skip_serializing_if = "Option::is_none")]
    title: Option<String>,
    /// `easy` when left out.
    #[serde(skip_serializing_if = "Option::is_none")]
    difficulty: Option<Difficulty>,
    /// The main topic first; each once.
    #[serde(default)]
    topics: Vec<String>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct BackupFile {
    /// The backup file; a relative path is taken from where this MCP server runs.
    path: String,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct ResetConfirmation {
    /// Must be exactly `RESET`; anything else changes nothing.
    confirm: String,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Pack {
    /// The pack's directory; a relative one is taken from where this MCP server runs.
    path: String,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct ReadSet {
    /// The `id` in `list_sets`, such as `blind-75`.
    id: String,
    /// Include the hidden topics, and the set's sections, order and positions, which give them
    /// away: ask only when wanted.
    #[serde(default)]
    show_topics: bool,
}

struct Server;

#[tool_router]
impl Server {
    #[tool(
        description = "List, search and filter the practice problems. Each has its slug, title, \
                       difficulty, topics (the main one first), status (todo, attempted, \
                       solved), star and best runtime. Every filter given must pass. When \
                       `topics_hidden` is true the user does not want to know the topics before \
                       solving the problem: they are left out unless `show_topics`, and you must \
                       not name them.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn list_problems(&self, Parameters(filters): Parameters<Filters>) -> CallToolResult {
        call(move |client| {
            let from = PickFrom {
                text: filters.text,
                difficulty: filters.difficulty,
                topics: filters.topics,
                status: filters.status,
                starred: filters.starred,
                set: filters.set,
            };
            let mut query = from.query(client)?;
            query.extend(filters.sort.map(|it| ("sort", word(it))));
            let mut found = client.get(&path(&["problems"]), &borrowed(&query))?;
            if !filters.show_topics {
                found
                    .as_array_mut()
                    .into_iter()
                    .flatten()
                    .for_each(topics::hide);
            }
            Ok(found)
        })
        .await
    }

    #[tool(
        description = "Pick one problem the user has not solved, at random, from those that pass \
                       the filters, each as likely as any other. Answers it as `list_problems` \
                       lists it, without topics that are hidden; `nothing_to_pick` when there is \
                       none.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn pick_problem(&self, Parameters(from): Parameters<PickFrom>) -> CallToolResult {
        call(move |client| {
            let query = from.query(client)?;
            let mut picked = client.get(&path(&["pick"]), &borrowed(&query))?;
            topics::hide(&mut picked);
            Ok(picked)
        })
        .await
    }

    #[tool(
        description = "Read one problem: statement (Markdown), signature, starter code, \
                       examples, limits and status. Hints and the solution article are left out \
                       unless asked for, and so are the topics and wiki pages when \
                       `topics_hidden` is true: the user does not want to know them before \
                       solving it, so do not name them. Images are not included, only the alternative text in \
                       the Markdown.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_problem(&self, Parameters(read): Parameters<Read>) -> CallToolResult {
        call(move |client| {
            let mut problem = client.get(&path(&["problems", &read.slug]), &[])?;
            if let Some(fields) = problem.as_object_mut() {
                // Base64 an agent cannot look at, up to a megabyte each.
                fields.remove("images");
                if !read.hints {
                    fields.remove("hints");
                }
                if !read.solution {
                    fields.remove("solution");
                }
            }
            if !read.show_topics {
                topics::hide(&mut problem);
            }
            Ok(problem)
        })
        .await
    }

    #[tool(
        description = "List the wiki's pages of notes on patterns and topics, of one subject \
                       (`algorithms` unless `subject` says another, see `list_subjects`), in the \
                       order to read them: topic by topic, each with its overview first. Each has \
                       its slug, subject, title and the topics it explains, the one it belongs to \
                       first; `overview` is the topic in one line, null on any other page. \
                       `get_problem` names a problem's pages in `wiki`.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn list_wiki_pages(
        &self,
        Parameters(WikiFilter { text, subject }): Parameters<WikiFilter>,
    ) -> CallToolResult {
        call(move |client| {
            let subject = subject.map(word);
            let query: Vec<(&str, &str)> = text
                .iter()
                .map(|it| ("text", it.as_str()))
                .chain(subject.iter().map(|it| ("subject", it.as_str())))
                .collect();
            client.get(&path(&["wiki"]), &query)
        })
        .await
    }

    #[tool(
        description = "Read one wiki page: its Markdown, topics, the problems it walks through \
                       with their status, the pages that link to it, and the `previous` and \
                       `next` page of its topic. A `wiki:<slug>` link in the Markdown is another \
                       page. An animation or a drawing is given by its captions, in its place in \
                       the Markdown.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_wiki_page(&self, Parameters(Page { slug }): Parameters<Page>) -> CallToolResult {
        call(move |client| {
            let mut page = client.get(&path(&["wiki", &slug]), &[])?;
            let markdown = page_markdown(&page);
            if let Some(fields) = page.as_object_mut() {
                // As of `get_problem`: base64 an agent cannot look at, and drawings likewise.
                fields.remove("images");
                fields.remove("visuals");
                fields.insert("markdown".to_owned(), markdown.into());
            }
            Ok(page)
        })
        .await
    }

    #[tool(
        description = "Mark a wiki page read, as the Mark as read button at the end of a lesson \
                       does. A page that is marked keeps the day it was marked. With `read: false`, take the mark away. The answer \
                       says whether the page is read and, if it is, `read_at`. The pages say \
                       whether they are read in `list_wiki_pages` and `get_wiki_page`.",
        annotations(
            destructive_hint = false,
            idempotent_hint = true,
            open_world_hint = false
        )
    )]
    async fn mark_read(
        &self,
        Parameters(MarkRead { slug, read }): Parameters<MarkRead>,
    ) -> CallToolResult {
        call(move |client| {
            let route = path(&["wiki", &slug, "read"]);
            if read.unwrap_or(true) {
                client.put(&route, None)
            } else {
                client.delete(&route)
            }
        })
        .await
    }

    #[tool(
        description = "Read the code saved for a problem, the same the user's editor shows. \
                       `saved_at` is null when there is no draft and this is the starter code.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_draft(&self, Parameters(Slug { slug }): Parameters<Slug>) -> CallToolResult {
        call(move |client| client.get(&path(&["drafts", &slug]), &[])).await
    }

    #[tool(
        description = "Save code as the problem's draft, replacing what the user's editor holds. \
                       Running or submitting does not need it.",
        annotations(
            destructive_hint = true,
            idempotent_hint = true,
            open_world_hint = false
        )
    )]
    async fn save_draft(
        &self,
        Parameters(Solution { slug, code }): Parameters<Solution>,
    ) -> CallToolResult {
        call(move |client| client.put(&path(&["drafts", &slug]), Some(&json!({"code": code}))))
            .await
    }

    #[tool(
        description = "Throw a problem's draft away and go back to its starter code.",
        annotations(
            destructive_hint = true,
            idempotent_hint = true,
            open_world_hint = false
        )
    )]
    async fn reset_draft(&self, Parameters(Slug { slug }): Parameters<Slug>) -> CallToolResult {
        call(move |client| client.delete(&path(&["drafts", &slug]))).await
    }

    #[tool(
        description = "Read how long each accepted submission of a problem took, oldest first, \
                       with the best one. Each has its `submission` id, `seconds` and \
                       `created_at` (milliseconds since the Unix epoch); `best` is the smallest, \
                       the earliest on a tie, and null when none carried a time.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_solve_times(&self, Parameters(Slug { slug }): Parameters<Slug>) -> CallToolResult {
        call(move |client| client.get(&path(&["problems", &slug, "solve-times"]), &[])).await
    }

    #[tool(
        description = "Lint Python code with ruff. Each diagnostic has its rule `code`, \
                       `message`, `line` and `column` (from 1), `span` (offsets in UTF-16 code \
                       units) and a `fix` when ruff offers one.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn lint_code(&self, Parameters(Code { code }): Parameters<Code>) -> CallToolResult {
        call(move |client| {
            let found = client.post(&path(&["lint"]), &json!({"code": code}))?;
            Ok(shape::lint(&code, found))
        })
        .await
    }

    #[tool(
        description = "Format Python code with ruff and answer the formatted `code`. Nothing is \
                       saved.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn format_code(&self, Parameters(Code { code }): Parameters<Code>) -> CallToolResult {
        call(move |client| client.post(&path(&["format"]), &json!({"code": code}))).await
    }

    #[tool(
        description = "Run code against the problem's examples and the user's own test cases, \
                       and wait for the verdict. Answers the run's `id`, every case in `cases` \
                       (`index` from 0; one that failed has its input, expected, output and \
                       message) and the summary in `finished` (`verdict`, `passed`, `total`, \
                       `submission`: its id in the history). Long values are cut.",
        annotations(destructive_hint = false, open_world_hint = false)
    )]
    async fn run_code(
        &self,
        Parameters(solution): Parameters<Solution>,
        context: RequestContext<RoleServer>,
    ) -> CallToolResult {
        judge(Judging::Run, solution.slug, solution.code, None, context).await
    }

    #[tool(
        description = "Submit a solution against every case of the problem and wait for the \
                       verdict; this is what marks it solved. It stops at the first case that \
                       fails. The problem's reference solution runs beside it, and a solution \
                       that passes every case but costs far more is not accepted: its verdict is \
                       `too_slow`, `too_much_memory` or `too_slow_and_too_much_memory`, so its \
                       logic is right and it needs a better approach. `elapsed_seconds` is the workspace timer's elapsed time, kept only \
                       when the verdict is accepted. Answers the run's `id`, the failing cases in \
                       `cases` (`index` from 0; empty when every case passed) and the summary in \
                       `finished` (`verdict`, `passed`, `total`, `runtime_ns`: CPU time, \
                       `submission`, and `comparison` with the reference: `ratio`, its CPU time \
                       over the reference's, 1.2 being 1.2 times as long; the limits \
                       `time_factor` and `extra_memory_bytes`; `faster_approach`, true when an \
                       accepted one could probably be much faster; and `stopped`, true when the \
                       time limit ended it first). Long values are cut.",
        annotations(destructive_hint = false, open_world_hint = false)
    )]
    async fn submit_solution(
        &self,
        Parameters(solution): Parameters<SubmitSolution>,
        context: RequestContext<RoleServer>,
    ) -> CallToolResult {
        judge(
            Judging::Submit,
            solution.slug,
            solution.code,
            solution.elapsed_seconds,
            context,
        )
        .await
    }

    #[tool(
        description = "Cancel a queued or running Run or Submit, such as one the user started. \
                       (Cancelling a `run_code` or `submit_solution` call already cancels its \
                       run.)",
        annotations(destructive_hint = true, open_world_hint = false)
    )]
    async fn cancel_run(&self, Parameters(Run { id }): Parameters<Run>) -> CallToolResult {
        call(move |client| {
            client.delete(&path(&["runs", &id.to_string()]))?;
            Ok(json!({"cancelled": id}))
        })
        .await
    }

    #[tool(
        description = "List past Runs and Submits, newest first, with their verdicts and, for \
                       a Submit that passed every case, `ref_ratio`: its CPU time over the \
                       reference solution's. `get_submission` has the code and cases of one. \
                       Code that was in the editor and never run is listed among them with \
                       `not_run: true` and no verdict; its `id` goes with `not_run` to \
                       `get_submission`.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn list_submissions(
        &self,
        Parameters(History { slug, limit }): Parameters<History>,
    ) -> CallToolResult {
        call(move |client| client.history(slug.as_deref(), limit)).await
    }

    #[tool(
        description = "Read one past Run or Submit: its code, verdict, `ref_ratio` (the CPU \
                       time of a Submit that passed every case over the reference solution's) and \
                       cases (`index` from 0). Long values are cut. With `not_run`, code that \
                       was never run: it has no verdict and no cases.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_submission(
        &self,
        Parameters(Submission { id, not_run }): Parameters<Submission>,
    ) -> CallToolResult {
        call(move |client| {
            if not_run {
                return client.get(&path(&["not-run", &id.to_string()]), &[]);
            }
            let found = client.get(&path(&["submissions", &id.to_string()]), &[])?;
            Ok(shape::submission(found))
        })
        .await
    }

    #[tool(
        description = "See when solved problems come back for review: on day 1, 3, 7 and 30, \
                       then they are mastered. `queue` is today's queue in order, every subject \
                       in one: each row's `kind` is `problem` (a review, as in `today`) or `deck` \
                       (a deck of flashcards with `due` cards, one row however many: study it \
                       with `start_card_session`), the most overdue first; `due` counts its rows. \
                       `today` is the problems to review today in order (at most \
                       five a day), `coming` every other date, soonest first, and `mastered` the \
                       mastered problems, the last to be mastered first. Each has its `problem`, \
                       `day`, `days` from today (negative when late), `step` (0 to 3: Day 1, \
                       Day 3, Day 7 or Day 30, the review it is on; none once mastered), \
                       `if_passed` (what passing it gives: `{\"kind\": \"next_step\", \"days\": 3}` \
                       or `{\"kind\": \"mastered\"}`), `mastered_on`, `solved_at` and \
                       `solve_time_seconds` of the last solve, and `struggles`, why that one was \
                       not clean: a struggle sends it back to day 1. With `slug`, one problem's, \
                       whose `state` is `unsolved`, `coming`, `due`, `finished` (mastered) or \
                       `never`.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn list_reviews(
        &self,
        Parameters(ReviewFilter { slug }): Parameters<ReviewFilter>,
    ) -> CallToolResult {
        call_hiding(move |client| match slug {
            Some(slug) => client.get(&path(&["reviews", &slug]), &[]),
            None => client.get(&path(&["reviews"]), &[]),
        })
        .await
    }

    #[tool(
        description = "Set the day a solved problem comes back for review, or that it never does. \
                       A day holds until the next solve, and `never` until it is changed.",
        annotations(
            destructive_hint = false,
            idempotent_hint = true,
            open_world_hint = false
        )
    )]
    async fn set_review(
        &self,
        Parameters(ReviewDate { slug, date }): Parameters<ReviewDate>,
    ) -> CallToolResult {
        call_hiding(move |client| {
            client.put(&path(&["reviews", &slug]), Some(&json!({"date": date})))
        })
        .await
    }

    #[tool(
        description = "Start the review of a problem that is due: the user's editor goes back to \
                       the starter code, and code in it that was never run is kept \
                       (`not_run`, its id for `get_submission`). Once for each review: \
                       `started` is false, and nothing changes, when the problem is not due or \
                       its review was started before.",
        annotations(
            destructive_hint = true,
            idempotent_hint = true,
            open_world_hint = false
        )
    )]
    async fn start_review(&self, Parameters(Slug { slug }): Parameters<Slug>) -> CallToolResult {
        call_hiding(move |client| client.post(&path(&["reviews", &slug, "start"]), &Value::Null))
            .await
    }

    #[tool(
        description = "List the user's own test cases of a problem, which `run_code` runs after \
                       the examples. Long values are cut.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn list_test_cases(&self, Parameters(Slug { slug }): Parameters<Slug>) -> CallToolResult {
        call(move |client| {
            let mut cases = client.get(&path(&["problems", &slug, "cases"]), &[])?;
            for case in cases.as_array_mut().into_iter().flatten() {
                shape::long_fields(case);
            }
            Ok(cases)
        })
        .await
    }

    #[tool(
        description = "Add a test case of the user's own. Either type it in (`input`, and \
                       `expected` if known) or keep a failing case of a recorded run \
                       (`submission` and `index`, counted from 0 as that run reports it).",
        annotations(destructive_hint = false, open_world_hint = false)
    )]
    async fn add_test_case(&self, Parameters(new): Parameters<NewCase>) -> CallToolResult {
        // The server tells the two shapes apart, so send exactly what was given.
        let mut body = Map::new();
        let fields = [
            ("input", new.input.map(Value::from)),
            ("expected", new.expected),
            ("submission", new.submission.map(Value::from)),
            ("index", new.index.map(Value::from)),
        ];
        for (name, value) in fields {
            body.extend(value.map(|value| (name.to_owned(), value)));
        }
        let slug = new.slug;
        call(move |client| {
            let mut added = client.post(&path(&["problems", &slug, "cases"]), &body.into())?;
            shape::long_fields(&mut added);
            Ok(added)
        })
        .await
    }

    #[tool(
        description = "Delete one of the user's own test cases.",
        annotations(destructive_hint = true, open_world_hint = false)
    )]
    async fn delete_test_case(
        &self,
        Parameters(OwnCase { slug, id }): Parameters<OwnCase>,
    ) -> CallToolResult {
        call(move |client| {
            client.delete(&path(&["problems", &slug, "cases", &id.to_string()]))?;
            Ok(json!({"deleted": id}))
        })
        .await
    }

    #[tool(
        description = "See how far the user is: how many problems are solved, attempted and not \
                       started, and for each one started, starred or timed, its status, best \
                       runtime and time spent. `list_problems` lists the others.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_progress(&self) -> CallToolResult {
        call(|client| Ok(shape::progress(client.get(&path(&["progress"]), &[])?))).await
    }

    #[tool(
        description = "See the user's progress numbers, good for choosing what to practise next: \
                       solved of the total and by difficulty, the last 12 weeks of new and \
                       reviewed solves, and for each main topic, with its `subject`, its solved of \
                       the total, how many \
                       were right first time, and the usual (median) time in seconds; ranked \
                       topics (three solved) come first, the weakest first. A problem that left \
                       its pack counts only in the weeks, and an empty history answers zeros.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_stats(&self) -> CallToolResult {
        call(|client| client.get(&path(&["stats"]), &[])).await
    }

    #[tool(
        description = "See what to work on today, for each area (one per subject: Algorithms, then \
                       System design, Data engineering and Machine learning when a pack teaches them), with \
                       `cards` and `cards_known` (its \
                       flashcards, and how many are known), as a list of steps in the order to do \
                       them, each left out when there is none: `review`, the problems due today \
                       with the time they take and the area's `decks` with cards due; \
                       `continue`, the unsolved problem last worked on, with its draft and usual \
                       time; `next_topic`, the first topic of the learning path with problems left, with \
                       its first lesson (a wiki page to read first). Also solved of the total and \
                       solved this week. A field with no value, such as a time before any solve \
                       was timed, is left out.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_today(&self) -> CallToolResult {
        call(|client| client.get(&path(&["today"]), &[])).await
    }

    #[tool(
        description = "See what was done on each day of the last `weeks` weeks (1 to 53; 16 when \
                       left out), and the streak. `days` has one entry for each day, oldest \
                       first and ending today, with `solved` (problems solved for the first \
                       time), `reviewed` (reviews done: a problem that was due, solved again), \
                       `read` (lessons marked read), `cards` (different flashcards answered), \
                       `quizzes` (different quizzes taken) and `amount` (how much that makes: one \
                       each, but one for ten cards), in every area, on the user's local \
                       days. `streak` has `current` (days in a row with something done; it \
                       still counts today if it reached yesterday, so one more today keeps \
                       it), `longest` (over all the days there are) and `today_done`.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_activity(
        &self,
        Parameters(ActivityWeeks { weeks }): Parameters<ActivityWeeks>,
    ) -> CallToolResult {
        call(move |client| {
            let weeks = weeks.map(|weeks| weeks.to_string());
            let query: Vec<(&str, &str)> = weeks
                .iter()
                .map(|weeks| ("weeks", weeks.as_str()))
                .collect();
            client.get(&path(&["activity"]), &query)
        })
        .await
    }

    #[tool(
        description = "See the learning path of a subject (`algorithms` unless `subject` says \
                       another, see `list_subjects`): its topics in the order to learn them, in \
                       groups (`group`, null when the pack has none). For each topic: its `number`, \
                       `slug`, `name`, `builds_on` (the topics it comes after), its lesson (the \
                       wiki pages as `parts`, the overview first, each with its slug, `read` and \
                       `read_at`; `minutes` to read all of it; `read` once every page is read), \
                       its `problems` in order with `status`, `solved` and `topics_hidden` (do \
                       not tell the user which topic such a problem is on, unless asked), the \
                       `solved` and `total` counts, its deck's `cards`, `known` and `due` \
                       counts (`get_deck`), and its `state`: `done` (lesson read, every problem \
                       solved and every card known), `in_progress` (any of them started) or \
                       `not_started`. \
                       `current` is the slug of the topic in progress worked on last, else the \
                       first not started; null when all are done. A page is marked read with \
                       `mark_read`. `list_problems` with `sort` `path` lists the problems in this \
                       order.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_path(&self, Parameters(PathOf { subject }): Parameters<PathOf>) -> CallToolResult {
        call(move |client| {
            let subject = subject.map(word);
            let query: Vec<(&str, &str)> =
                subject.iter().map(|it| ("subject", it.as_str())).collect();
            client.get(&path(&["path"]), &query)
        })
        .await
    }

    #[tool(
        description = "List the subjects the installed packs teach: `algorithms` (problems and \
                       their lessons), and `system-design`, `data-engineering` and `machine-learning` when a pack \
                       teaches them. Two subjects may have a topic of the same name: each is a \
                       topic of its own. Each has its \
                       `id` (the `subject` of `get_path` and `list_wiki_pages`), `name`, `packs`, \
                       and its counts: `topics` and `topics_done` on its path, `pages` and \
                       `pages_read` of its wiki, `problems` and `solved`.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn list_subjects(&self) -> CallToolResult {
        call(|client| client.get(&path(&["subjects"]), &[])).await
    }

    #[tool(
        description = "List the decks of flashcards, one per topic, of one subject or of every \
                       subject, in their learning path's order. Each has its `subject`, `topic` (a \
                       slug, what `get_deck` and `start_card_session` take), `name`, `group`, and \
                       its counts: `cards`, `known` (last answer right), `due` (their day has come, \
                       or the last answer was wrong), `new` (never answered) and `mastered`. With \
                       `due`, only the decks with a card due: what to study today. Each deck's \
                       `parts` are its lesson parts in the lesson's order, with the same counts \
                       over the cards that come from each: `start_card_session` with `part` \
                       studies one.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn list_decks(
        &self,
        Parameters(DecksOf { subject, due }): Parameters<DecksOf>,
    ) -> CallToolResult {
        call(move |client| {
            let subject = subject.map(word);
            let query: Vec<(&str, &str)> = subject
                .iter()
                .map(|it| ("subject", it.as_str()))
                .chain(due.then_some(("due", "true")))
                .collect();
            client.get(&path(&["decks"]), &query)
        })
        .await
    }

    #[tool(
        description = "Read a topic's deck: its counts in `deck` with its lesson `parts` (each with \
                       its `slug`, `title` and counts), and every card in `cards` with its \
                       `id`, `question` and `answer` (Markdown), the lesson `part` it comes from, \
                       its `state` (`new`, `due`, `coming` or `mastered`), `known`, the `day` it \
                       comes back and `if_right`, what a right answer today gives.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_deck(
        &self,
        Parameters(DeckOf { topic, subject }): Parameters<DeckOf>,
    ) -> CallToolResult {
        call(move |client| client.get(&path(&["decks", &deck_subject(subject), &topic]), &[])).await
    }

    #[tool(
        description = "Start a flashcard session of a topic's deck, or with `part` of the cards of \
                       one of its lesson parts (a slug from the deck's `parts`; `unknown_part` if \
                       none of its cards comes from it): its due cards, or every card with \
                       `every_card`. A card never answered is `new`, not due, so a deck's \
                       first session needs `every_card`. A part's session says its `part`, and \
                       each card keeps its own days as in the deck's. To study with the user, show the `next` card's question, \
                       wait for their answer, show the card's answer, and ask whether they got it \
                       right; then `answer_card`. A card answered wrong comes back before the \
                       session ends and starts its days again; a right one comes back on day 1, 3, \
                       7 and 30. The session is `over` when every card's last answer is right.",
        annotations(
            destructive_hint = false,
            idempotent_hint = false,
            open_world_hint = false
        )
    )]
    async fn start_card_session(
        &self,
        Parameters(StudyDeck {
            topic,
            subject,
            every_card,
            part,
        }): Parameters<StudyDeck>,
    ) -> CallToolResult {
        call(move |client| {
            let route = path(&["decks", &deck_subject(subject), &topic, "sessions"]);
            let mut body = serde_json::json!({ "every_card": every_card });
            if let Some(part) = part {
                body["part"] = serde_json::Value::String(part);
            }
            client.post(&route, &body)
        })
        .await
    }

    #[tool(
        description = "Start a flashcard session of every due card of a subject, across its decks: \
                       its section's own review (\"Study the N due\"). Deck by deck in the \
                       learning path's order; `deck` is null and each card names its `topic` and \
                       `topic_name`. Refused with `nothing_due` when no card is due. Study it as a \
                       deck's session, with `answer_card`: each card keeps its own days, and one \
                       answered wrong comes back before the session ends.",
        annotations(
            destructive_hint = false,
            idempotent_hint = false,
            open_world_hint = false
        )
    )]
    async fn start_due_card_session(
        &self,
        Parameters(StudyDue { subject }): Parameters<StudyDue>,
    ) -> CallToolResult {
        call(move |client| {
            client.post(
                &path(&["card-sessions"]),
                &serde_json::json!({ "subject": deck_subject(subject) }),
            )
        })
        .await
    }

    #[tool(
        description = "See a flashcard session: its `cards`, the ids it has `left` in the order to \
                       show them, the `next` one, how many are `right`, how many `wrong` answers \
                       were given, and whether it is `over`.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_card_session(
        &self,
        Parameters(CardSessionId { session }): Parameters<CardSessionId>,
    ) -> CallToolResult {
        call(move |client| client.get(&path(&["card-sessions", &session.to_string()]), &[])).await
    }

    #[tool(
        description = "Answer a card of a flashcard session, as the user says they did: `right` \
                       true or false. Gives the card as it stands now and the session, with its \
                       `next` card. Only a card the session has `left` can be answered.",
        annotations(
            destructive_hint = false,
            idempotent_hint = false,
            open_world_hint = false
        )
    )]
    async fn answer_card(
        &self,
        Parameters(CardAnswer {
            session,
            card,
            right,
        }): Parameters<CardAnswer>,
    ) -> CallToolResult {
        call(move |client| {
            client.post(
                &path(&["card-sessions", &session.to_string(), "answers"]),
                &serde_json::json!({ "card": card, "right": right }),
            )
        })
        .await
    }

    #[tool(
        description = "List the quizzes, of one subject or all (see `list_subjects`), and of one \
                       topic or all, in the learning path's order. Each has its slug, title, \
                       `subject`, topic, `question_count`, `attempts`, the `best` attempt (`score` of \
                       `questions`, `passed`, `taken_at`; null when never taken) and `passed`: \
                       80 % right or more, 8 of 10. A quiz changes no topic's state and is not \
                       reviewed.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn list_quizzes(
        &self,
        Parameters(QuizFilter { subject, topic }): Parameters<QuizFilter>,
    ) -> CallToolResult {
        call(move |client| {
            let subject = subject.map(word);
            let query: Vec<(&str, &str)> = subject
                .iter()
                .map(|it| ("subject", it.as_str()))
                .chain(topic.iter().map(|it| ("topic", it.as_str())))
                .collect();
            client.get(&path(&["quizzes"]), &query)
        })
        .await
    }

    #[tool(
        description = "Read a quiz to take: its questions, each with its `number` (from 1) and \
                       its `choices` (an answer names one by its index, from 0), without the \
                       answers, and the best score so far. Ask the user each question; \
                       `check_quiz_answer` checks one at once, and `submit_quiz` scores them all.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_quiz(&self, Parameters(Quiz { slug }): Parameters<Quiz>) -> CallToolResult {
        call(move |client| client.get(&path(&["quizzes", &slug]), &[])).await
    }

    #[tool(
        description = "Check one answer of a quiz at once, as the app does after each question: \
                       whether it is `right`, the right choice (`answer`, from 0), `why`, and the \
                       lesson `part` to read (a wiki page's slug for `get_wiki_page`, with an \
                       optional `#section`). Nothing is kept: `submit_quiz` records an attempt.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn check_quiz_answer(
        &self,
        Parameters(QuizAnswer {
            slug,
            number,
            choice,
        }): Parameters<QuizAnswer>,
    ) -> CallToolResult {
        call(move |client| {
            client.post(
                &path(&["quizzes", &slug, "check"]),
                &json!({"number": number, "choice": choice}),
            )
        })
        .await
    }

    #[tool(
        description = "Submit an attempt at a quiz: the choice picked for every question, in \
                       order. It is scored and kept: the answer has the `attempt` (`score` of \
                       `questions`, `passed` at 8 of 10), `new_best`, the quiz with its best \
                       score, and each question checked (`right`, `answer`, `why`, `part`). \
                       Submit only the user's own answers.",
        annotations(
            destructive_hint = false,
            idempotent_hint = false,
            open_world_hint = false
        )
    )]
    async fn submit_quiz(
        &self,
        Parameters(QuizAttempt { slug, answers }): Parameters<QuizAttempt>,
    ) -> CallToolResult {
        call(move |client| {
            client.post(
                &path(&["quizzes", &slug, "attempts"]),
                &json!({"answers": answers}),
            )
        })
        .await
    }

    #[tool(
        description = "Star a problem, to find it again.",
        annotations(
            destructive_hint = false,
            idempotent_hint = true,
            open_world_hint = false
        )
    )]
    async fn star_problem(&self, Parameters(Slug { slug }): Parameters<Slug>) -> CallToolResult {
        call(move |client| client.put(&path(&["stars", &slug]), None)).await
    }

    #[tool(
        description = "Take a problem's star away.",
        annotations(
            destructive_hint = false,
            idempotent_hint = true,
            open_world_hint = false
        )
    )]
    async fn unstar_problem(&self, Parameters(Slug { slug }): Parameters<Slug>) -> CallToolResult {
        call(move |client| client.delete(&path(&["stars", &slug]))).await
    }

    #[tool(
        description = "List the problem sets (lists such as the Blind 75 and the NeetCode 150) \
                       with progress on each. A set's `pack` names the pack it comes from.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn list_sets(&self) -> CallToolResult {
        call(|client| client.get(&path(&["sets"]), &[])).await
    }

    #[tool(
        description = "Read one set: its problems in order, in `sections`, each with its \
                       `position` (from 0), difficulty, status and star, and the counts. While \
                       the user hides topics (the setting `blind`) it is one section, the \
                       easiest first, without section titles, positions or hidden topics, \
                       unless `show_topics`.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_set(&self, Parameters(read): Parameters<ReadSet>) -> CallToolResult {
        call(move |client| {
            let mut set = topics::read_set(client, &read.id, read.show_topics)?;
            if !read.show_topics {
                topics::hide_all(&mut set);
            }
            Ok(set)
        })
        .await
    }

    #[tool(
        description = "Read the settings: the theme, `primary`, the colour of the main buttons, the text sizes, `blind`, whether a problem's \
                       topics are hidden until it is solved, `remember_place`, whether the app \
                       opens where the user left off, `timer_on_typing`, whether the solve timer \
                       starts on the first change to the code, `open_decks`, the decks of Cards & \
                       quizzes open into their lesson parts, and `open_topics`, the topics of \
                       Learn open into theirs (null until one was opened or folded: the current \
                       topic is then open).",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_settings(&self) -> CallToolResult {
        call(|client| client.get(&path(&["settings"]), &[])).await
    }

    #[tool(
        description = "Change the settings given and leave the others; answers them all.",
        annotations(
            destructive_hint = true,
            idempotent_hint = true,
            open_world_hint = false
        )
    )]
    async fn update_settings(
        &self,
        Parameters(update): Parameters<SettingsUpdate>,
    ) -> CallToolResult {
        call(move |client| client.patch(&path(&["settings"]), &json!(update))).await
    }

    #[tool(
        description = "See the machine: cores, memory, how much runs may take of them (a Submit \
                       always runs alone), what is running now, which sandbox layers protect \
                       it, and the folder that holds the user's data (`data_dir`).",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_machine(&self) -> CallToolResult {
        call(|client| client.get(&path(&["machine"]), &[])).await
    }

    #[tool(
        description = "Create a problem from a template in the user's `local` pack; answers the \
                       directory whose files to edit.",
        annotations(destructive_hint = false, open_world_hint = false)
    )]
    async fn create_problem(&self, Parameters(new): Parameters<NewProblem>) -> CallToolResult {
        call(move |client| client.post(&path(&["problems"]), &json!(new))).await
    }

    #[tool(
        description = "Save a backup of all the user's data (progress, history, drafts, stars, \
                       their cases, review dates and settings) to a new file, never over one \
                       that exists. `restore_backup` puts it back.",
        annotations(
            read_only_hint = false,
            destructive_hint = false,
            idempotent_hint = false,
            open_world_hint = false
        )
    )]
    async fn create_backup(&self, Parameters(file): Parameters<BackupFile>) -> CallToolResult {
        let Ok(target) = path::absolute(&file.path) else {
            return refusal("invalid_argument", "`path` is not a usable file name");
        };
        let backup = match blocking(|client| client.backup()).await {
            Ok(backup) => backup,
            Err(error) => return refusal(error.code(), &error),
        };
        let size = backup.bytes.len();
        let written = tokio::task::spawn_blocking({
            let target = target.clone();
            move || files::write_new(&target, &backup.bytes, false)
        })
        .await;
        match written {
            Ok(Ok(())) => answer(&json!({"path": target.display().to_string(), "bytes": size})),
            Ok(Err(error)) if error.kind() == std::io::ErrorKind::AlreadyExists => refusal(
                "file_exists",
                format!("{} is there already; choose another name", target.display()),
            ),
            Ok(Err(error)) => refusal(
                "invalid_argument",
                format!("cannot write {}: {error}", target.display()),
            ),
            Err(panic) => refusal("unexpected_response", panic),
        }
    }

    #[tool(
        description = "Replace ALL the user's data (progress, history, drafts, stars, their cases, \
                       review dates and settings) with a backup file's: one `create_backup` or \
                       `morecode backup` wrote, a copy from the data directory's `backups/`, or a \
                       whole `morecode.db`. Do it only when the user asks. Their data as it was \
                       is copied first; the answer says where. Refused while a run or a submit is \
                       queued or running.",
        annotations(
            read_only_hint = false,
            destructive_hint = true,
            idempotent_hint = true,
            open_world_hint = false
        )
    )]
    async fn restore_backup(&self, Parameters(file): Parameters<BackupFile>) -> CallToolResult {
        let Ok(source) = path::absolute(&file.path) else {
            return refusal("invalid_argument", "`path` is not a usable file name");
        };
        let read = tokio::task::spawn_blocking({
            let source = source.clone();
            move || std::fs::read(source)
        })
        .await;
        let bytes = match read {
            Ok(Ok(bytes)) => bytes,
            Ok(Err(error)) => {
                return refusal(
                    "invalid_argument",
                    format!("cannot read {}: {error}", source.display()),
                );
            }
            Err(panic) => return refusal("unexpected_response", panic),
        };
        call(move |client| client.restore(bytes)).await
    }

    #[tool(
        description = "Clear ALL the user's progress: every solution, submission, draft, review \
                       and date, star, case of their own, timer, read mark and card answered, as \
                       on a first start with the same packs. Their settings and own sets stay. Do it only \
                       when the user asks, and pass `confirm: \"RESET\"`. Their data as it was is \
                       copied first to a backup that `restore_backup` takes; the answer says \
                       where. Refused without the confirmation, and while a run or a submit is \
                       queued or running.",
        annotations(
            read_only_hint = false,
            destructive_hint = true,
            idempotent_hint = false,
            open_world_hint = false
        )
    )]
    async fn reset_progress(
        &self,
        Parameters(reset): Parameters<ResetConfirmation>,
    ) -> CallToolResult {
        call(move |client| client.post(&path(&["reset"]), &json!({"confirm": reset.confirm}))).await
    }

    #[tool(
        description = "Validate a problem pack's directory: `valid`, and a `diagnostics` entry \
                       for each file that is wrong.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn check_pack(&self, Parameters(pack): Parameters<Pack>) -> CallToolResult {
        // The server may have another working directory.
        let directory = path::absolute(&pack.path)
            .ok()
            .and_then(|directory| directory.into_os_string().into_string().ok());
        let Some(directory) = directory else {
            return refusal("invalid_argument", "`path` is not a usable directory name");
        };
        call(move |client| client.post(&path(&["packs", "check"]), &json!({"path": directory})))
            .await
    }
}

#[tool_handler(
    name = "morecode",
    instructions = "MoreCode is an offline app for practising coding interview problems in \
                    Python. A problem is named by its `slug`. To solve one: `list_problems`, \
                    `get_problem` (statement, signature, starter code), `run_code` against the \
                    examples, then `submit_solution` against every case; both wait for the \
                    verdict. The code is a `class Solution` with the method the signature \
                    names (or, for a design problem, the class with its constructor and the \
                    `design` methods, which each case calls in sequence; for a round trip, the \
                    class with both methods). A run's cases are counted from 0. Lists of problems \
                    to work through are sets: `list_sets` and `get_set`. \
                    Solved problems come back for review: `list_reviews` says which today. \
                    `pick_problem` picks an unsolved one at random. Never name the topics of a \
                    problem whose `topics_hidden` is true, unless the user asks."
)]
impl rmcp::ServerHandler for Server {
    /// The router's own call, with the client's name and the tool kept for every route it calls.
    async fn call_tool(
        &self,
        request: rmcp::model::CallToolRequestParams,
        context: RequestContext<RoleServer>,
    ) -> Result<rmcp::model::CallToolResponse, rmcp::ErrorData> {
        let client = context
            .peer
            .peer_info()
            .map(|info| info.client_info.name.clone())
            .filter(|name| !name.trim().is_empty())
            .unwrap_or_else(|| UNNAMED.to_owned());
        let caller = Caller {
            client,
            tool: request.name.clone().into_owned(),
        };
        let call = rmcp::handler::server::tool::ToolCallContext::new(self, request, context);
        CALLER.scope(caller, Self::tool_router().call(call)).await
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// `subject` takes every subject a pack may teach, as the server names it, and no other.
    #[test]
    fn every_subject_of_the_packs_is_a_value_of_subject() {
        for subject in morecode_judge::pack::Subject::ALL {
            let given = Value::String(subject.as_str().to_owned());
            let read: Subject = serde_json::from_value(given).unwrap();
            assert_eq!(word(read), subject.as_str());
        }
    }
}
