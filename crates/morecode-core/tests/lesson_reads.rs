//! The read mark of a wiki lesson.

use std::sync::Arc;

use morecode_core::store::{DataDir, Date, ManualClock, Store};
use tempfile::TempDir;

const DAY_MS: i64 = 86_400_000;

fn fresh() -> (TempDir, Arc<ManualClock>, Store) {
    let tmp = TempDir::new().unwrap();
    let clock = Arc::new(ManualClock::at(Date::new(2026, 12, 16).unwrap()));
    let store = Store::open_with_clock(DataDir::new(tmp.path()), clock.clone()).unwrap();
    (tmp, clock, store)
}

#[test]
fn nothing_is_read_at_first() {
    let (_tmp, _clock, store) = fresh();
    assert!(store.lesson_reads().unwrap().is_empty());
    assert_eq!(store.lesson_read_at("big-o").unwrap(), None);
}

#[test]
fn marking_a_lesson_says_when_and_unmarking_deletes_the_mark() {
    let (_tmp, clock, store) = fresh();
    let day = Date::new(2026, 12, 16).unwrap().unix_ms();
    clock.set(day + 3_600_000);
    assert_eq!(store.mark_lesson_read("big-o").unwrap(), day + 3_600_000);
    assert_eq!(
        store.lesson_read_at("big-o").unwrap(),
        Some(day + 3_600_000)
    );
    assert_eq!(store.lesson_read_at("hashing").unwrap(), None);

    assert!(store.unmark_lesson_read("big-o").unwrap());
    assert_eq!(store.lesson_read_at("big-o").unwrap(), None);
    assert!(
        !store.unmark_lesson_read("big-o").unwrap(),
        "nothing left to unmark"
    );
}

#[test]
fn marking_a_marked_lesson_keeps_the_day_it_was_first_marked() {
    let (_tmp, clock, store) = fresh();
    let first = store.mark_lesson_read("big-o").unwrap();
    clock.advance(3 * DAY_MS);
    assert_eq!(store.mark_lesson_read("big-o").unwrap(), first);
    assert_eq!(store.lesson_reads().unwrap()["big-o"], first);
}

#[test]
fn marking_again_after_unmarking_takes_the_new_day() {
    let (_tmp, clock, store) = fresh();
    let first = store.mark_lesson_read("big-o").unwrap();
    store.unmark_lesson_read("big-o").unwrap();
    clock.advance(2 * DAY_MS);
    assert_eq!(store.mark_lesson_read("big-o").unwrap(), first + 2 * DAY_MS);
}

#[test]
fn the_marks_survive_reopening_and_name_no_page() {
    let (tmp, clock, store) = fresh();
    store.mark_lesson_read("big-o").unwrap();
    clock.advance(DAY_MS);
    store.mark_lesson_read("no-pack-has-this").unwrap();
    let before = store.lesson_reads().unwrap();
    drop(store);
    let store = Store::open_with_clock(DataDir::new(tmp.path()), clock).unwrap();
    assert_eq!(store.lesson_reads().unwrap(), before);
    assert_eq!(before.len(), 2);
}
