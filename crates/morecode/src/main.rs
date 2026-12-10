//! The `morecode` binary: `serve`, the CLI and the MCP server.

use clap::Parser;
use morecode::cli::Cli;

fn main() {
    Cli::parse();
}
