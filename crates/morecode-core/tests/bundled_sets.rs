//! The sets the bundled packs ship, the Blind 75 and the NeetCode 150, over the checkout's
//! `packs/`. How their files are laid out is in `docs/architecture/content.md`.

mod catalog_common;

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use catalog_common::World;
use morecode_core::catalog::{Catalog, PackDirs, ProblemSummary, SearchQuery, Sort, Subject};
use morecode_judge::pack::Roadmap;

/// The starter pack's problems that are not of the NeetCode 150.
const NOT_NEETCODE: [&str; 2] = ["remove-duplicates-from-sorted-array", "sort-colors"];

/// The wiki follows the learning path: each topic's pages in the path's order.
#[test]
fn the_wiki_lists_the_topics_in_the_learning_paths_order() {
    let world = World::new();
    let dirs = PackDirs {
        bundled: Some(Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packs")),
        dev: None,
        user: world.user(),
    };
    let catalog = Catalog::load(dirs, &world.store).unwrap();
    let pages = catalog
        .wiki(&world.store, None, Some(Subject::Algorithms))
        .unwrap();
    let mut topics: Vec<&str> = pages.iter().filter_map(|page| page.topic()).collect();
    topics.dedup();
    assert_eq!(
        topics,
        [
            "Big-O",
            "Python for interviews",
            "Arrays & Hashing",
            "Two Pointers",
            "Sliding Window",
            "Stack",
            "Binary Search",
            "Linked List",
            "Trees",
            "Tries",
            "Heap / Priority Queue",
            "Backtracking",
            "Graphs",
            "Advanced Graphs",
            "Intervals",
            "Greedy",
            "1-D Dynamic Programming",
            "2-D Dynamic Programming",
            "Bit Manipulation",
            "Math & Geometry",
        ]
    );
    // Big-O and Python for interviews are topics now: no page is about none.
    assert!(pages.iter().all(|page| page.topic().is_some()));
}

#[test]
fn the_blind_75_and_neetcode_150_are_whole_and_in_the_topic_graphs_order() {
    let world = World::new();
    let dirs = PackDirs {
        bundled: Some(Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packs")),
        dev: None,
        user: world.user(),
    };
    let catalog = Catalog::load(dirs, &world.store).unwrap();
    // A set naming a slug no pack has would be one.
    assert_eq!(catalog.diagnostics(), []);

    let all = world.search(&catalog, &SearchQuery::default());
    let problems: BTreeMap<&str, &ProblemSummary> =
        all.iter().map(|p| (p.slug.as_str(), p)).collect();
    let path = catalog.path(&world.store, Subject::Algorithms).unwrap();
    let blind = catalog.pack_set("blind-75").expect("the Blind 75");
    let neetcode = catalog.pack_set("neetcode-150").expect("the NeetCode 150");
    // The sets follow NeetCode's graph of topics, layer by layer (each topic after the ones it
    // builds on), which is not quite the path's order. The app lists a set in the path's order.
    let file = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packs/neetcode-150/roadmaps/neetcode.toml");
    let graph = Roadmap::parse(&std::fs::read_to_string(file).unwrap()).unwrap();
    let layers = graph.layers().unwrap();
    let mut by_layer: Vec<(u32, &str)> = layers
        .iter()
        .zip(&graph.topics)
        .map(|(&layer, topic)| (layer, topic.name.as_str()))
        .collect();
    by_layer.sort_by_key(|&(layer, _)| layer);

    // One section per topic of the path the set has a problem of, layer by layer.
    for set in [blind, neetcode] {
        let titles: Vec<&str> = set
            .sections
            .iter()
            .map(|section| section.title.as_deref().expect("a section title"))
            .collect();
        let in_order: Vec<&str> = by_layer
            .iter()
            .map(|&(_, name)| name)
            .filter(|name| titles.contains(name))
            .collect();
        assert_eq!(titles, in_order, "{}", set.id);
        for (title, section) in titles.iter().zip(&set.sections) {
            for slug in &section.problems {
                assert_eq!(
                    problems[slug.as_str()].topics.first().map(String::as_str),
                    Some(*title),
                    "{}: {slug}",
                    set.id
                );
            }
        }
    }

    // The path has under each topic what NeetCode lists there, whatever other topics the
    // problems have.
    // (Big-O and Python for interviews have a lesson and no problems, so no section.)
    let with_problems: Vec<_> = path
        .topics
        .iter()
        .filter(|topic| !topic.problems.is_empty())
        .collect();
    assert_eq!(with_problems.len(), neetcode.sections.len());
    for section in &neetcode.sections {
        let title = section.title.as_deref();
        let topic = with_problems
            .iter()
            .find(|topic| Some(topic.name.as_str()) == title)
            .expect("a topic of the path");
        let counted: BTreeSet<&str> = topic
            .problems
            .iter()
            .map(|p| p.slug.as_str())
            .filter(|slug| !NOT_NEETCODE.contains(slug))
            .collect();
        let listed = section.problems.iter().map(String::as_str).collect();
        assert_eq!(counted, listed, "{}", topic.name);
    }

    // The NeetCode 150 is every problem of the two packs but the starter's own.
    let shipped: BTreeSet<&str> = all
        .iter()
        .filter(|p| p.pack == "starter" || p.pack == "neetcode-150")
        .map(|p| p.slug.as_str())
        .filter(|slug| !NOT_NEETCODE.contains(slug))
        .collect();
    assert_eq!(neetcode.slugs().collect::<BTreeSet<_>>(), shipped);

    // The Blind 75 is part of it, in the same order.
    let first: BTreeSet<&str> = blind.slugs().collect();
    let shared: Vec<&str> = neetcode.slugs().filter(|s| first.contains(s)).collect();
    assert_eq!(blind.slugs().collect::<Vec<_>>(), shared);

    // Nothing is missing.
    assert_eq!(blind.slugs().count(), 75);
    assert_eq!(neetcode.slugs().count(), 150);

    // `pack.toml` shows the pack's Blind 75 first, then the rest, each in the sets' order.
    let rest = neetcode.slugs().filter(|s| !first.contains(s));
    let expected: Vec<&str> = blind
        .slugs()
        .chain(rest)
        .filter(|slug| problems[slug].pack == "neetcode-150")
        .collect();
    let shown: Vec<&str> = all
        .iter()
        .filter(|p| p.pack == "neetcode-150")
        .map(|p| p.slug.as_str())
        .collect();
    assert_eq!(shown, expected);

    // A search within a set, in its order, lists it as written.
    for set in [blind, neetcode] {
        let query = SearchQuery {
            set: Some(set.id.clone()),
            sort: Sort::Set,
            ..SearchQuery::default()
        };
        assert_eq!(
            world.slugs(&catalog, &query),
            set.slugs().collect::<Vec<_>>()
        );
    }
}
