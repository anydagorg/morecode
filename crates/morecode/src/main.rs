//! The `morecode` binary: `serve`, the CLI and the MCP server.

use clap::Parser;

/// Practise coding interview problems offline.
#[derive(Parser)]
#[command(version)]
struct Cli {}

fn main() {
    Cli::parse();
}
