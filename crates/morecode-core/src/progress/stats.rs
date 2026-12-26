//! The stats: solved, the last 12 weeks, and the topics to work on. Every number is counted by
//! [`count_stats`], a pure function over the plain rows [`crate::store::Store::stats_input`] reads;
//! the rules are below and the SQL is in the store.

use std::cmp::Ordering;
use std::collections::{BTreeMap, BTreeSet};

use morecode_judge::pack::Subject;

use super::{ACCEPTED, INTERNAL_ERROR};
use crate::store::{
    Date, Difficulty, Mode, Result, StatsInput, StatsProblem, StatsSubmission, Store,
};

/// How many weeks the stats show, this one included.
pub const WEEKS: usize = 12;

/// How many solved problems a topic needs before it is ranked.
pub const RANKED_AFTER: usize = 3;

const MS_PER_DAY: i64 = 86_400_000;

/// How many problems there are and how many are solved.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Tally {
    pub solved: usize,
    pub total: usize,
}

/// The tallies of each difficulty.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct DifficultyStats {
    pub easy: Tally,
    pub medium: Tally,
    pub hard: Tally,
}

/// One week of the last 12: the day it begins (Monday, local) and its solves.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WeekStats {
    pub start: Date,
    /// Problems solved for the first time in this week.
    pub new: usize,
    /// Problems solved again, on a later day, in this week. At most one for each problem and day.
    pub reviewed: usize,
}

/// One topic of a subject, under its main-topic name (`topics[0]`): two subjects may have a topic of
/// the same name, and each is counted alone.
#[derive(Debug, Clone, PartialEq)]
pub struct TopicStats {
    pub subject: Subject,
    pub name: String,
    pub total: usize,
    pub solved: usize,
    /// How many of the solved had their first Submit ever accepted (skipping `internal_error`).
    pub right_first_time: usize,
    /// The median of the timed solves of the topic's problems; `None` when none was timed.
    pub usual_time_seconds: Option<f64>,
    /// Three of its problems are solved. Ranked ones come first, the weakest first.
    pub ranked: bool,
}

/// The numbers of `GET /api/stats`.
#[derive(Debug, Clone, PartialEq)]
pub struct Stats {
    /// Loaded problems with an accepted Submit.
    pub solved: usize,
    /// All loaded problems.
    pub total: usize,
    pub by_difficulty: DifficultyStats,
    /// The last 12 weeks, oldest first, this one last.
    pub weeks: Vec<WeekStats>,
    /// Ranked topics first, weakest first, then the unranked ones by name.
    pub topics: Vec<TopicStats>,
}

/// The usual (median) time of a timed solve for each difficulty, in whole seconds; `None` for a
/// difficulty with no timed solve yet.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct UsualTimes {
    pub easy: Option<u64>,
    pub medium: Option<u64>,
    pub hard: Option<u64>,
}

impl UsualTimes {
    /// The usual time of `difficulty`.
    pub fn of(&self, difficulty: Difficulty) -> Option<u64> {
        match difficulty {
            Difficulty::Easy => self.easy,
            Difficulty::Medium => self.medium,
            Difficulty::Hard => self.hard,
        }
    }
}

/// The median of every timed accepted Submit of the problems listed, by their difficulty. Pure,
/// like [`count_stats`]: a solve of a problem that is not listed counts for nothing.
pub fn usual_times(problems: &[StatsProblem], submissions: &[StatsSubmission]) -> UsualTimes {
    let histories = histories(submissions);
    let mut timed: [Vec<u64>; 3] = Default::default();
    for problem in problems {
        let Some(history) = histories.get(&problem.slug) else {
            continue;
        };
        let at = match problem.difficulty {
            Difficulty::Easy => 0,
            Difficulty::Medium => 1,
            Difficulty::Hard => 2,
        };
        timed[at].extend_from_slice(&history.timed);
    }
    let [mut easy, mut medium, mut hard] = timed;
    let usual = |times: &mut Vec<u64>| median(times).map(|seconds| seconds.round() as u64);
    UsualTimes {
        easy: usual(&mut easy),
        medium: usual(&mut medium),
        hard: usual(&mut hard),
    }
}

/// The stats of the store's history as it is now.
pub fn stats(store: &Store) -> Result<Stats> {
    let StatsInput {
        problems,
        submissions,
        today,
    } = store.stats_input()?;
    Ok(count_stats(&problems, &submissions, today))
}

/// Count every number over plain rows, with `today` being the local day of now, which picks the
/// 12 weeks. This is the pure rule: no SQL, no clock, no disk.
pub fn count_stats(
    problems: &[StatsProblem],
    submissions: &[StatsSubmission],
    today: Date,
) -> Stats {
    count_within(problems, submissions, today, WEEKS)
}

/// The same count over `weeks_back` weeks instead of 12, for the property tests of all time.
fn count_within(
    problems: &[StatsProblem],
    submissions: &[StatsSubmission],
    today: Date,
    weeks_back: usize,
) -> Stats {
    let histories = histories(submissions);
    let is_solved = |slug: &str| {
        histories
            .get(slug)
            .is_some_and(|history| !history.accepted_days.is_empty())
    };
    let right_first_time = |slug: &str| {
        histories
            .get(slug)
            .is_some_and(|history| history.first_submit == Some(true))
    };

    let mut solved = 0;
    let mut by_difficulty = DifficultyStats::default();
    let mut topics: BTreeMap<(Subject, String), TopicAccumulator> = BTreeMap::new();
    for problem in problems {
        let tally = match problem.difficulty {
            Difficulty::Easy => &mut by_difficulty.easy,
            Difficulty::Medium => &mut by_difficulty.medium,
            Difficulty::Hard => &mut by_difficulty.hard,
        };
        tally.total += 1;
        let done = is_solved(&problem.slug);
        if done {
            solved += 1;
            tally.solved += 1;
        }
        if let Some(name) = &problem.topic {
            let topic = topics.entry((problem.subject, name.clone())).or_default();
            topic.total += 1;
            if done {
                topic.solved += 1;
                if right_first_time(&problem.slug) {
                    topic.right_first_time += 1;
                }
                if let Some(history) = histories.get(&problem.slug) {
                    topic.timed.extend_from_slice(&history.timed);
                }
            }
        }
    }
    let mut topics: Vec<TopicStats> = topics
        .into_iter()
        .map(|((subject, name), mut topic)| TopicStats {
            subject,
            name,
            total: topic.total,
            solved: topic.solved,
            right_first_time: topic.right_first_time,
            usual_time_seconds: median(&mut topic.timed),
            ranked: topic.solved >= RANKED_AFTER,
        })
        .collect();
    topics.sort_by(topic_order);

    let weeks_back = weeks_back.max(1);
    let current_monday = day_number(monday_of(today));
    let first_monday = current_monday - 7 * (weeks_back as i64 - 1);
    let mut weeks: Vec<WeekStats> = (0..weeks_back)
        .map(|week| WeekStats {
            start: date_of_days(first_monday + 7 * week as i64),
            new: 0,
            reviewed: 0,
        })
        .collect();
    let week_count = weeks.len();
    let week_of = |day: Date| -> Option<usize> {
        let start = day_number(monday_of(day));
        let offset = start - first_monday;
        (offset >= 0 && offset % 7 == 0)
            .then_some(offset as usize / 7)
            .filter(|&index| index < week_count)
    };
    for history in histories.values() {
        let mut days = history.accepted_days.iter();
        let Some(&first) = days.next() else {
            continue;
        };
        if let Some(week) = week_of(first) {
            weeks[week].new += 1;
        }
        for &day in days {
            if let Some(week) = week_of(day) {
                weeks[week].reviewed += 1;
            }
        }
    }

    Stats {
        solved,
        total: problems.len(),
        by_difficulty,
        weeks,
        topics,
    }
}

#[derive(Default)]
struct SlugHistory {
    /// Every distinct local day an accepted Submit happened on, oldest first.
    accepted_days: BTreeSet<Date>,
    /// Whether the first Submit ever (by id, skipping `internal_error`) was accepted.
    /// `None` when there was no such Submit.
    first_submit: Option<bool>,
    /// The solve times of the accepted Submits that carried one.
    timed: Vec<u64>,
}

#[derive(Default)]
struct TopicAccumulator {
    total: usize,
    solved: usize,
    right_first_time: usize,
    timed: Vec<u64>,
}

/// Walk the submissions in the order they were recorded (by id), keeping what each problem's
/// history says. A Run counts for nothing here, accepted or not, and a `solve_time_seconds` counts
/// only on an accepted Submit.
fn histories(submissions: &[StatsSubmission]) -> BTreeMap<String, SlugHistory> {
    let mut ordered: Vec<&StatsSubmission> = submissions.iter().collect();
    ordered.sort_by_key(|submission| submission.id);
    let mut histories: BTreeMap<String, SlugHistory> = BTreeMap::new();
    for submission in ordered {
        let history = histories.entry(submission.slug.clone()).or_default();
        let accepted = submission.mode == Mode::Submit && submission.verdict == ACCEPTED;
        if accepted {
            history.accepted_days.insert(submission.day);
            if let Some(seconds) = submission.solve_time_seconds {
                history.timed.push(seconds);
            }
        }
        if submission.mode == Mode::Submit
            && submission.verdict != INTERNAL_ERROR
            && history.first_submit.is_none()
        {
            history.first_submit = Some(accepted);
        }
    }
    histories
}

/// The middle of the times: the median, halfway between the two in the middle for an even count.
fn median(times: &mut [u64]) -> Option<f64> {
    if times.is_empty() {
        return None;
    }
    times.sort_unstable();
    let middle = times.len() / 2;
    if times.len() % 2 == 1 {
        Some(times[middle] as f64)
    } else {
        Some((times[middle - 1] as f64 + times[middle] as f64) / 2.0)
    }
}

/// Ranked topics first, the weakest first: the smallest share right first time, then the longer
/// usual time (a topic with no time after those with one), then the name. The unranked follow by
/// name. Of two topics of the same name, the one of the first subject comes first.
fn topic_order(a: &TopicStats, b: &TopicStats) -> Ordering {
    let by_name = |a: &TopicStats, b: &TopicStats| (&a.name, a.subject).cmp(&(&b.name, b.subject));
    match (a.ranked, b.ranked) {
        (true, false) => Ordering::Less,
        (false, true) => Ordering::Greater,
        (true, true) => {
            let share = (u128::from(a.right_first_time as u64) * b.solved as u128)
                .cmp(&(u128::from(b.right_first_time as u64) * a.solved as u128));
            share
                .then_with(|| match (a.usual_time_seconds, b.usual_time_seconds) {
                    (Some(left), Some(right)) => right.total_cmp(&left),
                    (Some(_), None) => Ordering::Less,
                    (None, Some(_)) => Ordering::Greater,
                    (None, None) => Ordering::Equal,
                })
                .then_with(|| by_name(a, b))
        }
        (false, false) => by_name(a, b),
    }
}

fn day_number(date: Date) -> i64 {
    date.unix_ms().div_euclid(MS_PER_DAY)
}

fn date_of_days(days: i64) -> Date {
    Date::from_unix_ms(days * MS_PER_DAY)
}

/// The Monday of `date`'s week. The Unix epoch, 1 January 1970, was a Thursday, so Monday is 3
/// days after it.
fn monday_of(date: Date) -> Date {
    let days = day_number(date);
    let since_monday = (days + 3).rem_euclid(7);
    date_of_days(days - since_monday)
}

#[cfg(test)]
mod tests {
    use proptest::prelude::*;

    use super::*;

    fn problem(slug: &str, difficulty: Difficulty, topic: Option<&str>) -> StatsProblem {
        StatsProblem {
            slug: slug.into(),
            difficulty,
            subject: Subject::Algorithms,
            topic: topic.map(str::to_owned),
        }
    }

    fn submission(
        id: i64,
        slug: &str,
        mode: Mode,
        verdict: &str,
        day: Date,
        seconds: Option<u64>,
    ) -> StatsSubmission {
        StatsSubmission {
            id,
            slug: slug.into(),
            mode,
            verdict: verdict.into(),
            day,
            solve_time_seconds: seconds,
        }
    }

    proptest! {
        #[test]
        fn the_new_ones_add_up_to_the_problems_ever_solved_and_no_part_is_larger_than_its_whole(
            rows in prop::collection::vec(
                (
                    0usize..11,
                    any::<bool>(),
                    any::<bool>(),
                    any::<bool>(),
                    0i64..3600,
                    prop::option::of(0u64..5000),
                ),
                0..80
            ),
            topic_bits in any::<Vec<bool>>(),
            difficulty_bits in prop::collection::vec(0usize..3, 0..8),
            today_offset in 0i64..400,
        ) {
            let today = Date::from_unix_ms(today_offset * MS_PER_DAY);
            let problems: Vec<StatsProblem> = (0..8)
                .map(|i| {
                    let difficulty = match difficulty_bits.get(i).copied().unwrap_or(0) % 3 {
                        0 => Difficulty::Easy,
                        1 => Difficulty::Medium,
                        _ => Difficulty::Hard,
                    };
                    let topic = topic_bits.get(i).copied().filter(|has| *has).map(|_| format!("T{i}"));
                    problem(&format!("p{i}"), difficulty, topic.as_deref())
                })
                .collect();
            let mut submissions = Vec::new();
            for (id, (slug_i, is_submit, accepted, is_error, days_ago, seconds)) in rows.into_iter().enumerate() {
                let slug = if slug_i < 8 { format!("p{slug_i}") } else { format!("gone{slug_i}") };
                let verdict = if accepted { ACCEPTED } else if is_error { INTERNAL_ERROR } else { "wrong_answer" };
                let mode = if is_submit { Mode::Submit } else { Mode::Run };
                // All the generated days stay inside the tested horizon, so the weeks hold the
                // whole all-time history; 600 weeks is over 11 years.
                let day = Date::from_unix_ms((today_offset - days_ago) * MS_PER_DAY);
                submissions.push(submission(
                    id as i64 + 1,
                    &slug,
                    mode,
                    verdict,
                    day,
                    if mode == Mode::Submit && accepted { seconds } else { None },
                ));
            }
            let stats = count_within(&problems, &submissions, today, 600);
            prop_assert_eq!(stats.weeks.len(), 600);
            prop_assert_eq!(stats.weeks.last().unwrap().start, monday_of(today));

            let ever_solved: BTreeSet<&str> = submissions.iter()
                .filter(|one| one.mode == Mode::Submit && one.verdict == ACCEPTED)
                .map(|one| one.slug.as_str())
                .collect();
            let new_total: usize = stats.weeks.iter().map(|week| week.new).sum();
            prop_assert_eq!(new_total, ever_solved.len());

            let solved_loaded: BTreeSet<&str> = problems.iter()
                .filter(|p| ever_solved.contains(p.slug.as_str()))
                .map(|p| p.slug.as_str())
                .collect();
            prop_assert_eq!(stats.solved, solved_loaded.len());
            prop_assert_eq!(
                stats.by_difficulty.easy.total + stats.by_difficulty.medium.total + stats.by_difficulty.hard.total,
                stats.total
            );
            prop_assert!(stats.by_difficulty.easy.solved <= stats.by_difficulty.easy.total);
            prop_assert!(stats.by_difficulty.medium.solved <= stats.by_difficulty.medium.total);
            prop_assert!(stats.by_difficulty.hard.solved <= stats.by_difficulty.hard.total);
            prop_assert_eq!(
                stats.by_difficulty.easy.solved + stats.by_difficulty.medium.solved + stats.by_difficulty.hard.solved,
                stats.solved
            );
            prop_assert!(stats.solved <= stats.total);
            let with_topic: BTreeSet<&str> = problems.iter()
                .filter(|p| p.topic.is_some())
                .map(|p| p.slug.as_str())
                .collect();
            let solved_with_topic = solved_loaded.intersection(&with_topic).count();
            prop_assert_eq!(
                stats.topics.iter().map(|topic| topic.solved).sum::<usize>(),
                solved_with_topic
            );
            prop_assert_eq!(
                stats.topics.iter().map(|topic| topic.total).sum::<usize>(),
                with_topic.len()
            );
            for topic in &stats.topics {
                prop_assert!(topic.solved <= topic.total);
                prop_assert!(topic.right_first_time <= topic.solved);
                if let Some(time) = topic.usual_time_seconds {
                    prop_assert!(time >= 0.0);
                }
            }
            prop_assert!(stats.weeks.iter().map(|week| week.new).sum::<usize>() <= ever_solved.len());
        }
    }
}
