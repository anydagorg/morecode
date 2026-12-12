//! Wiki pages: `wiki/<slug>.md`, Markdown notes with TOML front matter, and the `wiki:` links
//! between them.
//!
//! ```text
//! +++
//! title = "Variable window"
//! topics = ["Sliding Window"]          # the first is the one it belongs to
//! order = 2                            # optional: its place in that topic
//! problems = ["longest-substring"]     # optional
//! +++
//! See also [two pointers](wiki:two-pointers).
//! ```
//!
//! A topic's first page has `overview = "<the topic in one line>"` instead of an `order`.
//!
//! A page is checked on its own here. Whether the pages it links to and the problems it names
//! exist is for whoever has every pack to say, which the catalog does.

use std::collections::BTreeSet;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use pulldown_cmark::{Event, Options, Parser, Tag};
use serde::Deserialize;

use super::image::{image_references, is_image_name, locate_image};
use super::load::{Diagnostic, toml_reason};
use super::manifest::is_slug;
use super::statement::{level_one_headings, strip_bom};
use super::visual::{is_visual, visual_errors};

/// The directory of wiki pages, in a pack. Optional.
pub const WIKI_DIR: &str = "wiki";

/// What a link to another page starts with: `[text](wiki:<slug>)`.
pub const WIKI_SCHEME: &str = "wiki:";

/// The line that opens and closes the front matter.
const FENCE: &str = "+++";

/// A valid wiki page.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WikiPage {
    /// The file's name without `.md`.
    pub slug: String,
    pub title: String,
    /// The topics the page explains, named as problems name them, in the order written, without
    /// duplicates. The page belongs to the first; with none it is about no topic.
    pub topics: Vec<String>,
    /// The page is its topic's overview, and this is the topic in one line.
    pub overview: Option<String>,
    /// Its place among its pack's other pages of the topic, the lowest first.
    pub order: Option<u32>,
    /// The problems it walks through, in the order written, without duplicates. Whether each
    /// exists is not checked here.
    pub problems: Vec<String>,
    /// The Markdown after the front matter, without the blank lines around it.
    pub body: String,
}

/// The front matter, as written.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct FrontMatter {
    title: String,
    topics: Vec<String>,
    overview: Option<String>,
    order: Option<u32>,
    #[serde(default)]
    problems: Vec<String>,
}

impl WikiPage {
    /// Reads the text of `wiki/<slug>.md`; on failure, every reason it is wrong.
    pub fn parse(slug: &str, text: &str) -> Result<Self, Vec<String>> {
        let (front, body, body_line) = split(strip_bom(text))?;
        // The closing fence's line is not part of the TOML, and the opening one is line 1.
        let front: FrontMatter =
            toml::from_str(front).map_err(|e| vec![toml_reason(front, &e, 1)])?;
        let mut errors = Vec::new();
        let title = front.title.trim();
        if title.is_empty() {
            errors.push("title is empty".to_owned());
        }
        if front.topics.iter().any(|topic| topic.trim().is_empty()) {
            errors.push("a topic is empty".to_owned());
        }
        let overview = front.overview.as_deref().map(str::trim);
        if let Some(idea) = overview {
            if idea.is_empty() || idea.contains('\n') {
                errors.push("overview is not the topic in one line".to_owned());
            }
            if front.topics.is_empty() {
                errors.push("overview needs a topic in `topics`".to_owned());
            }
            if front.order.is_some() {
                errors.push("an overview comes first in its topic, so it has no order".to_owned());
            }
        }
        for problem in &front.problems {
            if !is_slug(problem) {
                errors.push(format!("problems lists `{problem}`, which is not a slug"));
            }
        }
        if body.trim().is_empty() {
            errors.push("has nothing after the front matter".to_owned());
        }
        for line in level_one_headings(body) {
            errors.push(format!(
                "line {}: a level-1 heading; the title comes from the front matter",
                body_line + line - 1
            ));
        }
        if !errors.is_empty() {
            return Err(errors);
        }
        let overview = overview.map(str::to_owned);
        Ok(Self {
            slug: slug.to_owned(),
            title: title.to_owned(),
            topics: without_repeats(front.topics),
            overview,
            order: front.order,
            problems: without_repeats(front.problems),
            body: trim_blank_lines(body).to_owned(),
        })
    }

    /// The slugs this page links to, as [`wiki_links`] finds them.
    pub fn links(&self) -> Vec<String> {
        wiki_links(&self.body)
    }
}

/// `names` in the order written, each once.
fn without_repeats(mut names: Vec<String>) -> Vec<String> {
    let mut seen = BTreeSet::new();
    names.retain(|name| seen.insert(name.clone()));
    names
}

/// The TOML between the two `+++` lines, the text after them and that text's first line number.
fn split(text: &str) -> Result<(&str, &str, usize), Vec<String>> {
    let is_fence = |line: &str| line.trim_end() == FENCE;
    let mut lines = text.split_inclusive('\n');
    let first = lines.next().unwrap_or_default();
    if !is_fence(first) {
        return Err(vec![format!(
            "does not start with a `{FENCE}` line, which opens the front matter"
        )]);
    }
    let mut end = first.len();
    for (number, line) in (2..).zip(lines) {
        if is_fence(line) {
            return Ok((
                &text[first.len()..end],
                &text[end + line.len()..],
                number + 1,
            ));
        }
        end += line.len();
    }
    Err(vec![format!(
        "the front matter is not closed by a `{FENCE}` line"
    )])
}

/// `text` without the blank lines at its start and the white space at its end. The first line
/// keeps its indentation, which may make it a code block.
fn trim_blank_lines(text: &str) -> &str {
    let blank: usize = text
        .split_inclusive('\n')
        .take_while(|line| line.trim().is_empty())
        .map(str::len)
        .sum();
    text[blank..].trim_end()
}

/// The page slugs `markdown` links to with `[text](wiki:<slug>)`, each once, sorted. A `#section`
/// after the slug is not part of it. Links are found as CommonMark reads them, so one shown in
/// code is not a link. What follows `wiki:` need not be a slug; no page then has it.
pub fn wiki_links(markdown: &str) -> Vec<String> {
    let targets: BTreeSet<String> = Parser::new_ext(markdown, Options::ENABLE_TABLES)
        .filter_map(|event| match event {
            Event::Start(Tag::Link { dest_url, .. }) => dest_url
                .strip_prefix(WIKI_SCHEME)
                .map(|rest| rest.split('#').next().unwrap_or_default().to_owned()),
            _ => None,
        })
        .collect();
    targets.into_iter().collect()
}

/// Reads `wiki/` of the pack in `dir`: every valid page, by slug, and what is wrong with the rest
/// and with the pages' [visuals](super::Visual), sorted by path. A pack without the directory has
/// no pages.
pub fn load_wiki(dir: &Path) -> (Vec<WikiPage>, Vec<Diagnostic>) {
    let mut pages = Vec::new();
    let mut diagnostics = Vec::new();
    let wiki = PathBuf::from(WIKI_DIR);
    let wrong = |path: &Path, reason: String| Diagnostic {
        path: path.to_owned(),
        reason,
    };
    let mut names = Vec::new();
    match fs::read_dir(dir.join(&wiki)) {
        Ok(entries) => {
            for entry in entries {
                match entry {
                    Ok(entry) => names.push(entry.file_name()),
                    Err(e) => diagnostics.push(wrong(&wiki, format!("cannot read: {e}"))),
                }
            }
        }
        Err(e) if e.kind() == io::ErrorKind::NotFound => {}
        Err(e) => diagnostics.push(wrong(&wiki, format!("cannot read: {e}"))),
    }
    names.retain(|name| !name.as_encoded_bytes().starts_with(b"."));
    names.sort();
    for name in names {
        let slug = name.to_str().and_then(|name| name.strip_suffix(".md"));
        let Some(slug) = slug.filter(|slug| is_slug(slug)) else {
            // Images and visuals, and the directories that hold them, are the pages' to name.
            let path = wiki.join(&name);
            let ends_md = path.extension().is_some_and(|e| e == "md");
            let shown = name
                .to_str()
                .is_some_and(|name| is_image_name(name) || is_visual(name));
            if ends_md || !(shown || dir.join(&path).is_dir()) {
                diagnostics.push(wrong(
                    &path,
                    "not a page, an image or a visual; pages are named <slug>.md".to_owned(),
                ));
            }
            continue;
        };
        match read_page(dir, slug) {
            Ok(page) => {
                // A wrong visual is shown as a message in its place, so the page is kept.
                let path = wiki.join(&name);
                diagnostics.extend(
                    visual_errors(&dir.join(&wiki), &page.body)
                        .into_iter()
                        .map(|reason| wrong(&path, reason)),
                );
                pages.push(page);
            }
            Err(found) => diagnostics.extend(found),
        }
    }
    diagnostics.sort();
    (pages, diagnostics)
}

/// Reads one page of the pack in `dir`, `wiki/<slug>.md`. Its visuals are not read: see
/// [`read_visual`](super::read_visual).
pub fn load_wiki_page(dir: &Path, slug: &str) -> Result<WikiPage, Vec<Diagnostic>> {
    // Checked first, so a slug can never name a path outside `wiki/`.
    if !is_slug(slug) {
        return Err(vec![Diagnostic {
            path: PathBuf::from(WIKI_DIR),
            reason: format!("`{slug}` is not a slug"),
        }]);
    }
    read_page(dir, slug)
}

fn read_page(dir: &Path, slug: &str) -> Result<WikiPage, Vec<Diagnostic>> {
    let path = Path::new(WIKI_DIR).join(format!("{slug}.md"));
    let at = |reason: String| Diagnostic {
        path: path.clone(),
        reason,
    };
    // Only a regular file is read: reading a pipe would block.
    let text = match fs::metadata(dir.join(&path)) {
        Ok(meta) if meta.is_file() => fs::read_to_string(dir.join(&path)),
        Ok(_) => return Err(vec![at("not a file".to_owned())]),
        Err(e) => Err(e),
    };
    let text = text.map_err(|e| {
        vec![at(match e.kind() {
            io::ErrorKind::NotFound => "missing".to_owned(),
            _ => format!("cannot read: {e}"),
        })]
    })?;
    let page = WikiPage::parse(slug, &text)
        .map_err(|reasons| reasons.into_iter().map(at).collect::<Vec<_>>())?;
    let missing: Vec<Diagnostic> = image_references(&page.body)
        .into_iter()
        .filter(|reference| !is_visual(reference))
        .filter_map(|reference| {
            let reason = locate_image(&dir.join(WIKI_DIR), &reference).err()?;
            Some(at(format!("image `{reference}`: {reason}")))
        })
        .collect();
    if missing.is_empty() {
        Ok(page)
    } else {
        Err(missing)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const PAGE: &str = "+++\n\
        title = \" Sliding window \"\n\
        topics = [\"Sliding Window\", \"Arrays & Hashing\", \"Sliding Window\"]\n\
        problems = [\"longest-substring\", \"two-sum\", \"longest-substring\"]\n\
        +++\n\
        \n\
        Keep a window. See [pointers](wiki:two-pointers).\n\
        \n";

    #[test]
    fn a_page_is_its_front_matter_and_markdown() {
        let expected = WikiPage {
            slug: "sliding-window".into(),
            title: "Sliding window".into(),
            topics: vec!["Sliding Window".into(), "Arrays & Hashing".into()],
            overview: None,
            order: None,
            problems: vec!["longest-substring".into(), "two-sum".into()],
            body: "Keep a window. See [pointers](wiki:two-pointers).".into(),
        };
        assert_eq!(
            WikiPage::parse("sliding-window", PAGE),
            Ok(expected.clone())
        );
        // A byte order mark and Windows line ends change nothing.
        let windows = format!("\u{feff}{}", PAGE.replace('\n', "\r\n"));
        assert_eq!(WikiPage::parse("sliding-window", &windows), Ok(expected));
        assert_eq!(
            WikiPage::parse("a", PAGE).unwrap().links(),
            ["two-pointers"]
        );
    }

    #[test]
    fn a_page_has_a_place_in_its_topic_or_is_its_overview() {
        let page = |keys: &str| {
            WikiPage::parse("a", &format!("+++\ntitle = \"A\"\n{keys}\n+++\nx"))
                .map(|page| (page.overview, page.order))
                .map_err(|reasons| reasons.join("\n"))
        };
        assert_eq!(
            page("topics = [\"Trees\"]\noverview = \" One root \""),
            Ok((Some("One root".into()), None))
        );
        assert_eq!(page("topics = [\"Trees\"]\norder = 2"), Ok((None, Some(2))));
        // A page about no topic has a place among the others like it.
        assert_eq!(page("topics = []\norder = 0"), Ok((None, Some(0))));

        for idea in ["\" \"", "\"\"\"a\nb\"\"\""] {
            assert_eq!(
                page(&format!("topics = [\"Trees\"]\noverview = {idea}")),
                Err("overview is not the topic in one line".into())
            );
        }
        assert_eq!(
            page("topics = []\norder = 1\noverview = \"One root\""),
            Err("overview needs a topic in `topics`\n\
                 an overview comes first in its topic, so it has no order"
                .into())
        );
        let negative = page("topics = []\norder = -1").unwrap_err();
        assert!(negative.starts_with("line 4, column 9:"), "{negative}");
    }

    #[test]
    fn what_is_wrong_with_a_page_is_said_with_its_line() {
        let reasons = |text: &str| WikiPage::parse("a", text).unwrap_err().join("\n");
        assert!(reasons("title = 1\n").contains("does not start with a `+++` line"));
        assert!(reasons("+++\ntitle = \"A\"\n").contains("not closed"));
        assert!(
            reasons("+++\ntitle = \"A\"\ntopic = []\n+++\nx").starts_with("line 3, column 1:"),
            "{}",
            reasons("+++\ntitle = \"A\"\ntopic = []\n+++\nx")
        );
        assert!(reasons("+++\ntitle = \"A\"\n+++\nx").contains("missing field `topics`"));
        assert_eq!(
            reasons("+++\ntitle = \" \"\ntopics = [\"\"]\nproblems = [\"A B\"]\n+++\n\n"),
            "title is empty\na topic is empty\nproblems lists `A B`, which is not a slug\n\
             has nothing after the front matter"
        );
        assert_eq!(
            reasons("+++\ntitle = \"A\"\ntopics = []\n+++\n\ntext\n# Again\n```\n# code\n```\n"),
            "line 7: a level-1 heading; the title comes from the front matter"
        );
    }

    #[test]
    fn links_are_found_as_markdown_reads_them() {
        let markdown = "[a](wiki:one) [b](wiki:two#traps) [c](wiki:one)\n\
            <wiki:auto> [ref][r]\n\n[r]: wiki:three\n\n\
            `[no](wiki:code)`\n\n```\n[no](wiki:fenced)\n```\n\n\
            | [cell](wiki:table) |\n|---|\n\n\
            [web](https://example.org/wiki:no) ![image](wiki:image)\n";
        assert_eq!(
            wiki_links(markdown),
            ["auto", "one", "table", "three", "two"]
        );
    }
}
