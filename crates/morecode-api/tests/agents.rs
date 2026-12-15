//! `GET /api/agents`: the setup of each agent, the AppImage's link only when the server runs from
//! one, and the last call that came from `morecode mcp`, which no other caller changes.

mod common;

use std::path::Path;
use std::sync::Arc;

use axum::body::Body;
use axum::http::{Method, Request, StatusCode, header};
use common::{TOKEN, server, server_by, server_in_appimage};
use morecode_api::{CLIENT_HEADER, TOOL_HEADER};
use morecode_core::store::ManualClock;
use serde_json::{Value, json};

/// A call as `morecode mcp` makes it, with the client's name and its tool.
fn from_agent(method: Method, path: &str, client: &str, tool: &str) -> Request<Body> {
    Request::builder()
        .method(method)
        .uri(path)
        .header(header::AUTHORIZATION, format!("Bearer {TOKEN}"))
        .header(CLIENT_HEADER, client)
        .header(TOOL_HEADER, tool)
        .body(Body::empty())
        .unwrap()
}

#[tokio::test]
async fn each_agent_has_the_setup_of_the_docs_and_there_is_no_link_or_use_at_first() {
    let Some(server) = server() else { return };

    let agents = server.read("/api/agents").await;

    let setup = agents["setup"].as_array().unwrap();
    let ids: Vec<&str> = setup
        .iter()
        .map(|it| it["agent"].as_str().unwrap())
        .collect();
    assert_eq!(ids, ["claude-code", "opencode", "other"]);
    let names: Vec<&str> = setup
        .iter()
        .map(|it| it["name"].as_str().unwrap())
        .collect();
    assert_eq!(names, ["Claude Code", "OpenCode", "Other"]);

    // The same text as the architecture file, which says how to set up each agent.
    let docs = std::fs::read_to_string(
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../docs/architecture/cli-mcp.md"),
    )
    .unwrap();
    for agent in setup {
        let steps = agent["steps"].as_array().unwrap();
        assert!(!steps.is_empty(), "{agent}");
        for step in steps {
            let text = step["text"].as_str().unwrap();
            assert!(docs.contains(text), "cli-mcp.md does not have:\n{text}");
            assert!(!step["what"].as_str().unwrap().is_empty());
            match step["kind"].as_str().unwrap() {
                "json" => {
                    serde_json::from_str::<Value>(text).unwrap();
                }
                "command" => assert!(!text.contains('\n'), "{text}"),
                other => panic!("kind {other}"),
            }
        }
    }
    assert_eq!(
        setup[0]["steps"][0]["text"],
        "claude mcp add --scope user morecode -- morecode mcp"
    );
    assert_eq!(
        setup[1]["steps"][0]["text"],
        "opencode mcp add --global morecode -- morecode mcp"
    );
    let other: Value =
        serde_json::from_str(setup[2]["steps"][0]["text"].as_str().unwrap()).unwrap();
    assert_eq!(
        other,
        json!({"mcpServers": {"morecode": {"command": "morecode", "args": ["mcp"]}}})
    );

    assert!(agents.get("link").is_none(), "{agents}");
    assert_eq!(agents["last_use"], Value::Null);
}

#[tokio::test]
async fn from_an_appimage_the_link_commands_name_its_real_path() {
    let appimage = Path::new("/home/me/Apps/MoreCode-0.4.0.AppImage");
    let Some(server) = server_in_appimage(appimage) else {
        return;
    };

    let agents = server.read("/api/agents").await;

    assert_eq!(
        agents["link"],
        json!([
            "mkdir -p ~/.local/bin",
            "ln -sf '/home/me/Apps/MoreCode-0.4.0.AppImage' ~/.local/bin/morecode",
        ])
    );
}

#[tokio::test]
async fn a_call_from_an_agent_is_the_last_use_and_no_other_call_changes_it() {
    let clock = Arc::new(ManualClock::new(1_000));
    let Some(server) = server_by(clock.clone()) else {
        return;
    };

    let answer = server
        .send(from_agent(
            Method::GET,
            "/api/problems",
            "claude-code",
            "list_problems",
        ))
        .await;
    assert_eq!(answer.status, StatusCode::OK, "{}", answer.text);
    let first = json!({"client": "claude-code", "tool": "list_problems", "at": 1_000});
    assert_eq!(server.read("/api/agents").await["last_use"], first);

    // The UI and the CLI send no header; a caller without the token is not let in at all.
    clock.set(2_000);
    server.read("/api/progress").await;
    let mut stranger = from_agent(Method::GET, "/api/stats", "intruder", "get_stats");
    stranger.headers_mut().remove(header::AUTHORIZATION);
    assert_eq!(server.send(stranger).await.status, StatusCode::UNAUTHORIZED);
    assert_eq!(server.read("/api/agents").await["last_use"], first);

    // Only the latest is kept, the name decoded, and a call that is refused counts too: the agent
    // used MoreCode.
    clock.set(3_000);
    let refused = server
        .send(from_agent(
            Method::GET,
            "/api/problems/no-such-problem",
            "Claude%20Desktop",
            "get_problem",
        ))
        .await;
    assert_eq!(refused.status, StatusCode::NOT_FOUND);
    assert_eq!(
        server.read("/api/agents").await["last_use"],
        json!({"client": "Claude Desktop", "tool": "get_problem", "at": 3_000})
    );
}
