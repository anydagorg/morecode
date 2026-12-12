//! Search over 1,000 problems stays under 5 ms in a release build, as the app ships. In a binary of
//! its own, so that no other test competes with it for the processor.
//!
//! A debug build decodes rows several times slower (listing all 1,000 takes about 6 ms on a busy
//! laptop), so there the budget is only a guard against a query that stops using its indexes. CI
//! runs this test in a release build too, where the 5 ms budget applies.

mod catalog_common;

use std::collections::BTreeMap;
use std::time::{Duration, Instant};

use catalog_common::{Spec, TOPICS, WORDS, World, write_pack};
use morecode_core::catalog::{Difficulty, SearchQuery, Sort, Status};

#[test]
fn searching_1000_problems_takes_under_5_ms() {
    const BUDGET: Duration = if cfg!(debug_assertions) {
        Duration::from_millis(25)
    } else {
        Duration::from_millis(5)
    };
    let world = World::new();
    let specs: Vec<Spec> = (0..1000)
        .map(|i| Spec {
            slug: format!("problem-{i:04}"),
            title: format!(
                "{} {} {i}",
                WORDS[i % WORDS.len()],
                WORDS[(i / 7) % WORDS.len()]
            ),
            difficulty: Difficulty::ALL[i % 3],
            topics: vec![TOPICS[i % 4].into(), TOPICS[(i + 1 + i / 4 % 3) % 4].into()],
        })
        .collect();
    write_pack(&world.user(), "bulk", &specs);
    for (i, spec) in specs.iter().enumerate().step_by(2) {
        let runtime = (i % 4 == 0).then_some(1_000 + i as u64);
        world.record(&spec.slug, Status::ALL[i / 2 % 3], i % 6 == 0, runtime);
    }
    let started = Instant::now();
    let mut catalog = world.load();
    let loaded = started.elapsed();
    let started = Instant::now();
    catalog.reload(&world.store).unwrap();
    println!(
        "1000 problems: load {loaded:?}, unchanged reload {:?}",
        started.elapsed()
    );

    let text = |text: &str| SearchQuery {
        text: Some(text.into()),
        ..SearchQuery::default()
    };
    let queries = BTreeMap::from([
        ("everything", SearchQuery::default()),
        ("a word", text("tree")),
        ("two words", text("su tw")),
        (
            "every filter",
            SearchQuery {
                difficulties: vec![Difficulty::Medium, Difficulty::Hard],
                topics: vec!["Trees".into(), "Math".into()],
                statuses: vec![Status::Todo, Status::Solved],
                starred: Some(false),
                sort: Sort::Title,
                ..text("a")
            },
        ),
        (
            "by difficulty",
            SearchQuery {
                sort: Sort::Difficulty,
                ..SearchQuery::default()
            },
        ),
    ]);
    for (name, query) in queries {
        assert!(!world.search(&catalog, &query).is_empty(), "{name}");
        let mut times: Vec<Duration> = (0..21)
            .map(|_| {
                let started = Instant::now();
                world.search(&catalog, &query);
                started.elapsed()
            })
            .collect();
        times.sort();
        let median = times[times.len() / 2];
        println!("1000 problems: search {name}: median {median:?}");
        assert!(median < BUDGET, "{name}: median {median:?}");
    }
}
