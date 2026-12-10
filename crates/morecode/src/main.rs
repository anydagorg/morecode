//! The `morecode` binary: `serve`, the CLI and the MCP server.

use clap::Parser;
use morecode::cli::{Cli, Command};
use morecode_judge::sandbox::{Level, Sandbox};

fn main() -> std::process::ExitCode {
    match Cli::parse().command {
        Some(Command::Doctor) => doctor(),
        None => std::process::ExitCode::SUCCESS,
    }
}

/// A diagnostic rather than a feature, so it reads the sandbox directly instead of a route.
fn doctor() -> std::process::ExitCode {
    let sandbox = Sandbox::detect();
    print!("{}", sandbox.detection());
    if sandbox.detection().level() == Level::Degraded {
        std::process::ExitCode::FAILURE
    } else {
        std::process::ExitCode::SUCCESS
    }
}
