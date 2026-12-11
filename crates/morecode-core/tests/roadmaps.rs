//! The catalog's roadmaps: what loads, the layout, and the progress per topic.

mod catalog_common;

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use catalog_common::{Spec, World, spec, write, write_pack};
use morecode_core::catalog::{Catalog, Difficulty, PackDirs, RoadmapView, Status, Tally};
use morecode_judge::pack;

/// A roadmap file whose topics are `(name, after)`.
fn roadmap(pack_dir: &Path, id: &str, topics: &[(&str, &[&str])]) {
    let mut text = format!("title = \"{id}\"\ndescription = \"Of topics.\"\n");
    for (name, after) in topics {
        let after = serde_json::to_string(after).unwrap();
        text.push_str(&format!(
            "\n[[topics]]\nname = \"{name}\"\nafter = {after}\n"
        ));
    }
    write(pack_dir.join(format!("roadmaps/{id}.toml")), &text);
}

fn of(slug: &str, difficulty: Difficulty, topics: &[&str]) -> Spec {
    Spec {
        difficulty,
        topics: topics.iter().map(|&t| t.into()).collect(),
        ..spec(slug, slug)
    }
}

fn ids(catalog: &Catalog) -> Vec<String> {
    catalog.roadmaps().into_iter().map(|r| r.id).collect()
}

/// The diagnostics as `path: reason`.
fn reasons(catalog: &Catalog) -> Vec<String> {
    catalog
        .diagnostics()
        .iter()
        .map(|d| format!("{}: {}", d.path.display(), d.reason))
        .collect()
}

fn view(world: &World, catalog: &Catalog, id: &str) -> RoadmapView {
    catalog.roadmap(&world.store, id).unwrap().expect(id)
}

#[test]
fn a_broken_roadmap_is_a_diagnostic_and_the_rest_loads() {
    let world = World::new();
    let pack = write_pack(&world.user(), "mine", &[spec("one", "One")]);
    roadmap(&pack, "good", &[("Math", &[])]);
    roadmap(&pack, "cycle", &[("a", &["b"]), ("b", &["a"])]);
    roadmap(&pack, "stranger", &[("a", &["z"])]);
    roadmap(&pack, "twice", &[("a", &[]), ("a", &[])]);
    write(pack.join("roadmaps/garbled.toml"), "title = ");
    write(pack.join("roadmaps/notes.txt"), "not a roadmap");

    let catalog = world.load();

    assert_eq!(ids(&catalog), ["good"]);
    assert!(catalog.contains("one"));
    let reasons = reasons(&catalog);
    assert_eq!(reasons.len(), 5, "{reasons:#?}");
    for (at, says) in [
        ("cycle.toml", "form a cycle"),
        ("garbled.toml", "line 1"),
        ("notes.txt", "one file per roadmap"),
        ("stranger.toml", "`z`, which is not a topic"),
        ("twice.toml", "`a` is listed twice"),
    ] {
        assert!(
            reasons
                .iter()
                .any(|r| r.starts_with(&format!("roadmaps/{at}: ")) && r.contains(says)),
            "{at}: {reasons:#?}"
        );
    }
    // `pack check` finds the same.
    assert_eq!(pack::validate(&pack).len(), 5);
}

#[test]
fn an_id_belongs_to_the_first_pack_that_has_it() {
    let world = World::new();
    let first = write_pack(&world.user(), "a-pack", &[spec("one", "One")]);
    let second = write_pack(&world.user(), "b-pack", &[spec("two", "Two")]);
    roadmap(&first, "map", &[("Math", &[])]);
    roadmap(&second, "map", &[("Trees", &[])]);
    roadmap(&second, "other", &[("Trees", &[])]);

    let catalog = world.load();

    assert_eq!(ids(&catalog), ["map", "other"]);
    assert_eq!(catalog.roadmaps()[0].pack, "a-pack");
    assert_eq!(
        reasons(&catalog),
        ["roadmaps/map.toml: skipped: the pack `a-pack` already has a roadmap `map`"]
    );
    assert!(catalog.roadmap(&world.store, "gone").unwrap().is_none());
}

#[test]
fn a_topic_counts_every_loaded_problem_that_names_it() {
    let world = World::new();
    let starter = write_pack(
        &world.bundled(),
        "starter",
        &[
            of("easy-one", Difficulty::Easy, &["Math", "Trees"]),
            of("hard-one", Difficulty::Hard, &["Math"]),
        ],
    );
    write_pack(
        &world.user(),
        "mine",
        &[of("middle-one", Difficulty::Medium, &["Math"])],
    );
    roadmap(
        &starter,
        "map",
        &[
            ("Graphs", &["Trees"]),
            ("Math", &[]),
            ("Trees", &["Math"]),
            ("Stack", &[]),
        ],
    );
    world.record("easy-one", Status::Solved, false, Some(1));
    world.record("hard-one", Status::Attempted, false, None);

    let catalog = world.load();
    let map = view(&world, &catalog, "map");

    let laid_out: Vec<_> = map
        .topics
        .iter()
        .map(|t| (t.name.as_str(), t.layer, t.position))
        .collect();
    assert_eq!(
        laid_out,
        [
            ("Math", 0, 0),
            ("Stack", 0, 1),
            ("Trees", 1, 0),
            ("Graphs", 2, 0)
        ]
    );
    assert_eq!(
        map.edges,
        [
            ("Trees".to_owned(), "Graphs".to_owned()),
            ("Math".to_owned(), "Trees".to_owned())
        ]
    );

    let math = &map.topics[0];
    assert_eq!((math.total, math.solved, math.attempted), (3, 1, 1));
    assert!(!math.done);
    let tally = |total, solved| Tally { total, solved };
    assert_eq!(math.by_difficulty.easy, tally(1, 1));
    assert_eq!(math.by_difficulty.medium, tally(1, 0));
    assert_eq!(math.by_difficulty.hard, tally(1, 0));
    // By pack, then the pack's order.
    let slugs: Vec<_> = math.problems.iter().map(|p| p.slug.as_str()).collect();
    assert_eq!(slugs, ["middle-one", "easy-one", "hard-one"]);

    // Every problem solved is done; none at all is not.
    let trees = &map.topics[2];
    assert_eq!((trees.total, trees.solved, trees.done), (1, 1, true));
    let stack = &map.topics[1];
    assert_eq!((stack.total, stack.done), (0, false));
}

#[test]
fn a_reload_reads_a_changed_roadmap() {
    let world = World::new();
    let pack = write_pack(&world.user(), "mine", &[spec("one", "One")]);
    let mut catalog = world.load();
    assert!(catalog.roadmaps().is_empty());

    roadmap(&pack, "map", &[("Math", &[])]);
    assert_eq!(catalog.reload(&world.store).unwrap().read.len(), 1);
    assert_eq!(catalog.roadmaps()[0].topics, 1);

    roadmap(&pack, "map", &[("Math", &[]), ("Trees", &["Math"])]);
    catalog.reload(&world.store).unwrap();
    assert_eq!(catalog.roadmaps()[0].topics, 2);

    std::fs::remove_dir_all(pack.join("roadmaps")).unwrap();
    catalog.reload(&world.store).unwrap();
    assert!(catalog.roadmaps().is_empty());
}

/// The checkout's `packs/<name>`.
fn shipped(name: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packs")
        .join(name)
}

#[test]
fn the_neetcode_roadmap_has_its_18_topics_and_21_edges() {
    let world = World::new();
    let dirs = PackDirs {
        bundled: None,
        user: shipped(""),
    };
    let catalog = Catalog::load(dirs, &world.store).unwrap();
    let map = view(&world, &catalog, "neetcode");

    assert_eq!(map.pack, "neetcode-150");
    assert_eq!(map.topics.len(), 18);
    let edges: BTreeSet<(&str, &str)> = map
        .edges
        .iter()
        .map(|(from, to)| (from.as_str(), to.as_str()))
        .collect();
    const DP1: &str = "1-D Dynamic Programming";
    const DP2: &str = "2-D Dynamic Programming";
    const HEAP: &str = "Heap / Priority Queue";
    assert_eq!(
        edges,
        BTreeSet::from([
            ("Arrays & Hashing", "Two Pointers"),
            ("Arrays & Hashing", "Stack"),
            ("Two Pointers", "Binary Search"),
            ("Two Pointers", "Sliding Window"),
            ("Two Pointers", "Linked List"),
            ("Binary Search", "Trees"),
            ("Linked List", "Trees"),
            ("Trees", "Tries"),
            ("Trees", HEAP),
            ("Trees", "Backtracking"),
            (HEAP, "Intervals"),
            (HEAP, "Greedy"),
            (HEAP, "Advanced Graphs"),
            ("Backtracking", "Graphs"),
            ("Backtracking", DP1),
            ("Graphs", "Advanced Graphs"),
            ("Graphs", DP2),
            (DP1, DP2),
            (DP1, "Bit Manipulation"),
            (DP2, "Math & Geometry"),
            ("Bit Manipulation", "Math & Geometry"),
        ])
    );
    assert_eq!(map.edges.len(), 21);

    let in_layer = |layer| {
        map.topics
            .iter()
            .filter(|t| t.layer == layer)
            .map(|t| t.name.as_str())
            .collect::<Vec<_>>()
    };
    assert_eq!(in_layer(0), ["Arrays & Hashing"]);
    let last = map.topics.iter().map(|t| t.layer).max().unwrap();
    assert_eq!(in_layer(last), ["Math & Geometry"]);

    // Every shipped problem is under some topic of the roadmap: the names are spelt the same.
    let names: BTreeSet<&str> = map.topics.iter().map(|t| t.name.as_str()).collect();
    for problem in catalog.search(&world.store, &Default::default()).unwrap() {
        for topic in &problem.topics {
            assert!(names.contains(topic.as_str()), "{}: {topic}", problem.slug);
        }
    }
}
