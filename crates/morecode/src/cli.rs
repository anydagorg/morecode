//! The command line. Every command calls an HTTP route; none reads the store.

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
