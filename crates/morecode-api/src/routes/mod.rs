//! The routes. Each handler's `#[utoipa::path]` is its one declaration: [`router`] builds the
//! server's router and the OpenAPI document from it, and `routes()` reads that document, so a
//! listed route is a served one.

mod activity;
pub(crate) mod agents;
mod cards;
mod cases;
mod data;
mod history;
mod machine;
mod meta;
mod path;
mod problems;
mod progress;
mod quizzes;
mod reviews;
mod runs;
mod sets;
mod settings;
mod solving;
mod subjects;
mod today;
mod visuals;
mod wiki;

use utoipa::openapi::security::{HttpAuthScheme, HttpBuilder, SecurityRequirement, SecurityScheme};
use utoipa::openapi::{ContentBuilder, Info, OpenApi, OpenApiBuilder, Ref, ResponseBuilder};
use utoipa::{PartialSchema, ToSchema};
use utoipa_axum::router::OpenApiRouter;
use utoipa_axum::routes;

use crate::error::{ErrorBody, FAILURE};
use crate::state::AppState;

fn base() -> OpenApi {
    let mut info = Info::new("MoreCode API", env!("CARGO_PKG_VERSION"));
    info.description = Some(
        "The one door into MoreCode: the UI, the CLI and the MCP server all use it. Every \
         request needs the per-launch token, as `Authorization: Bearer <token>` (it is in \
         `server.json` in the data directory) or as the cookie the browser gets from \
         `/?token=<token>`. Every error is `{ code, message }`."
            .to_owned(),
    );
    OpenApiBuilder::new().info(info).build()
}

pub(crate) fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::with_openapi(base())
        .routes(routes!(problems::list, problems::create))
        .routes(routes!(problems::get_one))
        .routes(routes!(problems::pick))
        .routes(routes!(problems::solve_times))
        .routes(routes!(problems::check_pack))
        .routes(routes!(wiki::list))
        .routes(routes!(wiki::get_one))
        .routes(routes!(wiki::mark_read, wiki::unmark_read))
        .routes(routes!(
            solving::get_draft,
            solving::save_draft,
            solving::reset_draft
        ))
        .routes(routes!(solving::lint))
        .routes(routes!(solving::format))
        .routes(routes!(runs::run))
        .routes(routes!(runs::events))
        .routes(routes!(runs::cancel))
        .routes(routes!(runs::submit))
        .routes(routes!(history::list))
        .routes(routes!(history::get_one))
        .routes(routes!(history::list_not_run))
        .routes(routes!(history::get_not_run))
        .routes(routes!(reviews::list))
        .routes(routes!(reviews::get_one, reviews::set_date))
        .routes(routes!(reviews::start))
        .routes(routes!(reviews::opened))
        .routes(routes!(cases::list, cases::add))
        .routes(routes!(cases::delete))
        .routes(routes!(progress::overview))
        .routes(routes!(progress::stats))
        .routes(routes!(today::get_today))
        .routes(routes!(activity::get_activity))
        .routes(routes!(progress::star, progress::unstar))
        .routes(routes!(sets::list))
        .routes(routes!(sets::get_one))
        .routes(routes!(path::get_path))
        .routes(routes!(subjects::list))
        .routes(routes!(cards::list))
        .routes(routes!(cards::get_one))
        .routes(routes!(cards::start))
        .routes(routes!(cards::start_due))
        .routes(routes!(cards::get_session))
        .routes(routes!(cards::answer))
        .routes(routes!(quizzes::list))
        .routes(routes!(quizzes::get_one))
        .routes(routes!(quizzes::check))
        .routes(routes!(quizzes::attempt))
        .routes(routes!(settings::get_settings, settings::patch))
        .routes(routes!(machine::get_machine))
        .routes(routes!(agents::get_agents))
        .routes(routes!(data::back_up))
        .routes(routes!(data::restore))
        .routes(routes!(data::reset))
        .routes(routes!(meta::health))
        .routes(routes!(meta::openapi))
}

/// The whole OpenAPI document, with how to authenticate.
pub(crate) fn document() -> OpenApi {
    let mut document = router().split_for_parts().1;
    let components = document.components.get_or_insert_with(Default::default);
    components.schemas.insert(
        <ErrorBody as ToSchema>::name().into_owned(),
        <ErrorBody as PartialSchema>::schema(),
    );
    components.responses.insert(
        FAILURE.to_owned(),
        ResponseBuilder::new()
            .description("A refusal or a failure")
            .content(
                "application/json",
                ContentBuilder::new()
                    .schema(Some(Ref::from_schema_name(<ErrorBody as ToSchema>::name())))
                    .build(),
            )
            .build()
            .into(),
    );
    components.add_security_scheme(
        "token",
        SecurityScheme::Http(
            HttpBuilder::new()
                .scheme(HttpAuthScheme::Bearer)
                .description(Some("The token in `server.json`."))
                .build(),
        ),
    );
    document.security = Some(vec![SecurityRequirement::new(
        "token",
        Vec::<String>::new(),
    )]);
    document
}
