//! The `morecode` binary: `serve`, the CLI and the MCP server.

mod commands;
mod render;

use std::io::Write;
use std::net::IpAddr;
use std::process::ExitCode;
use std::sync::Arc;

use clap::Parser;
use clap::error::ErrorKind;
use morecode::cli::{Cli, Command};
use morecode_api::server::{self, Config};
use morecode_judge::Judge;
use morecode_judge::runtime::Runtime;
use morecode_judge::sandbox::{Level, Sandbox};
use serde_json::json;

fn main() -> ExitCode {
    let cli = match Cli::try_parse() {
        Ok(cli) => cli,
        Err(error) => {
            let _ = error.print();
            // clap's own code for a wrong argument, 2, here means a solution was rejected.
            return match error.kind() {
                ErrorKind::DisplayHelp | ErrorKind::DisplayVersion => ExitCode::SUCCESS,
                _ => ExitCode::from(commands::FAILED),
            };
        }
    };
    let json = cli.json;
    match cli.command {
        Some(Command::Serve {
            port,
            host,
            allow_remote,
        }) => serve(port, host, allow_remote),
        Some(Command::Doctor) => doctor(json),
        Some(Command::Mcp { command: None }) => mcp(),
        Some(command) => commands::execute(command, json).unwrap_or_else(|failure| {
            if json {
                eprintln!("{}", failure.to_json());
            } else {
                eprintln!("morecode: {failure}");
            }
            ExitCode::from(commands::FAILED)
        }),
        None => ExitCode::SUCCESS,
    }
}

/// Its standard output carries the protocol, so only stderr may be written to.
fn mcp() -> ExitCode {
    match morecode::mcp::serve() {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("morecode: {error}");
            ExitCode::FAILURE
        }
    }
}

fn serve(port: u16, host: IpAddr, allow_remote: bool) -> ExitCode {
    match start(port, host, allow_remote) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("morecode: {error}");
            ExitCode::FAILURE
        }
    }
}

fn start(port: u16, host: IpAddr, allow_remote: bool) -> Result<(), Box<dyn std::error::Error>> {
    let data = server::default_data_dir()?;
    let config = Config {
        host,
        port,
        allow_remote,
        data,
    };
    // One for the whole server; the API is given it and never sees how it isolates a run.
    let sandbox = Sandbox::detect();
    // Not only when degraded: a run in a container's sandbox still shares its network.
    if sandbox.detection().level() != Level::Full {
        eprint!("morecode: warning: {}", sandbox.detection());
    }
    let judge = Judge::new(sandbox, Runtime::resolve()?);
    server::serve(config, Arc::new(judge), |info| {
        // The page takes the token once and keeps it as a cookie.
        // Whoever started the server may not be reading: that stops nothing.
        let _ = writeln!(
            std::io::stdout(),
            "MoreCode is serving {}/?token={}",
            info.url(),
            info.token
        );
    })?;
    Ok(())
}

/// A diagnostic rather than a feature, so it reads the sandbox directly instead of a route.
fn doctor(json: bool) -> ExitCode {
    let sandbox = Sandbox::detect();
    let detection = sandbox.detection();
    let level = detection.level();
    if json {
        let level = match level {
            Level::Full => "full",
            Level::Container => "container",
            Level::Degraded => "degraded",
        };
        commands::out(format_args!(
            "{:#}\n",
            json!({"level": level, "report": detection.to_string()})
        ));
    } else {
        commands::out(detection);
    }
    if level == Level::Degraded {
        ExitCode::FAILURE
    } else {
        ExitCode::SUCCESS
    }
}
