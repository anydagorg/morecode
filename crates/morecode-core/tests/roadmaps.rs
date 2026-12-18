//! The catalog's roadmaps: what loads, the layout, and the progress per topic.

mod catalog_common;
mod deep;

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use catalog_common::{Spec, TOPICS, World, spec, write, write_pack};
use morecode_core::catalog::{
    Catalog, Difficulty, PackDirs, RoadmapView, SearchQuery, SetView, Status, Tally, Within,
};
use morecode_judge::pack;
use proptest::prelude::*;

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
fn a_topic_counts_every_loaded_problem_whose_main_topic_it_is() {
    let world = World::new();
    let starter = write_pack(
        &world.bundled(),
        "starter",
        &[
            of("easy-one", Difficulty::Easy, &["Math", "Trees"]),
            of("hard-one", Difficulty::Hard, &["Math"]),
            of("tree-one", Difficulty::Easy, &["Trees", "Math", "Stack"]),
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
            ("Math", &[]),
            ("Stack", &[]),
            ("Trees", &["Math"]),
            ("Graphs", &["Trees"]),
        ],
    );
    world.record("easy-one", Status::Solved, false, Some(1));
    world.record("hard-one", Status::Attempted, false, None);
    world.record("tree-one", Status::Solved, false, Some(1));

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
            ("Math".to_owned(), "Trees".to_owned()),
            ("Trees".to_owned(), "Graphs".to_owned())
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
    assert_eq!(trees.problems[0].slug, "tree-one");
    // `tree-one` has it, but not as its main topic.
    let stack = &map.topics[1];
    assert_eq!((stack.total, stack.done), (0, false));
}

#[test]
fn within_a_set_a_topic_counts_only_its_problems_and_the_rest_are_unplaced() {
    let world = World::new();
    let starter = write_pack(
        &world.bundled(),
        "starter",
        &[
            of("a", Difficulty::Easy, &["Math"]),
            of("b", Difficulty::Medium, &["Math"]),
            of("c", Difficulty::Easy, &["Trees", "Math"]),
            of("d", Difficulty::Hard, &["Elsewhere"]),
            of("e", Difficulty::Easy, &[]),
        ],
    );
    roadmap(
        &starter,
        "map",
        &[("Math", &[]), ("Trees", &["Math"]), ("Stack", &["Trees"])],
    );
    world.record("a", Status::Solved, false, Some(1));
    world.record("b", Status::Solved, false, Some(1));
    let catalog = world.load();
    let within = |slugs: &[&str]| Within {
        id: "mine".into(),
        title: "Mine".into(),
        slugs: slugs.iter().map(|&s| s.to_owned()).collect(),
    };
    fn count(map: &RoadmapView) -> Vec<(&str, usize, usize)> {
        map.topics
            .iter()
            .map(|t| (t.name.as_str(), t.solved, t.total))
            .collect()
    }

    let all = catalog
        .roadmap_within(&world.store, "map", None)
        .unwrap()
        .unwrap();
    assert_eq!(all, view(&world, &catalog, "map"));
    assert_eq!(all.set, None);
    assert_eq!(
        count(&all),
        [("Math", 2, 2), ("Trees", 0, 1), ("Stack", 0, 0)]
    );

    let set = within(&["b", "c", "d", "e", "gone"]);
    let map = catalog
        .roadmap_within(&world.store, "map", Some(&set))
        .unwrap()
        .unwrap();
    // The layout is the roadmap's; the counts are the set's; a problem no pack has is no problem.
    assert_eq!(
        count(&map),
        [("Math", 1, 1), ("Trees", 0, 1), ("Stack", 0, 0)]
    );
    assert_eq!(map.topics[0].problems[0].slug, "b");
    assert_eq!(map.edges, all.edges);
    assert_eq!(
        map.set,
        Some(SetView {
            id: "mine".into(),
            title: "Mine".into(),
            unplaced: 2
        })
    );

    let none = catalog
        .roadmap_within(&world.store, "map", Some(&within(&[])))
        .unwrap()
        .unwrap();
    assert!(none.topics.iter().all(|t| t.total == 0 && !t.done));
    assert_eq!(none.set.unwrap().unplaced, 0);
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

/// Up to three topics, in any order.
fn topics() -> impl Strategy<Value = Vec<String>> {
    prop::sample::subsequence(TOPICS.to_vec(), 0..=3)
        .prop_shuffle()
        .prop_map(|t| t.into_iter().map(str::to_owned).collect())
}

proptest! {
    #![proptest_config(deep::cases(48))]

    /// Each problem is counted once, under its main topic; solving one moves that topic's count and
    /// no other; and the topic filter finds it under all of its topics.
    #[test]
    fn a_problem_counts_under_its_main_topic_and_is_found_under_any(
        generated in prop::collection::vec((topics(), prop::sample::select(Status::ALL)), 1..=12),
        pick in any::<prop::sample::Index>(),
    ) {
        let world = World::new();
        let specs: Vec<Spec> = generated
            .iter()
            .enumerate()
            .map(|(i, (topics, _))| Spec { topics: topics.clone(), ..spec(&format!("p-{i:02}"), "P") })
            .collect();
        let pack = write_pack(&world.user(), "mine", &specs);
        // A topic that is in no roadmap stays out of this one.
        let (left_out, on_the_map) = TOPICS.split_last().unwrap();
        let listed: Vec<(&str, &[&str])> = on_the_map.iter().map(|&t| (t, &[] as &[&str])).collect();
        roadmap(&pack, "map", &listed);
        for (spec, (_, status)) in specs.iter().zip(&generated) {
            world.record(&spec.slug, *status, false, None);
        }
        let catalog = world.load();

        let map = view(&world, &catalog, "map");
        let with = |topic: &str, is: fn(&Spec, &str) -> bool| -> Vec<String> {
            specs.iter().filter(|s| is(s, topic)).map(|s| s.slug.clone()).collect()
        };
        for topic in &map.topics {
            let here: Vec<String> = topic.problems.iter().map(|p| p.slug.clone()).collect();
            let main = with(&topic.name, |s, t| s.topics.first().is_some_and(|main| main == t));
            prop_assert_eq!(&here, &main, "{}", &topic.name);
            prop_assert_eq!(topic.total, main.len());

            let query = SearchQuery { topics: vec![topic.name.clone()], ..SearchQuery::default() };
            let any = with(&topic.name, |s, t| s.topics.iter().any(|one| one == t));
            prop_assert_eq!(world.slugs(&catalog, &query), any, "{}", &topic.name);
        }
        let once = specs
            .iter()
            .filter(|s| s.topics.first().is_some_and(|main| main != left_out))
            .count();
        prop_assert_eq!(map.topics.iter().map(|t| t.total).sum::<usize>(), once);

        let picked = pick.index(specs.len());
        let solved = |map: &RoadmapView| -> BTreeMap<String, usize> {
            map.topics.iter().map(|t| (t.name.clone(), t.solved)).collect()
        };
        let mut expected = solved(&map);
        if generated[picked].1 != Status::Solved
            && let Some(count) = specs[picked].topics.first().and_then(|t| expected.get_mut(t))
        {
            *count += 1;
        }
        world.record(&specs[picked].slug, Status::Solved, false, None);
        prop_assert_eq!(solved(&view(&world, &catalog, "map")), expected);
    }
}

/// The checkout's `packs/<name>`.
fn shipped(name: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packs")
        .join(name)
}

#[test]
fn the_neetcode_roadmap_has_its_20_topics_and_21_edges() {
    let world = World::new();
    let dirs = PackDirs {
        bundled: None,
        user: shipped(""),
    };
    let catalog = Catalog::load(dirs, &world.store).unwrap();
    let map = view(&world, &catalog, "neetcode");

    assert_eq!(map.pack, "neetcode-150");
    // 18 topics of problems, and Big-O and Python for interviews, which are lessons only.
    assert_eq!(map.topics.len(), 20);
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
    assert_eq!(
        in_layer(0),
        ["Big-O", "Python for interviews", "Arrays & Hashing"]
    );
    let last = map.topics.iter().map(|t| t.layer).max().unwrap();
    assert_eq!(in_layer(last), ["Math & Geometry"]);

    // Every shipped problem is under some topic of the roadmap: the names are spelt the same.
    let names: BTreeSet<&str> = map.topics.iter().map(|t| t.name.as_str()).collect();
    let problems = catalog.search(&world.store, &Default::default()).unwrap();
    for problem in &problems {
        for topic in &problem.topics {
            assert!(names.contains(topic.as_str()), "{}: {topic}", problem.slug);
        }
    }
    // And under one only.
    let totals: usize = map.topics.iter().map(|t| t.total).sum();
    assert_eq!(totals, problems.len());
}
