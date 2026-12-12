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

use crate::client::{self, Client, Judging, path};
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

/// Runs `work` with the server, off the async runtime: the client blocks. Each call finds the
/// server again, so one that was restarted (or stopped, and is started again) is no matter.
async fn blocking<T: Send + 'static>(
    work: impl FnOnce(&Client) -> Result<T, client::Error> + Send + 'static,
) -> Result<T, client::Error> {
    tokio::task::spawn_blocking(move || work(&Client::connect()?))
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
    let mut judged = tokio::spawn(blocking(move |client| {
        let started = |answer: &Value| {
            let _ = queued.send(answer["id"].as_u64());
        };
        client.judge(judging, &slug, &code, elapsed_seconds, started, |_| {})
    }));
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
    /// The set's order with `set`, else the pack's own order, when left out.
    sort: Option<Sort>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct WikiFilter {
    /// Words of the topic and the title, or part of the slug.
    text: Option<String>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Page {
    /// The wiki page, such as `sliding-window`.
    slug: String,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Slug {
    /// The problem, such as `two-sum`.
    slug: String,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct RoadmapId {
    /// The roadmap, as `list_roadmaps` names it, such as `neetcode`.
    id: String,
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
struct Spent {
    /// The problem, such as `two-sum`.
    slug: String,
    /// Seconds to add to the time already spent.
    seconds: u64,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Run {
    /// The `id` a run answers with.
    id: u64,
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
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Calibrate {
    /// Time every problem's reference solution now too. Takes minutes on a large catalog; for
    /// checking a pack.
    #[serde(default)]
    all_references: bool,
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
    /// How many runs may go at once: from 1 to the cores `get_machine` reports.
    #[serde(skip_serializing_if = "Option::is_none")]
    workers: Option<u32>,
    /// The memory all running runs may hold together, in the range `get_machine` reports.
    #[serde(skip_serializing_if = "Option::is_none")]
    memory_budget_mb: Option<u64>,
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
struct Pack {
    /// The pack's directory; a relative one is taken from where this MCP server runs.
    path: String,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct SetId {
    /// The `id` in `list_sets`, such as `blind-75` or `my-1`.
    id: String,
}

#[derive(Deserialize, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct NewSet {
    title: String,
    /// Empty when left out.
    #[serde(skip_serializing_if = "Option::is_none")]
    description: Option<String>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct SetUpdate {
    /// One of the user's sets, such as `my-1`.
    id: String,
    /// The new title; left out, it stays.
    title: Option<String>,
    /// The new description; left out, it stays.
    description: Option<String>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct SetProblem {
    /// One of the user's sets, such as `my-1`.
    id: String,
    /// The problem, such as `two-sum`.
    slug: String,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct SetMove {
    /// One of the user's sets, such as `my-1`.
    id: String,
    /// A problem of the set.
    slug: String,
    /// Where it goes, counted from 0 as `get_set` reports; past the end is the end.
    position: u32,
}

struct Server;

#[tool_router]
impl Server {
    #[tool(
        description = "List, search and filter the practice problems. Each has its slug, title, \
                       difficulty, topics (the main one first), status (todo, attempted, \
                       solved), star and best runtime. Every filter given must pass.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn list_problems(&self, Parameters(filters): Parameters<Filters>) -> CallToolResult {
        call(move |client| {
            let topics = client.topic_names(&filters.topics)?;
            let difficulty: Vec<String> = filters.difficulty.into_iter().map(word).collect();
            let status: Vec<String> = filters.status.into_iter().map(word).collect();
            let sort = filters.sort.map(word);
            let mut query: Vec<(&str, &str)> = Vec::new();
            query.extend(filters.text.iter().map(|it| ("text", it.as_str())));
            query.extend(difficulty.iter().map(|it| ("difficulty", it.as_str())));
            query.extend(topics.iter().map(|it| ("topic", it.as_str())));
            query.extend(status.iter().map(|it| ("status", it.as_str())));
            if filters.starred {
                query.push(("starred", "true"));
            }
            query.extend(filters.set.iter().map(|it| ("set", it.as_str())));
            query.extend(sort.iter().map(|it| ("sort", it.as_str())));
            client.get(&path(&["problems"]), &query)
        })
        .await
    }

    #[tool(
        description = "Read one problem: statement (Markdown), signature, starter code, \
                       examples, limits and status. Hints and the solution article are left out \
                       unless asked for. Images are not included, only the alternative text in \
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
            Ok(problem)
        })
        .await
    }

    #[tool(
        description = "List the wiki's pages of notes on patterns and topics, in the order to \
                       read them: topic by topic, each with its overview first. Each has its \
                       slug, title and the topics it explains, the one it belongs to first; \
                       `overview` is the topic in one line, null on any other page. \
                       `get_problem` names a problem's pages in `wiki`.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn list_wiki_pages(
        &self,
        Parameters(WikiFilter { text }): Parameters<WikiFilter>,
    ) -> CallToolResult {
        call(move |client| {
            let query: Vec<(&str, &str)> = text.iter().map(|it| ("text", it.as_str())).collect();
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
        description = "Read the time the user has spent on a problem, in seconds.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_time_spent(&self, Parameters(Slug { slug }): Parameters<Slug>) -> CallToolResult {
        call(move |client| client.get(&path(&["problems", &slug, "time"]), &[])).await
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
        description = "Add seconds to the time spent on a problem; answers the new total.",
        annotations(destructive_hint = false, open_world_hint = false)
    )]
    async fn add_time_spent(
        &self,
        Parameters(Spent { slug, seconds }): Parameters<Spent>,
    ) -> CallToolResult {
        call(move |client| {
            client.post(
                &path(&["problems", &slug, "time"]),
                &json!({"seconds": seconds}),
            )
        })
        .await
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
                       fails. `elapsed_seconds` is the workspace timer's elapsed time, kept only \
                       when the verdict is accepted. Answers the run's `id`, the failing cases in \
                       `cases` (`index` from 0; empty when accepted) and the summary in `finished` \
                       (`verdict`, `passed`, `total`, `runtime_ns`, `submission`, and `ref_ratio`: \
                       an accepted one's runtime over the reference solution's, 1.2 being 1.2 \
                       times as long). Long values are cut.",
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
                       an accepted Submit, `ref_ratio`: its runtime over the reference \
                       solution's. `get_submission` has the code and cases of one.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn list_submissions(
        &self,
        Parameters(History { slug, limit }): Parameters<History>,
    ) -> CallToolResult {
        call(move |client| {
            let limit = limit.map(|limit| limit.to_string());
            let mut query: Vec<(&str, &str)> = Vec::new();
            query.extend(slug.iter().map(|it| ("slug", it.as_str())));
            query.extend(limit.iter().map(|it| ("limit", it.as_str())));
            client.get(&path(&["submissions"]), &query)
        })
        .await
    }

    #[tool(
        description = "Read one past Run or Submit: its code, verdict, `ref_ratio` (an accepted \
                       Submit's runtime over the reference solution's) and cases (`index` from \
                       0). Long values are cut.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_submission(
        &self,
        Parameters(Submission { id }): Parameters<Submission>,
    ) -> CallToolResult {
        call(move |client| {
            let found = client.get(&path(&["submissions", &id.to_string()]), &[])?;
            Ok(shape::submission(found))
        })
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
        description = "List the roadmaps: graphs of topics, each after the ones it builds on.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn list_roadmaps(&self) -> CallToolResult {
        call(|client| client.get(&path(&["roadmaps"]), &[])).await
    }

    #[tool(
        description = "See a roadmap: its topics by layer, the edges from each prerequisite, and \
                       for each topic the user's solved and attempted counts, whether it is done \
                       and its problems with their status. A problem is under its main topic \
                       only. Every topic is open, whatever its prerequisites.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_roadmap(
        &self,
        Parameters(RoadmapId { id }): Parameters<RoadmapId>,
    ) -> CallToolResult {
        call(move |client| client.get(&path(&["roadmaps", &id]), &[])).await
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
        description = "List the problem sets (lists such as the Blind 75, and the user's own) \
                       with progress on each. A set with a `pack` is read-only.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn list_sets(&self) -> CallToolResult {
        call(|client| client.get(&path(&["sets"]), &[])).await
    }

    #[tool(
        description = "Read one set: its problems in order, in `sections`, each with its \
                       `position` (from 0), difficulty, status and star, and the counts.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_set(&self, Parameters(SetId { id }): Parameters<SetId>) -> CallToolResult {
        call(move |client| client.get(&path(&["sets", &id]), &[])).await
    }

    #[tool(
        description = "Make an empty problem set of the user's own, to add problems to.",
        annotations(destructive_hint = false, open_world_hint = false)
    )]
    async fn create_set(&self, Parameters(new): Parameters<NewSet>) -> CallToolResult {
        call(move |client| client.post(&path(&["sets"]), &json!(new))).await
    }

    #[tool(
        description = "Rename or describe one of the user's sets.",
        annotations(
            destructive_hint = true,
            idempotent_hint = true,
            open_world_hint = false
        )
    )]
    async fn update_set(&self, Parameters(update): Parameters<SetUpdate>) -> CallToolResult {
        let mut body = Map::new();
        body.extend(update.title.map(|it| ("title".to_owned(), it.into())));
        body.extend(
            update
                .description
                .map(|it| ("description".to_owned(), it.into())),
        );
        let id = update.id;
        call(move |client| client.patch(&path(&["sets", &id]), &body.into())).await
    }

    #[tool(
        description = "Delete one of the user's sets. The problems keep their progress.",
        annotations(destructive_hint = true, open_world_hint = false)
    )]
    async fn delete_set(&self, Parameters(SetId { id }): Parameters<SetId>) -> CallToolResult {
        call(move |client| {
            client.delete(&path(&["sets", &id]))?;
            Ok(json!({"deleted": id}))
        })
        .await
    }

    #[tool(
        description = "Add a problem to the end of one of the user's sets; one it already holds \
                       stays where it is.",
        annotations(
            destructive_hint = false,
            idempotent_hint = true,
            open_world_hint = false
        )
    )]
    async fn add_to_set(
        &self,
        Parameters(SetProblem { id, slug }): Parameters<SetProblem>,
    ) -> CallToolResult {
        call(move |client| client.put(&path(&["sets", &id, "problems", &slug]), None)).await
    }

    #[tool(
        description = "Take a problem out of one of the user's sets.",
        annotations(destructive_hint = true, open_world_hint = false)
    )]
    async fn remove_from_set(
        &self,
        Parameters(SetProblem { id, slug }): Parameters<SetProblem>,
    ) -> CallToolResult {
        call(move |client| client.delete(&path(&["sets", &id, "problems", &slug]))).await
    }

    #[tool(
        description = "Move a problem within one of the user's sets.",
        annotations(
            destructive_hint = false,
            idempotent_hint = true,
            open_world_hint = false
        )
    )]
    async fn move_in_set(
        &self,
        Parameters(SetMove { id, slug, position }): Parameters<SetMove>,
    ) -> CallToolResult {
        call(move |client| {
            client.patch(
                &path(&["sets", &id, "problems", &slug]),
                &json!({"position": position}),
            )
        })
        .await
    }

    #[tool(
        description = "Read the settings: theme, workers and memory budget.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_settings(&self) -> CallToolResult {
        call(|client| client.get(&path(&["settings"]), &[])).await
    }

    #[tool(
        description = "Change the settings given and leave the others; answers them all. The \
                       machine's limits are enforced.",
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
        description = "See the machine: cores, memory, the limits in force, what is running now, \
                       which sandbox layers protect it, and its speed in `calibration` \
                       (`speed_factor`, 2 being twice the speed the time limits were designed \
                       on; `calibrated_at` in milliseconds since the Unix epoch; `current`, \
                       false when measured on another setup; `other_work.busy`, true when other \
                       work kept the machine busy meanwhile, so the speed reads slower than the \
                       machine is and it is measured again at the next start; null before the \
                       first one).",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    async fn get_machine(&self) -> CallToolResult {
        call(|client| client.get(&path(&["machine"]), &[])).await
    }

    #[tool(
        description = "Measure the machine's speed again and wait for it: it runs alone, after \
                       the runs before it. Each problem's reference solution, which sets its time \
                       limit, is then timed again on its next run. Only needed when verdicts of \
                       time limit look wrong. Call it while nothing else keeps the machine busy. \
                       Two answers concern a busy machine. The error `machine_busy`: this one was \
                       not kept, and the earlier one, made on an idle machine, stays with its \
                       reference times. A success with `other_work.busy` true: there was no such \
                       earlier one, so this one is kept, reads slower than the machine is, and is \
                       measured again at the next start.",
        annotations(
            destructive_hint = false,
            idempotent_hint = true,
            open_world_hint = false
        )
    )]
    async fn calibrate_machine(
        &self,
        Parameters(Calibrate { all_references }): Parameters<Calibrate>,
    ) -> CallToolResult {
        match blocking(move |client| client.calibrate(all_references, |_| {})).await {
            Ok(mut end) => {
                if let Some(fields) = end.as_object_mut() {
                    fields.remove("event");
                }
                match end["outcome"].as_str() {
                    Some("calibrated") => answer(&end),
                    Some("busy") => refusal("machine_busy", &end),
                    _ => refusal("not_calibrated", &end),
                }
            }
            Err(error) => reply(Err(error)),
        }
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
                    to work through are sets: `list_sets`, `get_set`, and the user's own ones."
)]
impl rmcp::ServerHandler for Server {}
