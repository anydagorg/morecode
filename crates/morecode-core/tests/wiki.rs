//! The catalog's wiki: the index, a problem's pages, a page's view, and the diagnostics of what a
//! page or a problem names that no pack has.

mod catalog_common;
mod deep;

use std::collections::BTreeSet;
use std::fs;
use std::path::Path;

use catalog_common::{Spec, WORDS, World, spec, write, write_pack};
use morecode_core::catalog::{Catalog, CatalogError, Diagnostic, SearchQuery, Status, WikiSummary};
use proptest::prelude::*;

fn write_page(
    pack: &Path,
    slug: &str,
    title: &str,
    topics: &[&str],
    problems: &[&str],
    body: &str,
) {
    let json = |list: &[&str]| serde_json::to_string(list).unwrap();
    write(
        pack.join(format!("wiki/{slug}.md")),
        &format!(
            "+++\ntitle = {}\ntopics = {}\nproblems = {}\n+++\n\n{body}\n",
            serde_json::to_string(title).unwrap(),
            json(topics),
            json(problems),
        ),
    );
}

/// A page of `topic` with `place` as the line of its front matter that says where it comes.
fn write_placed(pack: &Path, slug: &str, title: &str, topic: &str, place: &str) {
    write(
        pack.join(format!("wiki/{slug}.md")),
        &format!("+++\ntitle = \"{title}\"\ntopics = [\"{topic}\"]\n{place}\n+++\n\nText.\n"),
    );
}

fn write_roadmap(pack: &Path, id: &str, topics: &[(&str, &[&str])]) {
    let topics: String = topics
        .iter()
        .map(|(name, after)| format!("\n[[topics]]\nname = \"{name}\"\nafter = {after:?}\n"))
        .collect();
    write(
        pack.join(format!("roadmaps/{id}.toml")),
        &format!("title = \"{id}\"\ndescription = \"Topics.\"\n{topics}"),
    );
}

fn topical(slug: &str, topic: &str) -> Spec {
    Spec {
        topics: vec![topic.into()],
        ..spec(slug, slug)
    }
}

fn slugs(pages: &[WikiSummary]) -> Vec<&str> {
    pages.iter().map(|page| page.slug.as_str()).collect()
}

fn reasons(diagnostics: &[Diagnostic]) -> Vec<String> {
    diagnostics
        .iter()
        .map(|d| {
            let pack = d.pack_dir.file_name().unwrap().to_string_lossy();
            format!("{pack}/{}: {}", d.path.display(), d.reason)
        })
        .collect()
}

#[test]
fn a_problem_has_the_pages_of_its_topics_and_those_that_name_it() {
    let world = World::new();
    let pack = write_pack(
        &world.user(),
        "local",
        &[
            topical("windowed", "Sliding Window"),
            topical("sum", "Math"),
        ],
    );
    write_page(
        &pack,
        "window",
        "Sliding window",
        &["Sliding Window"],
        &[],
        "x",
    );
    write_page(
        &pack,
        "walk",
        "A walk",
        &["Trees"],
        &["windowed", "sum"],
        "x",
    );
    write_page(&pack, "other", "Other", &["sliding window"], &[], "x");
    let catalog = world.load();
    assert_eq!(catalog.diagnostics(), []);

    let detail = catalog.get(&world.store, "windowed").unwrap().unwrap();
    // Its main topic's page, then the one that names it; a topic is matched exactly.
    assert_eq!(slugs(&detail.wiki), ["window", "walk"]);
    assert_eq!(
        detail.wiki[0],
        WikiSummary {
            slug: "window".into(),
            pack: "local".into(),
            subject: "algorithms".into(),
            title: "Sliding window".into(),
            topics: vec!["Sliding Window".into()],
            overview: None,
        }
    );
    let detail = catalog.get(&world.store, "sum").unwrap().unwrap();
    assert_eq!(slugs(&detail.wiki), ["walk"]);
}

#[test]
fn the_pages_of_the_main_topic_come_first() {
    let world = World::new();
    let both = |slug: &str, topics: [&str; 2]| Spec {
        topics: topics.map(Into::into).to_vec(),
        ..spec(slug, slug)
    };
    let pack = write_pack(
        &world.user(),
        "local",
        &[
            both("tree", ["Trees", "Math"]),
            both("sum", ["Math", "Trees"]),
        ],
    );
    write_page(&pack, "a-walk", "A walk", &[], &["tree", "sum"], "x");
    write_page(&pack, "maths", "Maths", &["Math"], &[], "x");
    write_page(&pack, "roots", "Roots", &["Trees"], &[], "x");
    write_page(&pack, "shapes", "Shapes", &["Math", "Trees"], &[], "x");
    write_page(&pack, "zigzag", "Zigzag", &["Trees"], &[], "x");
    let catalog = world.load();
    let about = |slug| catalog.get(&world.store, slug).unwrap().unwrap().wiki;

    // First the pages that belong to the main topic, then one that explains it too.
    assert_eq!(
        slugs(&about("tree")),
        ["roots", "zigzag", "shapes", "a-walk", "maths"]
    );
    assert_eq!(
        slugs(&about("sum")),
        ["maths", "shapes", "a-walk", "roots", "zigzag"]
    );
}

#[test]
fn a_topics_pages_are_its_overview_then_by_their_order_then_by_title() {
    let world = World::new();
    let pack = write_pack(&world.user(), "local", &[topical("leaf", "Trees")]);
    write_placed(&pack, "b-old", "an old page", "Trees", "");
    write_placed(&pack, "a-old", "Older page", "Trees", "");
    write_placed(
        &pack,
        "search",
        "Binary search trees",
        "Trees",
        "order = 10",
    );
    write_placed(&pack, "levels", "Level by level", "Trees", "order = 2");
    write_placed(&pack, "depth", "Depth-first", "Trees", "order = 1");
    write_placed(&pack, "trees", "Trees", "Trees", "overview = \"One root\"");
    // No roadmap: topics by name, ignoring case, after the pages about none.
    write_placed(&pack, "maths", "Maths", "math", "overview = \"Numbers\"");
    write_page(&pack, "zeros", "Zeros", &[], &[], "x");
    let catalog = world.load();
    assert_eq!(catalog.diagnostics(), []);

    let pages = catalog.wiki(&world.store, None, None).unwrap();
    assert_eq!(
        slugs(&pages),
        [
            "zeros", "maths", "trees", "depth", "levels", "search", "b-old", "a-old"
        ]
    );
    let overviews: Vec<_> = pages.iter().filter_map(|p| p.overview.as_deref()).collect();
    assert_eq!(overviews, ["Numbers", "One root"]);
    // A problem's reading and a search keep that order.
    let leaf = catalog.get(&world.store, "leaf").unwrap().unwrap();
    assert_eq!(slugs(&leaf.wiki), slugs(&pages[2..]));
    let found = catalog.wiki(&world.store, Some("e"), None).unwrap();
    assert_eq!(slugs(&found), slugs(&[&pages[..1], &pages[2..]].concat()));

    // The neighbours stop at the topic's ends.
    let beside = |slug: &str| {
        let page = catalog.wiki_page(&world.store, slug).unwrap().unwrap();
        (page.previous.map(|p| p.slug), page.next.map(|p| p.slug))
    };
    assert_eq!(beside("zeros"), (None, None));
    assert_eq!(beside("trees"), (None, Some("depth".into())));
    assert_eq!(
        beside("search"),
        (Some("levels".into()), Some("b-old".into()))
    );
    assert_eq!(beside("a-old"), (Some("b-old".into()), None));
}

#[test]
fn the_topics_come_in_the_order_of_the_first_roadmap_that_has_them() {
    let world = World::new();
    // The roadmaps are in other packs than the pages, and one loads after them.
    let first = write_pack(&world.bundled(), "starter", &[spec("first", "First")]);
    write_roadmap(
        &first,
        "main",
        &[
            ("Trees", &["Stack"]),
            ("Stack", &[]),
            ("Graphs", &["Trees"]),
        ],
    );
    let pages = write_pack(&world.user(), "a-pages", &[spec("one", "One")]);
    for topic in ["Arrays", "Graphs", "Heaps", "Stack", "Trees", "Zigzags"] {
        write_placed(&pages, &topic.to_lowercase(), topic, topic, "");
    }
    write_page(&pages, "both", "Both", &["Graphs", "Stack"], &[], "x");
    let last = write_pack(&world.user(), "z-map", &[spec("two", "Two")]);
    write_roadmap(&last, "more", &[("Zigzags", &[]), ("Graphs", &[])]);
    let catalog = world.load();
    assert_eq!(catalog.diagnostics(), []);

    // A page of two topics is under the first it names.
    assert_eq!(
        slugs(&catalog.wiki(&world.store, None, None).unwrap()),
        [
            "stack", "trees", "both", "graphs", "zigzags", "arrays", "heaps"
        ]
    );
}

#[test]
fn the_packs_pages_of_one_topic_follow_each_other_under_the_first_overview() {
    let world = World::new();
    let a = write_pack(&world.bundled(), "starter", &[spec("first", "First")]);
    write_placed(&a, "trees", "Trees", "Trees", "overview = \"One root\"");
    write_placed(&a, "depth", "Depth-first", "Trees", "order = 1");
    write_placed(&a, "levels", "Level by level", "Trees", "order = 2");
    let b = write_pack(&world.user(), "b", &[spec("two", "Two")]);
    write_placed(
        &b,
        "my-trees",
        "A view of mine",
        "Trees",
        "overview = \"Mine\"",
    );
    write_placed(&b, "my-first", "My first", "Trees", "order = 1");
    write_placed(&b, "stacks", "Stacks", "Stack", "overview = \"Last on\"");
    let catalog = world.load();

    let pages = catalog.wiki(&world.store, None, None).unwrap();
    assert_eq!(
        slugs(&pages),
        ["stacks", "trees", "depth", "levels", "my-first", "my-trees"]
    );
    assert_eq!(pages[5].overview, None);
    let mine = catalog
        .wiki_page(&world.store, "my-trees")
        .unwrap()
        .unwrap();
    assert_eq!(mine.summary, pages[5]);
    assert_eq!(
        reasons(catalog.diagnostics()),
        [
            "b/wiki/my-trees.md: is listed as an ordinary page: `Trees` already has an overview, \
             `trees` of the pack `starter`"
        ]
    );
}

#[test]
fn a_page_has_its_markdown_its_problems_with_status_and_its_backlinks() {
    let world = World::new();
    let bundled = world.bundled().join("starter");
    write_pack(&world.bundled(), "starter", &[spec("first", "First")]);
    let user = write_pack(&world.user(), "local", &[spec("second", "Second")]);
    // A page may name a problem of another pack, and link to a page of another pack.
    write_page(
        &bundled,
        "base",
        "Base",
        &["Math"],
        &["second", "first"],
        "See [me](wiki:base) and [more](wiki:more#end).",
    );
    write_page(
        &user,
        "more",
        "More",
        &[],
        &[],
        "Back to [base](wiki:base).",
    );
    write_page(
        &user,
        "also",
        "Also",
        &[],
        &[],
        "[base](wiki:base)\n[b](wiki:base)",
    );
    write_page(&user, "shows", "Shows", &[], &[], "`[no](wiki:base)`");
    world.record("second", Status::Solved, true, Some(7));
    let catalog = world.load();
    assert_eq!(catalog.diagnostics(), []);

    let page = catalog.wiki_page(&world.store, "base").unwrap().unwrap();
    assert_eq!(page.summary.pack, "starter");
    assert_eq!(page.summary.title, "Base");
    assert_eq!(
        page.markdown,
        "See [me](wiki:base) and [more](wiki:more#end)."
    );
    let problems: Vec<_> = page
        .problems
        .iter()
        .map(|p| (p.slug.as_str(), p.status))
        .collect();
    assert_eq!(
        problems,
        [("second", Status::Solved), ("first", Status::Todo)]
    );
    // Itself is not a backlink, and a link shown as code is not a link.
    assert_eq!(slugs(&page.backlinks), ["also", "more"]);
    let page = catalog.wiki_page(&world.store, "more").unwrap().unwrap();
    assert_eq!(slugs(&page.backlinks), ["base"]);
    assert!(
        catalog
            .wiki_page(&world.store, "nothing")
            .unwrap()
            .is_none()
    );
}

#[test]
fn what_no_pack_has_is_a_diagnostic_and_not_an_error() {
    let world = World::new();
    let pack = write_pack(&world.user(), "local", &[spec("double", "Double")]);
    let problem = pack.join("problems/double");
    write(problem.join("problem.md"), "See [this](wiki:gone-a).\n");
    write(
        problem.join("hints.md"),
        "## Hint 1\n\n[a](wiki:page) [b](wiki:gone-b)\n\n## Hint 2\n\n[b](wiki:gone-b)\n",
    );
    write(problem.join("solution.md"), "[c](wiki:gone-c)\n");
    write_page(
        &pack,
        "page",
        "Page",
        &[],
        &["double", "no-problem"],
        "[d](wiki:gone-d) [e](wiki:Not%20a%20slug)",
    );
    let catalog = world.load();

    let missing =
        |target: &str| format!("links to `wiki:{target}`, which is not a wiki page of any pack");
    assert_eq!(
        reasons(catalog.diagnostics()),
        [
            "local/wiki/page.md: problems lists `no-problem`, which no pack has; left out"
                .to_owned(),
            format!("local/wiki/page.md: {}", missing("Not%20a%20slug")),
            format!("local/wiki/page.md: {}", missing("gone-d")),
            format!("local/problems/double/hints.md: {}", missing("gone-b")),
            format!("local/problems/double/problem.md: {}", missing("gone-a")),
            format!("local/problems/double/solution.md: {}", missing("gone-c")),
        ]
    );
    // The page and the problem are listed all the same.
    let page = catalog.wiki_page(&world.store, "page").unwrap().unwrap();
    assert_eq!(page.problems.len(), 1);
    assert!(catalog.get(&world.store, "double").unwrap().is_some());
}

#[test]
fn a_page_slug_belongs_to_the_first_pack_that_has_it() {
    let world = World::new();
    write_pack(&world.bundled(), "starter", &[spec("first", "First")]);
    let bundled = world.bundled().join("starter");
    write_page(&bundled, "same", "Bundled", &["Math"], &[], "x");
    let a = write_pack(&world.user(), "a", &[spec("one", "One")]);
    write_page(&a, "same", "From a", &["Math"], &["gone"], "[x](wiki:gone)");
    write_page(&a, "mine", "Mine", &["Math"], &[], "x");
    let b = write_pack(&world.user(), "b", &[spec("two", "Two")]);
    write_page(&b, "mine", "Theirs", &["Math"], &[], "x");
    // A user pack that takes the bundled name is skipped whole, wiki and all.
    let taken = write_pack(&world.user(), "starter", &[spec("three", "Three")]);
    write_page(&taken, "stolen", "Stolen", &["Math"], &[], "x");
    let catalog = world.load();

    let pages = catalog.wiki(&world.store, None, None).unwrap();
    assert_eq!(slugs(&pages), ["same", "mine"]);
    assert_eq!(pages[0].title, "Bundled");
    assert_eq!(pages[1].pack, "a");
    // A skipped page's own mistakes are not reported.
    let found = reasons(catalog.diagnostics());
    assert_eq!(found.len(), 3, "{found:#?}");
    assert_eq!(
        found[0],
        "a/wiki/same.md: skipped: the pack `starter` already has a wiki page `same`"
    );
    assert_eq!(
        found[1],
        "b/wiki/mine.md: skipped: the pack `a` already has a wiki page `mine`"
    );
    assert!(
        found[2].starts_with("starter/: skipped: the name"),
        "{found:#?}"
    );
}

#[test]
fn an_invalid_page_is_left_out_with_its_reason() {
    let world = World::new();
    let pack = write_pack(&world.user(), "local", &[spec("double", "Double")]);
    write(pack.join("wiki/bad.md"), "no front matter\n");
    write_page(&pack, "good", "Good", &[], &[], "[x](wiki:bad)");
    let catalog = world.load();

    assert_eq!(
        slugs(&catalog.wiki(&world.store, None, None).unwrap()),
        ["good"]
    );
    let found = reasons(catalog.diagnostics());
    assert_eq!(found.len(), 2, "{found:#?}");
    assert!(found[0].starts_with("local/wiki/bad.md: does not start"));
    assert!(found[1].starts_with("local/wiki/good.md: links to `wiki:bad`"));
}

#[test]
fn a_reload_sees_the_wiki_change() {
    let world = World::new();
    let pack = write_pack(&world.user(), "local", &[spec("double", "Double")]);
    let mut catalog = world.load();
    assert!(catalog.wiki(&world.store, None, None).unwrap().is_empty());
    assert!(!catalog.reload(&world.store).unwrap().index_written);

    write_page(&pack, "new", "New", &["Math"], &[], "x");
    let reload = catalog.reload(&world.store).unwrap();
    assert_eq!(reload.read, std::slice::from_ref(&pack));
    assert!(reload.index_written);
    assert_eq!(
        slugs(&catalog.wiki(&world.store, None, None).unwrap()),
        ["new"]
    );

    // A page is read when it is asked for, so an edit shows before a reload.
    write_page(&pack, "new", "Renamed", &["Math"], &[], "y");
    let page = catalog.wiki_page(&world.store, "new").unwrap().unwrap();
    assert_eq!(
        (page.summary.title.as_str(), page.markdown.as_str()),
        ("Renamed", "y")
    );

    write(pack.join("wiki/new.md"), "broken");
    let error = catalog.wiki_page(&world.store, "new").unwrap_err();
    assert!(
        matches!(&error, CatalogError::UnloadablePage { slug, .. } if slug == "new"),
        "{error}"
    );

    fs::remove_dir_all(pack.join("wiki")).unwrap();
    assert!(catalog.reload(&world.store).unwrap().index_written);
    assert!(catalog.wiki(&world.store, None, None).unwrap().is_empty());
}

#[test]
fn a_dropped_index_is_filled_again() {
    let world = World::new();
    let pack = write_pack(&world.user(), "local", &[spec("double", "Double")]);
    write_page(&pack, "page", "Page", &["Math"], &[], "x");
    let mut catalog: Catalog = world.load();
    world.store.replace_wiki_index(&[]).unwrap();
    assert!(catalog.reload(&world.store).unwrap().index_written);
    assert_eq!(
        slugs(&catalog.wiki(&world.store, None, None).unwrap()),
        ["page"]
    );
}

fn name() -> impl Strategy<Value = String> {
    prop::collection::vec(prop::sample::select(WORDS), 1..4).prop_map(|words| words.join(" "))
}

proptest! {
    #![proptest_config(deep::cases(32))]

    /// The wiki's text filter, over a page's topic and title, and the problem search agree on
    /// every text, given the same names.
    #[test]
    fn pages_are_searched_as_problems_are(
        titles in prop::collection::vec((prop::option::of(name()), name()), 1..6),
        texts in prop::collection::vec(
            prop_oneof![
                "[a-zA-Z0-9é \\-\"*()]{0,8}",
                name(),
                name().prop_map(|text| text.to_uppercase()),
            ],
            1..8,
        ),
    ) {
        let world = World::new();
        let specs: Vec<Spec> = titles
            .iter()
            .enumerate()
            .map(|(n, (topic, title))| {
                let topic = topic.iter().map(|topic| format!("{topic} "));
                spec(&format!("item-{n}"), &(topic.collect::<String>() + title))
            })
            .collect();
        let pack = write_pack(&world.user(), "local", &specs);
        for (item, (topic, title)) in specs.iter().zip(&titles) {
            let topics: Vec<&str> = topic.as_deref().into_iter().collect();
            write_page(&pack, &item.slug, title, &topics, &[], "x");
        }
        let catalog = world.load();
        for text in texts {
            let query = SearchQuery {
                text: Some(text.clone()),
                ..SearchQuery::default()
            };
            let problems: BTreeSet<String> = world.slugs(&catalog, &query).into_iter().collect();
            let pages: BTreeSet<String> = catalog
                .wiki(&world.store, Some(&text), None)
                .unwrap()
                .into_iter()
                .map(|page| page.slug)
                .collect();
            prop_assert_eq!(pages, problems, "text {:?}", text);
        }
    }

    /// Whatever pages link where, a page's backlinks are exactly the other listed pages that link
    /// to it, and each link to a page that is not there is one diagnostic.
    #[test]
    fn backlinks_are_the_links_read_backwards(
        links in prop::collection::vec(prop::collection::btree_set(0usize..7, 0..5), 1..6),
    ) {
        let world = World::new();
        let pack = write_pack(&world.user(), "local", &[spec("double", "Double")]);
        for (from, to) in links.iter().enumerate() {
            let body: Vec<String> = to.iter().map(|n| format!("[x](wiki:page-{n})")).collect();
            let body = format!("Text. {}", body.join(" "));
            write_page(&pack, &format!("page-{from}"), &format!("Page {from}"), &[], &[], &body);
        }
        let catalog = world.load();

        let missing = links.iter().flatten().filter(|&&n| n >= links.len()).count();
        prop_assert_eq!(catalog.diagnostics().len(), missing);
        for n in 0..links.len() {
            let page = catalog.wiki_page(&world.store, &format!("page-{n}")).unwrap().unwrap();
            let wanted: Vec<String> = links
                .iter()
                .enumerate()
                .filter(|(from, to)| *from != n && to.contains(&n))
                .map(|(from, _)| format!("page-{from}"))
                .collect();
            prop_assert_eq!(slugs(&page.backlinks), wanted);
        }
    }
}
