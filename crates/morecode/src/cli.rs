//! The command line. Every command calls an HTTP route; none reads the store.

use std::net::{IpAddr, Ipv4Addr};
use std::path::PathBuf;

use clap::{Args, CommandFactory, Parser, Subcommand, ValueEnum};

/// Practise coding interview problems offline.
#[derive(Parser)]
#[command(
    version,
    after_help = "Commands start `morecode serve` in the background when it is not running.\n\
                  Exit codes: 0 success, 1 a refused or failed request, 2 a submit that was not \
                  Accepted."
)]
pub struct Cli {
    /// Print the server's answer as JSON.
    #[arg(long, global = true)]
    pub json: bool,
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
    /// Give an agent every feature: an MCP server on standard input and output. `mcp setup` says
    /// how to add it to an agent.
    Mcp {
        #[command(subcommand)]
        command: Option<Mcp>,
    },
    /// List, search and filter problems.
    Problems(Listing),
    /// Pick a problem you have not solved, at random, from the ones that pass the filters.
    Pick(Filters),
    /// Read a problem, with its hints and solution.
    Show {
        slug: String,
        /// Show the hints too.
        #[arg(long)]
        hints: bool,
        /// Show the solution article too.
        #[arg(long)]
        solution: bool,
        /// Show the topics even when they are hidden until you solve it.
        #[arg(long)]
        topics: bool,
    },
    /// Read, save or reset the draft code of a problem.
    #[command(subcommand)]
    Draft(Draft),
    /// Lint Python code.
    Lint {
        /// The file, or `-` for standard input.
        file: PathBuf,
    },
    /// Format Python code.
    Fmt {
        /// The file, or `-` for standard input.
        file: PathBuf,
        /// Write the result back to the file instead of printing it.
        #[arg(long)]
        write: bool,
    },
    /// Run code against the examples and your own cases.
    Run {
        slug: String,
        /// The file, or `-` for standard input.
        file: PathBuf,
    },
    /// Submit a solution against every case.
    Submit {
        slug: String,
        /// The file, or `-` for standard input.
        file: PathBuf,
        /// The workspace timer's elapsed seconds, kept if the submission is accepted.
        #[arg(long, value_name = "SECONDS")]
        elapsed: Option<u64>,
    },
    /// Show how long each accepted submission took, oldest first.
    SolveTimes { slug: String },
    /// Cancel a queued or running job.
    Cancel {
        /// The id `run` or `submit` printed.
        id: u64,
    },
    /// List past runs and submits, and the code you never ran, or read one.
    History {
        /// Only this problem's.
        slug: Option<String>,
        /// Read one, with its code and cases.
        #[arg(long, conflicts_with_all = ["slug", "limit", "not_run"])]
        id: Option<i64>,
        /// Read code that was never run, kept when a review or older code took its place.
        #[arg(long, value_name = "ID", conflicts_with_all = ["slug", "limit"])]
        not_run: Option<i64>,
        /// The newest this many; 100 when left out.
        #[arg(long)]
        limit: Option<u32>,
    },
    /// See what to review today (day 1, 3, 7 and 30 after a solve) with the decks of flashcards
    /// that have cards due among the problems, what comes next and what is mastered, or when one
    /// problem comes back.
    #[command(args_conflicts_with_subcommands = true)]
    Review {
        /// Only this problem.
        slug: Option<String>,
        #[command(subcommand)]
        command: Option<Review>,
    },
    /// List, add, keep and delete your own test cases.
    #[command(subcommand)]
    Case(Case),
    /// See what is solved, attempted and not started.
    Progress,
    /// See your progress by week and by topic: solved, new, reviewed, right first time and usual
    /// time.
    Stats,
    /// See what to do today in each subject, in order: the reviews and decks due, the problem to
    /// continue and the next topic with the lesson to read first, and how many cards are known.
    Today,
    /// See what you did on each of the last weeks as a heat map, and your streak: problems
    /// solved, reviews done, lessons read, cards answered and quizzes taken.
    Activity {
        /// How many weeks, 1 to 53; 16 when left out.
        #[arg(long, value_parser = clap::value_parser!(u32).range(1..=53))]
        weeks: Option<u32>,
    },
    /// List the problem sets with your progress.
    Sets,
    /// Read a set.
    #[command(subcommand)]
    Set(SetCommand),
    /// See the learning path: the topics in order, in their groups, each with its state, whether its
    /// lesson is read and how many of its problems are solved. The current topic is marked.
    Path {
        /// The subject whose path to see; Algorithms when left out (`morecode subjects`).
        #[arg(long, ignore_case = true)]
        subject: Option<Subject>,
    },
    /// List the subjects the installed packs teach, with their packs and how far you are in each.
    Subjects,
    /// List the decks of flashcards, one per topic, with how many cards are known and due.
    Decks {
        /// Only this subject's; every subject's when left out.
        #[arg(long, ignore_case = true)]
        subject: Option<Subject>,
        /// Only the decks with a card due.
        #[arg(long)]
        due: bool,
    },
    /// Read a topic's deck: its lesson parts with their counts, then every card, its question and
    /// answer, and when it comes back.
    Deck {
        /// The topic as a slug, as `morecode decks` prints it (`caching`).
        topic: String,
        /// The deck's subject; System design when left out.
        #[arg(long, ignore_case = true)]
        subject: Option<Subject>,
    },
    /// Study a topic's cards, or with `--part` those of one lesson part: start a session of the due
    /// ones (or `--all`) and show the first. A card answered wrong comes back before the session
    /// ends; one answered right comes back on day 1, 3, 7 and 30.
    #[command(args_conflicts_with_subcommands = true, subcommand_negates_reqs = true)]
    Study {
        /// The topic as a slug, as `morecode decks` prints it.
        #[arg(required = true)]
        topic: Option<String>,
        /// The deck's subject; System design when left out.
        #[arg(long, ignore_case = true)]
        subject: Option<Subject>,
        /// Every card of the deck (or of the part), not only the due ones.
        #[arg(long)]
        all: bool,
        /// Only the cards of this lesson part, as `morecode deck` lists its parts (`networking`).
        #[arg(long)]
        part: Option<String>,
        #[command(subcommand)]
        command: Option<StudyCommand>,
    },
    /// List the quizzes, with your best score on each and whether it is passed (8 of 10).
    Quizzes {
        /// Only this subject's; every subject's when left out (`morecode subjects`).
        #[arg(long, ignore_case = true)]
        subject: Option<Subject>,
        /// Only the quizzes on this topic, named in any case.
        #[arg(long)]
        topic: Option<String>,
    },
    /// Take a quiz: read its questions, check one answer, or answer them all to be scored.
    #[command(subcommand)]
    Quiz(QuizCommand),
    /// Star a problem.
    Star { slug: String },
    /// Unstar a problem.
    Unstar { slug: String },
    /// Read or change the settings.
    #[command(subcommand)]
    Config(Config),
    /// Save a backup of all your data: progress, history, drafts, stars, your cases, review
    /// dates, read marks, cards answered and settings. The server goes on working while it is
    /// taken.
    Backup {
        /// The file, or `-` for standard output; `morecode-backup-YYYY-MM-DD.db` in this
        /// directory when left out.
        file: Option<PathBuf>,
        /// Replace the file if there is one.
        #[arg(long)]
        force: bool,
    },
    /// Replace all your data with a backup's. Your data as it was is copied to `backups/` in the
    /// data directory first; a backup of an older MoreCode is brought up to date.
    Restore {
        /// The backup, or `-` for standard input: a file `morecode backup` wrote, a copy from
        /// `backups/`, or a whole `morecode.db`.
        file: PathBuf,
        /// Do not ask first. Needed when standard input is not a terminal, or is the backup.
        #[arg(long)]
        yes: bool,
    },
    /// Clear all your progress: every solution, submission, draft, review and date, star, case of
    /// your own, timer, read mark and card answered. Settings and your own sets stay. Your data as
    /// it was is copied to `backups/` in the data directory first, and `morecode restore` puts it
    /// back.
    Reset {
        /// Do not ask first. Needed when standard input is not a terminal.
        #[arg(long)]
        yes: bool,
    },
    /// See the machine's resources, limits and sandbox layers, and where the data is.
    Machine,
    /// Create a problem from a template, in your `local` pack.
    New {
        /// Lowercase words joined by hyphens.
        slug: String,
        /// Made from the slug when left out.
        #[arg(long)]
        title: Option<String>,
        /// `easy` when left out.
        #[arg(long, ignore_case = true)]
        difficulty: Option<Difficulty>,
        /// Repeat for several, the main one first.
        #[arg(long = "topic")]
        topics: Vec<String>,
    },
    /// Work with problem packs.
    #[command(subcommand)]
    Pack(Pack),
    /// List the wiki's pages, or read one, or mark one read.
    #[command(args_conflicts_with_subcommands = true)]
    Wiki {
        /// The page to read; left out, every page is listed.
        slug: Option<String>,
        /// List only the pages with these words in the topic and title, or this part of the slug.
        #[arg(long, conflicts_with = "slug")]
        text: Option<String>,
        /// List the pages of this subject; Algorithms when left out (`morecode subjects`).
        #[arg(long, ignore_case = true, conflicts_with = "slug")]
        subject: Option<Subject>,
        #[command(subcommand)]
        command: Option<WikiCommand>,
    },
}

#[derive(Subcommand)]
pub enum StudyCommand {
    /// Study every due card of a section, across its decks, in the learning path's order: the
    /// section's own review ("Study the N due" on Cards & quizzes).
    Due {
        /// The section's subject; System design when left out.
        #[arg(long, ignore_case = true)]
        subject: Option<Subject>,
    },
    /// See a session: how far it is, and the next card.
    Show {
        /// The id `morecode study` printed.
        session: i64,
    },
    /// Answer a card of a session: `right` or `wrong`. Then shows the next card.
    Answer {
        /// The id `morecode study` printed.
        session: i64,
        /// The card's id, as the session shows it.
        card: String,
        verdict: Verdict,
    },
}

/// How a card was answered.
#[derive(Clone, Copy, PartialEq, Eq, ValueEnum)]
pub enum Verdict {
    /// I got it right.
    Right,
    /// I got it wrong.
    Wrong,
}

#[derive(Subcommand)]
pub enum WikiCommand {
    /// Mark a page read, today. A page that is marked keeps the day it was marked.
    Read {
        slug: String,
        /// Take the mark away.
        #[arg(long)]
        undo: bool,
    },
}

#[derive(Subcommand)]
pub enum QuizCommand {
    /// Read a quiz's questions and their choices, lettered A, B, C…, without the answers.
    Show { slug: String },
    /// Check one answer at once: whether it is right, the right one and why. Nothing is kept.
    Check {
        slug: String,
        /// The question, from 1.
        number: u32,
        /// The choice, by its letter.
        choice: String,
    },
    /// Answer every question, in order, to be scored: one letter each (`ABCA…` or `A B C A …`).
    /// The attempt is kept, and so is your best score.
    Take {
        slug: String,
        /// A letter per question, in one word or several.
        #[arg(required = true)]
        answers: Vec<String>,
    },
}

/// Every filter must pass; repeat one to allow any of several.
#[derive(Args)]
pub struct Filters {
    /// Words of the title, or part of the slug.
    pub text: Option<String>,
    #[arg(long, ignore_case = true)]
    pub difficulty: Vec<Difficulty>,
    /// A topic's name, in any case. Finds the problems that have it as their main topic or as
    /// another.
    #[arg(long)]
    pub topic: Vec<String>,
    #[arg(long, ignore_case = true)]
    pub status: Vec<Status>,
    /// Only the starred ones.
    #[arg(long)]
    pub starred: bool,
    /// Only a set's problems, by its id (`morecode sets`).
    #[arg(long)]
    pub set: Option<String>,
}

#[derive(Args)]
pub struct Listing {
    #[command(flatten)]
    pub filters: Filters,
    /// By the set's order with `--set`, else by the pack's order, when left out; the easiest
    /// first, then by title, while topics are hidden. `path` is the learning path's order.
    #[arg(long)]
    pub sort: Option<Sort>,
    /// Show the topics, even the hidden ones.
    #[arg(long)]
    pub topics: bool,
}

/// What a pack teaches, as `GET /api/subjects` names it.
#[derive(Clone, Copy, ValueEnum)]
pub enum Subject {
    Algorithms,
    SystemDesign,
    DataEngineering,
    MachineLearning,
}

impl Subject {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Algorithms => "algorithms",
            Self::SystemDesign => "system-design",
            Self::DataEngineering => "data-engineering",
            Self::MachineLearning => "machine-learning",
        }
    }
}

#[derive(Clone, Copy, ValueEnum)]
pub enum Difficulty {
    Easy,
    Medium,
    Hard,
}

impl Difficulty {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Easy => "easy",
            Self::Medium => "medium",
            Self::Hard => "hard",
        }
    }
}

#[derive(Clone, Copy, ValueEnum)]
pub enum Status {
    /// Not started.
    Todo,
    Attempted,
    Solved,
}

impl Status {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Todo => "todo",
            Self::Attempted => "attempted",
            Self::Solved => "solved",
        }
    }
}

#[derive(Clone, Copy, ValueEnum)]
pub enum Sort {
    Pack,
    Title,
    Difficulty,
    /// The order of `--set`.
    Set,
    /// The learning path's order (`morecode path`).
    Path,
}

impl Sort {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Pack => "pack",
            Self::Title => "title",
            Self::Difficulty => "difficulty",
            Self::Set => "set",
            Self::Path => "path",
        }
    }
}

#[derive(Subcommand)]
pub enum SetCommand {
    /// Read a set: its problems in order, with your progress on each. While topics are hidden,
    /// one list, the easiest first.
    Show {
        /// The id `morecode sets` prints.
        id: String,
        /// Show the topics, even the hidden ones, and the set's sections and order.
        #[arg(long)]
        topics: bool,
    },
}

#[derive(Subcommand)]
pub enum Draft {
    /// Print the draft, or the starter code when there is none.
    Get { slug: String },
    /// Save a file as the draft.
    Set {
        slug: String,
        /// The file, or `-` for standard input.
        file: PathBuf,
    },
    /// Throw the draft away and go back to the starter code.
    Reset { slug: String },
}

#[derive(Subcommand)]
pub enum Review {
    /// Set the day a solved problem comes back.
    Set {
        slug: String,
        /// Days from today such as `3d`, a day such as `2027-01-04`, `never`, or `auto` for what
        /// MoreCode says.
        date: String,
    },
    /// Start the review of a problem that is due: its draft goes back to the starter code.
    Start { slug: String },
}

#[derive(Subcommand)]
pub enum Case {
    /// List your cases of a problem.
    List { slug: String },
    /// Add a case.
    Add {
        slug: String,
        /// A JSON array with one value per parameter, such as `[[2,7], 9]`.
        #[arg(long)]
        input: String,
        /// The right answer as JSON; left out, a Run asks the reference solution.
        #[arg(long)]
        expected: Option<String>,
    },
    /// Keep a failing case of a run as one of yours.
    Keep {
        slug: String,
        /// The case's number, as `run`, `submit` and `history` print it.
        #[arg(value_parser = clap::value_parser!(u32).range(1..))]
        number: u32,
        /// The run it is in; the newest of the problem when left out.
        #[arg(long)]
        submission: Option<i64>,
    },
    /// Delete one of your cases.
    Rm {
        slug: String,
        /// The id `case list` prints.
        id: i64,
    },
}

#[derive(Subcommand)]
pub enum Config {
    /// Print every setting, or one.
    Get { key: Option<String> },
    /// Change a setting: `theme`, `primary` (`green`, `blue`, `purple`, `rose` or `graphite`), `code_size_px`, `app_text_percent`, `blind` (`on` or `off`),
    /// which hides a problem's topics until you solve it, `remember_place` (`on` or `off`),
    /// whether the app opens where you left off, `timer_on_typing` (`on` or `off`), whether the
    /// solve timer starts on the first change to the code, `open_decks` (decks as
    /// `system-design/foundations`, comma-separated, or `none`), the decks of Cards & quizzes open
    /// into their lesson parts, or `open_topics` (topics, written the same way), the topics of
    /// Learn open into theirs.
    Set { key: String, value: String },
}

#[derive(Subcommand)]
pub enum Pack {
    /// Validate a pack's directory.
    Check { path: PathBuf },
}

/// Every visible command path, such as `show` or `case add`, read from the clap tree.
#[derive(Subcommand)]
pub enum Mcp {
    /// Print how to add MoreCode to an agent, and when one last used it.
    Setup {
        /// Only this agent's setup.
        #[arg(long, value_enum)]
        agent: Option<Agent>,
    },
}

/// The agents `mcp setup` has a setup for; `other` is any other MCP client.
#[derive(ValueEnum, Clone, Copy, PartialEq, Eq, Debug)]
pub enum Agent {
    ClaudeCode,
    Opencode,
    Other,
}

impl Agent {
    /// As the route names it.
    pub fn id(self) -> &'static str {
        match self {
            Self::ClaudeCode => "claude-code",
            Self::Opencode => "opencode",
            Self::Other => "other",
        }
    }
}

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
    fn the_command_tree_is_consistent() {
        Cli::command().debug_assert();
    }

    /// `--subject` takes every subject a pack may teach, as the server names it.
    #[test]
    fn every_subject_of_the_packs_is_a_value_of_subject() {
        let names: Vec<&str> = Subject::value_variants()
            .iter()
            .map(|subject| subject.as_str())
            .collect();
        let taught = morecode_judge::pack::Subject::ALL.map(|subject| subject.as_str());
        assert_eq!(names, taught);
        for name in taught {
            assert_eq!(Subject::from_str(name, false).unwrap().as_str(), name);
        }
    }

    #[test]
    fn nested_commands_are_listed_by_their_full_path_and_hidden_ones_are_not() {
        let tree = clap::Command::new("morecode")
            .subcommand(clap::Command::new("show"))
            .subcommand(clap::Command::new("case").subcommand(clap::Command::new("add")))
            .subcommand(clap::Command::new("secret").hide(true));

        assert_eq!(paths(&tree), ["show", "case", "case add"]);
    }
}
