//! The wiki: the index of pages and one page.

use std::collections::BTreeMap;

use axum::Json;
use axum::extract::State;
use morecode_core::catalog::{WikiDetail, WikiSummary};
use morecode_core::store::StoreError;
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};

use super::problems::{ProblemSummary, data_urls};
use super::subjects::{Subject, chosen};
use super::visuals::PageVisual;
use crate::error::{ApiError, ApiPath, ApiQuery, Failures};
use crate::state::AppState;

/// A wiki page as a list names it.
#[derive(Serialize, ToSchema)]
pub(crate) struct WikiPageSummary {
    slug: String,
    pack: String,
    /// What its pack teaches: the pages of one subject are its lessons.
    subject: Subject,
    title: String,
    /// The topics the page explains, the one it belongs to first. Empty for a page about none.
    topics: Vec<String>,
    /// On the overview of the topic it belongs to, that topic in one line; null on any other page.
    overview: Option<String>,
    /// Whether the user marked the page read.
    read: bool,
    /// When it was marked read, in milliseconds since the Unix epoch; null when it is not.
    read_at: Option<i64>,
}

/// When each page the user marked read was marked, by slug.
pub(super) type Reads = BTreeMap<String, i64>;

impl WikiPageSummary {
    pub(super) fn new(of: WikiSummary, reads: &Reads) -> Self {
        let read_at = reads.get(&of.slug).copied();
        Self {
            slug: of.slug,
            pack: of.pack,
            subject: of.subject.into(),
            title: of.title,
            topics: of.topics,
            overview: of.overview,
            read: read_at.is_some(),
            read_at,
        }
    }
}

/// A wiki page as its screen shows it.
#[derive(Serialize, ToSchema)]
pub(crate) struct WikiPage {
    #[serde(flatten)]
    summary: WikiPageSummary,
    /// Markdown. A link to another page is `wiki:<slug>`.
    markdown: String,
    /// The problems the page walks through, in the order it names them, with where the user
    /// stands on each.
    problems: Vec<ProblemSummary>,
    /// The other pages that link to this one.
    backlinks: Vec<WikiPageSummary>,
    /// The page before this one in the topic it belongs to, in its subject.
    previous: Option<WikiPageSummary>,
    /// The page after this one in the topic it belongs to, in its subject.
    next: Option<WikiPageSummary>,
    /// The pack images the page shows, each a `data:` URL, by the path as the Markdown writes it.
    images: BTreeMap<String, String>,
    /// The visuals the page shows, by the path of the Markdown's `![label](path.json)`.
    visuals: BTreeMap<String, PageVisual>,
}

impl WikiPage {
    fn new(of: WikiDetail, reads: &Reads) -> Self {
        let summary = |page| WikiPageSummary::new(page, reads);
        Self {
            summary: summary(of.summary),
            markdown: of.markdown,
            problems: of.problems.into_iter().map(Into::into).collect(),
            backlinks: of.backlinks.into_iter().map(summary).collect(),
            previous: of.previous.map(summary),
            next: of.next.map(summary),
            images: data_urls(of.images),
            visuals: of
                .visuals
                .into_iter()
                .map(|(path, visual)| (path, visual.into()))
                .collect(),
        }
    }
}

#[derive(Debug, Default, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
#[serde(default, deny_unknown_fields)]
pub(crate) struct WikiSearch {
    /// Words of the topic and the title, or part of the slug.
    text: Option<String>,
    /// The subject whose pages to list; `algorithms` when left out. One no installed pack teaches
    /// is 404 `unknown_subject`.
    subject: Option<Subject>,
}

#[utoipa::path(
    get, path = "/api/wiki", operation_id = "listWikiPages", tag = "wiki",
    summary = "List and search the wiki pages",
    params(WikiSearch),
    responses((status = 200, description = "The subject's pages about no topic, then topic by topic in its learning path's order, each topic's overview first", body = Vec<WikiPageSummary>), Failures),
)]
pub(crate) async fn list(
    State(state): State<AppState>,
    ApiQuery(search): ApiQuery<WikiSearch>,
) -> Result<Json<Vec<WikiPageSummary>>, ApiError> {
    let found = state
        .blocking(move |app| {
            let catalog = app.catalog();
            let subject = chosen(&catalog, search.subject)?;
            app.store(|store| {
                let reads = store.lesson_reads()?;
                let pages = catalog.wiki(store, search.text.as_deref(), Some(subject))?;
                Ok::<_, StoreError>((pages, reads))
            })
        })
        .await?;
    let (pages, reads) = found;
    Ok(Json(
        pages
            .into_iter()
            .map(|page| WikiPageSummary::new(page, &reads))
            .collect(),
    ))
}

#[utoipa::path(
    get, path = "/api/wiki/{slug}", operation_id = "getWikiPage", tag = "wiki",
    summary = "Read a wiki page, of any subject, with its problems and the pages that link to it",
    params(("slug" = String, Path)),
    responses((status = 200, description = "The page", body = WikiPage), Failures),
)]
pub(crate) async fn get_one(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
) -> Result<Json<WikiPage>, ApiError> {
    let (page, reads) = state
        .blocking(move |app| {
            let catalog = app.catalog();
            app.store(|store| {
                let page = catalog.wiki_page(store, &slug)?.ok_or_else(|| {
                    ApiError::not_found("unknown_page", format!("there is no wiki page `{slug}`"))
                })?;
                Ok::<_, ApiError>((page, store.lesson_reads()?))
            })
        })
        .await?;
    Ok(Json(WikiPage::new(page, &reads)))
}

/// Whether a wiki page is marked read, and since when.
#[derive(Serialize, ToSchema)]
pub(crate) struct LessonRead {
    slug: String,
    /// Whether the page is marked read.
    read: bool,
    /// When it was marked read, in milliseconds since the Unix epoch; null when it is not.
    read_at: Option<i64>,
}

async fn set_read(state: AppState, slug: String, read: bool) -> Result<Json<LessonRead>, ApiError> {
    let found = state
        .blocking(move |app| {
            if !app.catalog().has_wiki_page(&slug) {
                return Err(ApiError::not_found(
                    "unknown_page",
                    format!("there is no wiki page `{slug}`"),
                ));
            }
            let read_at = app.store(|store| {
                if read {
                    store.mark_lesson_read(&slug).map(Some)
                } else {
                    store.unmark_lesson_read(&slug).map(|_| None)
                }
            })?;
            Ok(LessonRead {
                slug,
                read,
                read_at,
            })
        })
        .await?;
    Ok(Json(found))
}

#[utoipa::path(
    put, path = "/api/wiki/{slug}/read", operation_id = "markWikiPageRead", tag = "wiki",
    summary = "Mark a wiki page read; one already marked keeps the day it was marked",
    params(("slug" = String, Path)),
    responses((status = 200, description = "Marked read", body = LessonRead), Failures),
)]
pub(crate) async fn mark_read(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
) -> Result<Json<LessonRead>, ApiError> {
    set_read(state, slug, true).await
}

#[utoipa::path(
    delete, path = "/api/wiki/{slug}/read", operation_id = "unmarkWikiPageRead", tag = "wiki",
    summary = "Delete the read mark of a wiki page",
    params(("slug" = String, Path)),
    responses((status = 200, description = "Not marked read", body = LessonRead), Failures),
)]
pub(crate) async fn unmark_read(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
) -> Result<Json<LessonRead>, ApiError> {
    set_read(state, slug, false).await
}
