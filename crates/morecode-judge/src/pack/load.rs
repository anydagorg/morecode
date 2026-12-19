//! Reading a whole pack from disk, and validating it on the way.

use std::collections::BTreeSet;
use std::fmt;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use super::cards::{Deck, load_decks};
use super::case::Case;
use super::image::{image_references, locate_image};
use super::manifest::{Manifest, is_slug};
use super::meta::{Checker, Meta};
use super::quiz::{QuizFile, load_quizzes};
use super::roadmap::{RoadmapFile, load_roadmaps};
use super::set::ProblemSet;
use super::statement::{defines_expected, defines_method, parse_hints, statement_errors};
use super::wiki::{WikiPage, load_wiki};
use super::{
    CHECK_FILE, HINTS_FILE, META_FILE, PACK_FILE, PROBLEMS_DIR, REFERENCE_FILE, SETS_DIR,
    SOLUTION_FILE, STARTER_FILE, STATEMENT_FILE, TESTS_DIR,
};

/// One thing wrong with a pack: where, and why.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct Diagnostic {
    /// The file or directory, relative to the pack's directory
    /// (`problems/two-sum/tests/002.json`).
    pub path: PathBuf,
    /// What is wrong, in one sentence; may start with `line L, column C:`.
    pub reason: String,
}

impl fmt::Display for Diagnostic {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}: {}", self.path.display(), self.reason)
    }
}

/// A valid pack: with every problem read in full ([`load`]), or as far as a list of them needs
/// ([`load_index`]).
#[derive(Debug, Clone, PartialEq)]
pub struct Pack<P = Problem> {
    /// `pack.toml`.
    pub manifest: Manifest,
    /// Every problem, in the pack's display order: those listed in `pack.toml`'s `problems`, in
    /// that order, then the rest sorted by slug.
    pub problems: Vec<P>,
    /// Every valid page of `wiki/`, by slug; empty without the directory.
    pub wiki: Vec<WikiPage>,
    /// The valid sets of `sets/`, by id. What they name is not checked: it may be in another
    /// pack.
    pub sets: Vec<ProblemSet>,
    /// The topic graphs of `roadmaps/`, by id.
    pub roadmaps: Vec<RoadmapFile>,
    /// The valid decks of `cards/`, by file name: a topic's flashcards.
    pub decks: Vec<Deck>,
    /// The valid quizzes of `quizzes/`, by slug. Whether their topics and parts exist is not
    /// checked: they may be in another pack.
    pub quizzes: Vec<QuizFile>,
}

/// A valid problem, read in full.
#[derive(Debug, Clone, PartialEq)]
pub struct Problem {
    /// The directory name under `problems/` (`two-sum`).
    pub slug: String,
    /// `meta.toml`.
    pub meta: Meta,
    /// `problem.md`.
    pub statement: String,
    /// `hints.md`, one entry per `## Hint N`, trimmed.
    pub hints: Vec<String>,
    /// `solution.md`.
    pub solution: String,
    /// `reference.py`.
    pub reference: String,
    /// `starter.py`.
    pub starter: String,
    /// `check.py`, present exactly when the checker is `custom`.
    pub check: Option<String>,
    /// The cases in order: `cases[i]` is `tests/` [`case_file_name`]`(i + 1)`. Every case has
    /// been checked against the signature and is in canonical form ([`Case::canonical`]): floats
    /// have a fractional part and trees have no trailing `null`s, whatever the file wrote; under
    /// the `custom` checker, `expected` is as written.
    pub cases: Vec<Case>,
}

/// What a list of problems needs of one: its `meta.toml` and Markdown, without its code, checker,
/// images or cases.
#[derive(Debug, Clone, PartialEq)]
pub struct ProblemIndex {
    /// The directory name under `problems/`.
    pub slug: String,
    /// `meta.toml`.
    pub meta: Meta,
    /// `problem.md`.
    pub statement: String,
    /// `hints.md`, one entry per `## Hint N`, trimmed.
    pub hints: Vec<String>,
    /// `solution.md`.
    pub solution: String,
}

impl Pack {
    /// The pack as [`load_index`] gives it.
    pub fn into_index(self) -> Pack<ProblemIndex> {
        let index = |problem: Problem| ProblemIndex {
            slug: problem.slug,
            meta: problem.meta,
            statement: problem.statement,
            hints: problem.hints,
            solution: problem.solution,
        };
        Pack {
            manifest: self.manifest,
            problems: self.problems.into_iter().map(index).collect(),
            wiki: self.wiki,
            sets: self.sets,
            roadmaps: self.roadmaps,
            decks: self.decks,
            quizzes: self.quizzes,
        }
    }
}

/// The files of a problem that [`load_index`] reads.
pub const INDEX_FILES: [&str; 4] = [META_FILE, STATEMENT_FILE, HINTS_FILE, SOLUTION_FILE];

impl Problem {
    /// The numbers of the cases shown as examples: `meta.examples`, or the first three.
    pub fn example_numbers(&self) -> Vec<u32> {
        if self.meta.examples.is_empty() {
            (1..=self.cases.len().min(3) as u32).collect()
        } else {
            self.meta.examples.clone()
        }
    }

    /// Whether a case may come without an expected value: always, except under the `custom`
    /// checker, where `check.py` has to define `expected` ([`defines_expected`]) to derive one
    /// from the reference solution's call.
    pub fn derives_expected(&self) -> bool {
        !matches!(self.meta.checker, Checker::Custom)
            || self.check.as_deref().is_some_and(defines_expected)
    }
}

/// The file name of case number `n` (from 1): `001.json`, …, `999.json`, `1000.json`.
pub fn case_file_name(n: u32) -> String {
    format!("{n:03}.json")
}

/// Validates the pack in `dir`, returning everything wrong with it; empty when it is valid.
///
/// It does not stop at the first problem: every file is checked, and each finding names its path
/// relative to `dir`.
pub fn validate(dir: &Path) -> Vec<Diagnostic> {
    load(dir).err().unwrap_or_default()
}

/// Reads and validates the pack in `dir`. On failure, returns every [`Diagnostic`], sorted by path.
pub fn load(dir: &Path) -> Result<Pack, Vec<Diagnostic>> {
    match load_partial(dir) {
        Ok((pack, diagnostics)) if diagnostics.is_empty() => Ok(pack),
        Ok((_, diagnostics)) | Err(diagnostics) => Err(diagnostics),
    }
}

/// Reads as much of the pack in `dir` as is valid: the pack with every valid problem, wiki page,
/// set, roadmap and quiz, and the [`Diagnostic`]s of everything left out or wrong, sorted by path. A pack with no
/// diagnostics is
/// exactly what [`load`] returns.
///
/// Fails, with every diagnostic, when there is no usable pack at all: `pack.toml` is missing or
/// wrong, or `problems/` cannot be read.
pub fn load_partial(dir: &Path) -> Result<(Pack, Vec<Diagnostic>), Vec<Diagnostic>> {
    read_pack(dir, Loader::problem)
}

/// [`load_partial`] reading of each problem only its [`INDEX_FILES`], so that its time does not
/// grow with the cases. Only what is in those files is checked: a problem whose code, checker,
/// images or cases are wrong is listed all the same, and [`load_problem`] refuses it.
pub fn load_index(dir: &Path) -> Result<(Pack<ProblemIndex>, Vec<Diagnostic>), Vec<Diagnostic>> {
    read_pack(dir, Loader::index)
}

/// A problem as one of the loaders reads it.
trait Slugged {
    fn slug(&self) -> &str;
    /// `meta.toml`'s `topics`.
    fn topics(&self) -> &[String];
}

impl Slugged for Problem {
    fn slug(&self) -> &str {
        &self.slug
    }

    fn topics(&self) -> &[String] {
        &self.meta.topics
    }
}

impl Slugged for ProblemIndex {
    fn slug(&self) -> &str {
        &self.slug
    }

    fn topics(&self) -> &[String] {
        &self.meta.topics
    }
}

/// Reads the pack in `dir`, each problem with `problem`.
fn read_pack<'a, P: Slugged>(
    dir: &'a Path,
    problem: fn(&mut Loader<'a>, &Path, String) -> Option<P>,
) -> Result<(Pack<P>, Vec<Diagnostic>), Vec<Diagnostic>> {
    let mut loader = Loader {
        root: dir,
        diagnostics: Vec::new(),
    };
    let manifest = loader.manifest();
    // Whatever is wrong with `pack.toml` makes the whole pack unusable.
    let manifest_is_sound = loader.diagnostics.is_empty();
    let found = loader.problems(problem);
    if let (Some(manifest), Some((slugs, _))) = (&manifest, &found) {
        loader.order(manifest, slugs);
    }
    let sets = loader.sets();
    let mut diagnostics = loader.diagnostics;
    let (wiki, wrong_pages) = load_wiki(dir);
    diagnostics.extend(wrong_pages);
    let roadmaps = load_roadmaps(dir, &mut diagnostics);
    // A deck is of a topic the pack names: in a roadmap, a page or a problem.
    let mut topics: BTreeSet<String> = roadmaps
        .iter()
        .flat_map(|file| file.roadmap.topics.iter().map(|topic| topic.name.clone()))
        .chain(wiki.iter().flat_map(|page| page.topics.iter().cloned()))
        .collect();
    if let Some((_, problems)) = &found {
        topics.extend(problems.iter().flat_map(|p| p.topics().iter().cloned()));
    }
    let decks = load_decks(dir, &topics, &wiki, &mut diagnostics);
    let quizzes = load_quizzes(dir, &mut diagnostics);
    if found.as_ref().is_some_and(|(names, _)| names.is_empty()) && wiki.is_empty() {
        diagnostics.push(Diagnostic {
            path: PathBuf::from(PROBLEMS_DIR),
            reason: "has no problems, and the pack has no wiki pages".to_owned(),
        });
    }
    diagnostics.sort();
    let (Some(manifest), Some((_, mut problems))) = (manifest.filter(|_| manifest_is_sound), found)
    else {
        return Err(diagnostics);
    };
    let rank = |slug: &str| manifest.problems.iter().position(|s| s == slug);
    problems.sort_by(|a, b| {
        // Listed problems first, in their listed order; then the rest by slug.
        let (ra, rb) = (rank(a.slug()), rank(b.slug()));
        match (ra, rb) {
            (Some(x), Some(y)) => x.cmp(&y),
            (Some(_), None) => std::cmp::Ordering::Less,
            (None, Some(_)) => std::cmp::Ordering::Greater,
            (None, None) => a.slug().cmp(b.slug()),
        }
    });
    let pack = Pack {
        manifest,
        problems,
        wiki,
        sets,
        roadmaps,
        decks,
        quizzes,
    };
    Ok((pack, diagnostics))
}

/// Reads and validates one problem of the pack in `dir`, `problems/<slug>/`, without reading the
/// others or `pack.toml`. On failure, returns every [`Diagnostic`], sorted by path.
pub fn load_problem(dir: &Path, slug: &str) -> Result<Problem, Vec<Diagnostic>> {
    let path = Path::new(PROBLEMS_DIR).join(slug);
    let mut loader = Loader {
        root: dir,
        diagnostics: Vec::new(),
    };
    // Checked first, so a slug can never name a path outside `problems/`.
    if !is_slug(slug) {
        loader.report(Path::new(PROBLEMS_DIR), format!("`{slug}` is not a slug"));
    } else if !dir.join(&path).is_dir() {
        loader.report(&path, "missing");
    } else if let Some(problem) = loader.problem(&path, slug.to_owned()) {
        return Ok(problem);
    }
    loader.diagnostics.sort();
    Err(loader.diagnostics)
}

struct Loader<'a> {
    root: &'a Path,
    diagnostics: Vec<Diagnostic>,
}

/// A problem's [`INDEX_FILES`], each `None` when it is missing or cannot be parsed.
struct Texts {
    meta: Option<Meta>,
    statement: Option<String>,
    hints: Option<Vec<String>>,
    solution: Option<String>,
}

impl Loader<'_> {
    fn report(&mut self, path: &Path, reason: impl Into<String>) {
        self.diagnostics.push(Diagnostic {
            path: path.to_owned(),
            reason: reason.into(),
        });
    }

    /// Reads a required file, reporting it when missing or unreadable.
    fn read(&mut self, path: &Path) -> Option<String> {
        match fs::read_to_string(self.root.join(path)) {
            Ok(text) => Some(text),
            Err(e) if e.kind() == io::ErrorKind::NotFound => {
                self.report(path, "missing");
                None
            }
            Err(e) => {
                self.report(path, format!("cannot read: {e}"));
                None
            }
        }
    }

    /// Reads an optional file; `None` when it does not exist.
    fn read_optional(&mut self, path: &Path) -> Option<String> {
        if self.root.join(path).exists() {
            self.read(path)
        } else {
            None
        }
    }

    /// The sorted entry names of a required directory, leaving out hidden entries (a name that
    /// starts with `.`, such as `.DS_Store`), which are not part of the pack.
    fn list(&mut self, path: &Path) -> Option<Vec<String>> {
        let entries = match fs::read_dir(self.root.join(path)) {
            Ok(entries) => entries,
            Err(e) if e.kind() == io::ErrorKind::NotFound => {
                self.report(path, "missing");
                return None;
            }
            Err(e) => {
                self.report(path, format!("cannot read: {e}"));
                return None;
            }
        };
        let mut names = Vec::new();
        for entry in entries {
            match entry {
                Ok(entry) => match entry.file_name().into_string() {
                    Ok(name) if name.starts_with('.') => {}
                    Ok(name) => names.push(name),
                    Err(name) => self.report(&path.join(&name), "the file name is not valid UTF-8"),
                },
                Err(e) => self.report(path, format!("cannot read: {e}")),
            }
        }
        names.sort();
        Some(names)
    }

    fn manifest(&mut self) -> Option<Manifest> {
        let path = Path::new(PACK_FILE);
        let text = self.read(path)?;
        let manifest = match Manifest::parse(&text) {
            Ok(manifest) => manifest,
            Err(e) => {
                self.report(path, toml_reason(&text, &e, 0));
                return None;
            }
        };
        for reason in manifest.errors() {
            self.report(path, reason);
        }
        let dir_name = self
            .root
            .canonicalize()
            .ok()
            .and_then(|dir| dir.file_name().map(|n| n.to_string_lossy().into_owned()));
        if let Some(dir_name) = dir_name
            && dir_name != manifest.name
        {
            self.report(
                path,
                format!(
                    "name `{}` differs from the pack's directory name `{dir_name}`",
                    manifest.name
                ),
            );
        }
        Some(manifest)
    }

    /// Checks `pack.toml`'s `problems` order against the problem directories found.
    fn order(&mut self, manifest: &Manifest, slugs: &BTreeSet<String>) {
        for slug in &manifest.problems {
            if !slugs.contains(slug) {
                self.report(
                    Path::new(PACK_FILE),
                    format!("problems lists `{slug}`, which is not a problem in problems/"),
                );
            }
        }
    }

    /// Reads `sets/`, which a pack need not have: every valid set, by id.
    fn sets(&mut self) -> Vec<ProblemSet> {
        let dir = Path::new(SETS_DIR);
        if !self.root.join(dir).exists() {
            return Vec::new();
        }
        let mut sets = Vec::new();
        for name in self.list(dir).unwrap_or_default() {
            let path = dir.join(&name);
            let Some(id) = name
                .strip_suffix(".toml")
                .filter(|_| self.root.join(&path).is_file())
            else {
                self.report(&path, "not a set file; sets/ holds files named <id>.toml");
                continue;
            };
            let Some(text) = self.read(&path) else {
                continue;
            };
            let set = match ProblemSet::parse(id, &text) {
                Ok(set) => set,
                Err(e) => {
                    self.report(&path, toml_reason(&text, &e, 0));
                    continue;
                }
            };
            let errors = set.errors();
            if errors.is_empty() {
                sets.push(set);
            }
            for reason in errors {
                self.report(&path, reason);
            }
        }
        sets
    }

    /// Reads `problems/`: the names of its problem directories (valid or not), and every problem
    /// that `problem` finds valid. A pack without the directory has no problem, as one that
    /// teaches from its wiki alone may; `None` when it is there but cannot be read.
    fn problems<P>(
        &mut self,
        problem: fn(&mut Self, &Path, String) -> Option<P>,
    ) -> Option<(BTreeSet<String>, Vec<P>)> {
        let dir = Path::new(PROBLEMS_DIR);
        // A pack may teach from its wiki alone; `read_pack` refuses one with neither.
        if self.root.is_dir() && self.root.join(dir).symlink_metadata().is_err() {
            return Some((BTreeSet::new(), Vec::new()));
        }
        let names = self.list(dir)?;
        let mut slugs = BTreeSet::new();
        let mut problems = Vec::new();
        for name in names {
            let path = dir.join(&name);
            if !self.root.join(&path).is_dir() {
                self.report(
                    &path,
                    "not a directory; problems/ holds one directory per problem",
                );
            } else if !is_slug(&name) {
                self.report(
                    &path,
                    "the directory name is not a slug (lowercase letters, digits and single hyphens)",
                );
            } else {
                slugs.insert(name.clone());
                problems.extend(problem(self, &path, name));
            }
        }
        Some((slugs, problems))
    }

    /// Reads and checks the [`INDEX_FILES`] of the problem in `dir`, but not their images.
    fn texts(&mut self, dir: &Path) -> Texts {
        let meta_path = dir.join(META_FILE);
        let meta = self
            .read(&meta_path)
            .and_then(|text| match Meta::parse(&text) {
                Ok(meta) => Some(meta),
                Err(e) => {
                    self.report(&meta_path, toml_reason(&text, &e, 0));
                    None
                }
            });
        if let Some(meta) = &meta {
            for reason in meta.errors() {
                self.report(&meta_path, reason);
            }
        }

        let statement_path = dir.join(STATEMENT_FILE);
        let statement = self.read(&statement_path);
        for reason in statement
            .as_deref()
            .map(statement_errors)
            .unwrap_or_default()
        {
            self.report(&statement_path, reason);
        }

        let hints_path = dir.join(HINTS_FILE);
        let hints = self
            .read(&hints_path)
            .and_then(|text| match parse_hints(&text) {
                Ok(hints) => Some(hints),
                Err(reason) => {
                    self.report(&hints_path, reason);
                    None
                }
            });

        let solution_path = dir.join(SOLUTION_FILE);
        let solution = self.read(&solution_path);
        if solution.as_deref().is_some_and(|s| s.trim().is_empty()) {
            self.report(&solution_path, "is empty");
        }

        Texts {
            meta,
            statement,
            hints,
            solution,
        }
    }

    fn index(&mut self, dir: &Path, slug: String) -> Option<ProblemIndex> {
        let before = self.diagnostics.len();
        let texts = self.texts(dir);
        if self.diagnostics.len() > before {
            return None;
        }
        Some(ProblemIndex {
            slug,
            meta: texts.meta?,
            statement: texts.statement?,
            hints: texts.hints?,
            solution: texts.solution?,
        })
    }

    fn problem(&mut self, dir: &Path, slug: String) -> Option<Problem> {
        let before = self.diagnostics.len();
        let Texts {
            meta,
            statement,
            hints,
            solution,
        } = self.texts(dir);
        let meta_path = dir.join(META_FILE);
        let statement_path = dir.join(STATEMENT_FILE);
        let hints_path = dir.join(HINTS_FILE);
        let solution_path = dir.join(SOLUTION_FILE);

        self.images(dir, &statement_path, statement.as_deref());
        self.images(dir, &hints_path, hints.iter().flatten().map(String::as_str));
        self.images(dir, &solution_path, solution.as_deref());

        let python = |loader: &mut Self, file: &str| {
            let path = dir.join(file);
            let source = loader.read(&path)?;
            if let Some(meta) = &meta {
                let class = &meta.signature.class;
                // A design problem's methods and a round trip's decoding method too.
                let methods = std::iter::once(&meta.signature.method)
                    .chain(
                        meta.design
                            .iter()
                            .flat_map(|d| d.methods.iter().map(|m| &m.name)),
                    )
                    .chain(meta.round_trip.iter().map(|r| &r.decode));
                let mut reasons: Vec<String> = Vec::new();
                for method in methods {
                    if let Err(reason) = defines_method(&source, class, method)
                        && !reasons.contains(&reason)
                    {
                        reasons.push(reason);
                    }
                }
                for reason in reasons {
                    loader.report(&path, reason);
                }
            }
            Some(source)
        };
        let reference = python(self, REFERENCE_FILE);
        let starter = python(self, STARTER_FILE);

        let check_path = dir.join(CHECK_FILE);
        let check = self.read_optional(&check_path);
        if let Some(meta) = &meta {
            let custom = meta.checker == Checker::Custom;
            if custom && check.is_none() && !self.root.join(&check_path).exists() {
                self.report(&check_path, "missing; the `custom` checker needs it");
            } else if !custom && check.is_some() {
                self.report(
                    &check_path,
                    format!(
                        "present, but the checker is `{}`; only `custom` uses check.py",
                        meta.checker.kind()
                    ),
                );
            }
        }

        let cases = self.cases(&dir.join(TESTS_DIR), meta.as_ref());

        if let (Some(meta), Some(cases)) = (&meta, &cases) {
            for &n in &meta.examples {
                if n == 0 || n as usize > cases.len() {
                    self.report(
                        &meta_path,
                        format!(
                            "examples lists case {n}, but there are {} cases",
                            cases.len()
                        ),
                    );
                }
            }
        }

        if self.diagnostics.len() > before {
            return None;
        }
        Some(Problem {
            slug,
            meta: meta?,
            statement: statement?,
            hints: hints?,
            solution: solution?,
            reference: reference?,
            starter: starter?,
            check,
            cases: cases?,
        })
    }

    /// Reports every image of `file`'s Markdown that the problem in `dir` cannot show. `texts` are
    /// the pieces of the file that are rendered each on its own.
    fn images<'t>(&mut self, dir: &Path, file: &Path, texts: impl IntoIterator<Item = &'t str>) {
        let references: BTreeSet<String> = texts.into_iter().flat_map(image_references).collect();
        for reference in references {
            if let Err(reason) = locate_image(&self.root.join(dir), &reference) {
                self.report(file, format!("image `{reference}`: {reason}"));
            }
        }
    }

    /// Reads `tests/`: `001.json`, `002.json`, … numbered from 1 without gaps.
    ///
    /// The numbers come from the file names, before any file is read, so a case that fails to
    /// parse is reported for what it is and does not also leave a gap.
    fn cases(&mut self, dir: &Path, meta: Option<&Meta>) -> Option<Vec<Case>> {
        let names = self.list(dir)?;
        let mut complete = true;
        // Every number a case file claims, even when its name is not the canonical one.
        let mut numbers = BTreeSet::new();
        let mut files = Vec::new();
        for name in names {
            let path = dir.join(&name);
            let number = name
                .strip_suffix(".json")
                .filter(|n| n.len() >= 3 && n.bytes().all(|b| b.is_ascii_digit()))
                .and_then(|n| n.parse::<u32>().ok());
            let Some(number) = number else {
                self.report(
                    &path,
                    "not a case file; cases are named NNN.json (001.json, …)",
                );
                complete = false;
                continue;
            };
            if number == 0 {
                self.report(&path, "case numbers start at 001");
                complete = false;
                continue;
            }
            numbers.insert(number);
            if name != case_file_name(number) {
                self.report(
                    &path,
                    format!("case {number} should be named {}", case_file_name(number)),
                );
                complete = false;
                continue;
            }
            files.push((number, path));
        }
        if numbers.is_empty() {
            self.report(dir, "has no cases");
            return None;
        }
        // `numbers` is sorted numerically (`101` before `1000`): the first gap is the first number
        // that is not its position.
        if let Some(wanted) = (1..)
            .zip(&numbers)
            .find_map(|(i, &n)| (n != i).then_some(i))
        {
            self.report(
                &dir.join(case_file_name(wanted)),
                "missing; cases are numbered from 001 without gaps",
            );
            complete = false;
        }
        files.sort();
        let mut cases = Vec::with_capacity(files.len());
        for (_, path) in files {
            let Some(text) = self.read(&path) else {
                complete = false;
                continue;
            };
            let case = match Case::parse(&text) {
                Ok(case) => case,
                Err(e) => {
                    self.report(
                        &path,
                        format!("not a case ({{\"args\": [...], \"expected\": ...}}): {e}"),
                    );
                    complete = false;
                    continue;
                }
            };
            let Some(meta) = meta else {
                complete = false;
                continue;
            };
            match case.canonical(meta) {
                Ok(case) => cases.push(case),
                Err(reasons) => {
                    for reason in reasons {
                        self.report(&path, reason);
                    }
                    complete = false;
                }
            }
        }
        complete.then_some(cases)
    }
}

/// A TOML error as one line: `line L, column C: message`. `skipped` is how many lines of the file
/// come before `text`.
pub(super) fn toml_reason(text: &str, error: &toml::de::Error, skipped: usize) -> String {
    let message = error.message().trim();
    match error.span() {
        Some(span) => {
            let before = &text[..span.start.min(text.len())];
            let line = before.matches('\n').count() + 1 + skipped;
            let column = before.rsplit('\n').next().map_or(0, |l| l.chars().count()) + 1;
            format!("line {line}, column {column}: {message}")
        }
        None => message.to_owned(),
    }
}
