//! The catalog: loads the packs, fills the store's index from them, and lists and reads problems.
//!
//! [`Catalog::load`] reads every bundled pack and every user pack. Of a bundled pack's problems it
//! reads only what the index needs ([`pack::load_index`]), so that start-up does not grow with the
//! cases; the user's packs are read in full. A problem found invalid then is left out
//! and reported in [`Catalog::diagnostics`]; the rest of its pack still loads. A slug is unique
//! across packs, because the user's progress is kept by slug: the first pack to have it wins, in
//! the order `starter`, the other bundled packs by directory name, the user packs by directory
//! name. [`Catalog::reload`] reads again the packs whose files changed. Packs may also have wiki
//! pages ([`Catalog::wiki`], [`Catalog::wiki_page`]), whose slugs are unique across packs in the
//! same way. Each pack teaches a [`Subject`] ([`Catalog::subjects`]), and each subject has its own
//! learning path ([`Catalog::path`]). A debug build also loads the development packs, after the
//! bundled ones ([`PackDirs::dev`]). See `docs/architecture/catalog.md`.

mod decks;
mod hash;
mod locations;
mod path;
mod quizzes;
mod scaffold;
mod sets;
mod subjects;
mod wiki;

use std::collections::{BTreeMap, BTreeSet};
use std::ffi::OsStr;
use std::fmt;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use morecode_judge::pack::{self, Case, Checker, Design, Limits, RoundTrip, Signature};

use hash::Depth;

pub use crate::store::{Difficulty, ProblemSummary, SearchQuery, Sort, Status, WikiSummary};
pub use decks::{Deck, DeckCard};
pub use locations::{BUNDLED_PACK, DEV_PACKS, ENV_VAR, Locations, NotFound, PackDirs};
pub use morecode_judge::pack::{SetSection, Subject};
pub use path::{
    LearningPath, Lesson, Part, PathTopic, TopicCounts, TopicRef, TopicState, WORDS_PER_MINUTE,
    current_topic, topic_slug,
};
pub use quizzes::{AnswerError, Checked, PackQuiz, QuizSummary, TakeError, Taken};
pub use scaffold::{CreateError, LOCAL_PACK, NewProblem, create_problem};
pub use sets::PackSet;
pub use subjects::SubjectSummary;

use crate::store::{HiddenTopics, IndexProblem, Store, StoreError};

/// Something in a pack that was left out of the catalog, or that names what no pack has, and why.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Diagnostic {
    /// The pack's directory.
    pub pack_dir: PathBuf,
    /// The file or directory at fault, relative to `pack_dir`; empty for the pack itself.
    pub path: PathBuf,
    /// What is wrong, in one sentence.
    pub reason: String,
}

impl fmt::Display for Diagnostic {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut at = self.pack_dir.clone();
        if !self.path.as_os_str().is_empty() {
            at.push(&self.path);
        }
        write!(f, "{}: {}", at.display(), self.reason)
    }
}

/// What a [`Catalog::reload`] did.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Reload {
    /// The directories of the packs read again, because they are new or their files changed.
    pub read: Vec<PathBuf>,
    /// Whether the index differed from the packs and was rewritten.
    pub index_written: bool,
}

/// One case shown with a problem's statement.
#[derive(Debug, Clone, PartialEq)]
pub struct Example {
    /// The case's number: `tests/NNN.json`, from 1.
    pub number: u32,
    /// The case, in canonical form.
    pub case: Case,
}

/// A problem as its page shows it. The reference solution and the other cases are not here; the
/// judge reads them with [`Catalog::problem`].
#[derive(Debug, Clone, PartialEq)]
pub struct ProblemDetail {
    /// The list's view of it, with the user's progress.
    pub summary: ProblemSummary,
    /// The method; a design problem's constructor; a round trip's encoding method.
    pub signature: Signature,
    /// A design problem's methods, which its cases call after the constructor.
    pub design: Option<Design>,
    /// A round trip's decoding method.
    pub round_trip: Option<RoundTrip>,
    pub checker: Checker,
    pub limits: Limits,
    /// A link, shown with the title and never fetched.
    pub video: Option<String>,
    /// `problem.md`.
    pub statement: String,
    pub hints: Vec<String>,
    /// `solution.md`.
    pub solution: String,
    /// What the editor starts with.
    pub starter: String,
    /// The cases `meta.toml` names as examples, or the first three.
    pub examples: Vec<Example>,
    /// How many cases a Submit checks: every case of the pack.
    pub case_count: u32,
    /// The pack images the statement, hints and article show, by the path as written there.
    pub images: BTreeMap<String, pack::Image>,
    /// The wiki pages that explain one of its topics or name it, those of its main topic first.
    pub wiki: Vec<WikiSummary>,
}

/// A wiki page as its screen shows it.
#[derive(Debug, Clone, PartialEq)]
pub struct WikiDetail {
    /// The index's view of it.
    pub summary: WikiSummary,
    /// The page after its front matter. A link to another page is `wiki:<slug>`.
    pub markdown: String,
    /// The problems the page walks through that some pack has, in the order it names them, with
    /// the user's progress.
    pub problems: Vec<ProblemSummary>,
    /// The other pages that link to this one.
    pub backlinks: Vec<WikiSummary>,
    /// The page before this one in the topic it belongs to.
    pub previous: Option<WikiSummary>,
    /// The page after this one in the topic it belongs to.
    pub next: Option<WikiSummary>,
    /// The pack images the page shows, by the path as written there.
    pub images: BTreeMap<String, pack::Image>,
    /// The visuals it shows, by the path as written there, or why one cannot be shown.
    pub visuals: BTreeMap<String, Result<pack::Visual, String>>,
}

/// Why a problem could not be read.
#[derive(Debug, thiserror::Error)]
pub enum CatalogError {
    #[error(transparent)]
    Store(#[from] StoreError),

    /// No pack and none of the user's sets has this id.
    #[error("there is no set `{0}`")]
    UnknownSet(String),

    /// The problem does not load: its files changed after the catalog read them, or something the
    /// catalog does not read is wrong, as in a bundled problem's cases.
    #[error(
        "problem `{slug}` in {} does not load ({})",
        .pack_dir.display(),
        .diagnostics.first().map(ToString::to_string).unwrap_or_default()
    )]
    Unloadable {
        slug: String,
        pack_dir: PathBuf,
        diagnostics: Vec<pack::Diagnostic>,
    },

    /// The wiki page's file changed after the catalog read it, and it no longer loads.
    #[error(
        "wiki page `{slug}` in {} no longer loads ({}); reload the catalog",
        .pack_dir.display(),
        .diagnostics.first().map(ToString::to_string).unwrap_or_default()
    )]
    UnloadablePage {
        slug: String,
        pack_dir: PathBuf,
        diagnostics: Vec<pack::Diagnostic>,
    },
}

/// What the catalog keeps of a pack it has read.
#[derive(Debug)]
struct ReadPack {
    dir: PathBuf,
    hash: u64,
    name: String,
    /// What the pack teaches.
    subject: Subject,
    /// The valid problems in the pack's order; `position` is set when they are indexed.
    problems: Vec<IndexProblem>,
    pages: Vec<wiki::ReadPage>,
    /// The `wiki:` links of the valid problems.
    links: Vec<wiki::ProblemLink>,
    /// The valid sets, with every problem they name, known or not.
    sets: Vec<pack::ProblemSet>,
    /// Its learning paths, from `roadmaps/`.
    paths: Vec<pack::RoadmapFile>,
    /// Its decks of flashcards, from `cards/`.
    decks: Vec<pack::Deck>,
    /// Its valid quizzes, with every topic and part they name, known or not.
    quizzes: Vec<pack::QuizFile>,
    diagnostics: Vec<pack::Diagnostic>,
}

impl ReadPack {
    fn read(dir: PathBuf, hash: u64, depth: Depth) -> Self {
        let mut read = Self {
            dir,
            hash,
            name: String::new(),
            subject: Subject::default(),
            problems: Vec::new(),
            pages: Vec::new(),
            links: Vec::new(),
            sets: Vec::new(),
            paths: Vec::new(),
            decks: Vec::new(),
            quizzes: Vec::new(),
            diagnostics: Vec::new(),
        };
        let loaded = match depth {
            Depth::Index => pack::load_index(&read.dir),
            Depth::Full => pack::load_partial(&read.dir)
                .map(|(pack, diagnostics)| (pack.into_index(), diagnostics)),
        };
        match loaded {
            Ok((pack, diagnostics)) => {
                read.subject = pack.manifest.subject;
                read.name = pack.manifest.name;
                read.links = pack.problems.iter().flat_map(wiki::problem_links).collect();
                read.problems = pack
                    .problems
                    .into_iter()
                    .map(|problem| index_row(&read.dir, &read.name, read.subject, problem, depth))
                    .collect();
                read.pages = pack.wiki.into_iter().map(Into::into).collect();
                read.sets = pack.sets;
                read.paths = pack.roadmaps;
                read.decks = pack.decks;
                read.quizzes = pack.quizzes;
                read.diagnostics = diagnostics;
            }
            Err(diagnostics) => read.diagnostics = diagnostics,
        }
        read
    }
}

fn index_row(
    dir: &Path,
    pack: &str,
    subject: Subject,
    problem: pack::ProblemIndex,
    depth: Depth,
) -> IndexProblem {
    IndexProblem {
        hash: hash::problem_hash(dir, &problem.slug, depth),
        pack: pack.to_owned(),
        subject,
        position: 0,
        title: problem.meta.title,
        difficulty: difficulty(problem.meta.difficulty),
        limits: serde_json::to_string(&problem.meta.limits).expect("limits are plain numbers"),
        topics: problem.meta.topics,
        slug: problem.slug,
    }
}

fn difficulty(of: pack::Difficulty) -> Difficulty {
    match of {
        pack::Difficulty::Easy => Difficulty::Easy,
        pack::Difficulty::Medium => Difficulty::Medium,
        pack::Difficulty::Hard => Difficulty::Hard,
    }
}

/// The pack a listed problem comes from.
#[derive(Debug)]
struct Origin {
    dir: PathBuf,
    pack: String,
    subject: Subject,
}

/// The loaded packs. It holds no problem text or page text: [`Catalog::get`] and
/// [`Catalog::wiki_page`] read that from the pack.
#[derive(Debug)]
pub struct Catalog {
    dirs: PackDirs,
    packs: Vec<ReadPack>,
    /// Every listed slug, and where it comes from.
    slugs: BTreeMap<String, Origin>,
    wiki: wiki::Wiki,
    /// The packs' sets, resolved against `slugs`.
    sets: Vec<PackSet>,
    /// The packs' learning paths (their `roadmaps/` files), in the order the packs were loaded:
    /// the first of a subject is its path.
    paths: Vec<path::Listed>,
    /// Each subject some loaded pack teaches, with those packs in the order they loaded.
    subjects: BTreeMap<Subject, Vec<String>>,
    /// The topics' decks of flashcards, from the packs' `cards/`.
    decks: Vec<Deck>,
    /// The packs' quizzes, resolved against the paths and the wiki.
    quizzes: Vec<quizzes::PackQuiz>,
    diagnostics: Vec<Diagnostic>,
}

impl Catalog {
    /// Reads the packs in `dirs` and brings the index of `store` up to date with them.
    pub fn load(dirs: PackDirs, store: &Store) -> Result<Self, StoreError> {
        let mut catalog = Self {
            dirs,
            packs: Vec::new(),
            slugs: BTreeMap::new(),
            wiki: wiki::Wiki::default(),
            sets: Vec::new(),
            paths: Vec::new(),
            subjects: BTreeMap::new(),
            decks: Vec::new(),
            quizzes: Vec::new(),
            diagnostics: Vec::new(),
        };
        catalog.reload(store)?;
        Ok(catalog)
    }

    /// Looks at the packs again: reads those that are new or whose files changed, forgets those
    /// that are gone, and rewrites the index if it no longer matches. A pack that cannot be read
    /// is a diagnostic, not an error; only the store can fail.
    pub fn reload(&mut self, store: &Store) -> Result<Reload, StoreError> {
        let mut diagnostics = Vec::new();
        let mut known = std::mem::take(&mut self.packs);
        let mut read = Vec::new();
        let mut packs = Vec::new();
        let bundled = match &self.dirs.bundled {
            Some(dir) => bundled_packs(dir, &mut diagnostics),
            None => Vec::new(),
        };
        let dev = match &self.dirs.dev {
            Some(dir) => pack_dirs(dir, "development", &mut diagnostics),
            None => Vec::new(),
        };
        let user = pack_dirs(&self.dirs.user, "user", &mut diagnostics);
        // The bundled packs are checked in full before they ship; the others are checked here.
        let bundled = bundled.into_iter().map(|dir| (dir, Depth::Index));
        let others = dev.into_iter().chain(user).map(|dir| (dir, Depth::Full));
        for (dir, depth) in bundled.chain(others) {
            // Hashed before it is read: an edit in between shows up at the next reload.
            let hash = hash::pack_hash(&dir, depth);
            let same = known.iter().position(|p| p.dir == dir && p.hash == hash);
            packs.push(match same {
                Some(at) => known.swap_remove(at),
                None => {
                    read.push(dir.clone());
                    ReadPack::read(dir, hash, depth)
                }
            });
        }

        let starter = self.dirs.bundled.as_ref().map(|d| d.join(BUNDLED_PACK));
        let mut slugs = BTreeMap::new();
        let mut taken_by: BTreeMap<&str, &str> = BTreeMap::new();
        let mut rows = Vec::new();
        let mut kept = Vec::new();
        let mut paths = Vec::new();
        for pack in &packs {
            let mut report = |path: PathBuf, reason: String| {
                diagnostics.push(Diagnostic {
                    pack_dir: pack.dir.clone(),
                    path,
                    reason,
                });
            };
            let impostor = starter.as_ref().is_some_and(|dir| *dir != pack.dir);
            if impostor && pack.name == BUNDLED_PACK {
                report(
                    PathBuf::new(),
                    format!(
                        "skipped: the name `{BUNDLED_PACK}` belongs to the bundled pack; rename \
                         the directory and `name` in pack.toml"
                    ),
                );
                continue;
            }
            kept.push(pack);
            for found in &pack.diagnostics {
                report(found.path.clone(), found.reason.clone());
            }
            path::list(
                &mut paths,
                &pack.name,
                pack.subject,
                &pack.paths,
                &mut report,
            );
            for (position, problem) in (0..).zip(&pack.problems) {
                if let Some(owner) = taken_by.get(problem.slug.as_str()) {
                    report(
                        Path::new(pack::PROBLEMS_DIR).join(&problem.slug),
                        format!(
                            "skipped: the pack `{owner}` already has a problem `{}`",
                            problem.slug
                        ),
                    );
                    continue;
                }
                taken_by.insert(&problem.slug, &pack.name);
                let origin = Origin {
                    dir: pack.dir.clone(),
                    pack: pack.name.clone(),
                    subject: pack.subject,
                };
                slugs.insert(problem.slug.clone(), origin);
                rows.push(IndexProblem {
                    position,
                    ..problem.clone()
                });
            }
        }
        // The order `Store::problems` reads them back in.
        rows.sort_by(|a, b| (&a.pack, a.position, &a.slug).cmp(&(&b.pack, b.position, &b.slug)));
        let mut index_written = store.problems()? != rows;
        if index_written {
            store.replace_index(&rows)?;
        }
        // References are resolved now that every pack has said what it has.
        let sources: Vec<wiki::Source<'_>> = kept
            .iter()
            .map(|pack| wiki::Source {
                dir: &pack.dir,
                pack: &pack.name,
                subject: pack.subject,
                pages: &pack.pages,
                links: &pack.links,
            })
            .collect();
        let topic_order: Vec<(Subject, &str)> = paths
            .iter()
            .flat_map(|listed| {
                let subject = listed.subject();
                listed
                    .topics()
                    .into_iter()
                    .map(move |topic| (subject, topic))
            })
            .collect();
        let (wiki, found) = wiki::Wiki::gather(&sources, &slugs, &topic_order);
        diagnostics.extend(found);
        let decks = decks::gather(
            kept.iter().map(|pack| decks::Source {
                pack: &pack.name,
                subject: pack.subject,
                decks: &pack.decks,
            }),
            &mut |name, path, reason| {
                let dir = kept
                    .iter()
                    .find(|pack| pack.name == name)
                    .map(|pack| pack.dir.clone());
                diagnostics.push(Diagnostic {
                    pack_dir: dir.unwrap_or_default(),
                    path,
                    reason,
                });
            },
        );
        // Pack by pack, as they were loaded; what is not about one pack comes first.
        diagnostics.sort_by_key(|found| packs.iter().position(|pack| pack.dir == found.pack_dir));
        let mut subjects: BTreeMap<Subject, Vec<String>> = BTreeMap::new();
        // A pack that did not load has no name, and teaches nothing.
        for pack in kept.iter().filter(|pack| !pack.name.is_empty()) {
            subjects
                .entry(pack.subject)
                .or_default()
                .push(pack.name.clone());
        }
        // After the sort: what is wrong with the quizzes and the sets comes last.
        let known_topics: BTreeSet<(Subject, &str)> = topic_order.iter().copied().collect();
        let quizzes = quizzes::resolve(
            kept.iter().map(|pack| quizzes::Source {
                dir: &pack.dir,
                pack: &pack.name,
                subject: pack.subject,
                quizzes: &pack.quizzes,
            }),
            &known_topics,
            |slug| wiki.page(slug).is_some(),
            &mut diagnostics,
        );
        let sets = sets::resolve(
            kept.into_iter().map(|pack| sets::Source {
                dir: &pack.dir,
                pack: &pack.name,
                sets: &pack.sets,
            }),
            |slug| slugs.contains_key(slug),
            &mut diagnostics,
        );
        let pages = wiki.summaries();
        if store.search_wiki(None)? != pages {
            store.replace_wiki_index(&pages)?;
            index_written = true;
        }

        drop(sources);
        drop(known_topics);
        self.packs = packs;
        self.slugs = slugs;
        self.wiki = wiki;
        self.sets = sets;
        self.paths = paths;
        self.subjects = subjects;
        self.decks = decks;
        self.quizzes = quizzes;
        self.diagnostics = diagnostics;
        Ok(Reload {
            read,
            index_written,
        })
    }

    /// Everything the last load left out: pack by pack in the order they were loaded, then what
    /// was wrong with their quizzes and their sets.
    pub fn diagnostics(&self) -> &[Diagnostic] {
        &self.diagnostics
    }

    /// The directories this catalog loads.
    pub fn dirs(&self) -> &PackDirs {
        &self.dirs
    }

    /// Whether a pack has `slug`, as of the last load; no file is read.
    pub fn contains(&self, slug: &str) -> bool {
        self.slugs.contains_key(slug)
    }

    /// Whether a pack has the wiki page `slug`, as of the last load; no file is read.
    pub fn has_wiki_page(&self, slug: &str) -> bool {
        self.wiki.page(slug).is_some()
    }

    /// Every slug the last load listed, in order.
    pub fn slugs(&self) -> impl Iterator<Item = &str> {
        self.slugs.keys().map(String::as_str)
    }

    /// How many problems the last load listed.
    pub fn len(&self) -> usize {
        self.slugs.len()
    }

    /// Whether the last load listed no problem.
    pub fn is_empty(&self) -> bool {
        self.slugs.is_empty()
    }

    /// The sets the packs ship, in the order their packs loaded, then by id.
    pub fn pack_sets(&self) -> &[PackSet] {
        &self.sets
    }

    /// The pack's set `id`; `None` when no pack has it.
    pub fn pack_set(&self, id: &str) -> Option<&PackSet> {
        self.sets.iter().find(|set| set.id == id)
    }

    /// The problems that pass `query`, with the user's progress on each. A `set` filter names a
    /// pack's set.
    pub fn search(
        &self,
        store: &Store,
        query: &SearchQuery,
    ) -> Result<Vec<ProblemSummary>, CatalogError> {
        let within = match &query.set {
            Some(id) => Some(
                self.pack_set(id)
                    .map(|set| set.slugs().map(str::to_owned).collect::<Vec<_>>())
                    .ok_or_else(|| CatalogError::UnknownSet(id.clone()))?,
            ),
            None => None,
        };
        let mut found = store.search_problems(query, within.as_deref())?;
        if query.sort == Sort::Path {
            self.sort_by_path(&mut found);
        }
        Ok(found)
    }

    /// One problem that passes `query` and is not solved; `None` when there is none. `choose` is
    /// given how many there are and answers which one, from 0: a caller who wants a random one
    /// passes a random number, a test its own.
    pub fn pick(
        &self,
        store: &Store,
        query: &SearchQuery,
        choose: impl FnOnce(usize) -> usize,
    ) -> Result<Option<ProblemSummary>, CatalogError> {
        let mut unsolved = self.search(store, query)?;
        unsolved.retain(|problem| problem.status != Status::Solved);
        if unsolved.is_empty() {
            return Ok(None);
        }
        let chosen = choose(unsolved.len());
        Ok(Some(unsolved.swap_remove(chosen)))
    }

    /// The problem `slug` as the list gives it; `None` when no pack has it.
    pub fn summary(&self, store: &Store, slug: &str) -> Result<Option<ProblemSummary>, StoreError> {
        let within = [slug.to_owned()];
        Ok(store
            .search_problems(&SearchQuery::default(), Some(&within))?
            .pop())
    }

    /// The wiki pages whose topic and title pass `text`, by the rules of [`SearchQuery::text`],
    /// and that `subject` teaches if one is given: subject by subject, those about no topic, then
    /// topic by topic in the learning paths' order, each topic's overview first.
    pub fn wiki(
        &self,
        store: &Store,
        text: Option<&str>,
        subject: Option<Subject>,
    ) -> Result<Vec<WikiSummary>, StoreError> {
        let mut pages = store.search_wiki(text)?;
        if let Some(subject) = subject {
            pages.retain(|page| page.subject == subject);
        }
        Ok(pages)
    }

    /// The wiki page `slug`, read from its file now, with its problems and the pages that link to
    /// it; `None` when no pack has it.
    pub fn wiki_page(&self, store: &Store, slug: &str) -> Result<Option<WikiDetail>, CatalogError> {
        let Some(listed) = self.wiki.page(slug) else {
            return Ok(None);
        };
        let page = pack::load_wiki_page(&listed.dir, slug).map_err(|diagnostics| {
            CatalogError::UnloadablePage {
                slug: slug.to_owned(),
                pack_dir: listed.dir.clone(),
                diagnostics,
            }
        })?;
        let mut found: BTreeMap<String, ProblemSummary> = if page.problems.is_empty() {
            BTreeMap::new()
        } else {
            store
                .search_problems(&SearchQuery::default(), None)?
                .into_iter()
                .map(|problem| (problem.slug.clone(), problem))
                .collect()
        };
        let wiki = listed.dir.join(pack::WIKI_DIR);
        let images = images(&wiki, std::iter::once(&page.body));
        let visuals = pack::visual_references(&page.body)
            .into_iter()
            .map(|one| {
                let visual = pack::read_visual(&wiki, &one.path);
                (one.path, visual.map_err(|reasons| reasons.join("; ")))
            })
            .collect();
        let (previous, next) = self.wiki.beside(slug);
        Ok(Some(WikiDetail {
            summary: WikiSummary {
                slug: page.slug,
                pack: listed.summary.pack.clone(),
                subject: listed.summary.subject,
                title: page.title,
                topics: page.topics,
                // Which page is the overview follows the last load, as its place does.
                overview: page.overview.filter(|_| listed.summary.overview.is_some()),
            },
            markdown: page.body,
            problems: page
                .problems
                .iter()
                .filter_map(|slug| found.remove(slug))
                .collect(),
            backlinks: self.wiki.linking_to(slug),
            previous,
            next,
            images,
            visuals,
        }))
    }

    /// Everything the pack holds about `slug`, read from its files now; `None` when no pack has
    /// it.
    pub fn problem(&self, slug: &str) -> Result<Option<pack::Problem>, CatalogError> {
        match self.slugs.get(slug) {
            Some(origin) => read_problem(origin, slug).map(Some),
            None => Ok(None),
        }
    }

    /// The problem `slug` as its page shows it, with the user's progress; `None` when no pack has
    /// it.
    pub fn get(&self, store: &Store, slug: &str) -> Result<Option<ProblemDetail>, CatalogError> {
        let Some(origin) = self.slugs.get(slug) else {
            return Ok(None);
        };
        let problem = read_problem(origin, slug)?;
        let progress = store.progress(slug)?;
        let status = progress.as_ref().map_or(Status::Todo, |p| p.status);
        let best_runtime_ns = match progress.as_ref().and_then(|p| p.best_submission) {
            Some(id) => store.submission(id)?.and_then(|s| s.runtime_ns),
            None => None,
        };
        let examples = problem
            .example_numbers()
            .into_iter()
            .map(|number| Example {
                number,
                // The loader checked that every number names a case.
                case: problem.cases[number as usize - 1].clone(),
            })
            .collect();
        let images = images(
            &origin.dir.join(pack::PROBLEMS_DIR).join(slug),
            std::iter::once(&problem.statement)
                .chain(&problem.hints)
                .chain([&problem.solution]),
        );
        let wiki = self
            .wiki
            .about(origin.subject, &problem.slug, &problem.meta.topics);
        let topics_hidden = HiddenTopics::read(store)?.hides(&problem.slug, status);
        Ok(Some(ProblemDetail {
            summary: ProblemSummary {
                slug: problem.slug,
                pack: origin.pack.clone(),
                title: problem.meta.title,
                difficulty: difficulty(problem.meta.difficulty),
                topics: problem.meta.topics,
                topics_hidden,
                status,
                starred: progress.as_ref().is_some_and(|p| p.starred),
                best_runtime_ns,
            },
            signature: problem.meta.signature,
            design: problem.meta.design,
            round_trip: problem.meta.round_trip,
            checker: problem.meta.checker,
            limits: problem.meta.limits,
            video: problem.meta.video,
            statement: problem.statement,
            hints: problem.hints,
            solution: problem.solution,
            starter: problem.starter,
            examples,
            case_count: u32::try_from(problem.cases.len()).unwrap_or(u32::MAX),
            images,
            wiki,
        }))
    }
}

/// The images `texts` show from `dir`, by the path as written there.
fn images<'a>(
    dir: &Path,
    texts: impl IntoIterator<Item = &'a String>,
) -> BTreeMap<String, pack::Image> {
    texts
        .into_iter()
        .flat_map(|text| pack::image_references(text))
        // The loader checked each one; one deleted since then shows as its alternative text.
        .filter_map(|path| {
            let image = pack::read_image(dir, &path).ok()?;
            Some((path, image))
        })
        .collect()
}

fn read_problem(origin: &Origin, slug: &str) -> Result<pack::Problem, CatalogError> {
    pack::load_problem(&origin.dir, slug).map_err(|diagnostics| CatalogError::Unloadable {
        slug: slug.to_owned(),
        pack_dir: origin.dir.clone(),
        diagnostics,
    })
}

/// The packs under `bundled`: `starter` first, then the others by directory name.
fn bundled_packs(bundled: &Path, diagnostics: &mut Vec<Diagnostic>) -> Vec<PathBuf> {
    let mut dirs = pack_dirs(bundled, "bundled", diagnostics);
    // A stable sort, so the others stay in the order of their names.
    dirs.sort_by_key(|dir| dir.file_name() != Some(OsStr::new(BUNDLED_PACK)));
    dirs
}

/// The directories under `parent`, by name, leaving out hidden entries and plain files. `kind`
/// names the packs in the diagnostic for a `parent` that cannot be listed.
fn pack_dirs(parent: &Path, kind: &str, diagnostics: &mut Vec<Diagnostic>) -> Vec<PathBuf> {
    let listed = fs::read_dir(parent).and_then(|entries| {
        entries
            .map(|entry| entry.map(|entry| entry.file_name()))
            .collect::<io::Result<Vec<_>>>()
    });
    let mut names = match listed {
        Ok(names) => names,
        Err(error) => {
            if error.kind() != io::ErrorKind::NotFound {
                diagnostics.push(Diagnostic {
                    pack_dir: parent.to_owned(),
                    path: PathBuf::new(),
                    reason: format!("cannot read the {kind} packs: {error}"),
                });
            }
            return Vec::new();
        }
    };
    names.retain(|name| !name.as_encoded_bytes().starts_with(b"."));
    names.sort();
    names
        .into_iter()
        .map(|name| parent.join(name))
        .filter(|dir| dir.is_dir())
        .collect()
}
