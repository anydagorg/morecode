//! The command line. Every command calls an HTTP route; none reads the store.

use std::net::{IpAddr, Ipv4Addr};

use clap::{CommandFactory, Parser, Subcommand};

/// Practise coding interview problems offline.
#[derive(Parser)]
#[command(version)]
pub struct Cli {
    #[command(subcommand)]
    pub command: Option<Command>,
}

#[derive(Subcommand)]
pub enum Command {
    /// Serve the app and its API, until stopped.
    Serve {
        /// The port; 0 picks a free one.
        #[arg(long, default_value_t = 0)]
        port: u16,
        /// The address to listen on.
        #[arg(long, default_value_t = IpAddr::V4(Ipv4Addr::LOCALHOST))]
        host: IpAddr,
        /// Allow an address that other machines can reach (for Docker).
        #[arg(long)]
        allow_remote: bool,
    },
    /// Check this machine: which sandbox layers work, and why the others do not.
    Doctor,
}

/// Every visible command path, such as `show` or `case add`, read from the clap tree.
pub fn commands() -> Vec<String> {
    paths(&Cli::command())
}

fn paths(command: &clap::Command) -> Vec<String> {
    let mut found = Vec::new();
    for sub in command.get_subcommands().filter(|sub| !sub.is_hide_set()) {
        let name = sub.get_name();
        found.push(name.to_owned());
        found.extend(paths(sub).into_iter().map(|rest| format!("{name} {rest}")));
    }
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nested_commands_are_listed_by_their_full_path_and_hidden_ones_are_not() {
        let tree = clap::Command::new("morecode")
            .subcommand(clap::Command::new("show"))
            .subcommand(clap::Command::new("case").subcommand(clap::Command::new("add")))
            .subcommand(clap::Command::new("secret").hide(true));

        assert_eq!(paths(&tree), ["show", "case", "case add"]);
    }
}
