//! The learning path: the topics of the first file of the packs' `roadmaps/` in the file's order,
//! each with its lesson and problems, their states, the current topic, and the problem list in path
//! order; and which files load.

mod catalog_common;

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use catalog_common::{Spec, World, spec, write, write_pack};
use morecode_core::catalog::{
    Catalog, Difficulty, PackDirs, SearchQuery, Sort, Status, Subject, TopicCounts, TopicState,
};
use morecode_core::store::ManualClock;
use morecode_judge::pack;
use proptest::prelude::*;

fn of(slug: &str, topics: &[&str]) -> Spec {
    Spec {
        topics: topics.iter().map(|&t| t.into()).collect(),
        ..spec(slug, slug)
    }
}

/// A path whose topics are `(name, after, group)`, in the order given.
fn path_file(pack: &Path, topics: &[(&str, &[&str], Option<&str>)]) {
    named_path(pack, "path", topics);
}

/// The same, in `roadmaps/<id>.toml`.
fn named_path(pack: &Path, id: &str, topics: &[(&str, &[&str], Option<&str>)]) {
    let mut text = format!("title = \"{id}\"\ndescription = \"Of topics.\"\n");
    for (name, after, group) in topics {
        let after = serde_json::to_string(after).unwrap();
        text.push_str(&format!(
            "\n[[topics]]\nname = \"{name}\"\nafter = {after}\n"
        ));
        if let Some(group) = group {
            text.push_str(&format!("group = \"{group}\"\n"));
        }
    }
    write(pack.join(format!("roadmaps/{id}.toml")), &text);
}

/// The names of the path's topics.
fn names(catalog: &Catalog, world: &World) -> Vec<String> {
    let path = catalog.path(&world.store, Subject::Algorithms).unwrap();
    path.topics.into_iter().map(|t| t.name).collect()
}

/// The diagnostics as `path: reason`.
fn reasons(catalog: &Catalog) -> Vec<String> {
    catalog
        .diagnostics()
        .iter()
        .map(|d| format!("{}: {}", d.path.display(), d.reason))
        .collect()
}

/// A wiki page of `topic` with `words` words; an overview when `order` is `None`.
fn page(pack: &Path, slug: &str, topic: &str, order: Option<u32>, words: usize) {
    let place = match order {
        Some(order) => format!("order = {order}"),
        None => "overview = \"In one line\"".to_owned(),
    };
    write(
        pack.join(format!("wiki/{slug}.md")),
        &format!(
            "+++\ntitle = \"{slug}\"\ntopics = [\"{topic}\"]\n{place}\n+++\n\n{}\n",
            vec!["word"; words].join(" ")
        ),
    );
}

/// Three topics in two groups: Alpha a lesson only, Beta a lesson of three pages and problems,
/// Gamma problems only. Beta's pages are named so that their `order` is not their name's.
fn world() -> (World, Catalog, PathBuf) {
    in_world(World::new())
}

/// The same world, on a clock that moves only when told to.
fn clocked() -> (World, Catalog, Arc<ManualClock>) {
    let clock = Arc::new(ManualClock::new(1_000));
    let (world, catalog, _) = in_world(World::with_clock(clock.clone()));
    (world, catalog, clock)
}

fn in_world(world: World) -> (World, Catalog, PathBuf) {
    let pack = write_pack(
        &world.user(),
        "mine",
        &[
            of("a1", &["Beta"]),
            of("a2", &["Beta", "Gamma"]),
            of("b1", &["Gamma"]),
            of("x", &["Elsewhere"]),
            of("a3", &["Beta"]),
        ],
    );
    path_file(
        &pack,
        &[
            ("Alpha", &[], Some("One")),
            ("Beta", &["Alpha"], Some("One")),
            ("Gamma", &["Alpha", "Beta"], Some("Two")),
        ],
    );
    page(&pack, "alpha", "Alpha", None, 450);
    page(&pack, "beta", "Beta", None, 100);
    page(&pack, "beta-a", "Beta", Some(2), 200);
    page(&pack, "beta-z", "Beta", Some(1), 1);
    // Gamma has problems and no lesson.
    let catalog = world.load();
    (world, catalog, pack)
}

#[test]
fn the_path_is_the_files_topics_in_its_order() {
    let (world, catalog, _) = world();
    let path = catalog.path(&world.store, Subject::Algorithms).unwrap();

    let names: Vec<_> = path.topics.iter().map(|t| t.name.as_str()).collect();
    assert_eq!(names, ["Alpha", "Beta", "Gamma"]);
    let numbers: Vec<_> = path.topics.iter().map(|t| t.number).collect();
    assert_eq!(numbers, [1, 2, 3]);
    let slugs: Vec<_> = path.topics.iter().map(|t| t.slug.as_str()).collect();
    assert_eq!(slugs, ["alpha", "beta", "gamma"]);
    let groups: Vec<_> = path.topics.iter().map(|t| t.group.as_deref()).collect();
    assert_eq!(groups, [Some("One"), Some("One"), Some("Two")]);

    let gamma = &path.topics[2];
    let builds_on: Vec<_> = gamma
        .builds_on
        .iter()
        .map(|b| (b.number, b.slug.as_str(), b.name.as_str()))
        .collect();
    assert_eq!(builds_on, [(1, "alpha", "Alpha"), (2, "beta", "Beta")]);
    assert!(path.topics[0].builds_on.is_empty());
    assert!(
        catalog.diagnostics().is_empty(),
        "{:?}",
        catalog.diagnostics()
    );
}

#[test]
fn a_lesson_is_the_overview_then_the_pages_by_order_with_a_read_time() {
    let (world, catalog, _) = world();
    let path = catalog.path(&world.store, Subject::Algorithms).unwrap();

    // 450 words: 3 minutes.
    let alpha = &path.topics[0].lesson;
    assert_eq!(alpha.minutes, 3);
    assert_eq!(alpha.parts.len(), 1);
    assert!(alpha.parts[0].overview);
    assert_eq!(alpha.parts[0].minutes, 3);

    // 100 + 1 + 200 words over 200 a minute is 2 minutes; each page is rounded up on its own.
    let beta = &path.topics[1].lesson;
    let parts: Vec<_> = beta
        .parts
        .iter()
        .map(|p| (p.slug.as_str(), p.overview, p.minutes))
        .collect();
    assert_eq!(
        parts,
        [
            ("beta", true, 1),
            ("beta-z", false, 1),
            ("beta-a", false, 1)
        ]
    );
    assert_eq!(beta.minutes, 2);

    // No page, no lesson, no read time.
    let gamma = &path.topics[2].lesson;
    assert!(gamma.parts.is_empty());
    assert_eq!((gamma.minutes, gamma.read), (0, false));
}

#[test]
fn a_topics_problems_are_those_it_is_the_main_topic_of_in_pack_order() {
    let (world, catalog, _) = world();
    let path = catalog.path(&world.store, Subject::Algorithms).unwrap();
    let slugs = |at: usize| -> Vec<&str> {
        path.topics[at]
            .problems
            .iter()
            .map(|p| p.slug.as_str())
            .collect()
    };
    assert_eq!(slugs(0), Vec::<&str>::new());
    // `a2` has Gamma as another topic: it is on Beta only.
    assert_eq!(slugs(1), ["a1", "a2", "a3"]);
    assert_eq!(slugs(2), ["b1"]);
}

#[test]
fn the_states_follow_the_lesson_and_the_problems() {
    let (world, catalog, _) = world();
    let states = |world: &World| -> Vec<TopicState> {
        catalog
            .path(&world.store, Subject::Algorithms)
            .unwrap()
            .topics
            .iter()
            .map(|t| t.state)
            .collect()
    };
    use TopicState::*;

    // A fresh store: nothing started, the first topic is current.
    assert_eq!(states(&world), [NotStarted, NotStarted, NotStarted]);
    let path = catalog.path(&world.store, Subject::Algorithms).unwrap();
    assert_eq!(path.current, Some(0));

    // A lesson with a page read is in progress; every page read is done when there is no problem.
    world.store.mark_lesson_read("alpha").unwrap();
    assert_eq!(states(&world), [Done, NotStarted, NotStarted]);
    assert_eq!(
        catalog
            .path(&world.store, Subject::Algorithms)
            .unwrap()
            .current,
        Some(1)
    );

    // One page of three read: in progress, and the lesson is not read.
    world.store.mark_lesson_read("beta-z").unwrap();
    assert_eq!(states(&world), [Done, InProgress, NotStarted]);
    let beta = &catalog
        .path(&world.store, Subject::Algorithms)
        .unwrap()
        .topics[1];
    assert!(!beta.lesson.read);
    assert_eq!(
        beta.lesson
            .parts
            .iter()
            .filter(|p| p.read_at.is_some())
            .count(),
        1
    );

    // Every page read, but the problems are not solved.
    world.store.mark_lesson_read("beta").unwrap();
    world.store.mark_lesson_read("beta-a").unwrap();
    assert!(
        catalog
            .path(&world.store, Subject::Algorithms)
            .unwrap()
            .topics[1]
            .lesson
            .read
    );
    assert_eq!(states(&world), [Done, InProgress, NotStarted]);
    world.record("a1", Status::Solved, false, None);
    world.record("a2", Status::Solved, false, None);
    world.record("a3", Status::Attempted, false, None);
    assert_eq!(states(&world), [Done, InProgress, NotStarted]);
    world.record("a3", Status::Solved, false, None);
    assert_eq!(states(&world), [Done, Done, NotStarted]);
    let path = catalog.path(&world.store, Subject::Algorithms).unwrap();
    assert_eq!(path.topics[1].solved, 3);
    assert_eq!(path.current, Some(2));

    // A topic with no lesson is done when its problems are, and an attempt starts it.
    world.record("b1", Status::Attempted, false, None);
    assert_eq!(states(&world), [Done, Done, InProgress]);
    world.record("b1", Status::Solved, false, None);
    assert_eq!(states(&world), [Done, Done, Done]);
    assert_eq!(
        catalog
            .path(&world.store, Subject::Algorithms)
            .unwrap()
            .current,
        None
    );

    // Taking a lesson's mark back undoes it.
    world.store.unmark_lesson_read("beta-a").unwrap();
    assert_eq!(states(&world), [Done, InProgress, Done]);
    assert_eq!(
        catalog
            .path(&world.store, Subject::Algorithms)
            .unwrap()
            .current,
        Some(1)
    );
}

#[test]
fn the_current_topic_is_the_first_started_even_after_one_not_started() {
    let (world, catalog, _) = world();
    world.record("b1", Status::Attempted, false, None);
    let path = catalog.path(&world.store, Subject::Algorithms).unwrap();
    let states: Vec<_> = path.topics.iter().map(|t| t.state).collect();
    assert_eq!(
        states,
        [
            TopicState::NotStarted,
            TopicState::NotStarted,
            TopicState::InProgress
        ]
    );
    assert_eq!(path.current, Some(2));
}

/// The current topic's index, its name.
fn current(catalog: &Catalog, world: &World) -> Option<String> {
    let path = catalog.path(&world.store, Subject::Algorithms).unwrap();
    path.current.map(|at| path.topics[at].name.clone())
}

#[test]
fn the_current_topic_is_the_one_in_progress_worked_on_last() {
    let (world, catalog, clock) = clocked();
    // Nothing in progress: the first not started.
    assert_eq!(current(&catalog, &world).as_deref(), Some("Alpha"));

    // Beta in progress by a page read; a Submit to a Gamma problem afterwards makes Gamma current,
    // though Beta comes first on the path.
    world.store.mark_lesson_read("beta-z").unwrap();
    assert_eq!(current(&catalog, &world).as_deref(), Some("Beta"));
    clock.advance(10);
    world.submit("b1", false);
    assert_eq!(current(&catalog, &world).as_deref(), Some("Gamma"));

    // A part of Beta's lesson read afterwards makes Beta current again.
    clock.advance(10);
    world.store.mark_lesson_read("beta-a").unwrap();
    assert_eq!(current(&catalog, &world).as_deref(), Some("Beta"));
    let path = catalog.path(&world.store, Subject::Algorithms).unwrap();
    assert_eq!(path.topics[1].worked_at, Some(1_020));
    assert_eq!(path.topics[2].worked_at, Some(1_010));

    // A draft saved is work too.
    clock.advance(10);
    world.store.save_draft("b1", "python", "x").unwrap();
    assert_eq!(current(&catalog, &world).as_deref(), Some("Gamma"));

    // `a2` is on Gamma as well, but counts for its main topic only: its draft works on Beta.
    clock.advance(10);
    world.store.save_draft("a2", "python", "y").unwrap();
    assert_eq!(current(&catalog, &world).as_deref(), Some("Beta"));
    let path = catalog.path(&world.store, Subject::Algorithms).unwrap();
    assert_eq!(path.topics[2].worked_at, Some(1_030));

    // A draft in another language is not the editor's, and marking a page that is marked keeps
    // the day it was first set: neither moves the current topic.
    clock.advance(10);
    world.store.save_draft("b1", "rust", "z").unwrap();
    world.store.mark_lesson_read("beta-a").unwrap();
    world.submit("b1", false);
    assert_eq!(current(&catalog, &world).as_deref(), Some("Gamma"));
    clock.advance(10);
    world.store.mark_lesson_read("beta-a").unwrap();
    assert_eq!(current(&catalog, &world).as_deref(), Some("Gamma"));

    // A topic done is never current, however late it was worked on.
    clock.advance(10);
    world.submit("b1", true);
    assert_eq!(current(&catalog, &world).as_deref(), Some("Beta"));
    for slug in ["alpha", "beta"] {
        world.store.mark_lesson_read(slug).unwrap();
    }
    for slug in ["a1", "a2", "a3"] {
        world.submit(slug, true);
    }
    assert_eq!(current(&catalog, &world), None);
}

#[test]
fn of_topics_worked_on_at_the_same_moment_the_first_on_the_path_is_current() {
    let (world, catalog, _) = clocked();
    world.submit("b1", false);
    world.store.mark_lesson_read("beta").unwrap();
    assert_eq!(current(&catalog, &world).as_deref(), Some("Beta"));
}

#[test]
fn the_path_follows_a_reload_of_the_pack() {
    let (world, mut catalog, pack) = world();
    write(
        pack.join("wiki/alpha.md"),
        "+++\ntitle = \"alpha\"\ntopics = [\"Alpha\"]\noverview = \"x\"\n+++\n\nfew words\n",
    );
    catalog.reload(&world.store).unwrap();
    assert_eq!(
        catalog
            .path(&world.store, Subject::Algorithms)
            .unwrap()
            .topics[0]
            .lesson
            .minutes,
        1
    );
}

#[test]
fn a_path_with_no_groups_is_one_unnamed_group_and_none_is_an_empty_path() {
    let world = World::new();
    let pack = write_pack(&world.user(), "mine", &[of("one", &["Math"])]);
    let empty = world.load();
    assert!(
        empty
            .path(&world.store, Subject::Algorithms)
            .unwrap()
            .topics
            .is_empty()
    );
    assert_eq!(
        empty
            .path(&world.store, Subject::Algorithms)
            .unwrap()
            .current,
        None
    );

    path_file(&pack, &[("Math", &[], None), ("Trees", &["Math"], None)]);
    let catalog = world.load();
    let path = catalog.path(&world.store, Subject::Algorithms).unwrap();
    assert!(path.topics.iter().all(|t| t.group.is_none()));
    assert_eq!(path.topics.len(), 2);
    // Without a lesson, a topic with no problem is never done; this one has a problem.
    assert_eq!(path.current, Some(0));
}

#[test]
fn a_path_out_of_order_or_with_split_groups_is_left_out_with_a_reason() {
    let world = World::new();
    let pack = write_pack(&world.user(), "mine", &[of("one", &["Math"])]);
    write(
        pack.join("roadmaps/backwards.toml"),
        "title = \"B\"\ndescription = \"\"\n\n[[topics]]\nname = \"b\"\nafter = [\"a\"]\n\n\
         [[topics]]\nname = \"a\"\n",
    );
    write(
        pack.join("roadmaps/split.toml"),
        "title = \"S\"\ndescription = \"\"\n\n[[topics]]\nname = \"a\"\ngroup = \"One\"\n\n\
         [[topics]]\nname = \"b\"\ngroup = \"Two\"\n\n[[topics]]\nname = \"c\"\ngroup = \"One\"\n",
    );
    write(
        pack.join("roadmaps/half.toml"),
        "title = \"H\"\ndescription = \"\"\n\n[[topics]]\nname = \"a\"\ngroup = \"One\"\n\n\
         [[topics]]\nname = \"b\"\n",
    );
    let catalog = world.load();
    assert!(names(&catalog, &world).is_empty());
    let reasons = reasons(&catalog);
    assert_eq!(reasons.len(), 3, "{reasons:#?}");
    assert!(
        reasons
            .iter()
            .any(|r| r.contains("backwards.toml: topic `b` is listed before `a`"))
    );
    assert!(
        reasons
            .iter()
            .any(|r| r.contains("split.toml: group `One` is split"))
    );
    assert!(
        reasons
            .iter()
            .any(|r| r.contains("half.toml: some topics have a `group`"))
    );
}

#[test]
fn problems_list_in_path_order_with_those_of_no_topic_last() {
    let (world, catalog, _) = world();
    let query = |sort| SearchQuery {
        sort,
        ..SearchQuery::default()
    };
    // Pack order is the pack.toml's: a1, a2, b1, x, a3. The path groups a1, a2, a3 first (Beta,
    // topic 2), then b1 (Gamma, topic 3), and `x` of no topic of the path last.
    assert_eq!(
        world.slugs(&catalog, &query(Sort::Pack)),
        ["a1", "a2", "b1", "x", "a3"]
    );
    assert_eq!(
        world.slugs(&catalog, &query(Sort::Path)),
        ["a1", "a2", "a3", "b1", "x"]
    );
    // Within a filter, too.
    let hard = SearchQuery {
        sort: Sort::Path,
        difficulties: vec![Difficulty::Easy],
        text: Some("a".into()),
        ..SearchQuery::default()
    };
    assert_eq!(world.slugs(&catalog, &hard), ["a1", "a2", "a3"]);
}

#[test]
fn with_no_roadmap_the_path_order_is_the_pack_order() {
    let world = World::new();
    write_pack(
        &world.user(),
        "mine",
        &[of("one", &["Z"]), of("two", &["A"]), of("three", &["Z"])],
    );
    let catalog = world.load();
    let path_order = world.slugs(
        &catalog,
        &SearchQuery {
            sort: Sort::Path,
            ..SearchQuery::default()
        },
    );
    assert_eq!(path_order, world.all(&catalog));
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(24))]

    /// Whatever is solved and read, the path stays consistent: every state agrees with its counts,
    /// the current topic is as defined, and the problem list in path order is the pack order
    /// sorted by the topic's place, ties as they were.
    #[test]
    fn states_and_order_agree_with_the_progress(
        solved in proptest::collection::vec(0_u8..3, 5),
        reads in proptest::collection::vec(any::<bool>(), 4),
    ) {
        let (world, catalog, _) = world();
        for (slug, status) in ["a1", "a2", "b1", "x", "a3"].iter().zip(&solved) {
            let status = [Status::Todo, Status::Attempted, Status::Solved][usize::from(*status)];
            if status != Status::Todo {
                world.record(slug, status, false, None);
            }
        }
        for (slug, read) in ["alpha", "beta", "beta-z", "beta-a"].iter().zip(&reads) {
            if *read {
                world.store.mark_lesson_read(slug).unwrap();
            }
        }
        let path = catalog.path(&world.store, Subject::Algorithms).unwrap();
        for topic in &path.topics {
            let parts = topic.lesson.parts.len();
            let read = topic.lesson.parts.iter().filter(|p| p.read_at.is_some()).count();
            let total = topic.problems.len();
            let done = topic.problems.iter().filter(|p| p.status == Status::Solved).count();
            let started = topic.problems.iter().filter(|p| p.status != Status::Todo).count();
            prop_assert_eq!(topic.solved, done);
            let counts = TopicCounts {
                parts,
                read,
                problems: total,
                solved: done,
                started,
                ..TopicCounts::default()
            };
            prop_assert_eq!(topic.state, TopicState::of(counts));
            prop_assert_eq!(topic.lesson.read, parts > 0 && read == parts);
        }
        let states: Vec<_> = path.topics.iter().map(|t| t.state).collect();
        let worked: Vec<_> = path.topics.iter().map(|t| (t.state, t.worked_at)).collect();
        prop_assert_eq!(path.current, morecode_core::catalog::current_topic(&worked));
        if let Some(at) = path.current {
            prop_assert_ne!(states[at], TopicState::Done);
        } else {
            prop_assert!(states.iter().all(|s| *s == TopicState::Done));
        }

        // Path order: the problems of each topic stay in pack order, topics in the path's order.
        let ordered = world.slugs(&catalog, &SearchQuery { sort: Sort::Path, ..Default::default() });
        let mut expected = world.all(&catalog);
        let place = |slug: &str| match slug {
            "a1" | "a2" | "a3" => 1,
            "b1" => 2,
            _ => 3,
        };
        expected.sort_by_key(|slug| place(slug));
        prop_assert_eq!(ordered, expected);
    }
}

#[test]
fn a_broken_path_is_a_diagnostic_and_the_rest_loads() {
    let world = World::new();
    let pack = write_pack(&world.user(), "mine", &[spec("one", "One")]);
    named_path(&pack, "cycle", &[("a", &["b"], None), ("b", &["a"], None)]);
    named_path(&pack, "good", &[("Math", &[], None)]);
    named_path(&pack, "stranger", &[("a", &["z"], None)]);
    named_path(&pack, "twice", &[("a", &[], None), ("a", &[], None)]);
    write(pack.join("roadmaps/garbled.toml"), "title = ");
    write(pack.join("roadmaps/notes.txt"), "not a path");

    let catalog = world.load();

    assert_eq!(names(&catalog, &world), ["Math"]);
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
fn an_id_belongs_to_the_first_pack_that_has_it_and_the_first_file_is_the_path() {
    let world = World::new();
    let first = write_pack(&world.user(), "a-pack", &[spec("one", "One")]);
    let second = write_pack(&world.user(), "b-pack", &[spec("two", "Two")]);
    named_path(&first, "map", &[("Math", &[], None)]);
    named_path(&second, "map", &[("Trees", &[], None)]);
    named_path(&second, "other", &[("Graphs", &[], None)]);

    let catalog = world.load();

    assert_eq!(names(&catalog, &world), ["Math"]);
    assert_eq!(
        reasons(&catalog),
        ["roadmaps/map.toml: skipped: the pack `a-pack` already has a roadmap `map`"]
    );
}

#[test]
fn a_reload_reads_a_changed_path() {
    let world = World::new();
    let pack = write_pack(&world.user(), "mine", &[spec("one", "One")]);
    let mut catalog = world.load();
    assert!(names(&catalog, &world).is_empty());

    path_file(&pack, &[("Math", &[], None)]);
    assert_eq!(catalog.reload(&world.store).unwrap().read.len(), 1);
    assert_eq!(names(&catalog, &world), ["Math"]);

    path_file(&pack, &[("Math", &[], None), ("Trees", &["Math"], None)]);
    catalog.reload(&world.store).unwrap();
    assert_eq!(names(&catalog, &world), ["Math", "Trees"]);

    std::fs::remove_dir_all(pack.join("roadmaps")).unwrap();
    catalog.reload(&world.store).unwrap();
    assert!(names(&catalog, &world).is_empty());
}

/// The checkout's `packs/`.
fn shipped() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packs")
}

#[test]
fn the_shipped_path_has_20_topics_in_seven_groups_in_order() {
    let world = World::new();
    let dirs = PackDirs {
        bundled: Some(shipped()),
        dev: None,
        user: world.user(),
    };
    let catalog = Catalog::load(dirs, &world.store).unwrap();
    assert_eq!(catalog.diagnostics(), []);
    let path = catalog.path(&world.store, Subject::Algorithms).unwrap();

    assert_eq!(path.topics.len(), 20);
    let mut groups: Vec<(&str, Vec<&str>)> = Vec::new();
    for topic in &path.topics {
        let group = topic
            .group
            .as_deref()
            .expect("every shipped topic has a group");
        match groups.last_mut() {
            Some((name, topics)) if *name == group => topics.push(&topic.name),
            _ => groups.push((group, vec![&topic.name])),
        }
    }
    assert_eq!(
        groups,
        [
            (
                "Foundations",
                vec!["Big-O", "Python for interviews", "Arrays & Hashing"]
            ),
            (
                "Core patterns",
                vec!["Two Pointers", "Sliding Window", "Stack", "Binary Search"]
            ),
            (
                "Data structures",
                vec!["Linked List", "Trees", "Tries", "Heap / Priority Queue"]
            ),
            (
                "Search and graphs",
                vec!["Backtracking", "Graphs", "Advanced Graphs"]
            ),
            ("Ranges and choices", vec!["Intervals", "Greedy"]),
            (
                "Dynamic programming",
                vec!["1-D Dynamic Programming", "2-D Dynamic Programming"]
            ),
            ("Extras", vec!["Bit Manipulation", "Math & Geometry"]),
        ]
    );

    // No topic is before one it builds on, and each has a number that says so.
    for (at, topic) in path.topics.iter().enumerate() {
        assert_eq!(topic.number as usize, at + 1);
        for before in &topic.builds_on {
            assert!(
                before.number < topic.number,
                "{} builds on {}",
                topic.name,
                before.name
            );
        }
    }

    // Big-O and Python for interviews: a lesson, no problems.
    for at in [0, 1] {
        let topic = &path.topics[at];
        assert!(topic.problems.is_empty(), "{}", topic.name);
        assert_eq!(topic.lesson.parts.len(), 1, "{}", topic.name);
        assert!(topic.lesson.minutes >= 1);
    }
    assert_eq!(path.topics[0].lesson.parts[0].slug, "big-o");
    assert_eq!(path.topics[1].lesson.parts[0].slug, "python-for-interviews");

    // Every other topic has a lesson and problems; the problems are the shipped ones, once each.
    let mut every = 0;
    for topic in &path.topics[2..] {
        assert!(!topic.lesson.parts.is_empty(), "{}", topic.name);
        assert!(topic.lesson.parts[0].overview, "{}", topic.name);
        assert!(!topic.problems.is_empty(), "{}", topic.name);
        every += topic.problems.len();
    }
    let problems = catalog
        .search(&world.store, &SearchQuery::default())
        .unwrap();
    assert_eq!(every, problems.len());

    // A fresh store: nothing is started, and the first topic is current.
    assert!(
        path.topics
            .iter()
            .all(|t| t.state == TopicState::NotStarted)
    );
    assert_eq!(path.current, Some(0));

    // Listing in path order is the path's problems, topic by topic.
    let listed = world.slugs(
        &catalog,
        &SearchQuery {
            sort: Sort::Path,
            ..SearchQuery::default()
        },
    );
    let on_the_path: Vec<&str> = path
        .topics
        .iter()
        .flat_map(|t| t.problems.iter().map(|p| p.slug.as_str()))
        .collect();
    assert_eq!(listed, on_the_path);
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(32))]

    /// Whatever is read, run, submitted and saved, and in whatever order: whenever a topic is in
    /// progress, the current topic is in progress and no topic in progress was worked on later.
    /// Each topic's `worked_at` is the latest of what was done on it.
    #[test]
    fn the_current_topic_was_worked_on_last(
        events in proptest::collection::vec((0_u8..3, 0_usize..5, 0_i64..3), 0..14),
    ) {
        let (world, catalog, clock) = clocked();
        let problems = ["a1", "a2", "a3", "b1", "x"];
        let pages = ["alpha", "beta", "beta-z", "beta-a", "beta"];
        let topic_of = |slug: &str| match slug {
            "a1" | "a2" | "a3" | "beta" | "beta-z" | "beta-a" => Some("Beta"),
            "b1" => Some("Gamma"),
            "alpha" => Some("Alpha"),
            _ => None,
        };
        let mut first_read: BTreeMap<&str, i64> = BTreeMap::new();
        let mut last: BTreeMap<&str, i64> = BTreeMap::new();
        for (what, which, gap) in events {
            clock.advance(gap);
            let now = clock_now(&clock);
            let slug = match what {
                0 => {
                    let page = pages[which];
                    world.store.mark_lesson_read(page).unwrap();
                    first_read.entry(page).or_insert(now);
                    continue;
                }
                1 => {
                    world.submit(problems[which], which % 2 == 0);
                    problems[which]
                }
                _ => {
                    world.store.save_draft(problems[which], "python", "code").unwrap();
                    problems[which]
                }
            };
            last.insert(slug, now);
        }
        let mut expected: BTreeMap<&str, i64> = BTreeMap::new();
        for (slug, at) in first_read.iter().chain(&last) {
            if let Some(topic) = topic_of(slug) {
                let entry = expected.entry(topic).or_insert(*at);
                *entry = (*entry).max(*at);
            }
        }

        let path = catalog.path(&world.store, Subject::Algorithms).unwrap();
        for topic in &path.topics {
            prop_assert_eq!(topic.worked_at, expected.get(topic.name.as_str()).copied());
        }
        let in_progress: Vec<_> = path
            .topics
            .iter()
            .filter(|t| t.state == TopicState::InProgress)
            .collect();
        match path.current {
            Some(at) if !in_progress.is_empty() => {
                let current = &path.topics[at];
                prop_assert_eq!(current.state, TopicState::InProgress);
                prop_assert!(in_progress.iter().all(|t| t.worked_at <= current.worked_at));
            }
            Some(at) => {
                prop_assert_eq!(path.topics[at].state, TopicState::NotStarted);
                prop_assert!(path.topics[..at].iter().all(|t| t.state == TopicState::Done));
            }
            None => prop_assert!(path.topics.iter().all(|t| t.state == TopicState::Done)),
        }
    }
}

fn clock_now(clock: &ManualClock) -> i64 {
    use morecode_core::store::Clock;
    clock.now_ms()
}
