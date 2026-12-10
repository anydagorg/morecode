//! The `morecode` binary: `serve`, the CLI and the MCP server.

use std::io::Write;
use std::net::IpAddr;
use std::process::ExitCode;
use std::sync::Arc;

use clap::Parser;
use morecode::cli::{Cli, Command};
use morecode_api::server::{self, Config};
use morecode_judge::Judge;
use morecode_judge::runtime::Runtime;
use morecode_judge::sandbox::{Level, Sandbox};

fn main() -> ExitCode {
    match Cli::parse().command {
        Some(Command::Serve {
            port,
            host,
            allow_remote,
        }) => serve(port, host, allow_remote),
        Some(Command::Doctor) => doctor(),
        None => ExitCode::SUCCESS,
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
    if sandbox.detection().level() == Level::Degraded {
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
fn doctor() -> ExitCode {
    let sandbox = Sandbox::detect();
    print!("{}", sandbox.detection());
    if sandbox.detection().level() == Level::Degraded {
        ExitCode::FAILURE
    } else {
        ExitCode::SUCCESS
    }
}
