//! What to do today: the review, continue and next-topic steps of each area, over a pack of its own
//! in a temporary directory and a clock that the tests move.

mod catalog_common;

use std::sync::Arc;

use catalog_common::{Spec, write, write_pack};
use morecode_core::cards;
use morecode_core::catalog::{Catalog, Difficulty, PackDirs, Subject};
use morecode_core::progress;
use morecode_core::reviews;
use morecode_core::store::{DataDir, ManualClock, Mode, NewSubmission, Store};
use morecode_core::today::{self, ALGORITHMS, Area, Step};
use tempfile::TempDir;

const HOUR: i64 = 3_600_000;
const DAY: i64 = 24 * HOUR;
/// Thursday 10 December 2026, at noon UTC: the same day almost everywhere, so a test that moves by
/// whole days holds in whatever zone it runs.
const START: i64 = 1_796_860_800_000 + 12 * HOUR;

struct World {
    _tmp: TempDir,
    clock: Arc<ManualClock>,
    store: Store,
    catalog: Catalog,
}

fn problem(slug: &str, difficulty: Difficulty, topic: &str) -> Spec {
    Spec {
        difficulty,
        topics: vec![topic.into()],
        ..catalog_common::spec(slug, slug)
    }
}

impl World {
    /// Alpha has `a1` (Easy) and `a2` (Medium), Beta has `b1`, Gamma has `g1` (Hard). The roadmap
    /// reads Prologue, which has no problem, Alpha, Beta, then Gamma. Alpha has an overview and two
    /// pages, written with the later `order` first.
    fn new() -> Self {
        Self::load(None)
    }

    /// The same, with the sample System design pack as a debug build loads it.
    fn with_sample_pack() -> Self {
        let dev = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../testdata/dev-packs");
        Self::load(Some(dev))
    }

    fn load(dev: Option<std::path::PathBuf>) -> Self {
        let tmp = TempDir::new().unwrap();
        let clock = Arc::new(ManualClock::new(START));
        let store = Store::open_with_clock(DataDir::new(tmp.path()), clock.clone()).unwrap();
        let pack = write_pack(
            &store.data_dir().packs_dir(),
            "local",
            &[
                problem("a1", Difficulty::Easy, "Alpha"),
                problem("a2", Difficulty::Medium, "Alpha"),
                problem("b1", Difficulty::Easy, "Beta"),
                problem("g1", Difficulty::Hard, "Gamma"),
            ],
        );
        write(
            pack.join("roadmaps/path.toml"),
            "title = \"Path\"\ndescription = \"Topics.\"\n\
             [[topics]]\nname = \"Prologue\"\n\
             [[topics]]\nname = \"Alpha\"\nafter = [\"Prologue\"]\n\
             [[topics]]\nname = \"Beta\"\nafter = [\"Alpha\"]\n\
             [[topics]]\nname = \"Gamma\"\nafter = [\"Beta\"]\n",
        );
        for (slug, title, topic, place) in [
            ("alpha-late", "Alpha, later", "Alpha", "order = 2"),
            ("alpha-early", "Alpha, first", "Alpha", "order = 1"),
            ("alpha", "Alpha", "Alpha", "overview = \"All of alpha\""),
            ("beta", "Beta", "Beta", "order = 1"),
        ] {
            write(
                pack.join(format!("wiki/{slug}.md")),
                &format!(
                    "+++\ntitle = \"{title}\"\ntopics = [\"{topic}\"]\n{place}\n+++\n\nText.\n"
                ),
            );
        }
        let dirs = PackDirs {
            bundled: None,
            dev,
            user: store.data_dir().packs_dir(),
        };
        let catalog = Catalog::load(dirs, &store).unwrap();
        Self {
            _tmp: tmp,
            clock,
            store,
            catalog,
        }
    }

    fn record(&self, slug: &str, mode: Mode, verdict: &str, seconds: Option<u64>) {
        self.clock.advance(1000);
        let new = NewSubmission {
            slug: slug.into(),
            language: progress::LANGUAGE.into(),
            mode,
            code: format!("# {slug} {verdict}"),
            verdict: verdict.into(),
            passed: 1,
            total: 1,
            runtime_ns: None,
            memory_kb: None,
            ref_ratio: None,
            error: None,
            elapsed_seconds: seconds,
        };
        progress::record_submission(&self.store, &new, &[]).unwrap();
    }

    fn solve(&self, slug: &str) {
        self.record(slug, Mode::Submit, progress::ACCEPTED, None);
    }

    fn solve_in(&self, slug: &str, seconds: u64) {
        self.record(slug, Mode::Submit, progress::ACCEPTED, Some(seconds));
    }

    fn fail(&self, slug: &str) {
        self.record(slug, Mode::Submit, "wrong_answer", None);
    }

    fn draft(&self, slug: &str) {
        self.clock.advance(1000);
        progress::save_draft(&self.store, slug, "def draft(): ...").unwrap();
    }

    fn area(&self) -> Area {
        let mut found = today::today(&self.store, &self.catalog).unwrap();
        assert_eq!(found.areas.len(), 1);
        found.areas.remove(0)
    }

    fn steps(&self) -> Vec<&'static str> {
        self.area()
            .steps
            .iter()
            .map(|step| match step {
                Step::Review(_) => "review",
                Step::Continue(_) => "continue",
                Step::NextTopic(_) => "next_topic",
            })
            .collect()
    }

    fn continuing(&self) -> Option<today::ContinueStep> {
        self.area().steps.into_iter().find_map(|step| match step {
            Step::Continue(step) => Some(step),
            _ => None,
        })
    }

    fn next(&self) -> Option<today::NextTopicStep> {
        self.area().steps.into_iter().find_map(|step| match step {
            Step::NextTopic(step) => Some(step),
            _ => None,
        })
    }

    fn reviewing(&self) -> Option<today::ReviewStep> {
        self.area().steps.into_iter().find_map(|step| match step {
            Step::Review(step) => Some(step),
            _ => None,
        })
    }
}

#[test]
fn a_new_data_directory_has_only_the_first_topic_with_its_first_lesson() {
    let world = World::new();
    let area = world.area();
    assert_eq!(area.id, ALGORITHMS);
    assert_eq!(area.name, "Algorithms");
    assert_eq!((area.solved, area.total, area.solved_this_week), (0, 4, 0));
    assert_eq!(world.steps(), ["next_topic"]);
    let next = world.next().unwrap();
    // `Prologue` has no problem, so there is nothing left in it.
    assert_eq!(next.topic, "Alpha");
    assert_eq!((next.solved, next.total), (0, 2));
    // The overview comes first, then the pages by `order`.
    assert_eq!(next.lesson.unwrap().slug, "alpha");
}

#[test]
fn without_a_path_or_a_lesson_the_step_is_left_out_or_has_none() {
    let world = World::new();
    std::fs::remove_file(
        world
            .store
            .data_dir()
            .packs_dir()
            .join("local/wiki/beta.md"),
    )
    .unwrap();
    for slug in ["a1", "a2"] {
        world.solve(slug);
    }
    let mut catalog = world.catalog;
    catalog.reload(&world.store).unwrap();
    let found = today::today(&world.store, &catalog).unwrap();
    let Step::NextTopic(next) = found.areas[0].steps.last().unwrap() else {
        panic!("{found:?}");
    };
    assert_eq!(next.topic, "Beta");
    assert_eq!(next.lesson, None);

    std::fs::remove_file(
        world
            .store
            .data_dir()
            .packs_dir()
            .join("local/roadmaps/path.toml"),
    )
    .unwrap();
    catalog.reload(&world.store).unwrap();
    let found = today::today(&world.store, &catalog).unwrap();
    assert!(
        !found.areas[0]
            .steps
            .iter()
            .any(|step| matches!(step, Step::NextTopic(_)))
    );
}

#[test]
fn finishing_every_problem_of_a_topic_moves_the_next_topic_on() {
    let world = World::new();
    world.solve("a1");
    let next = world.next().unwrap();
    assert_eq!(
        (next.topic.as_str(), next.solved, next.total),
        ("Alpha", 1, 2)
    );
    world.solve("a2");
    let next = world.next().unwrap();
    assert_eq!(
        (next.topic.as_str(), next.solved, next.total),
        ("Beta", 0, 1)
    );
    assert_eq!(next.lesson.unwrap().slug, "beta");
    world.solve("b1");
    assert_eq!(world.next().unwrap().topic, "Gamma");
    world.solve("g1");
    assert_eq!(world.next(), None, "every topic is finished");
    assert_eq!(world.area().solved, 4);
}

#[test]
fn a_draft_or_a_submission_without_a_solve_is_the_step_to_continue_until_it_is_solved() {
    let world = World::new();
    assert!(world.continuing().is_none());

    world.draft("a2");
    let step = world.continuing().unwrap();
    assert_eq!(step.problem.slug, "a2");
    assert_eq!(step.problem.difficulty, Difficulty::Medium);
    assert_eq!(step.problem.topics, ["Alpha"]);
    assert_eq!(step.draft_saved_at, Some(START + 1000));
    assert_eq!(step.last_worked_at, START + 1000);
    assert_eq!(step.usual_seconds, None);
    assert_eq!(world.steps(), ["continue", "next_topic"]);

    // A Submit that failed is work too, and the later of the two is the one that counts.
    world.fail("b1");
    let step = world.continuing().unwrap();
    assert_eq!(step.problem.slug, "b1");
    assert_eq!(step.draft_saved_at, None);
    assert_eq!(step.last_worked_at, START + 2000);

    world.draft("a2");
    assert_eq!(world.continuing().unwrap().problem.slug, "a2");

    // Solved, it goes, and the one before it comes back.
    world.solve("a2");
    assert_eq!(world.continuing().unwrap().problem.slug, "b1");
    world.solve("b1");
    assert!(world.continuing().is_none());
    assert_eq!(world.steps(), ["next_topic"]);
}

#[test]
fn the_usual_time_is_the_median_of_the_solves_of_that_difficulty_and_left_out_before_any() {
    let world = World::new();
    world.solve("a1"); // not timed
    world.draft("b1");
    assert_eq!(world.continuing().unwrap().usual_seconds, None);

    // Two Easy solves, 200 and 600, and one Medium, 1800. A time on a Submit that failed is not
    // kept, so Hard has none.
    world.solve_in("a1", 200);
    world.solve_in("b1", 600);
    world.solve_in("a2", 1800);
    world.record("g1", Mode::Submit, "wrong_answer", Some(5));
    let input = world.store.stats_input().unwrap();
    let usual = progress::usual_times(&input.problems, &input.submissions);
    assert_eq!(
        (usual.easy, usual.medium, usual.hard),
        (Some(400), Some(1800), None)
    );
    // The step to continue is `g1`, a Hard one, which has no usual time.
    let step = world.continuing().unwrap();
    assert_eq!(
        (step.problem.slug.as_str(), step.usual_seconds),
        ("g1", None)
    );
    world.draft("a2");
    world.solve_in("a2", 1800);
    world.draft("g1");
    world.fail("b1"); // solved already: it is not the step
    assert_eq!(world.continuing().unwrap().problem.slug, "g1");
}

#[test]
fn the_review_step_lists_the_problems_due_today_in_the_queues_order_with_an_estimate() {
    let world = World::new();
    assert!(world.reviewing().is_none());
    world.solve_in("a1", 300);
    world.solve_in("a2", 900);
    // Nothing is due the day they are solved.
    assert!(world.reviewing().is_none());
    world.clock.advance(7 * DAY);

    let queue = reviews::queue(&world.store, &world.catalog).unwrap().today;
    let queued: Vec<&str> = queue.iter().map(|one| one.problem.slug.as_str()).collect();
    assert_eq!(queued, ["a1", "a2"]);

    let step = world.reviewing().unwrap();
    assert_eq!(step.problems, queue);
    // The usual time of Easy is 300 and of Medium 900.
    assert_eq!(step.estimate_seconds, Some(1200));
    // The review comes first, whatever else there is.
    world.draft("g1");
    assert_eq!(world.steps(), ["review", "continue", "next_topic"]);
}

#[test]
fn the_estimate_is_left_out_while_a_difficulty_in_the_queue_has_no_timed_solve() {
    let world = World::new();
    world.solve_in("a1", 300);
    world.solve("a2"); // not timed
    world.clock.advance(7 * DAY);
    let step = world.reviewing().unwrap();
    assert_eq!(step.problems.len(), 2);
    assert_eq!(step.estimate_seconds, None);
}

#[test]
fn solved_this_week_counts_first_solves_since_monday() {
    let world = World::new();
    world.solve("a1");
    world.solve("a2");
    // Thursday: both are this week.
    assert_eq!(world.area().solved_this_week, 2);
    // Solving one again is not solving a second problem.
    world.solve("a1");
    assert_eq!(world.area().solved_this_week, 2);
    // Sunday is still the same week; Monday is the next.
    world.clock.advance(3 * DAY);
    assert_eq!(world.area().solved_this_week, 2);
    world.clock.advance(DAY);
    let area = world.area();
    assert_eq!((area.solved, area.solved_this_week), (2, 0));
    world.solve("b1");
    assert_eq!(world.area().solved_this_week, 1);
}

impl World {
    /// Answers the cards of a deck: a session of every card, each right, or the first wrong and
    /// the rest left.
    fn answer_deck(&self, topic: &str, right: bool) {
        self.clock.advance(1000);
        let session = cards::start(
            &self.store,
            &self.catalog,
            Subject::SystemDesign,
            topic,
            None,
            true,
        )
        .unwrap();
        if !right {
            let card = &session.left[0];
            cards::answer(&self.store, &self.catalog, session.id, card, false).unwrap();
            return;
        }
        for card in &session.left {
            cards::answer(&self.store, &self.catalog, session.id, card, true).unwrap();
        }
    }
}

#[test]
fn with_the_sample_pack_a_deck_with_cards_due_is_one_row_of_the_queue_among_the_problems() {
    let world = World::with_sample_pack();
    // 10 December: Requirements all right and `a1` solved, both back on the 11th.
    world.answer_deck("requirements", true);
    world.solve("a1");
    // The 12th: a card of Caching wrong, due at once.
    world.clock.advance(2 * DAY);
    world.answer_deck("caching", false);
    world.clock.advance(DAY);

    let queue = reviews::queue(&world.store, &world.catalog).unwrap();
    let decks: Vec<_> = queue
        .decks
        .iter()
        .map(|deck| (deck.slug.as_str(), deck.due, deck.due_days))
        .collect();
    assert_eq!(
        decks,
        [("requirements", 4, Some(-2)), ("caching", 1, Some(-1))]
    );
    // The most overdue first, a problem before a deck on the same day: three rows, a deck once.
    let rows: Vec<String> = queue
        .due()
        .iter()
        .map(|row| match row {
            reviews::Due::Problem(one) => one.problem.slug.clone(),
            reviews::Due::Deck(deck) => format!("deck {}", deck.slug),
        })
        .collect();
    assert_eq!(rows, ["a1", "deck requirements", "deck caching"]);

    let found = today::today(&world.store, &world.catalog).unwrap();
    let ids: Vec<&str> = found.areas.iter().map(|area| area.id.as_str()).collect();
    assert_eq!(ids, [ALGORITHMS, "system-design"]);
    let [algorithms, design] = &found.areas[..] else {
        unreachable!()
    };
    assert_eq!((algorithms.cards, algorithms.cards_known), (0, 0));
    let Some(Step::Review(step)) = algorithms.steps.first() else {
        panic!("no review step")
    };
    assert_eq!((step.problems.len(), step.decks.len()), (1, 0));

    assert_eq!(design.name, "System design");
    assert_eq!((design.solved, design.total), (0, 0));
    // 4, 3, 5 and 5 cards; Requirements' four are known, Caching's wrong one is not.
    assert_eq!((design.cards, design.cards_known), (17, 4));
    let [Step::Review(step)] = &design.steps[..] else {
        panic!("{:?}", design.steps)
    };
    assert!(step.problems.is_empty());
    assert_eq!(step.decks, queue.decks);
}

#[test]
fn without_the_sample_pack_there_is_one_area_and_no_deck() {
    let world = World::new();
    world.solve("a1");
    world.clock.advance(2 * DAY);
    let queue = reviews::queue(&world.store, &world.catalog).unwrap();
    assert!(queue.decks.is_empty());
    assert_eq!(queue.due().len(), queue.today.len());
    let area = world.area();
    assert_eq!((area.cards, area.cards_known), (0, 0));
    assert!(world.reviewing().unwrap().decks.is_empty());
}
