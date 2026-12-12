//! The wiki pages of every loaded pack: which pack has each slug, what each page names and links
//! to, and what those references reach once every pack has been read.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use morecode_judge::pack::{self, WikiPage};

use super::{Diagnostic, Origin};
use crate::store::{WikiSummary, fold};

/// What the catalog keeps of a page it has read.
#[derive(Debug)]
pub(super) struct ReadPage {
    slug: String,
    title: String,
    topics: Vec<String>,
    problems: Vec<String>,
    links: Vec<String>,
}

impl From<WikiPage> for ReadPage {
    fn from(page: WikiPage) -> Self {
        Self {
            links: page.links(),
            slug: page.slug,
            title: page.title,
            topics: page.topics,
            problems: page.problems,
        }
    }
}

/// A `wiki:` link in one of a problem's Markdown files.
#[derive(Debug)]
pub(super) struct ProblemLink {
    problem: String,
    file: &'static str,
    target: String,
}

/// The `wiki:` links of a problem's statement, hints and solution article.
pub(super) fn problem_links(problem: &pack::ProblemIndex) -> Vec<ProblemLink> {
    let hints = problem
        .hints
        .iter()
        .map(|hint| (pack::HINTS_FILE, hint.as_str()));
    let files = [
        (pack::STATEMENT_FILE, problem.statement.as_str()),
        (pack::SOLUTION_FILE, problem.solution.as_str()),
    ];
    let found: BTreeSet<(&'static str, String)> = files
        .into_iter()
        .chain(hints)
        .flat_map(|(file, text)| {
            pack::wiki_links(text)
                .into_iter()
                .map(move |target| (file, target))
        })
        .collect();
    found
        .into_iter()
        .map(|(file, target)| ProblemLink {
            problem: problem.slug.clone(),
            file,
            target,
        })
        .collect()
}

/// A loaded pack, as far as the wiki goes.
pub(super) struct Source<'a> {
    pub dir: &'a Path,
    pub pack: &'a str,
    pub pages: &'a [ReadPage],
    pub links: &'a [ProblemLink],
}

#[derive(Debug)]
pub(super) struct Page {
    pub summary: WikiSummary,
    /// The pack's directory.
    pub dir: PathBuf,
    problems: Vec<String>,
    links: Vec<String>,
}

/// Every listed page.
#[derive(Debug, Default)]
pub(super) struct Wiki {
    /// In the index's order: by title ignoring case, then slug.
    pages: Vec<Page>,
}

impl Wiki {
    /// Lists the pages of `sources`, in the order the packs load: the first pack to have a slug
    /// wins. `problems` are the listed problems and where each comes from. Gives what is wrong: the
    /// pages left out for their slug, and every name of a problem or a page that no pack has.
    pub fn gather(
        sources: &[Source<'_>],
        problems: &BTreeMap<String, Origin>,
    ) -> (Self, Vec<Diagnostic>) {
        let mut owners: BTreeMap<&str, usize> = BTreeMap::new();
        for (at, source) in sources.iter().enumerate() {
            for page in source.pages {
                owners.entry(&page.slug).or_insert(at);
            }
        }

        let mut pages = Vec::new();
        let mut diagnostics = Vec::new();
        for (at, source) in sources.iter().enumerate() {
            let mut report = |path: PathBuf, reason: String| {
                diagnostics.push(Diagnostic {
                    pack_dir: source.dir.to_owned(),
                    path,
                    reason,
                });
            };
            let no_page = |target: &str| {
                format!("links to `wiki:{target}`, which is not a wiki page of any pack")
            };
            for page in source.pages {
                let path = Path::new(pack::WIKI_DIR).join(format!("{}.md", page.slug));
                let owner = owners[page.slug.as_str()];
                if owner != at {
                    report(
                        path,
                        format!(
                            "skipped: the pack `{}` already has a wiki page `{}`",
                            sources[owner].pack, page.slug
                        ),
                    );
                    continue;
                }
                let mut named = Vec::new();
                for problem in &page.problems {
                    if problems.contains_key(problem) {
                        named.push(problem.clone());
                    } else {
                        report(
                            path.clone(),
                            format!("problems lists `{problem}`, which no pack has; left out"),
                        );
                    }
                }
                for target in &page.links {
                    if !owners.contains_key(target.as_str()) {
                        report(path.clone(), no_page(target));
                    }
                }
                pages.push(Page {
                    summary: WikiSummary {
                        slug: page.slug.clone(),
                        pack: source.pack.to_owned(),
                        title: page.title.clone(),
                        topics: page.topics.clone(),
                    },
                    dir: source.dir.to_owned(),
                    problems: named,
                    links: page.links.clone(),
                });
            }
            for link in source.links {
                // A problem skipped for its slug is another pack's to report.
                if problems
                    .get(&link.problem)
                    .is_some_and(|origin| origin.dir == source.dir)
                    && !owners.contains_key(link.target.as_str())
                {
                    report(
                        Path::new(pack::PROBLEMS_DIR)
                            .join(&link.problem)
                            .join(link.file),
                        no_page(&link.target),
                    );
                }
            }
        }
        pages.sort_by_cached_key(|page| (fold(&page.summary.title), page.summary.slug.clone()));
        (Self { pages }, diagnostics)
    }

    /// The listed pages' index rows, in order.
    pub fn summaries(&self) -> Vec<WikiSummary> {
        self.pages.iter().map(|page| page.summary.clone()).collect()
    }

    pub fn page(&self, slug: &str) -> Option<&Page> {
        self.pages.iter().find(|page| page.summary.slug == slug)
    }

    /// The pages that explain one of `topics` or walk through `problem`, in the index's order but
    /// with those of the first topic, the problem's main one, before the others.
    pub fn about(&self, problem: &str, topics: &[String]) -> Vec<WikiSummary> {
        let mut pages: Vec<WikiSummary> = self
            .pages
            .iter()
            .filter(|page| {
                page.problems.iter().any(|named| named == problem)
                    || page
                        .summary
                        .topics
                        .iter()
                        .any(|topic| topics.contains(topic))
            })
            .map(|page| page.summary.clone())
            .collect();
        if let Some(main) = topics.first() {
            // A stable sort, so each group stays in the index's order.
            pages.sort_by_key(|page| !page.topics.contains(main));
        }
        pages
    }

    /// The other pages that link to `slug`.
    pub fn linking_to(&self, slug: &str) -> Vec<WikiSummary> {
        self.pages
            .iter()
            .filter(|page| {
                page.summary.slug != slug && page.links.iter().any(|target| target == slug)
            })
            .map(|page| page.summary.clone())
            .collect()
    }
}
