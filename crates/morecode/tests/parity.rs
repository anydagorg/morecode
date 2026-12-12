//! Every feature in `docs/parity.json` has its route, command and tool, unless it is one that only
//! the desktop app has.

use std::collections::HashSet;

use serde::Deserialize;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Parity {
    features: Vec<Feature>,
    #[serde(default)]
    desktop_only: Vec<DesktopOnly>,
}

/// What only the desktop app does, so it has no route, command or tool.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct DesktopOnly {
    id: String,
    what: String,
    why: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Feature {
    id: String,
    what: String,
    status: Status,
    /// The doors already built while the feature as a whole is still planned.
    #[serde(default)]
    landed: Vec<Door>,
    rest: Vec<String>,
    cli: Vec<String>,
    mcp: Vec<String>,
}

#[derive(Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
enum Status {
    Planned,
    Done,
}

#[derive(Deserialize, Clone, Copy, PartialEq, Eq, Hash)]
#[serde(rename_all = "lowercase")]
enum Door {
    Rest,
    Cli,
    Mcp,
}

const DOORS: [Door; 3] = [Door::Rest, Door::Cli, Door::Mcp];

struct Registries {
    rest: Vec<String>,
    cli: Vec<String>,
    mcp: Vec<String>,
}

impl Feature {
    fn wanted(&self, door: Door) -> &[String] {
        match door {
            Door::Rest => &self.rest,
            Door::Cli => &self.cli,
            Door::Mcp => &self.mcp,
        }
    }
}

impl Registries {
    fn offered(&self, door: Door) -> &[String] {
        match door {
            Door::Rest => &self.rest,
            Door::Cli => &self.cli,
            Door::Mcp => &self.mcp,
        }
    }
}

fn name(door: Door) -> &'static str {
    match door {
        Door::Rest => "rest",
        Door::Cli => "cli",
        Door::Mcp => "mcp",
    }
}

fn load() -> Parity {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../docs/parity.json");
    let json = std::fs::read_to_string(path).expect("docs/parity.json is readable");
    serde_json::from_str(&json).expect("docs/parity.json has the documented shape")
}

fn registries() -> Registries {
    Registries {
        rest: morecode_api::routes(),
        cli: morecode::cli::commands(),
        mcp: morecode::mcp::tools(),
    }
}

/// What is wrong with the file itself, whatever the code offers.
fn malformed(parity: &Parity) -> Vec<String> {
    let mut problems = Vec::new();
    let mut ids = HashSet::new();
    for feature in &parity.features {
        let id = &feature.id;
        if id.is_empty() || feature.what.is_empty() {
            problems.push(format!("feature `{id}` needs an `id` and a `what`"));
        }
        if !ids.insert(id) {
            problems.push(format!("feature `{id}` is listed twice"));
        }
        for door in DOORS {
            if feature.wanted(door).is_empty() {
                problems.push(format!("feature `{id}` lists no {}", name(door)));
            }
        }
        for route in &feature.rest {
            let well_formed = route.split_once(' ').is_some_and(|(method, path)| {
                matches!(method, "GET" | "POST" | "PUT" | "PATCH" | "DELETE")
                    && path.starts_with("/api/")
                    && !path.contains(' ')
            });
            if !well_formed {
                problems.push(format!(
                    "feature `{id}`: rest `{route}` is not `METHOD /api/...`"
                ));
            }
        }
        let landed: HashSet<_> = feature.landed.iter().collect();
        if feature.status == Status::Done && !landed.is_empty() {
            problems.push(format!("feature `{id}` is done: remove its `landed`"));
        }
        if feature.status == Status::Planned && landed.len() == DOORS.len() {
            problems.push(format!(
                "feature `{id}` has every door: set `status` to `done` and remove `landed`"
            ));
        }
    }
    for entry in &parity.desktop_only {
        let id = &entry.id;
        if id.is_empty() || entry.what.is_empty() || entry.why.is_empty() {
            problems.push(format!(
                "desktop_only `{id}` needs an `id`, a `what` and a `why`"
            ));
        }
        if !ids.insert(id) {
            problems.push(format!(
                "desktop_only `{id}` is listed twice, or is also a feature"
            ));
        }
    }
    problems
}

/// What the file says is built but the code does not offer, one line per feature.
fn missing(parity: &Parity, built: &Registries) -> Vec<String> {
    let mut problems = Vec::new();
    for feature in &parity.features {
        let mut absent = Vec::new();
        for door in DOORS {
            if feature.status != Status::Done && !feature.landed.contains(&door) {
                continue;
            }
            for wanted in feature.wanted(door) {
                if !built.offered(door).contains(wanted) {
                    absent.push(format!("{} `{wanted}`", name(door)));
                }
            }
        }
        if !absent.is_empty() {
            problems.push(format!(
                "feature `{}` is missing {}",
                feature.id,
                absent.join(", ")
            ));
        }
    }
    problems
}

/// What the code offers that is not a feature, so no entry lists it: the health and OpenAPI routes,
/// the CLI's `serve`, `doctor` and `mcp`, and the parent commands whose subcommands are the
/// features. Keep it short: a name here is never checked against the file.
fn not_features(door: Door) -> &'static [&'static str] {
    match door {
        Door::Rest => &["GET /api/health", "GET /api/openapi.json"],
        Door::Cli => &[
            "serve", "doctor", "mcp", "draft", "time", "case", "set", "config", "pack",
        ],
        Door::Mcp => &[],
    }
}

/// What the code offers that no feature lists and that is not one of `not_features`, one line each.
fn unlisted(parity: &Parity, built: &Registries) -> Vec<String> {
    let mut problems = Vec::new();
    for door in DOORS {
        let listed: HashSet<&str> = parity
            .features
            .iter()
            .flat_map(|feature| feature.wanted(door))
            .map(String::as_str)
            .collect();
        for offered in built.offered(door) {
            if !listed.contains(offered.as_str()) && !not_features(door).contains(&offered.as_str())
            {
                problems.push(format!(
                    "{} `{offered}` is offered but no feature in docs/parity.json lists it",
                    name(door)
                ));
            }
        }
    }
    problems
}

/// What `not_features` names but the code no longer offers: a stale exception would hide a later
/// unlisted door of the same name, so it is an error too.
fn stale_exceptions(built: &Registries) -> Vec<String> {
    let mut problems = Vec::new();
    for door in DOORS {
        for exempt in not_features(door) {
            if !built.offered(door).iter().any(|offered| offered == exempt) {
                problems.push(format!(
                    "{} `{exempt}` is listed as not a feature but the code does not offer it",
                    name(door)
                ));
            }
        }
    }
    problems
}

#[test]
fn the_parity_file_is_well_formed() {
    let problems = malformed(&load());
    assert!(problems.is_empty(), "\n{}", problems.join("\n"));
}

#[test]
fn every_built_feature_has_its_doors() {
    let problems = missing(&load(), &registries());
    assert!(
        problems.is_empty(),
        "docs/parity.json says these are built:\n{}",
        problems.join("\n")
    );
}

fn one_feature(state: &str) -> Parity {
    serde_json::from_str(&format!(
        r#"{{"features": [{{"id": "draft", "what": "Draft code", {state},
            "rest": ["GET /api/drafts/{{slug}}", "PUT /api/drafts/{{slug}}"],
            "cli": ["draft get"],
            "mcp": ["get_draft"]}}]}}"#
    ))
    .unwrap()
}

fn only_one_route() -> Registries {
    Registries {
        rest: vec!["GET /api/drafts/{slug}".into()],
        cli: Vec::new(),
        mcp: Vec::new(),
    }
}

#[test]
fn a_done_feature_without_its_doors_is_named_with_each_one() {
    assert_eq!(
        missing(&one_feature(r#""status": "done""#), &only_one_route()),
        [
            "feature `draft` is missing rest `PUT /api/drafts/{slug}`, cli `draft get`, mcp `get_draft`"
        ]
    );
}

#[test]
fn a_planned_feature_is_only_held_to_its_landed_doors() {
    let built = only_one_route();

    assert!(missing(&one_feature(r#""status": "planned""#), &built).is_empty());
    assert_eq!(
        missing(
            &one_feature(r#""status": "planned", "landed": ["cli"]"#),
            &built
        ),
        ["feature `draft` is missing cli `draft get`"]
    );
}

#[test]
fn a_feature_with_every_door_landed_must_be_marked_done() {
    let parity = one_feature(r#""status": "planned", "landed": ["rest", "cli", "mcp"]"#);

    assert_eq!(
        malformed(&parity),
        ["feature `draft` has every door: set `status` to `done` and remove `landed`"]
    );
}

#[test]
fn every_offered_route_command_and_tool_is_listed_in_the_parity_file() {
    let problems = unlisted(&load(), &registries());
    assert!(
        problems.is_empty(),
        "the code offers these but docs/parity.json does not list them (add a feature, or list \
         the name in `not_features` if it is not a feature):\n{}",
        problems.join("\n")
    );
}

#[test]
fn every_name_in_not_features_is_still_offered() {
    let problems = stale_exceptions(&registries());
    assert!(problems.is_empty(), "\n{}", problems.join("\n"));
}

#[test]
fn an_offered_route_command_or_tool_no_feature_lists_is_named() {
    let built = Registries {
        rest: vec![
            "GET /api/drafts/{slug}".into(),
            "PUT /api/drafts/{slug}".into(),
            "POST /api/secret".into(),
        ],
        cli: vec![
            "draft get".into(),
            "draft".into(),
            "serve".into(),
            "forgotten".into(),
        ],
        mcp: vec!["get_draft".into(), "forgotten_tool".into()],
    };

    // The exceptions (`draft`, `serve`) are not flagged; the three unlisted names are, each with
    // its door and its name.
    assert_eq!(
        unlisted(&one_feature(r#""status": "done""#), &built),
        [
            "rest `POST /api/secret` is offered but no feature in docs/parity.json lists it",
            "cli `forgotten` is offered but no feature in docs/parity.json lists it",
            "mcp `forgotten_tool` is offered but no feature in docs/parity.json lists it",
        ]
    );
}

fn with_desktop_only(entries: &str) -> Result<Parity, serde_json::Error> {
    serde_json::from_str(&format!(
        r#"{{"features": [{{"id": "draft", "what": "Draft code", "status": "done",
            "rest": ["GET /api/drafts/{{slug}}"], "cli": ["draft get"], "mcp": ["get_draft"]}}],
            "desktop_only": [{entries}]}}"#
    ))
}

#[test]
fn a_desktop_only_entry_needs_no_door() {
    let parity =
        with_desktop_only(r#"{"id": "updates", "what": "Update", "why": "The shell's"}"#).unwrap();

    assert!(malformed(&parity).is_empty());
}

#[test]
fn a_desktop_only_entry_with_an_empty_field_is_named() {
    for entry in [
        r#"{"id": "", "what": "Update", "why": "The shell's"}"#,
        r#"{"id": "updates", "what": "", "why": "The shell's"}"#,
        r#"{"id": "updates", "what": "Update", "why": ""}"#,
    ] {
        let problems = malformed(&with_desktop_only(entry).unwrap());

        assert_eq!(problems.len(), 1, "{entry}: {problems:?}");
        assert!(problems[0].contains("needs an `id`, a `what` and a `why`"));
    }
}

#[test]
fn a_desktop_only_id_that_is_a_feature_or_listed_twice_is_named() {
    let entry = |id: &str| format!(r#"{{"id": "{id}", "what": "Update", "why": "The shell's"}}"#);

    for (entries, id) in [
        (entry("draft"), "draft"),
        (
            format!("{}, {}", entry("updates"), entry("updates")),
            "updates",
        ),
    ] {
        assert_eq!(
            malformed(&with_desktop_only(&entries).unwrap()),
            [format!(
                "desktop_only `{id}` is listed twice, or is also a feature"
            )]
        );
    }
}

#[test]
fn a_desktop_only_entry_has_exactly_its_three_fields() {
    for entry in [
        r#"{"id": "updates", "what": "Update"}"#,
        r#"{"id": "updates", "what": "Update", "why": "The shell's", "rest": []}"#,
    ] {
        assert!(with_desktop_only(entry).is_err(), "{entry}");
    }
}
