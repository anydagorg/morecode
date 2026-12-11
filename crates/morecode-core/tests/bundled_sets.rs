//! The sets the bundled packs ship, the Blind 75 and the NeetCode 150, over the checkout's
//! `packs/`. How their files are laid out is in `docs/architecture/content.md`.

mod catalog_common;

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use catalog_common::World;
use morecode_core::catalog::{Catalog, PackDirs, ProblemSummary, SearchQuery, Sort};

/// The starter pack's problems that are not of the NeetCode 150.
const NOT_NEETCODE: [&str; 2] = ["remove-duplicates-from-sorted-array", "sort-colors"];

/// The Blind 75 problems that need a pack format of their own (design and node identity, #57).
/// A set cannot name one until a pack has it, and must from then on.
const BLIND_WAITING: [&str; 8] = [
    "clone-graph",
    "design-add-and-search-words-data-structure",
    "encode-and-decode-strings",
    "find-median-from-data-stream",
    "implement-trie-prefix-tree",
    "linked-list-cycle",
    "lowest-common-ancestor-of-a-binary-search-tree",
    "serialize-and-deserialize-binary-tree",
];

/// The same, for the rest of the NeetCode 150 (#73).
const REST_WAITING: [&str; 7] = [
    "copy-list-with-random-pointer",
    "design-twitter",
    "detect-squares",
    "kth-largest-element-in-a-stream",
    "lru-cache",
    "min-stack",
    "time-based-key-value-store",
];

#[test]
fn the_blind_75_and_neetcode_150_are_whole_and_in_roadmap_order() {
    let world = World::new();
    let dirs = PackDirs {
        bundled: Some(Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packs")),
        user: world.user(),
    };
    let catalog = Catalog::load(dirs, &world.store).unwrap();
    // A set naming a slug no pack has would be one.
    assert_eq!(catalog.diagnostics(), []);

    let all = world.search(&catalog, &SearchQuery::default());
    let problems: BTreeMap<&str, &ProblemSummary> =
        all.iter().map(|p| (p.slug.as_str(), p)).collect();
    let roadmap = catalog.roadmap(&world.store, "neetcode").unwrap().unwrap();
    let blind = catalog.pack_set("blind-75").expect("the Blind 75");
    let neetcode = catalog.pack_set("neetcode-150").expect("the NeetCode 150");

    // One section per roadmap topic the set has a problem of, in the roadmap's order.
    for set in [blind, neetcode] {
        let titles: Vec<&str> = set
            .sections
            .iter()
            .map(|section| section.title.as_deref().expect("a section title"))
            .collect();
        let in_order: Vec<&str> = roadmap
            .topics
            .iter()
            .map(|topic| topic.name.as_str())
            .filter(|name| titles.contains(name))
            .collect();
        assert_eq!(titles, in_order, "{}", set.id);
        for (title, section) in titles.iter().zip(&set.sections) {
            for slug in &section.problems {
                assert_eq!(
                    problems[slug.as_str()].topics,
                    [*title],
                    "{}: {slug}",
                    set.id
                );
            }
        }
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

    // Nothing is missing but what no pack has yet.
    let waiting = |slugs: &[&str]| slugs.iter().filter(|s| !problems.contains_key(*s)).count();
    assert_eq!(blind.slugs().count() + waiting(&BLIND_WAITING), 75);
    assert_eq!(
        neetcode.slugs().count() + waiting(&BLIND_WAITING) + waiting(&REST_WAITING),
        150
    );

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
