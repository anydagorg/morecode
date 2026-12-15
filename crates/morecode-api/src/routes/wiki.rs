//! The wiki: the index of pages and one page.

use std::collections::BTreeMap;

use axum::Json;
use axum::extract::State;
use morecode_core::catalog::{WikiDetail, WikiSummary};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};

use super::problems::{ProblemSummary, data_urls};
use super::visuals::PageVisual;
use crate::error::{ApiError, ApiPath, ApiQuery, Failures};
use crate::state::AppState;

/// A wiki page as a list names it.
#[derive(Serialize, ToSchema)]
pub(crate) struct WikiPageSummary {
    slug: String,
    pack: String,
    /// What its pack teaches, as `GET /api/subjects` names it.
    subject: String,
    title: String,
    /// The topics the page explains, the one it belongs to first. Empty for a page about none.
    topics: Vec<String>,
    /// On the overview of the topic it belongs to, that topic in one line; null on any other page.
    overview: Option<String>,
}

impl From<WikiSummary> for WikiPageSummary {
    fn from(of: WikiSummary) -> Self {
        Self {
            slug: of.slug,
            pack: of.pack,
            subject: of.subject,
            title: of.title,
            topics: of.topics,
            overview: of.overview,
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
    /// The page before this one in the topic it belongs to.
    previous: Option<WikiPageSummary>,
    /// The page after this one in the topic it belongs to.
    next: Option<WikiPageSummary>,
    /// The pack images the page shows, each a `data:` URL, by the path as the Markdown writes it.
    images: BTreeMap<String, String>,
    /// The visuals the page shows, by the path of the Markdown's `![label](path.json)`.
    visuals: BTreeMap<String, PageVisual>,
}

impl From<WikiDetail> for WikiPage {
    fn from(of: WikiDetail) -> Self {
        Self {
            summary: of.summary.into(),
            markdown: of.markdown,
            problems: of.problems.into_iter().map(Into::into).collect(),
            backlinks: of.backlinks.into_iter().map(Into::into).collect(),
            previous: of.previous.map(Into::into),
            next: of.next.map(Into::into),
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
    /// Only the pages of this subject, as `GET /api/subjects` names it.
    subject: Option<String>,
}

#[utoipa::path(
    get, path = "/api/wiki", operation_id = "listWikiPages", tag = "wiki",
    summary = "List and search the wiki pages",
    params(WikiSearch),
    responses((status = 200, description = "The pages about no topic, then topic by topic in the roadmaps' order, each topic's overview first", body = Vec<WikiPageSummary>), Failures),
)]
pub(crate) async fn list(
    State(state): State<AppState>,
    ApiQuery(search): ApiQuery<WikiSearch>,
) -> Result<Json<Vec<WikiPageSummary>>, ApiError> {
    let found = state
        .blocking(move |app| {
            let catalog = app.catalog();
            let subject = search.subject.as_deref();
            super::subjects::known(&catalog, subject)?;
            app.store(|store| catalog.wiki(store, search.text.as_deref(), subject))
        })
        .await?;
    Ok(Json(found.into_iter().map(Into::into).collect()))
}

#[utoipa::path(
    get, path = "/api/wiki/{slug}", operation_id = "getWikiPage", tag = "wiki",
    summary = "Read a wiki page with its problems and the pages that link to it",
    params(("slug" = String, Path)),
    responses((status = 200, description = "The page", body = WikiPage), Failures),
)]
pub(crate) async fn get_one(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
) -> Result<Json<WikiPage>, ApiError> {
    let page = state
        .blocking(move |app| {
            let catalog = app.catalog();
            app.store(|store| catalog.wiki_page(store, &slug))?
                .ok_or_else(|| {
                    ApiError::not_found("unknown_page", format!("there is no wiki page `{slug}`"))
                })
        })
        .await?;
    Ok(Json(page.into()))
}
