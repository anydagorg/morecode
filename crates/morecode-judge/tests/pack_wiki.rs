//! A pack's `wiki/`: loading and validating its pages.

use std::fs;
use std::path::{Path, PathBuf};

use morecode_judge::pack::{self, Diagnostic, WikiPage};
use proptest::prelude::*;
use tempfile::TempDir;

fn example() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/example")
}

fn copy_dir(from: &Path, to: &Path) {
    fs::create_dir_all(to).unwrap();
    for entry in fs::read_dir(from).unwrap() {
        let entry = entry.unwrap();
        let target = to.join(entry.file_name());
        if entry.file_type().unwrap().is_dir() {
            copy_dir(&entry.path(), &target);
        } else {
            fs::copy(entry.path(), target).unwrap();
        }
    }
}

fn paths(diagnostics: &[Diagnostic]) -> Vec<String> {
    diagnostics
        .iter()
        .map(|d| d.path.display().to_string())
        .collect()
}

#[test]
fn the_example_pack_has_two_pages_that_link_to_each_other() {
    let pack = pack::load(&example()).unwrap();
    let [lookup, pointers] = pack.wiki.as_slice() else {
        panic!("two pages expected: {:?}", pack.wiki);
    };
    assert_eq!(lookup.slug, "hash-map-lookup");
    assert_eq!(lookup.title, "Hash map lookup");
    assert_eq!(lookup.topics, ["Arrays & Hashing"]);
    assert!(lookup.problems.is_empty());
    assert!(lookup.body.starts_with("Remember"), "{}", lookup.body);
    assert_eq!(lookup.links(), ["two-pointers"]);
    assert_eq!(pointers.problems, ["two-sum"]);
    assert_eq!(pointers.links(), ["hash-map-lookup"]);
    assert_eq!(
        &pack::load_wiki_page(&example(), "two-pointers").unwrap(),
        pointers
    );
}

/// The format before a page had a place in its topic (0.2.0) still loads, as an ordinary page.
#[test]
fn a_page_of_the_old_form_is_no_overview_and_has_no_order() {
    for page in pack::load(&example()).unwrap().wiki {
        assert_eq!((page.overview, page.order), (None, None), "{}", page.slug);
    }
}

#[test]
fn the_topics_fixture_has_an_overview_and_two_pages_in_order() {
    let pack = pack::load(&example().with_file_name("wiki-topics")).unwrap();
    let mut pages: Vec<_> = pack
        .wiki
        .iter()
        .filter(|page| page.topics == ["Trees"])
        .map(|page| (page.order, page.overview.as_deref(), page.slug.as_str()))
        .collect();
    pages.sort();
    assert_eq!(
        pages,
        [
            (None, Some("One root, two children each"), "trees"),
            (Some(1), None, "depth-first"),
            (Some(2), None, "binary-search-trees"),
        ]
    );
}

#[test]
fn a_bad_page_is_reported_and_the_rest_of_the_pack_loads() {
    let tmp = TempDir::new().unwrap();
    let dir = tmp.path().join("example");
    copy_dir(&example(), &dir);
    let wiki = dir.join("wiki");
    fs::write(wiki.join("no-front-matter.md"), "Just text.\n").unwrap();
    fs::write(wiki.join("Not A Slug.md"), "x").unwrap();
    fs::write(wiki.join("notes.txt"), "x").unwrap();
    fs::create_dir(wiki.join("folder.md")).unwrap();
    fs::write(wiki.join(".DS_Store"), "x").unwrap();

    let expected = [
        "wiki/Not A Slug.md",
        "wiki/folder.md",
        "wiki/no-front-matter.md",
        "wiki/notes.txt",
    ];
    assert_eq!(paths(&pack::validate(&dir)), expected);
    let (partial, diagnostics) = pack::load_partial(&dir).unwrap();
    assert_eq!(paths(&diagnostics), expected);
    assert_eq!(partial.wiki.len(), 2);
    assert_eq!(partial.problems.len(), 3);
    assert!(pack::load(&dir).is_err());
}

#[test]
fn a_page_shows_the_images_of_the_wiki_directory() {
    let tmp = TempDir::new().unwrap();
    let dir = tmp.path().join("example");
    copy_dir(&example(), &dir);
    let wiki = dir.join("wiki");
    fs::create_dir(wiki.join("images")).unwrap();
    fs::write(wiki.join("window.png"), b"png").unwrap();
    fs::write(wiki.join("images/walk.svg"), b"<svg/>").unwrap();
    let page = |body: &str| format!("+++\ntitle = \"T\"\ntopics = []\n+++\n\n{body}\n");
    fs::write(
        wiki.join("pictures.md"),
        page("![a](window.png) ![b](images/walk.svg)"),
    )
    .unwrap();
    assert_eq!(pack::validate(&dir), []);
    assert_eq!(pack::load(&dir).unwrap().wiki.len(), 3);

    // A page cannot show what is missing, or what a problem holds.
    fs::write(
        wiki.join("pictures.md"),
        page("![a](gone.png) ![b](../problems/two-sum/x.png)"),
    )
    .unwrap();
    let found: Vec<String> = pack::validate(&dir)
        .iter()
        .map(ToString::to_string)
        .collect();
    assert_eq!(
        found,
        [
            "wiki/pictures.md: image `../problems/two-sum/x.png`: leaves its directory",
            "wiki/pictures.md: image `gone.png`: missing",
        ]
    );
    assert_eq!(pack::load_partial(&dir).unwrap().0.wiki.len(), 2);
}

#[test]
fn the_wiki_is_optional() {
    let tmp = TempDir::new().unwrap();
    let dir = tmp.path().join("example");
    copy_dir(&example(), &dir);
    fs::remove_dir_all(dir.join("wiki")).unwrap();
    assert!(pack::load(&dir).unwrap().wiki.is_empty());

    // A file where the directory should be is a finding.
    fs::write(dir.join("wiki"), "x").unwrap();
    assert_eq!(paths(&pack::validate(&dir)), ["wiki"]);
}

#[test]
fn a_page_slug_never_leaves_the_wiki_directory() {
    for slug in ["../pack", "a/b", "", ".hidden"] {
        let diagnostics = pack::load_wiki_page(&example(), slug).unwrap_err();
        assert!(
            diagnostics[0].reason.contains("is not a slug"),
            "{diagnostics:?}"
        );
    }
    let diagnostics = pack::load_wiki_page(&example(), "nothing").unwrap_err();
    assert_eq!(diagnostics[0].reason, "missing");
}

fn slug() -> impl Strategy<Value = String> {
    "[a-z0-9]{1,6}(-[a-z0-9]{1,6}){0,2}"
}

proptest! {
    /// A page written from its parts reads back as those parts, in order and without repeats.
    #[test]
    fn a_written_page_reads_back(
        title in "[A-Za-z0-9 é\"'#+]{0,20}[A-Za-z]",
        topics in prop::collection::vec("[A-Za-z &/-]{0,10}[A-Za-z]", 0..4),
        problems in prop::collection::vec(slug(), 0..4),
        links in prop::collection::vec(slug(), 0..4),
        windows in any::<bool>(),
    ) {
        let list = |of: &[String]| toml::Value::from(of.to_vec()).to_string();
        let body: String = links.iter().map(|to| format!("See [it](wiki:{to}).\n\n")).collect();
        let body = format!("Text.\n\n{body}");
        let mut text = format!(
            "+++\ntitle = {}\ntopics = {}\nproblems = {}\n+++\n\n{body}",
            toml::Value::from(title.as_str()),
            list(&topics),
            list(&problems),
        );
        if windows {
            text = text.replace('\n', "\r\n");
        }

        let page = WikiPage::parse("page", &text).unwrap();
        prop_assert_eq!(&page.title, title.trim());
        let each_once = |names: &[String]| {
            let mut kept: Vec<String> = Vec::new();
            for name in names {
                if !kept.contains(name) {
                    kept.push(name.clone());
                }
            }
            kept
        };
        prop_assert_eq!(&page.topics, &each_once(&topics));
        prop_assert_eq!(&page.problems, &each_once(&problems));
        let mut targets = links;
        targets.sort();
        targets.dedup();
        prop_assert_eq!(page.links(), targets);
    }

    /// Whatever the text, parsing it gives a page or reasons, and never panics.
    #[test]
    fn any_text_is_judged(text in "(\\+\\+\\+|title|topics|=|\\[|\\]|\"|\n|\r| |a|é|#){0,40}") {
        match WikiPage::parse("page", &text) {
            Ok(page) => prop_assert!(!page.title.is_empty() && !page.body.is_empty()),
            Err(reasons) => prop_assert!(!reasons.is_empty()),
        }
    }
}
