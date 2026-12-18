//! Problems: listing, reading and creating them, and checking a pack.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::PoisonError;

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use base64::Engine as _;
use base64::engine::general_purpose::STANDARD as BASE64;
use morecode_core::catalog::{
    self, CreateError, NewProblem as Template, ProblemDetail as Detail, ProblemSummary as Summary,
    SearchQuery,
};
use morecode_core::progress;
use morecode_core::store;
use morecode_judge::pack;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use utoipa::{IntoParams, ToSchema};

use super::wiki::{Reads, WikiPageSummary};
use crate::error::{ApiError, ApiJson, ApiPath, ApiQuery, Failures};
use crate::state::AppState;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Difficulty {
    Easy,
    Medium,
    Hard,
}

impl From<store::Difficulty> for Difficulty {
    fn from(of: store::Difficulty) -> Self {
        match of {
            store::Difficulty::Easy => Self::Easy,
            store::Difficulty::Medium => Self::Medium,
            store::Difficulty::Hard => Self::Hard,
        }
    }
}

impl From<Difficulty> for store::Difficulty {
    fn from(of: Difficulty) -> Self {
        match of {
            Difficulty::Easy => Self::Easy,
            Difficulty::Medium => Self::Medium,
            Difficulty::Hard => Self::Hard,
        }
    }
}

/// Where the user stands on a problem; `todo` is not started.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Status {
    Todo,
    Attempted,
    Solved,
}

impl From<store::Status> for Status {
    fn from(of: store::Status) -> Self {
        match of {
            store::Status::Todo => Self::Todo,
            store::Status::Attempted => Self::Attempted,
            store::Status::Solved => Self::Solved,
        }
    }
}

impl From<Status> for store::Status {
    fn from(of: Status) -> Self {
        match of {
            Status::Todo => Self::Todo,
            Status::Attempted => Self::Attempted,
            Status::Solved => Self::Solved,
        }
    }
}

#[derive(Debug, Clone, Copy, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Sort {
    /// By pack, then the pack's order.
    Pack,
    Title,
    Difficulty,
    /// The set's order; needs `set`.
    Set,
    /// The learning path's order: topic by topic as `GET /api/path` has them, each topic's problems
    /// in the pack's order, those of no topic of the path last.
    Path,
}

/// Every filter must pass; one left out filters nothing. Repeat a key to allow any of several.
#[derive(Debug, Default, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
#[serde(default, deny_unknown_fields)]
pub(crate) struct Search {
    /// Words of the title, or part of the slug.
    text: Option<String>,
    difficulty: Vec<Difficulty>,
    /// Topic names, exactly. A problem passes under any of its topics, the main one or not.
    topic: Vec<String>,
    status: Vec<Status>,
    starred: Option<bool>,
    /// Only the problems of this set, by id.
    set: Option<String>,
    /// The set's order when `set` is given, else `pack`; while the setting `blind` is on, easiest
    /// first, then by title, because a set and a pack group problems by topic. `path` asks for the
    /// learning path's order, which groups them by topic too, and is given even while `blind` is
    /// on.
    #[param(inline)]
    sort: Option<Sort>,
}

/// What a list is sorted by when nobody asks. A pack and a set group their problems by topic, so
/// their order is not used while the user hides topics.
pub(super) fn default_sort(blind: bool, in_set: bool) -> store::Sort {
    match (blind, in_set) {
        (true, _) => store::Sort::Easiest,
        (false, true) => store::Sort::Set,
        (false, false) => store::Sort::Pack,
    }
}

impl Search {
    /// The query these filters ask for, while the setting `blind` is `blind`.
    fn query(self, blind: bool) -> Result<SearchQuery, ApiError> {
        let search = self;
        let sort = match search.sort {
            Some(Sort::Set) if search.set.is_none() => {
                return Err(ApiError::new(
                    StatusCode::BAD_REQUEST,
                    "invalid_query",
                    "sort `set` needs a `set` to sort by",
                ));
            }
            Some(Sort::Pack) => store::Sort::Pack,
            Some(Sort::Title) => store::Sort::Title,
            // Its ties would follow the pack.
            Some(Sort::Difficulty) if blind => store::Sort::Easiest,
            Some(Sort::Difficulty) => store::Sort::Difficulty,
            Some(Sort::Set) => store::Sort::Set,
            Some(Sort::Path) => store::Sort::Path,
            None => default_sort(blind, search.set.is_some()),
        };
        Ok(SearchQuery {
            text: search.text,
            difficulties: search.difficulty.into_iter().map(Into::into).collect(),
            topics: search.topic,
            statuses: search.status.into_iter().map(Into::into).collect(),
            starred: search.starred,
            set: search.set,
            sort,
        })
    }
}

/// The filters of `GET /api/problems`. Every one must pass; one left out filters nothing. Repeat a
/// key to allow any of several.
#[derive(Debug, Default, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
#[serde(default, deny_unknown_fields)]
pub(crate) struct PickFrom {
    /// Words of the title, or part of the slug.
    text: Option<String>,
    difficulty: Vec<Difficulty>,
    /// Topic names, exactly. A problem passes under any of its topics, the main one or not.
    topic: Vec<String>,
    /// A solved problem is never picked, even when this asks for one.
    status: Vec<Status>,
    starred: Option<bool>,
    /// Only the problems of this set, by id.
    set: Option<String>,
}

impl From<PickFrom> for Search {
    fn from(of: PickFrom) -> Self {
        Self {
            text: of.text,
            difficulty: of.difficulty,
            topic: of.topic,
            status: of.status,
            starred: of.starred,
            set: of.set,
            sort: None,
        }
    }
}

#[derive(Serialize, ToSchema)]
pub(crate) struct ProblemSummary {
    slug: String,
    pack: String,
    title: String,
    difficulty: Difficulty,
    /// The main topic first, then the others, in the pack's order.
    topics: Vec<String>,
    /// The user hides topics until a problem is solved (the setting `blind`), and this one is
    /// not: do not show `topics`, the sections of a set or a wiki page about the problem.
    topics_hidden: bool,
    status: Status,
    starred: bool,
    /// The best accepted submission's runtime.
    #[schema(required = true)]
    best_runtime_ns: Option<u64>,
}

impl From<Summary> for ProblemSummary {
    fn from(of: Summary) -> Self {
        Self {
            slug: of.slug,
            pack: of.pack,
            title: of.title,
            difficulty: of.difficulty.into(),
            topics: of.topics,
            topics_hidden: of.topics_hidden,
            status: of.status.into(),
            starred: of.starred,
            best_runtime_ns: of.best_runtime_ns,
        }
    }
}

#[derive(Serialize, ToSchema)]
pub(crate) struct Param {
    name: String,
    /// As Python writes it: `list[int]`, `TreeNode`.
    r#type: String,
}

/// The method the user writes, and what a case's input holds.
#[derive(Serialize, ToSchema)]
pub(crate) struct Signature {
    class: String,
    /// The method; `__init__` for a design problem; a round trip's encoding method.
    method: String,
    /// What a case's input holds, in order: the method's parameters, and for a design problem
    /// the constructor's followed by `calls` (type `list[call]`, each call `[method, arg, …]`).
    params: Vec<Param>,
    /// A type, or `None` for a method that changes an argument in place (and a constructor).
    returns: String,
}

/// One method of a design problem.
#[derive(Serialize, ToSchema)]
pub(crate) struct Method {
    name: String,
    params: Vec<Param>,
    /// A type, or `None` for a method whose result is not checked.
    returns: String,
}

/// A round trip: `signature` encodes a case's input, and this method decodes it back; the case
/// passes when the decoded value equals the input.
#[derive(Serialize, ToSchema)]
pub(crate) struct RoundTrip {
    /// The decoding method's name.
    decode: String,
}

fn params(of: Vec<pack::Param>) -> Vec<Param> {
    of.into_iter()
        .map(|param| Param {
            name: param.name,
            r#type: param.ty.to_string(),
        })
        .collect()
}

#[derive(Serialize, ToSchema)]
pub(crate) struct Checker {
    /// `exact`, `unordered`, `unordered-nested`, `float`, `in-place` or `custom`.
    kind: &'static str,
    /// Of `float`.
    #[serde(skip_serializing_if = "Option::is_none")]
    tolerance: Option<f64>,
    /// Of `float`.
    #[serde(skip_serializing_if = "Option::is_none")]
    relative: Option<bool>,
    /// Of `in-place`: the argument that is compared.
    #[serde(skip_serializing_if = "Option::is_none")]
    arg: Option<String>,
}

impl From<pack::Checker> for Checker {
    fn from(of: pack::Checker) -> Self {
        let mut checker = Self {
            kind: of.kind(),
            tolerance: None,
            relative: None,
            arg: None,
        };
        match of {
            pack::Checker::Float {
                tolerance,
                relative,
            } => {
                checker.tolerance = Some(tolerance);
                checker.relative = Some(relative);
            }
            pack::Checker::InPlace { arg } => checker.arg = Some(arg),
            _ => {}
        }
        checker
    }
}

#[derive(Serialize, ToSchema)]
pub(crate) struct ProblemLimits {
    /// A correct Submit that takes more times the reference's CPU time than this is too slow.
    time_factor: f64,
    /// The most memory a run may use.
    memory_mb: u32,
    /// A correct Submit that uses this much more memory than the reference uses too much.
    extra_memory_mb: u32,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct Example {
    /// The case's number in the pack, from 1.
    number: u32,
    args: Vec<Value>,
    expected: Value,
}

/// A problem as its page shows it.
#[derive(Serialize, ToSchema)]
pub(crate) struct ProblemDetail {
    #[serde(flatten)]
    summary: ProblemSummary,
    signature: Signature,
    /// A design problem's methods: each case constructs the class with its first values, then
    /// makes the calls in `calls` on it, and expects one result per call (`null` for `None`).
    #[schema(required = true)]
    design: Option<Vec<Method>>,
    #[schema(required = true)]
    round_trip: Option<RoundTrip>,
    checker: Checker,
    limits: ProblemLimits,
    /// A link, to show with the title.
    #[schema(required = true)]
    video: Option<String>,
    /// Markdown.
    statement: String,
    /// Markdown, in order.
    hints: Vec<String>,
    /// Markdown.
    solution: String,
    /// What the editor starts with.
    starter: String,
    examples: Vec<Example>,
    /// How many cases a Submit checks: every case of the problem. A Run checks the examples and
    /// the user's own cases.
    case_count: u32,
    /// The pack images the statement, hints and solution show, each a `data:` URL, by the path as
    /// the Markdown writes it.
    images: BTreeMap<String, String>,
    /// The wiki pages that explain one of its topics or walk through it, those of its main topic
    /// first.
    wiki: Vec<WikiPageSummary>,
}

/// Each image as a `data:` URL, by the same path.
pub(super) fn data_urls(images: BTreeMap<String, pack::Image>) -> BTreeMap<String, String> {
    images
        .into_iter()
        .map(|(path, image)| {
            let data = BASE64.encode(image.bytes);
            (path, format!("data:{};base64,{data}", image.media_type))
        })
        .collect()
}

impl ProblemDetail {
    fn new(of: Detail, reads: &Reads) -> Self {
        Self {
            summary: of.summary.into(),
            signature: Signature {
                class: of.signature.class,
                method: of.signature.method,
                params: params(of.signature.params)
                    .into_iter()
                    .chain(of.design.as_ref().map(|_| Param {
                        name: pack::CALLS.to_owned(),
                        r#type: pack::CALLS_TYPE.to_owned(),
                    }))
                    .collect(),
                returns: of.signature.returns.to_string(),
            },
            design: of.design.map(|design| {
                design
                    .methods
                    .into_iter()
                    .map(|method| Method {
                        name: method.name,
                        params: params(method.params),
                        returns: method.returns.to_string(),
                    })
                    .collect()
            }),
            round_trip: of.round_trip.map(|r| RoundTrip { decode: r.decode }),
            checker: of.checker.into(),
            limits: ProblemLimits {
                time_factor: of.limits.time_factor,
                memory_mb: of.limits.memory_mb,
                extra_memory_mb: of.limits.extra_memory_mb,
            },
            video: of.video,
            statement: of.statement,
            hints: of.hints,
            solution: of.solution,
            starter: of.starter,
            examples: of
                .examples
                .into_iter()
                .map(|example| Example {
                    number: example.number,
                    args: example.case.args,
                    expected: example.case.expected,
                })
                .collect(),
            case_count: of.case_count,
            images: data_urls(of.images),
            wiki: of
                .wiki
                .into_iter()
                .map(|page| WikiPageSummary::new(page, reads))
                .collect(),
        }
    }
}

#[utoipa::path(
    get, path = "/api/problems", operation_id = "listProblems", tag = "problems",
    summary = "List, search and filter problems",
    params(Search),
    responses((status = 200, description = "The problems that pass", body = Vec<ProblemSummary>), Failures),
)]
pub(crate) async fn list(
    State(state): State<AppState>,
    ApiQuery(search): ApiQuery<Search>,
) -> Result<Json<Vec<ProblemSummary>>, ApiError> {
    let found = state
        .blocking(move |app| {
            let catalog = app.catalog();
            let query = search.query(app.store(store::Store::blind)?)?;
            app.store(|store| catalog.search(store, &query))
        })
        .await?;
    Ok(Json(found.into_iter().map(Into::into).collect()))
}

#[utoipa::path(
    get, path = "/api/pick", operation_id = "pickProblem", tag = "problems",
    summary = "Pick a problem that is not solved, at random",
    description = "Each problem that passes the filters and is not solved is as likely as any \
        other. `nothing_to_pick` (404) when there is none.",
    params(PickFrom),
    responses((status = 200, description = "The problem", body = ProblemSummary), Failures),
)]
pub(crate) async fn pick(
    State(state): State<AppState>,
    ApiQuery(from): ApiQuery<PickFrom>,
) -> Result<Json<ProblemSummary>, ApiError> {
    let picked = state
        .blocking(move |app| {
            let catalog = app.catalog();
            let query = Search::from(from).query(app.store(store::Store::blind)?)?;
            app.store(|store| catalog.pick(store, &query, |count| fastrand::usize(..count)))?
                .ok_or_else(|| {
                    ApiError::not_found(
                        "nothing_to_pick",
                        "every problem that passes these filters is solved, or none passes",
                    )
                })
        })
        .await?;
    Ok(Json(picked.into()))
}

#[utoipa::path(
    get, path = "/api/problems/{slug}", operation_id = "getProblem", tag = "problems",
    summary = "Read a problem with its hints and solution",
    params(("slug" = String, Path)),
    responses((status = 200, description = "The problem", body = ProblemDetail), Failures),
)]
pub(crate) async fn get_one(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
) -> Result<Json<ProblemDetail>, ApiError> {
    let (detail, reads) = state
        .blocking(move |app| {
            let catalog = app.catalog();
            app.store(|store| {
                let detail = catalog
                    .get(store, &slug)?
                    .ok_or_else(|| ApiError::unknown_problem(&slug))?;
                Ok::<_, ApiError>((detail, store.lesson_reads()?))
            })
        })
        .await?;
    Ok(Json(ProblemDetail::new(detail, &reads)))
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct NewProblem {
    /// Lowercase words joined by hyphens; it names the problem everywhere.
    slug: String,
    /// Made from the slug when left out.
    title: Option<String>,
    /// `easy` when left out.
    difficulty: Option<Difficulty>,
    /// The main topic first; each once.
    #[serde(default)]
    topics: Vec<String>,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct CreatedProblem {
    slug: String,
    pack: String,
    /// The directory holding the problem's files, to edit.
    path: String,
}

#[utoipa::path(
    post, path = "/api/problems", operation_id = "createProblem", tag = "problems",
    summary = "Create a problem from a template, in the user's `local` pack",
    request_body = NewProblem,
    responses((status = 201, description = "Created", body = CreatedProblem), Failures),
)]
pub(crate) async fn create(
    State(state): State<AppState>,
    ApiJson(new): ApiJson<NewProblem>,
) -> Result<(StatusCode, Json<CreatedProblem>), ApiError> {
    let created = state
        .blocking(move |app| {
            // Held to the end, so two requests for one slug cannot both pass the check.
            let mut catalog = app.catalog.write().unwrap_or_else(PoisonError::into_inner);
            let taken = |slug: &str| {
                ApiError::new(
                    StatusCode::CONFLICT,
                    "slug_taken",
                    format!("there already is a problem `{slug}`"),
                )
            };
            if catalog.contains(&new.slug) {
                return Err(taken(&new.slug));
            }
            let template = Template {
                slug: new.slug,
                title: new.title,
                difficulty: match new.difficulty.unwrap_or(Difficulty::Easy) {
                    Difficulty::Easy => pack::Difficulty::Easy,
                    Difficulty::Medium => pack::Difficulty::Medium,
                    Difficulty::Hard => pack::Difficulty::Hard,
                },
                topics: new.topics,
            };
            let user_packs = catalog.dirs().user.clone();
            let dir = catalog::create_problem(&user_packs, &template).map_err(|error| {
                let message = error.to_string();
                match error {
                    CreateError::BadSlug(_) => ApiError::refused("invalid_slug", message),
                    CreateError::Invalid(_) => ApiError::refused("invalid_problem", message),
                    CreateError::Exists(_) => {
                        ApiError::new(StatusCode::CONFLICT, "slug_taken", message)
                    }
                    CreateError::Io { .. } => ApiError::internal(message),
                }
            })?;
            app.store(|store| catalog.reload(store))?;
            if !catalog.contains(&template.slug) {
                // The local pack's own files are at fault, and the diagnostics say where.
                let why: Vec<String> = catalog
                    .diagnostics()
                    .iter()
                    .map(ToString::to_string)
                    .collect();
                return Err(ApiError::refused(
                    "pack_unloadable",
                    format!(
                        "the problem was written to {} but does not load: {}",
                        dir.display(),
                        why.join("; ")
                    ),
                ));
            }
            Ok(CreatedProblem {
                slug: template.slug,
                pack: catalog::LOCAL_PACK.to_owned(),
                path: dir.display().to_string(),
            })
        })
        .await?;
    Ok((StatusCode::CREATED, Json(created)))
}

#[derive(Serialize, ToSchema)]
pub(crate) struct SolveTime {
    /// The submission's id in the history.
    submission: i64,
    /// How long the accepted Submit took, in whole seconds.
    seconds: u64,
    /// Milliseconds since the Unix epoch.
    created_at: i64,
}

impl From<store::SolveTime> for SolveTime {
    fn from(of: store::SolveTime) -> Self {
        Self {
            submission: of.submission,
            seconds: of.seconds,
            created_at: of.created_at,
        }
    }
}

#[derive(Serialize, ToSchema)]
pub(crate) struct SolveTimes {
    /// Oldest first.
    times: Vec<SolveTime>,
    /// The smallest time; on a tie, the earliest. `null` when the problem has none.
    #[schema(required = true)]
    best: Option<SolveTime>,
}

#[utoipa::path(
    get, path = "/api/problems/{slug}/solve-times", operation_id = "getSolveTimes",
    tag = "problems",
    summary = "Read how long each accepted submission took, oldest first, with the best",
    params(("slug" = String, Path)),
    responses((status = 200, description = "The times and the best", body = SolveTimes), Failures),
)]
pub(crate) async fn solve_times(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
) -> Result<Json<SolveTimes>, ApiError> {
    let found = state
        .blocking(move |app| {
            app.require(&slug)?;
            app.store(|store| progress::solve_times(store, &slug))
        })
        .await?;
    Ok(Json(SolveTimes {
        times: found.times.into_iter().map(Into::into).collect(),
        best: found.best.map(Into::into),
    }))
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct PackPath {
    /// The pack's directory on the server's machine, as an absolute path.
    path: String,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct PackProblem {
    /// The file or directory at fault, inside the pack.
    path: String,
    reason: String,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct PackReport {
    valid: bool,
    diagnostics: Vec<PackProblem>,
}

#[utoipa::path(
    post, path = "/api/packs/check", operation_id = "checkPack", tag = "problems",
    summary = "Validate a problem pack",
    request_body = PackPath,
    responses((status = 200, description = "Everything wrong with it", body = PackReport), Failures),
)]
pub(crate) async fn check_pack(
    State(state): State<AppState>,
    ApiJson(request): ApiJson<PackPath>,
) -> Result<Json<PackReport>, ApiError> {
    let report = state
        .blocking(move |_| {
            let dir = PathBuf::from(&request.path);
            if !dir.is_absolute() {
                return Err(ApiError::refused(
                    "relative_path",
                    "give the pack's directory as an absolute path",
                ));
            }
            if !dir.is_dir() {
                return Err(ApiError::refused(
                    "no_such_directory",
                    format!("{} is not a directory", dir.display()),
                ));
            }
            let diagnostics: Vec<PackProblem> = pack::validate(&dir)
                .into_iter()
                .map(|found| PackProblem {
                    path: found.path.display().to_string(),
                    reason: found.reason,
                })
                .collect();
            Ok(PackReport {
                valid: diagnostics.is_empty(),
                diagnostics,
            })
        })
        .await?;
    Ok(Json(report))
}
