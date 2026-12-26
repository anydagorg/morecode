//! Subjects: what the packs teach, the sample pack a debug build adds, and the wiki and the
//! learning path of each subject.

mod catalog_common;

use std::path::{Path, PathBuf};
use std::sync::Arc;

use catalog_common::{World, copy, spec, write, write_pack};
use morecode_core::cards;
use morecode_core::catalog::{Catalog, PackDirs, SearchQuery, Sort, Status, Subject, TopicState};
use morecode_core::store::ManualClock;
use morecode_core::{progress, reviews, today};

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

/// Three packs, of System design, Data engineering and Machine learning, whose paths all have the
/// topics Foundations and Case studies.
fn same_topics(pack: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../testdata/same-topics")
        .join(pack)
}

/// The catalog of `world` with every pack of the same topics.
fn with_same_topics(world: &World) -> Catalog {
    let bundled = world.bundled();
    let dirs = PackDirs {
        bundled: bundled.is_dir().then_some(bundled),
        dev: Some(same_topics("")),
        user: world.user(),
    };
    let catalog = Catalog::load(dirs, &world.store).unwrap();
    assert_eq!(catalog.diagnostics(), []);
    catalog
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

/// The subjects whose topics have the same names, each with the prefix of its slugs and how many
/// cards its Foundations has.
const TWINS: [(Subject, &str, usize); 3] = [
    (Subject::SystemDesign, "sd", 2),
    (Subject::DataEngineering, "de", 3),
    (Subject::MachineLearning, "ml", 4),
];

/// [`seen`] of each of `subjects`.
fn seen_all(world: &World, catalog: &Catalog, subjects: &[Subject]) -> Vec<String> {
    subjects
        .iter()
        .map(|subject| seen(world, catalog, *subject))
        .collect()
}

/// Everything there is to see of `subject`, but what is not its alone.
fn seen(world: &World, catalog: &Catalog, subject: Subject) -> String {
    let store = &world.store;
    let queue = reviews::queue(store, catalog).unwrap();
    let due: Vec<_> = queue
        .decks
        .iter()
        .filter(|deck| deck.subject == subject)
        .collect();
    let summary = catalog.subjects(store).unwrap();
    let area = today::today(store, catalog).unwrap().areas;
    format!(
        "{:#?}",
        (
            catalog.path(store, subject).unwrap(),
            catalog.wiki(store, None, Some(subject)).unwrap(),
            cards::decks(store, catalog, Some(subject), false).unwrap(),
            cards::deck(store, catalog, subject, "foundations").unwrap(),
            catalog.quizzes(store, Some(subject), None).unwrap(),
            due,
            summary.iter().find(|one| one.subject == subject),
            area.iter().find(|one| one.id == subject.as_str()),
        )
    )
}

/// Reads, studies, gets wrong and is quizzed on the whole of `subject`'s Foundations.
fn work_on_foundations(world: &World, catalog: &Catalog, subject: Subject, prefix: &str) {
    let store = &world.store;
    let part = match prefix {
        "sd" => "estimates",
        "de" => "columns",
        _ => "features",
    };
    for page in ["foundations", part] {
        store.mark_lesson_read(&format!("{prefix}-{page}")).unwrap();
    }
    let session = cards::start(store, catalog, subject, "foundations", None, true).unwrap();
    for (at, card) in session.left.iter().enumerate() {
        cards::answer(store, catalog, session.id, card, at > 0).unwrap();
    }
    let taken = catalog.take_quiz(store, &format!("{prefix}-basics"), &[0]);
    assert!(taken.is_ok());
}

#[test]
fn two_topics_of_the_same_name_hold_only_what_is_their_subjects() {
    let world = World::new();
    starter(&world);
    let catalog = with_same_topics(&world);
    assert_eq!(subjects(&catalog, &world), Subject::ALL);

    for (subject, prefix, count) in TWINS {
        let of = |slug: &str| slug.starts_with(prefix);
        let path = catalog.path(&world.store, subject).unwrap();
        assert_eq!(path.subject, subject);
        let topic = &path.topics[0];
        assert_eq!((topic.name.as_str(), topic.cards), ("Foundations", count));
        assert_eq!(topic.lesson.parts.len(), 2);
        assert!(topic.lesson.parts.iter().all(|part| of(&part.slug)));

        let decks = cards::decks(&world.store, &catalog, Some(subject), false).unwrap();
        let sizes: Vec<_> = decks.iter().map(|d| (d.topic.as_str(), d.cards)).collect();
        assert_eq!(sizes, [("Foundations", count), ("Case studies", 1)]);
        let deck = cards::deck(&world.store, &catalog, subject, "foundations").unwrap();
        assert_eq!(deck.summary.subject, subject);
        assert!(deck.cards.iter().all(|card| of(&card.id)), "{deck:#?}");
        assert!(deck.summary.parts.iter().all(|part| of(&part.slug)));

        let quizzes = catalog
            .quizzes(&world.store, Some(subject), Some("foundations"))
            .unwrap();
        assert_eq!(quizzes.len(), 1);
        assert!(of(&quizzes[0].slug));

        // The neighbours of a page stay in its subject too: the first page of the second topic of the
        // name does not follow the first one's.
        let pages = catalog.wiki(&world.store, None, Some(subject)).unwrap();
        assert_eq!(pages.len(), 3);
        for page in &pages {
            assert!(of(&page.slug), "{}", page.slug);
            let page = catalog
                .wiki_page(&world.store, &page.slug)
                .unwrap()
                .unwrap();
            for beside in page.previous.iter().chain(&page.next) {
                assert!(of(&beside.slug), "{} by {}", beside.slug, page.summary.slug);
            }
        }
    }
    // With no subject, each deck and quiz says which it is of.
    let decks = cards::decks(&world.store, &catalog, None, false).unwrap();
    let listed: Vec<_> = decks.iter().map(|d| (d.subject, d.slug.as_str())).collect();
    assert_eq!(
        listed,
        [
            (Subject::SystemDesign, "foundations"),
            (Subject::SystemDesign, "case-studies"),
            (Subject::DataEngineering, "foundations"),
            (Subject::DataEngineering, "case-studies"),
            (Subject::MachineLearning, "foundations"),
            (Subject::MachineLearning, "case-studies"),
        ]
    );
    let quizzes = catalog
        .quizzes(&world.store, None, Some("Foundations"))
        .unwrap();
    let listed: Vec<_> = quizzes.iter().map(|quiz| quiz.subject).collect();
    assert_eq!(
        listed,
        [
            Subject::SystemDesign,
            Subject::DataEngineering,
            Subject::MachineLearning
        ]
    );
}

#[test]
fn work_on_a_topic_never_counts_for_the_one_of_the_same_name() {
    for (at, (subject, prefix, count)) in TWINS.into_iter().enumerate() {
        let clock = Arc::new(ManualClock::new(1_800_000_000_000));
        let world = World::with_clock(clock.clone());
        starter(&world);
        let catalog = with_same_topics(&world);
        let others: Vec<Subject> = TWINS
            .iter()
            .enumerate()
            .filter(|(of, _)| *of != at)
            .map(|(_, (other, ..))| *other)
            .collect();
        let before = seen_all(&world, &catalog, &others);

        work_on_foundations(&world, &catalog, subject, prefix);
        assert_eq!(seen_all(&world, &catalog, &others), before);
        let path = catalog.path(&world.store, subject).unwrap();
        assert_eq!(
            (path.topics[0].cards, path.topics[0].known),
            (count, count - 1)
        );

        // The next day its cards are due, in its own subject alone.
        clock.advance_days(1);
        let due = cards::due_decks(&world.store, &catalog).unwrap();
        let due: Vec<_> = due
            .iter()
            .map(|d| (d.subject, d.slug.as_str(), d.due))
            .collect();
        assert_eq!(due, [(subject, "foundations", count)]);
        let queue = reviews::queue(&world.store, &catalog).unwrap();
        assert_eq!(queue.decks.len(), 1);
        assert_eq!(seen_all(&world, &catalog, &others), before);
        let areas = today::today(&world.store, &catalog).unwrap().areas;
        for area in &areas {
            let mine = area.id == subject.as_str();
            assert_eq!(
                area.cards_known,
                if mine { count - 1 } else { 0 },
                "{}",
                area.id
            );
            assert_eq!(!area.steps.is_empty(), mine || area.id == "algorithms");
        }
        // A session of what is due takes those cards and no other; the other subject has none.
        let session = cards::start_due(&world.store, &catalog, subject).unwrap();
        assert_eq!(session.left.len(), count);
        assert!(session.left.iter().all(|card| card.starts_with(prefix)));
        for other in &others {
            assert!(cards::start_due(&world.store, &catalog, *other).is_err());
        }
        assert_eq!(seen_all(&world, &catalog, &others), before);
    }
}

/// Installed packs of two more subjects change nothing of what the user did in System design, even
/// when they come with a build that lays the index out anew.
#[test]
fn progress_in_system_design_survives_packs_of_other_subjects() {
    let clock = Arc::new(ManualClock::new(1_800_000_000_000));
    let world = World::with_clock(clock.clone());
    starter(&world);
    copy(
        &same_topics("system-design-small"),
        &world.user().join("system-design-small"),
    );
    let alone = world.load();
    assert_eq!(alone.diagnostics(), []);
    world.record("one", Status::Solved, true, None);
    work_on_foundations(&world, &alone, Subject::SystemDesign, "sd");
    let before = seen(&world, &alone, Subject::SystemDesign);
    let algorithms = alone.path(&world.store, Subject::Algorithms).unwrap();

    // As a database of before the third subject: its index has another layout.
    for other in ["data-engineering-small", "machine-learning-small"] {
        copy(&same_topics(other), &world.user().join(other));
    }
    let world = world.reopen(clock, |db| {
        let conn = rusqlite::Connection::open(db).unwrap();
        conn.execute_batch(
            "ALTER TABLE problems DROP COLUMN subject; UPDATE index_meta SET version = 6;",
        )
        .unwrap();
    });
    assert!(world.store.open_report().index_recreated);
    let both = world.load();
    assert_eq!(both.diagnostics(), []);
    assert_eq!(subjects(&both, &world), Subject::ALL);
    assert_eq!(seen(&world, &both, Subject::SystemDesign), before);
    assert_eq!(
        both.path(&world.store, Subject::Algorithms).unwrap(),
        algorithms
    );
    for other in [Subject::DataEngineering, Subject::MachineLearning] {
        let path = both.path(&world.store, other).unwrap();
        assert!(
            path.topics
                .iter()
                .all(|t| t.state == TopicState::NotStarted && t.known == 0)
        );
    }
}

/// Problems of two subjects whose main topics have the same name: the stats count each topic alone,
/// and the path order goes subject by subject.
#[test]
fn problems_of_two_subjects_are_counted_and_ordered_apart() {
    let world = World::new();
    let on = |slug: &str, topic: &str| {
        let mut problem = spec(slug, slug);
        problem.topics = vec![topic.into()];
        problem
    };
    let path = "title = \"Path\"\ndescription = \"The path.\"\n\n[[topics]]\nname = \"Foundations\"\n\n\
                [[topics]]\nname = \"Tables\"\nafter = [\"Foundations\"]\n";
    let data = write_pack(
        &world.user(),
        "a-data",
        &[on("d-tables", "Tables"), on("d-first", "Foundations")],
    );
    let manifest = std::fs::read_to_string(data.join("pack.toml")).unwrap();
    write(
        data.join("pack.toml"),
        &format!("{manifest}subject = \"data-engineering\"\n"),
    );
    write(data.join("roadmaps/data.toml"), path);
    // A page of Data engineering that names a problem of Algorithms, on a topic of the same name.
    write(
        data.join("wiki/a-table.md"),
        "+++\ntitle = \"A table\"\ntopics = [\"Foundations\"]\nproblems = [\"a-first\"]\n+++\n\nRows.\n",
    );
    let code = write_pack(
        &world.user(),
        "b-code",
        &[on("a-tables", "Tables"), on("a-first", "Foundations")],
    );
    write(code.join("roadmaps/code.toml"), path);
    write(
        code.join("wiki/z-start.md"),
        "+++\ntitle = \"The start\"\ntopics = [\"Foundations\"]\n+++\n\nBegin.\n",
    );
    let catalog = world.load();
    assert_eq!(catalog.diagnostics(), []);
    world.submit("d-first", true);

    let query = SearchQuery {
        sort: Sort::Path,
        ..SearchQuery::default()
    };
    assert_eq!(
        world.slugs(&catalog, &query),
        ["a-first", "a-tables", "d-first", "d-tables"]
    );
    let stats = progress::stats(&world.store).unwrap();
    let counted: Vec<_> = stats
        .topics
        .iter()
        .map(|t| (t.name.as_str(), t.subject, t.solved, t.total))
        .collect();
    assert_eq!(
        counted,
        [
            ("Foundations", Subject::Algorithms, 0, 1),
            ("Foundations", Subject::DataEngineering, 1, 1),
            ("Tables", Subject::Algorithms, 0, 1),
            ("Tables", Subject::DataEngineering, 0, 1),
        ]
    );
    // The page of the problem's own topic comes before the one of the other subject's.
    let first = catalog.get(&world.store, "a-first").unwrap().unwrap();
    assert_eq!(slugs(&first.wiki), ["z-start", "a-table"]);
    let other = catalog.get(&world.store, "d-tables").unwrap().unwrap();
    assert_eq!(slugs(&other.wiki), [""; 0]);
}
