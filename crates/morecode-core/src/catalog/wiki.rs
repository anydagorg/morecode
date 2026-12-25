//! The wiki pages of every loaded pack: which pack has each slug, what each page names and links
//! to, and what those references reach once every pack has been read.

use std::cmp::Reverse;
use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use morecode_judge::pack::{self, Subject, WikiPage};

use super::{Diagnostic, Origin};
use crate::store::{WikiSummary, fold};

/// What the catalog keeps of a page it has read.
#[derive(Debug)]
pub(super) struct ReadPage {
    slug: String,
    title: String,
    topics: Vec<String>,
    overview: Option<String>,
    order: Option<u32>,
    problems: Vec<String>,
    links: Vec<String>,
    words: usize,
}

/// The words of a page's Markdown: what has a letter or a digit in it, so that a `##`, a `|---|`
/// or a fence is none. Code counts, as it is read.
pub(super) fn words(markdown: &str) -> usize {
    markdown
        .split_whitespace()
        .filter(|word| word.chars().any(char::is_alphanumeric))
        .count()
}

impl From<WikiPage> for ReadPage {
    fn from(page: WikiPage) -> Self {
        Self {
            links: page.links(),
            words: words(&page.body),
            slug: page.slug,
            title: page.title,
            topics: page.topics,
            overview: page.overview,
            order: page.order,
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
    pub subject: Subject,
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
    /// How many words its Markdown has ([`words`]).
    pub words: usize,
}

/// Every listed page.
#[derive(Debug, Default)]
pub(super) struct Wiki {
    /// In the index's order (see [`Wiki::gather`]).
    pages: Vec<Page>,
}

/// Where a topic's pages come in the index, subject by subject: first those about no topic, then
/// the topics of the learning paths, as `topic_order` has them, then the others by name. A topic
/// is a topic of one subject: two subjects may have topics of the same name.
fn topic_place(
    subject: Subject,
    topic: Option<&str>,
    topic_order: &[(Subject, &str)],
) -> (Subject, u8, usize, String, String) {
    let Some(topic) = topic else {
        return (subject, 0, 0, String::new(), String::new());
    };
    match topic_order
        .iter()
        .position(|place| *place == (subject, topic))
    {
        Some(at) => (subject, 1, at, String::new(), String::new()),
        None => (subject, 2, 0, fold(topic), topic.to_owned()),
    }
}

impl Wiki {
    /// Lists the pages of `sources`, in the order the packs load: the first pack to have a slug
    /// wins, and the first to have an overview of a topic. `problems` are the listed problems and
    /// where each comes from; `topic_order` is the topics in the order to read them, each with its
    /// subject.
    ///
    /// The index's order is subject by subject, then topic by topic, each page under the one it
    /// belongs to: the overview, then each pack's pages by their `order`, those without one after,
    /// and by title. A topic has one overview in each subject.
    ///
    /// Also gives what is wrong: the pages left out for their slug, the overviews a topic has no
    /// place for, and every name of a problem or a page that no pack has.
    pub fn gather(
        sources: &[Source<'_>],
        problems: &BTreeMap<String, Origin>,
        topic_order: &[(Subject, &str)],
    ) -> (Self, Vec<Diagnostic>) {
        let mut owners: BTreeMap<&str, usize> = BTreeMap::new();
        for (at, source) in sources.iter().enumerate() {
            for page in source.pages {
                owners.entry(&page.slug).or_insert(at);
            }
        }

        let mut pages = Vec::new();
        let mut overviews: BTreeMap<(Subject, &str), (&str, &str)> = BTreeMap::new();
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
                let mut overview = page.overview.clone();
                if overview.is_some()
                    && let Some(topic) = page.topics.first()
                {
                    match overviews.get(&(source.subject, topic.as_str())) {
                        Some((pack, slug)) => {
                            overview = None;
                            report(
                                path,
                                format!(
                                    "is listed as an ordinary page: `{topic}` already has an \
                                     overview, `{slug}` of the pack `{pack}`"
                                ),
                            );
                        }
                        None => {
                            overviews.insert((source.subject, topic), (source.pack, &page.slug));
                        }
                    }
                }
                let place = (
                    topic_place(
                        source.subject,
                        page.topics.first().map(String::as_str),
                        topic_order,
                    ),
                    Reverse(overview.is_some()),
                    at,
                    (page.order.is_none(), page.order),
                    fold(&page.title),
                    page.slug.clone(),
                );
                let page = Page {
                    summary: WikiSummary {
                        slug: page.slug.clone(),
                        pack: source.pack.to_owned(),
                        subject: source.subject,
                        title: page.title.clone(),
                        topics: page.topics.clone(),
                        overview,
                    },
                    dir: source.dir.to_owned(),
                    problems: named,
                    links: page.links.clone(),
                    words: page.words,
                };
                pages.push((place, page));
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
        pages.sort_by(|(a, _), (b, _)| a.cmp(b));
        let pages = pages.into_iter().map(|(_, page)| page).collect();
        (Self { pages }, diagnostics)
    }

    /// The listed pages' index rows, in order.
    pub fn summaries(&self) -> Vec<WikiSummary> {
        self.pages.iter().map(|page| page.summary.clone()).collect()
    }

    pub fn page(&self, slug: &str) -> Option<&Page> {
        self.pages.iter().find(|page| page.summary.slug == slug)
    }

    /// The pages of `subject` that belong to `topic` (the first of their `topics`), in the index's
    /// order: its overview, if it has one, then the others by their `order`.
    pub fn of_topic<'a>(
        &'a self,
        subject: Subject,
        topic: &'a str,
    ) -> impl Iterator<Item = &'a Page> {
        self.pages.iter().filter(move |page| {
            page.summary.subject == subject && page.summary.topic() == Some(topic)
        })
    }

    /// The pages of the same subject and topic that come just before `slug` and just after it. The
    /// pages of a subject about no topic follow each other too.
    pub fn beside(&self, slug: &str) -> (Option<WikiSummary>, Option<WikiSummary>) {
        let Some(at) = self.pages.iter().position(|page| page.summary.slug == slug) else {
            return (None, None);
        };
        let here = &self.pages[at].summary;
        let (subject, topic) = (here.subject, here.topic());
        let same = |at: Option<usize>| {
            let page = &self.pages.get(at?)?.summary;
            (page.subject == subject && page.topic() == topic).then(|| page.clone())
        };
        (same(at.checked_sub(1)), same(at.checked_add(1)))
    }

    /// The pages that walk through `problem`, or that explain one of `topics` in the problem's
    /// `subject`, in the index's order but with those that belong to the first topic, the problem's
    /// main one, before the others, then those that explain it too.
    pub fn about(&self, subject: Subject, problem: &str, topics: &[String]) -> Vec<WikiSummary> {
        let mut pages: Vec<WikiSummary> = self
            .pages
            .iter()
            .filter(|page| {
                page.problems.iter().any(|named| named == problem)
                    || (page.summary.subject == subject
                        && page
                            .summary
                            .topics
                            .iter()
                            .any(|topic| topics.contains(topic)))
            })
            .map(|page| page.summary.clone())
            .collect();
        if let Some(main) = topics.first() {
            // A stable sort, so each group stays in the index's order.
            // A page of another subject that names the problem is not about its topic, whatever the
            // name of its own.
            pages.sort_by_key(|page| {
                let same = page.subject == subject;
                Reverse((
                    same && page.topic() == Some(main),
                    same && page.topics.contains(main),
                ))
            });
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
