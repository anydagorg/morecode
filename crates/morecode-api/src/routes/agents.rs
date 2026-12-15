//! How to set up an agent with MoreCode's MCP server, and when one last used it.
//!
//! `morecode mcp` sends [`CLIENT_HEADER`] and [`TOOL_HEADER`] with every route it calls, and
//! [`record`] keeps the latest as the last use. The CLI and the UI send neither, so they are not
//! recorded.

use std::path::Path;

use axum::Json;
use axum::extract::{Request, State};
use axum::http::HeaderMap;
use axum::middleware::Next;
use axum::response::Response;
use morecode_core::store::{AgentUse, Store};
use serde::Serialize;
use utoipa::ToSchema;

use crate::error::{ApiError, Failures};
use crate::state::AppState;

/// The MCP client's name, from its `initialize`, percent-encoded.
pub const CLIENT_HEADER: &str = "x-morecode-client";
/// The tool that client called, percent-encoded.
pub const TOOL_HEADER: &str = "x-morecode-tool";

/// The agents that have their own tab; Other covers every other MCP client.
#[derive(Serialize, ToSchema, Clone, Copy)]
#[serde(rename_all = "kebab-case")]
pub(crate) enum AgentId {
    ClaudeCode,
    Opencode,
    Other,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub(crate) enum StepKind {
    /// A command to run in a terminal.
    Command,
    /// JSON to put in the agent's configuration file.
    Json,
}

/// One thing to copy.
#[derive(Serialize, ToSchema)]
pub(crate) struct SetupStep {
    /// What it is for, in a sentence; names in backticks are code.
    what: &'static str,
    kind: StepKind,
    /// The command or the JSON, as it is copied.
    text: &'static str,
}

/// How to add MoreCode to one agent.
#[derive(Serialize, ToSchema)]
pub(crate) struct AgentSetup {
    agent: AgentId,
    /// As a person names it.
    name: &'static str,
    /// Any one of them is enough.
    steps: Vec<SetupStep>,
}

/// The last call of a tool by an agent.
#[derive(Serialize, ToSchema)]
pub(crate) struct LastUse {
    /// The name the MCP client gave in its `initialize`, such as `claude-code`.
    client: String,
    /// The tool it called, such as `list_problems`.
    tool: String,
    /// When, in milliseconds since the Unix epoch.
    at: i64,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct Agents {
    /// Claude Code, OpenCode and Other, in that order.
    setup: Vec<AgentSetup>,
    /// Only when the server runs from an AppImage (`APPIMAGE` is set): the two commands that link
    /// it as `~/.local/bin/morecode`, which the setup runs, with the AppImage's own path.
    #[serde(skip_serializing_if = "Option::is_none")]
    link: Option<Vec<String>>,
    /// `null` when no agent has used MoreCode yet.
    #[schema(required = true)]
    last_use: Option<LastUse>,
}

const OPENCODE_JSON: &str = r#"{
  "mcp": {
    "servers": {
      "morecode": { "type": "local", "command": ["morecode", "mcp"] }
    }
  }
}"#;

const MCP_SERVERS_JSON: &str = r#"{
  "mcpServers": {
    "morecode": { "command": "morecode", "args": ["mcp"] }
  }
}"#;

/// The same setup as `docs/architecture/cli-mcp.md`, "Adding it to an agent".
fn setup() -> Vec<AgentSetup> {
    vec![
        AgentSetup {
            agent: AgentId::ClaudeCode,
            name: "Claude Code",
            steps: vec![SetupStep {
                what: "For every project of yours (leave out `--scope user` for this one only):",
                kind: StepKind::Command,
                text: "claude mcp add --scope user morecode -- morecode mcp",
            }],
        },
        AgentSetup {
            agent: AgentId::Opencode,
            name: "OpenCode",
            steps: vec![
                SetupStep {
                    what: "OpenCode 2.x, for every project (leave out `--global` for this one only):",
                    kind: StepKind::Command,
                    text: "opencode mcp add --global morecode -- morecode mcp",
                },
                SetupStep {
                    what: "Or by hand, in its `opencode.json`:",
                    kind: StepKind::Json,
                    text: OPENCODE_JSON,
                },
            ],
        },
        AgentSetup {
            agent: AgentId::Other,
            name: "Other",
            steps: vec![SetupStep {
                what: "Any other MCP client, in the `mcpServers` of its configuration:",
                kind: StepKind::Json,
                text: MCP_SERVERS_JSON,
            }],
        },
    ]
}

/// `text` quoted for a POSIX shell.
fn quoted(text: &str) -> String {
    format!("'{}'", text.replace('\'', r"'\''"))
}

/// The README's two commands, with `appimage` in place of `"$PWD"/MoreCode-*.AppImage`. A path
/// that is not UTF-8 cannot be shown, so there is none.
pub(crate) fn link(appimage: &Path) -> Option<Vec<String>> {
    let path = appimage.to_str()?;
    Some(vec![
        "mkdir -p ~/.local/bin".to_owned(),
        format!("ln -sf {} ~/.local/bin/morecode", quoted(path)),
    ])
}

#[utoipa::path(
    get, path = "/api/agents", operation_id = "getAgents", tag = "agents",
    summary = "See how to set up an agent, and when one last used MoreCode",
    responses((status = 200, description = "The setup and the last use", body = Agents), Failures),
)]
pub(crate) async fn get_agents(State(state): State<AppState>) -> Result<Json<Agents>, ApiError> {
    let last_use = state
        .blocking(|app| app.store(Store::last_agent_use))
        .await?;
    Ok(Json(Agents {
        setup: setup(),
        link: state.appimage().and_then(link),
        last_use: last_use.map(|AgentUse { client, tool, at }| LastUse { client, tool, at }),
    }))
}

/// `%XX` decoded; a byte sequence that is not UTF-8 is replaced.
fn decoded(raw: &[u8]) -> String {
    let mut bytes = Vec::with_capacity(raw.len());
    let mut i = 0;
    while i < raw.len() {
        let hex = raw
            .get(i + 1..i + 3)
            .and_then(|pair| std::str::from_utf8(pair).ok())
            .and_then(|pair| u8::from_str_radix(pair, 16).ok());
        match (raw[i], hex) {
            (b'%', Some(byte)) => {
                bytes.push(byte);
                i += 3;
            }
            (byte, _) => {
                bytes.push(byte);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&bytes).into_owned()
}

/// The client and the tool of a call from `morecode mcp`, or `None` from anyone else.
fn caller(headers: &HeaderMap) -> Option<(String, String)> {
    let client = decoded(headers.get(CLIENT_HEADER)?.as_bytes());
    let tool = headers
        .get(TOOL_HEADER)
        .map(|tool| decoded(tool.as_bytes()))
        .unwrap_or_default();
    Some((client, tool))
}

/// Keeps the call as the last use when it comes from `morecode mcp`, then answers it. A use that
/// cannot be kept is logged and the call goes on.
pub(crate) async fn record(
    State(state): State<AppState>,
    request: Request,
    next: Next,
) -> Response {
    if let Some((client, tool)) = caller(request.headers()) {
        let kept = state
            .blocking(move |app| app.store(|store| store.record_agent_use(&client, &tool)))
            .await;
        if let Err(error) = kept {
            eprintln!(
                "morecode: cannot keep an agent's use: {}: {}",
                error.code, error.message
            );
        }
    }
    next.run(request).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_header_is_percent_decoded_and_a_stray_percent_is_kept() {
        assert_eq!(decoded(b"claude-code"), "claude-code");
        assert_eq!(decoded(b"Claude%20Desktop%20%C3%A9"), "Claude Desktop é");
        assert_eq!(decoded(b"100%"), "100%");
        assert_eq!(decoded(b"%zz%4"), "%zz%4");
        assert_eq!(decoded(b"%FF"), "\u{FFFD}");
    }

    #[test]
    fn the_appimage_path_is_quoted_for_the_shell() {
        assert_eq!(
            link(Path::new("/home/me/Apps/It's MoreCode.AppImage")).unwrap(),
            [
                "mkdir -p ~/.local/bin",
                r"ln -sf '/home/me/Apps/It'\''s MoreCode.AppImage' ~/.local/bin/morecode",
            ]
        );
    }
}
