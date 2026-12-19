//! Subjects: what the packs teach, the sample pack a debug build adds, and the wiki and the
//! learning path of each subject.

mod catalog_common;

use std::path::{Path, PathBuf};
use std::sync::Arc;

use catalog_common::{World, spec, write, write_pack};
use morecode_core::cards;
use morecode_core::catalog::{Catalog, PackDirs, SearchQuery, Sort, Status, Subject, TopicState};
use morecode_core::store::ManualClock;

fn dev_packs() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../testdata/dev-packs")
}

/// The catalog of `world` with the development packs, as a debug build loads it.
fn with_dev(world: &World) -> Catalog {
    let bundled = world.bundled();
    let dirs = PackDirs {
        bundled: bundled.is_dir().then_some(bundled),
        dev: Some(dev_packs()),
        user: world.user(),
    };
    Catalog::load(dirs, &world.store).unwrap()
}

/// A starter pack whose path has the topics `Math` and `Caching`, with one problem on each and an
/// overview of `Caching`: the same name as a topic of the sample pack.
fn starter(world: &World) {
    let mut cache = spec("lru", "LRU");
    cache.topics = vec!["Caching".into()];
    let pack = write_pack(&world.bundled(), "starter", &[spec("one", "One"), cache]);
    write(
        pack.join("roadmaps/path.toml"),
        "title = \"Path\"\ndescription = \"The path.\"\n\n[[topics]]\nname = \"Math\"\n\n\
         [[topics]]\nname = \"Caching\"\nafter = [\"Math\"]\n",
    );
    write(
        pack.join("wiki/lru-caches.md"),
        "+++\ntitle = \"LRU caches\"\ntopics = [\"Caching\"]\noverview = \"Evict the oldest\"\n\
         +++\n\nA map and a list.\n",
    );
}

fn subjects(catalog: &Catalog, world: &World) -> Vec<Subject> {
    catalog
        .subjects(&world.store)
        .unwrap()
        .into_iter()
        .map(|summary| summary.subject)
        .collect()
}

fn slugs(pages: &[morecode_core::catalog::WikiSummary]) -> Vec<&str> {
    pages.iter().map(|page| page.slug.as_str()).collect()
}

#[test]
fn without_the_sample_pack_there_is_only_algorithms() {
    let world = World::new();
    starter(&world);
    let catalog = world.load();
    assert_eq!(subjects(&catalog, &world), [Subject::Algorithms]);
    assert!(catalog.has_subject(Subject::Algorithms));
    assert!(!catalog.has_subject(Subject::SystemDesign));
    let path = catalog.path(&world.store, Subject::SystemDesign).unwrap();
    assert!(path.topics.is_empty());
    assert_eq!(path.current, None);
}

#[test]
fn the_sample_pack_is_a_second_subject_with_its_own_lessons() {
    let world = World::new();
    starter(&world);
    world.record("one", Status::Solved, false, None);
    let catalog = with_dev(&world);
    assert_eq!(catalog.diagnostics(), []);
    assert_eq!(
        subjects(&catalog, &world),
        [Subject::Algorithms, Subject::SystemDesign]
    );

    let summaries = catalog.subjects(&world.store).unwrap();
    let algorithms = &summaries[0];
    assert_eq!(algorithms.packs, ["starter"]);
    assert_eq!((algorithms.problems, algorithms.solved), (2, 1));
    assert_eq!((algorithms.topics, algorithms.pages), (2, 1));
    let design = &summaries[1];
    assert_eq!(design.packs, ["system-design"]);
    assert_eq!((design.problems, design.solved), (0, 0));
    assert_eq!((design.topics, design.topics_done), (4, 0));
    assert_eq!((design.pages, design.pages_read), (11, 0));

    // The wiki of one subject, or of both, Algorithms first.
    let pages = catalog
        .wiki(&world.store, None, Some(Subject::SystemDesign))
        .unwrap();
    assert_eq!(
        slugs(&pages)[..3],
        ["requirements", "estimates", "load-balancing"]
    );
    assert!(
        pages
            .iter()
            .all(|page| page.subject == Subject::SystemDesign)
    );
    let algorithms = catalog
        .wiki(&world.store, None, Some(Subject::Algorithms))
        .unwrap();
    assert_eq!(slugs(&algorithms), ["lru-caches"]);
    let every = catalog.wiki(&world.store, None, None).unwrap();
    assert_eq!(every.len(), 12);
    assert_eq!(every[0].slug, "lru-caches");

    // Each subject has its path, its lessons and its problems; a topic name in both is two topics.
    let path = catalog.path(&world.store, Subject::SystemDesign).unwrap();
    assert_eq!(path.subject, Subject::SystemDesign);
    let names: Vec<_> = path.topics.iter().map(|t| t.name.as_str()).collect();
    assert_eq!(
        names,
        [
            "Requirements",
            "Load balancing",
            "Caching",
            "Partitioning data"
        ]
    );
    let caching = &path.topics[2];
    let parts: Vec<_> = caching
        .lesson
        .parts
        .iter()
        .map(|p| p.slug.as_str())
        .collect();
    assert_eq!(parts, ["caching", "cache-invalidation", "cache-eviction"]);
    assert!(caching.problems.is_empty(), "{:?}", caching.problems);
    assert_eq!(caching.group.as_deref(), Some("Building blocks"));
    assert_eq!(path.current, Some(0));

    let path = catalog.path(&world.store, Subject::Algorithms).unwrap();
    let caching = &path.topics[1];
    let parts: Vec<_> = caching
        .lesson
        .parts
        .iter()
        .map(|p| p.slug.as_str())
        .collect();
    assert_eq!(parts, ["lru-caches"]);
    assert_eq!(caching.problems.len(), 1);

    // Each overview is its subject's, and a page's neighbours are of its subject.
    let page = catalog.wiki_page(&world.store, "caching").unwrap().unwrap();
    assert_eq!(page.summary.subject, Subject::SystemDesign);
    assert!(page.summary.overview.is_some());
    assert_eq!(page.previous.map(|p| p.slug), None);
    assert_eq!(
        page.next.map(|p| p.slug).as_deref(),
        Some("cache-invalidation")
    );
    let lru = catalog.get(&world.store, "lru").unwrap().unwrap();
    assert_eq!(slugs(&lru.wiki), ["lru-caches"]);

    // The problems' path order is the Algorithms path's.
    let query = SearchQuery {
        sort: Sort::Path,
        ..SearchQuery::default()
    };
    assert_eq!(world.slugs(&catalog, &query), ["one", "lru"]);
}

#[test]
fn a_topics_state_and_the_current_topic_are_counted_in_its_subject() {
    let clock = Arc::new(ManualClock::new(1_000));
    let world = World::with_clock(clock.clone());
    starter(&world);
    let catalog = with_dev(&world);
    let design = |catalog: &Catalog| catalog.path(&world.store, Subject::SystemDesign).unwrap();

    // Reading part of Caching makes it current, on its path only.
    world.store.mark_lesson_read("cache-invalidation").unwrap();
    let path = design(&catalog);
    assert_eq!(path.topics[2].state, TopicState::InProgress);
    assert_eq!(path.current, Some(2));
    let algorithms = catalog.path(&world.store, Subject::Algorithms).unwrap();
    assert_eq!(algorithms.topics[1].state, TopicState::NotStarted);
    assert_eq!(algorithms.current, Some(0));

    // A lesson read whole is not a topic done while a card is not known (S6).
    clock.advance(1_000);
    for part in ["requirements", "estimates"] {
        world.store.mark_lesson_read(part).unwrap();
    }
    let path = design(&catalog);
    assert_eq!(path.topics[0].state, TopicState::InProgress);
    assert_eq!((path.topics[0].cards, path.topics[0].known), (4, 0));
    // Every card answered right makes it done; the last thing done was in Requirements.
    clock.advance(1_000);
    let session = cards::start(
        &world.store,
        &catalog,
        Subject::SystemDesign,
        "requirements",
        None,
        true,
    )
    .unwrap();
    for card in &session.left {
        cards::answer(&world.store, &catalog, session.id, card, true).unwrap();
    }
    let path = design(&catalog);
    assert_eq!(path.topics[0].state, TopicState::Done);
    assert_eq!((path.topics[0].cards, path.topics[0].known), (4, 4));
    assert_eq!(path.current, Some(2));
    let summary = &catalog.subjects(&world.store).unwrap()[1];
    assert_eq!((summary.topics_done, summary.pages_read), (1, 3));

    // Working on a problem of the Algorithms Caching moves nothing in System design.
    clock.advance(1_000);
    world.submit("lru", false);
    assert_eq!(design(&catalog).current, Some(2));
    let algorithms = catalog.path(&world.store, Subject::Algorithms).unwrap();
    assert_eq!(algorithms.topics[1].state, TopicState::InProgress);
    assert_eq!(algorithms.current, Some(1));
}
