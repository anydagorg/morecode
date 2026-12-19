//! Flashcards over the sample System design pack: the decks, where each card stands, sessions, the
//! days a card comes back on, and the topic states they make (S6, S7).

mod catalog_common;

use std::path::{Path, PathBuf};
use std::sync::Arc;

use catalog_common::World;
use morecode_core::cards::{self, CardError, Standing};
use morecode_core::catalog::{Catalog, PackDirs, Subject, TopicState};
use morecode_core::reviews::IfPassed;
use morecode_core::store::{Clock, Date, ManualClock};

fn dev_packs() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../testdata/dev-packs")
}

/// A world at noon on 4 January 2027, with the sample pack, as a debug build loads it.
fn world() -> (World, Arc<ManualClock>, Catalog) {
    let day = Date::new(2027, 1, 4).unwrap();
    let clock = Arc::new(ManualClock::new(day.unix_ms() + 43_200_000));
    let world = World::with_clock(clock.clone());
    let dirs = PackDirs {
        bundled: None,
        dev: Some(dev_packs()),
        user: world.user(),
    };
    let catalog = Catalog::load(dirs, &world.store).unwrap();
    assert_eq!(catalog.diagnostics(), []);
    (world, clock, catalog)
}

const SD: Subject = Subject::SystemDesign;

/// Answers every card the session has left, right, until it is over.
fn all_right(world: &World, catalog: &Catalog, session: i64) {
    loop {
        let left = cards::session(&world.store, catalog, session).unwrap().left;
        let Some(card) = left.first() else { break };
        cards::answer(&world.store, catalog, session, card, true).unwrap();
    }
}

#[test]
fn the_decks_follow_the_path_and_start_new() {
    let (world, _, catalog) = world();
    let decks = cards::decks(&world.store, &catalog, None, false).unwrap();
    let topics: Vec<&str> = decks.iter().map(|deck| deck.slug.as_str()).collect();
    assert_eq!(
        topics,
        [
            "requirements",
            "load-balancing",
            "caching",
            "partitioning-data"
        ]
    );
    let caching = &decks[2];
    assert_eq!(caching.topic, "Caching");
    assert_eq!(caching.group.as_deref(), Some("Building blocks"));
    assert_eq!(
        (caching.cards, caching.known, caching.due, caching.new),
        (5, 0, 0, 5)
    );
    assert!(
        cards::decks(&world.store, &catalog, None, true)
            .unwrap()
            .is_empty()
    );
    assert!(
        cards::decks(&world.store, &catalog, Some(Subject::Algorithms), false)
            .unwrap()
            .is_empty()
    );

    let deck = cards::deck(&world.store, &catalog, SD, "caching").unwrap();
    let first = &deck.cards[0];
    assert_eq!(first.id, "when-to-cache");
    assert_eq!(first.pack, "system-design");
    let part = first.part.as_ref().unwrap();
    assert_eq!(
        (part.slug.as_str(), part.title.as_deref()),
        ("caching", Some("Caching"))
    );
    assert_eq!(first.review.standing, Standing::New);
    assert_eq!(first.review.if_right, IfPassed::Days(1));
    assert!(matches!(
        cards::deck(&world.store, &catalog, SD, "sharding"),
        Err(CardError::UnknownDeck { .. })
    ));
    assert!(matches!(
        cards::deck(&world.store, &catalog, Subject::Algorithms, "caching"),
        Err(CardError::UnknownDeck { .. })
    ));
}

#[test]
fn a_wrong_card_comes_back_before_the_session_ends() {
    let (world, _, catalog) = world();
    // Nothing is due in a new deck: a session of the due cards is refused.
    assert!(matches!(
        cards::start(&world.store, &catalog, SD, "load-balancing", false),
        Err(CardError::NothingDue(_))
    ));
    let session = cards::start(&world.store, &catalog, SD, "load-balancing", true).unwrap();
    assert_eq!(
        session.left,
        ["load-balancer", "health-checks", "least-connections"]
    );
    let id = session.id;
    let answered = cards::answer(&world.store, &catalog, id, "load-balancer", false).unwrap();
    assert_eq!(answered.card.review.standing, Standing::Due);
    assert!(!answered.card.review.known);
    assert_eq!(
        answered.session.left,
        ["health-checks", "least-connections", "load-balancer"]
    );
    cards::answer(&world.store, &catalog, id, "health-checks", true).unwrap();
    // A card done in the session cannot be answered again in it.
    let refused = cards::answer(&world.store, &catalog, id, "health-checks", false).unwrap_err();
    assert!(matches!(refused, CardError::NotLeft { .. }), "{refused}");
    assert_eq!(
        refused.to_string(),
        "`health-checks` is not a card left in session 1: answer one of `least-connections`, \
         `load-balancer`"
    );
    cards::answer(&world.store, &catalog, id, "least-connections", true).unwrap();
    let wrong_again = cards::answer(&world.store, &catalog, id, "load-balancer", false).unwrap();
    assert_eq!(wrong_again.session.left, ["load-balancer"]);
    assert!(!wrong_again.session.over);
    let last = cards::answer(&world.store, &catalog, id, "load-balancer", true).unwrap();
    assert!(last.session.over);
    assert_eq!((last.session.right, last.session.wrong), (3, 2));
    assert!(matches!(
        cards::answer(&world.store, &catalog, id, "load-balancer", true),
        Err(CardError::SessionOver(1))
    ));
    assert!(matches!(
        cards::session(&world.store, &catalog, 99),
        Err(CardError::UnknownSession(99))
    ));
    let deck = &last.session.deck;
    assert_eq!((deck.known, deck.due, deck.new), (3, 0, 0));
}

#[test]
fn right_answers_bring_a_card_back_on_day_1_3_7_and_30_and_a_wrong_one_starts_again() {
    let (world, clock, catalog) = world();
    let due = |catalog: &Catalog| -> Vec<(String, usize)> {
        cards::decks(&world.store, catalog, None, true)
            .unwrap()
            .into_iter()
            .map(|deck| (deck.slug, deck.due))
            .collect()
    };
    let session = cards::start(&world.store, &catalog, SD, "requirements", true).unwrap();
    all_right(&world, &catalog, session.id);
    for days in [1, 3, 7, 30] {
        let deck = cards::deck(&world.store, &catalog, SD, "requirements").unwrap();
        for card in &deck.cards {
            assert_eq!(card.review.standing, Standing::Coming);
            assert_eq!(card.review.days, Some(days));
        }
        clock.advance_days(days - 1);
        assert!(due(&catalog).is_empty(), "day {days}");
        clock.advance_days(1);
        assert_eq!(due(&catalog), [("requirements".to_owned(), 4)]);
        let session = cards::start(&world.store, &catalog, SD, "requirements", false).unwrap();
        assert_eq!(session.left.len(), 4);
        assert!(!session.every_card);
        all_right(&world, &catalog, session.id);
    }
    let deck = cards::deck(&world.store, &catalog, SD, "requirements").unwrap();
    assert_eq!((deck.summary.mastered, deck.summary.known), (4, 4));
    assert!(deck.cards.iter().all(|card| card.review.day.is_none()));

    // A wrong answer, even to a mastered card, makes it due again, then day 1.
    let session = cards::start(&world.store, &catalog, SD, "requirements", true).unwrap();
    cards::answer(&world.store, &catalog, session.id, "seconds-a-day", false).unwrap();
    clock.advance_days(5);
    assert_eq!(due(&catalog), [("requirements".to_owned(), 1)]);
    let again = cards::start(&world.store, &catalog, SD, "requirements", false).unwrap();
    assert_eq!(again.left, ["seconds-a-day"]);
    let answered = cards::answer(&world.store, &catalog, again.id, "seconds-a-day", true).unwrap();
    assert_eq!(answered.card.review.days, Some(1));
    assert_eq!(answered.card.review.step, Some(0));
}

#[test]
fn a_topic_is_done_exactly_when_its_lesson_is_read_and_every_card_is_known() {
    let (world, clock, catalog) = world();
    let caching = |catalog: &Catalog| {
        let path = catalog.path(&world.store, SD).unwrap();
        let topic = path
            .topics
            .into_iter()
            .find(|topic| topic.slug == "caching")
            .unwrap();
        (topic.state, topic.known, topic.cards, topic.worked_at)
    };
    assert_eq!(caching(&catalog).0, TopicState::NotStarted);
    // A wrong answer is a start.
    let session = cards::start(&world.store, &catalog, SD, "caching", true).unwrap();
    cards::answer(&world.store, &catalog, session.id, "lru", false).unwrap();
    let (state, known, total, worked_at) = caching(&catalog);
    assert_eq!((state, known, total), (TopicState::InProgress, 0, 5));
    // The current topic counts an answer as working on it (B14).
    assert_eq!(worked_at, Some(clock.now_ms()));
    let path = catalog.path(&world.store, SD).unwrap();
    assert_eq!(path.topics[path.current.unwrap()].slug, "caching");

    clock.advance(1_000);
    all_right(&world, &catalog, session.id);
    assert_eq!(
        caching(&catalog).0,
        TopicState::InProgress,
        "the lesson is not read"
    );
    for part in ["caching", "cache-invalidation", "cache-eviction"] {
        world.store.mark_lesson_read(part).unwrap();
    }
    assert_eq!(caching(&catalog).0, TopicState::Done);
    // Its days are only how often to look again: a card that is due is still known.
    clock.advance_days(2);
    assert_eq!(caching(&catalog).0, TopicState::Done);
    let review = cards::start(&world.store, &catalog, SD, "caching", false).unwrap();
    cards::answer(&world.store, &catalog, review.id, "lru", false).unwrap();
    let (state, known, ..) = caching(&catalog);
    assert_eq!((state, known), (TopicState::InProgress, 4));
    cards::answer(&world.store, &catalog, review.id, "lru", true).unwrap();
    assert_eq!(caching(&catalog).0, TopicState::Done);
}

#[test]
fn answers_count_again_when_a_card_comes_back_and_a_session_keeps_only_cards_still_there() {
    let (world, _, catalog) = world();
    let session = cards::start(&world.store, &catalog, SD, "caching", true).unwrap();
    // A card that is in no deck is none the session has.
    let row = world
        .store
        .start_card_session(
            "system-design",
            "caching",
            true,
            &["gone".into(), "lru".into()],
        )
        .unwrap();
    let view = cards::session(&world.store, &catalog, row.id).unwrap();
    assert_eq!(view.left, ["lru"]);
    assert_eq!(view.cards.len(), 1);
    assert!(matches!(
        cards::answer(&world.store, &catalog, row.id, "gone", true),
        Err(CardError::NotLeft { .. })
    ));
    assert_eq!(session.cards.len(), 5);
}
