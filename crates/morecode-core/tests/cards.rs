//! Flashcards over the sample System design pack: the decks, where each card stands, sessions, the
//! days a card comes back on, and the topic states they make (S6, S7).

mod catalog_common;
mod deep;

use std::path::{Path, PathBuf};
use std::sync::Arc;

use catalog_common::World;
use morecode_core::cards::{self, CardError, Standing};
use morecode_core::catalog::{Catalog, PackDirs, Subject, TopicState};
use morecode_core::reviews::IfPassed;
use morecode_core::store::{Clock, Date, ManualClock};
use proptest::prelude::*;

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
        cards::start(&world.store, &catalog, SD, "load-balancing", None, false),
        Err(CardError::NothingDue(_))
    ));
    let session = cards::start(&world.store, &catalog, SD, "load-balancing", None, true).unwrap();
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
    let deck = last.session.deck.as_ref().unwrap();
    assert_eq!((deck.known, deck.due, deck.new), (3, 0, 0));
    assert_eq!(last.session.subject, SD);
    assert_eq!(last.session.due, 0);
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
    let session = cards::start(&world.store, &catalog, SD, "requirements", None, true).unwrap();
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
        let session =
            cards::start(&world.store, &catalog, SD, "requirements", None, false).unwrap();
        assert_eq!(session.left.len(), 4);
        assert!(!session.every_card);
        all_right(&world, &catalog, session.id);
    }
    let deck = cards::deck(&world.store, &catalog, SD, "requirements").unwrap();
    assert_eq!((deck.summary.mastered, deck.summary.known), (4, 4));
    assert!(deck.cards.iter().all(|card| card.review.day.is_none()));

    // A wrong answer, even to a mastered card, makes it due again, then day 1.
    let session = cards::start(&world.store, &catalog, SD, "requirements", None, true).unwrap();
    cards::answer(&world.store, &catalog, session.id, "seconds-a-day", false).unwrap();
    clock.advance_days(5);
    assert_eq!(due(&catalog), [("requirements".to_owned(), 1)]);
    let again = cards::start(&world.store, &catalog, SD, "requirements", None, false).unwrap();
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
    let session = cards::start(&world.store, &catalog, SD, "caching", None, true).unwrap();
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
    let review = cards::start(&world.store, &catalog, SD, "caching", None, false).unwrap();
    cards::answer(&world.store, &catalog, review.id, "lru", false).unwrap();
    let (state, known, ..) = caching(&catalog);
    assert_eq!((state, known), (TopicState::InProgress, 4));
    cards::answer(&world.store, &catalog, review.id, "lru", true).unwrap();
    assert_eq!(caching(&catalog).0, TopicState::Done);
}

#[test]
fn answers_count_again_when_a_card_comes_back_and_a_session_keeps_only_cards_still_there() {
    let (world, _, catalog) = world();
    let session = cards::start(&world.store, &catalog, SD, "caching", None, true).unwrap();
    // A card that is in no deck is none the session has.
    let row = world
        .store
        .start_card_session(
            "system-design",
            Some("caching"),
            None,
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

/// Answers `wrong` of a new session of every card of `topic`: they are due from now on.
fn answer_wrong(world: &World, catalog: &Catalog, topic: &str, wrong: &[&str]) {
    let session = cards::start(&world.store, catalog, SD, topic, None, true).unwrap();
    for card in wrong {
        cards::answer(&world.store, catalog, session.id, card, false).unwrap();
    }
}

#[test]
fn study_the_due_is_one_session_of_every_due_card_of_the_section_in_the_path_order() {
    let (world, _, catalog) = world();
    // Nothing is due in a section never studied.
    assert!(matches!(
        cards::start_due(&world.store, &catalog, SD),
        Err(CardError::NothingDueIn(SD))
    ));
    assert_eq!(
        cards::start_due(&world.store, &catalog, SD)
            .unwrap_err()
            .to_string(),
        "no card of System design is due"
    );
    // 3 due in Caching, then 2 in Load balancing, which comes first on the path.
    answer_wrong(
        &world,
        &catalog,
        "caching",
        &["lru", "time-to-live", "cache-room"],
    );
    answer_wrong(
        &world,
        &catalog,
        "load-balancing",
        &["health-checks", "load-balancer"],
    );
    let due: usize = cards::decks(&world.store, &catalog, Some(SD), true)
        .unwrap()
        .iter()
        .map(|deck| deck.due)
        .sum();
    assert_eq!(due, 5);

    let session = cards::start_due(&world.store, &catalog, SD).unwrap();
    assert_eq!(session.subject, SD);
    assert_eq!(session.deck, None);
    assert!(!session.every_card);
    assert_eq!(session.due, 5);
    // Deck by deck in the path's order, each in the deck's order.
    assert_eq!(
        session.left,
        [
            "load-balancer",
            "health-checks",
            "time-to-live",
            "lru",
            "cache-room"
        ]
    );
    let topics: Vec<(&str, &str)> = session
        .cards
        .iter()
        .map(|card| (card.topic.as_str(), card.topic_name.as_str()))
        .collect();
    assert_eq!(
        topics,
        [
            ("load-balancing", "Load balancing"),
            ("load-balancing", "Load balancing"),
            ("caching", "Caching"),
            ("caching", "Caching"),
            ("caching", "Caching"),
        ]
    );
    // It is kept: read again, it is the same.
    assert_eq!(
        cards::session(&world.store, &catalog, session.id).unwrap(),
        session
    );

    // A card of the section that is not in it is refused, as in a deck's session.
    assert!(matches!(
        cards::answer(&world.store, &catalog, session.id, "when-to-cache", true),
        Err(CardError::NotLeft { .. })
    ));
    // A wrong card comes back before the session ends.
    let wrong = cards::answer(&world.store, &catalog, session.id, "load-balancer", false).unwrap();
    assert_eq!(
        wrong.session.left,
        [
            "health-checks",
            "time-to-live",
            "lru",
            "cache-room",
            "load-balancer"
        ]
    );
    assert_eq!(wrong.card.review.standing, Standing::Due);
    let right = cards::answer(&world.store, &catalog, session.id, "health-checks", true).unwrap();
    assert_eq!(right.card.review.standing, Standing::Coming);
    assert_eq!(right.card.review.days, Some(1));
    assert_eq!(right.session.due, 4);
    all_right(&world, &catalog, session.id);
    let done = cards::session(&world.store, &catalog, session.id).unwrap();
    assert!(done.over);
    assert_eq!((done.right, done.wrong, done.due), (5, 1, 0));
    assert!(
        cards::decks(&world.store, &catalog, Some(SD), true)
            .unwrap()
            .is_empty()
    );
    assert!(matches!(
        cards::answer(&world.store, &catalog, session.id, "lru", true),
        Err(CardError::SessionOver(_))
    ));
    assert!(matches!(
        cards::start_due(&world.store, &catalog, Subject::Algorithms),
        Err(CardError::NothingDueIn(Subject::Algorithms))
    ));
}

#[test]
fn in_a_section_s_session_each_card_keeps_its_own_days() {
    let (world, clock, catalog) = world();
    // Requirements right on day 0: due on day 1, then back in 3 days. Two of Load balancing
    // wrong: due, then back tomorrow.
    let session = cards::start(&world.store, &catalog, SD, "requirements", None, true).unwrap();
    all_right(&world, &catalog, session.id);
    answer_wrong(
        &world,
        &catalog,
        "load-balancing",
        &["load-balancer", "health-checks"],
    );
    clock.advance_days(1);

    let session = cards::start_due(&world.store, &catalog, SD).unwrap();
    assert_eq!(session.left.len(), 6);
    assert_eq!(session.left[0], "requirements-first");
    let days = |id: &str| {
        let session = cards::session(&world.store, &catalog, session.id).unwrap();
        let card = session
            .cards
            .into_iter()
            .find(|card| card.id == id)
            .unwrap();
        (card.review.if_right, card.review.days)
    };
    assert_eq!(days("requirements-first").0, IfPassed::Days(3));
    assert_eq!(days("load-balancer").0, IfPassed::Days(1));
    all_right(&world, &catalog, session.id);
    assert_eq!(days("requirements-first").1, Some(3));
    assert_eq!(days("load-balancer").1, Some(1));

    // What a deck shows is the same cards: a deck's session after it sees the days it gave.
    let deck = cards::deck(&world.store, &catalog, SD, "requirements").unwrap();
    assert!(deck.cards.iter().all(|card| card.review.days == Some(3)));
    clock.advance_days(1);
    let next = cards::start_due(&world.store, &catalog, SD).unwrap();
    assert_eq!(next.left, ["load-balancer", "health-checks"]);
}

/// The parts of `topic`'s deck as (slug, title, cards, known, due, new).
fn parts_of(
    world: &World,
    catalog: &Catalog,
    topic: &str,
) -> Vec<(String, Option<String>, usize, usize, usize, usize)> {
    cards::deck(&world.store, catalog, SD, topic)
        .unwrap()
        .summary
        .parts
        .into_iter()
        .map(|part| {
            (
                part.slug, part.title, part.cards, part.known, part.due, part.new,
            )
        })
        .collect()
}

#[test]
fn a_deck_counts_its_parts_in_the_lesson_s_order_and_a_part_s_session_has_its_cards_only() {
    let (world, _, catalog) = world();
    let part = |slug: &str, title: &str, cards, known, due, new| {
        (
            slug.to_owned(),
            Some(title.to_owned()),
            cards,
            known,
            due,
            new,
        )
    };
    // `cache-room` names no part: it is counted in the deck only.
    assert_eq!(
        parts_of(&world, &catalog, "caching"),
        [
            part("caching", "Caching", 1, 0, 0, 1),
            part("cache-invalidation", "Keeping a cache fresh", 2, 0, 0, 2),
            part("cache-eviction", "When the cache is full", 1, 0, 0, 1),
        ]
    );
    // The list of decks has them too.
    let listed = cards::decks(&world.store, &catalog, Some(SD), false).unwrap();
    assert_eq!(listed[2].parts.len(), 3);

    // A part the deck's cards do not come from, and a part with nothing due, are refused.
    let refused = cards::start(
        &world.store,
        &catalog,
        SD,
        "caching",
        Some("sharding"),
        true,
    );
    assert!(
        matches!(&refused, Err(CardError::UnknownPart { parts, .. })
            if parts == "`caching`, `cache-invalidation`, `cache-eviction`"),
        "{refused:?}"
    );
    assert!(matches!(
        cards::start(
            &world.store,
            &catalog,
            SD,
            "caching",
            Some("cache-invalidation"),
            false
        ),
        Err(CardError::NothingDueInPart { .. })
    ));

    let session = cards::start(
        &world.store,
        &catalog,
        SD,
        "caching",
        Some("cache-invalidation"),
        true,
    )
    .unwrap();
    assert_eq!(session.left, ["time-to-live", "write-through"]);
    assert_eq!(session.deck.as_ref().unwrap().slug, "caching");
    assert_eq!(
        session.part.as_ref().map(|part| part.slug.as_str()),
        Some("cache-invalidation")
    );
    assert!(session.every_card);
    assert_eq!(
        cards::session(&world.store, &catalog, session.id).unwrap(),
        session
    );

    // Answering a card of the part moves its own days, the part's counts and the deck's.
    cards::answer(&world.store, &catalog, session.id, "time-to-live", false).unwrap();
    let answered =
        cards::answer(&world.store, &catalog, session.id, "write-through", true).unwrap();
    let now = &answered.session;
    let part_now = now.part.as_ref().unwrap();
    assert_eq!((part_now.known, part_now.due, part_now.new), (1, 1, 0));
    assert_eq!(now.due, 1, "a part's session counts the part's due cards");
    let deck = now.deck.as_ref().unwrap();
    assert_eq!((deck.known, deck.due, deck.new), (1, 1, 3));
    assert_eq!(
        answered.card.review.days,
        Some(1),
        "its own days: back tomorrow"
    );

    // Its due cards are those of the part only.
    let again = cards::start(
        &world.store,
        &catalog,
        SD,
        "caching",
        Some("cache-invalidation"),
        false,
    )
    .unwrap();
    assert_eq!(again.left, ["time-to-live"]);
    assert!(!again.every_card);
    // The deck's own session is of every due card of the deck, as before.
    let whole = cards::start(&world.store, &catalog, SD, "caching", None, false).unwrap();
    assert_eq!(whole.part, None);
    assert_eq!(whole.left, ["time-to-live"]);
}

proptest! {
    #![proptest_config(deep::cases(16))]

    /// Whatever was answered, on whatever days, a deck's parts add up to its cards that have a
    /// part, and a session of a part has only that part's cards.
    #[test]
    fn a_deck_s_parts_add_up_and_a_part_s_session_holds_only_its_cards(
        steps in proptest::collection::vec(
            (any::<proptest::sample::Index>(), any::<proptest::sample::Index>(), any::<bool>(), 0_i64..9),
            0..24,
        ),
    ) {
        let (world, clock, catalog) = world();
        let decks: Vec<String> = cards::decks(&world.store, &catalog, Some(SD), false)
            .unwrap()
            .into_iter()
            .map(|deck| deck.slug)
            .collect();
        for (deck, part, right, days) in steps {
            let topic = deck.get(&decks);
            let parts = cards::deck(&world.store, &catalog, SD, topic).unwrap().summary.parts;
            let slug = part.get(&parts).slug.clone();
            let session =
                cards::start(&world.store, &catalog, SD, topic, Some(&slug), true).unwrap();
            let deck = cards::deck(&world.store, &catalog, SD, topic).unwrap();
            for id in &session.left {
                let card = deck.cards.iter().find(|card| &card.id == id).unwrap();
                prop_assert_eq!(card.part.as_ref().map(|part| part.slug.as_str()), Some(slug.as_str()));
            }
            let count = deck
                .cards
                .iter()
                .filter(|card| card.part.as_ref().is_some_and(|part| part.slug == slug))
                .count();
            prop_assert_eq!(session.left.len(), count);
            if let Some(first) = session.left.first() {
                cards::answer(&world.store, &catalog, session.id, first, right).unwrap();
            }
            clock.advance_days(days);
        }
        for summary in cards::decks(&world.store, &catalog, Some(SD), false).unwrap() {
            let deck = cards::deck(&world.store, &catalog, SD, &summary.slug).unwrap();
            let with_part: Vec<_> = deck.cards.iter().filter(|card| card.part.is_some()).collect();
            let sum = |of: fn(&cards::PartSummary) -> usize| summary.parts.iter().map(of).sum::<usize>();
            prop_assert_eq!(sum(|part| part.cards), with_part.len());
            prop_assert_eq!(sum(|part| part.known), with_part.iter().filter(|card| card.review.known).count());
            let standing = |standing| with_part.iter().filter(|card| card.review.standing == standing).count();
            prop_assert_eq!(sum(|part| part.due), standing(Standing::Due));
            prop_assert_eq!(sum(|part| part.new), standing(Standing::New));
            prop_assert_eq!(sum(|part| part.mastered), standing(Standing::Mastered));
        }
    }
}
