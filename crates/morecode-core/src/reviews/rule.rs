//! When a solved problem comes back: one pure function, [`review`], from what happened to a problem,
//! its difficulty and today. It knows nothing of the store; the days it is given are already those
//! of the user.

use crate::progress::{ACCEPTED, INTERNAL_ERROR};
use crate::store::{
    AttemptEvent, Date, DateChoice, DateSet, Difficulty, Happened, Moment, ReviewHistory, Submitted,
};

/// The steps: how many days until a problem comes back, Day 1, Day 3, Day 7 and Day 30. A first
/// solve, clean or not, and a struggle go to the first, and each clean review one further. A clean
/// review at the last step makes the problem mastered ([`Standing::Finished`]).
pub const STEPS: [u32; 4] = [1, 3, 7, 30];

/// The first step: where a first solve and a struggle put a problem.
pub(crate) const FIRST: usize = 0;
/// Past the last step: mastered.
pub(crate) const MASTERED: usize = STEPS.len();

/// How many days step `step` (0 to 3) waits, if there is such a step.
pub fn days_of(step: u32) -> Option<u32> {
    STEPS.get(step as usize).copied()
}

/// The step after a success at `step`, the one rule of problems and flashcards: one that starts
/// afresh (a first solve or a struggle; a card's first right answer, or the first after a wrong
/// one) goes to the first step, a clean one on time (on or after its day) to the next one, up to
/// [`MASTERED`], and one before its day stays where it is, so the same gap starts again.
pub(crate) fn next_step(step: usize, fresh: bool, on_time: bool) -> usize {
    if fresh {
        FIRST
    } else if on_time {
        (step + 1).min(MASTERED)
    } else {
        step
    }
}

/// The day something done on `day` at `step` comes back; `None` once it is mastered.
pub(crate) fn day_after(day: Date, step: usize) -> Option<Date> {
    STEPS.get(step).map(|days| day.plus_days(i64::from(*days)))
}

/// This many Submits that were not accepted make a solve a struggle.
pub const FAILED_SUBMITS: usize = 2;

/// At most this many reviews a day.
pub const A_DAY: usize = 5;

/// A solve that took longer than this many minutes was a struggle.
pub fn minutes(difficulty: Difficulty) -> u64 {
    match difficulty {
        Difficulty::Easy => 15,
        Difficulty::Medium => 30,
        Difficulty::Hard => 45,
    }
}

/// Why a solve was not a clean one.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Struggle {
    /// The solution was opened before it was accepted.
    Solution,
    /// A hint was.
    Hint,
    /// In a review: code from before it was.
    OlderCode,
    /// [`FAILED_SUBMITS`] or more.
    FailedSubmits,
    /// Over [`minutes`].
    Slow,
}

/// Where a problem stands.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Standing {
    /// It has no date before its first solve.
    Unsolved,
    /// It comes back on a later day.
    Coming,
    /// Its day has come.
    Due,
    /// It is mastered: it was solved cleanly at the last step.
    Finished,
    /// The user said never.
    Never,
}

/// An accepted Submit that counts: the first one of its day.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Solve {
    pub when: Moment,
    pub seconds: Option<u64>,
    /// Why it was a struggle; empty for a clean one.
    pub struggles: Vec<Struggle>,
    /// It was due: a review done, rather than a first solve or one before its date.
    pub reviewed: bool,
}

/// What a clean review at the step a problem is on would give it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum IfPassed {
    /// It comes back at the next step, after this many days.
    Days(u32),
    /// It is mastered.
    Mastered,
}

/// What [`review`] says of a problem.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Review {
    pub standing: Standing,
    /// When it comes back, or came: only [`Standing::Coming`] and [`Standing::Due`] have one.
    pub day: Option<Date>,
    /// How many days from today `day` is; negative when late.
    pub days: Option<i64>,
    /// The step it is on, an index into [`STEPS`] (0 to 3, Day 1 to Day 30); `None` before the first
    /// solve and once mastered. A date set by hand does not change it.
    pub step: Option<u32>,
    /// What passing its review gives: the days until the next step, or mastered. `Some` exactly
    /// when `step` is.
    pub if_passed: Option<IfPassed>,
    /// The day it was mastered, while it is. A problem solved cleanly again keeps it; a struggle
    /// takes it away.
    pub mastered_on: Option<Date>,
    /// The date, or never, was set by hand.
    pub by_hand: bool,
    /// When the review that is going on was started.
    pub started_at: Option<i64>,
    /// The last solve that counted.
    pub last: Option<Solve>,
}

/// Where the attempt at hand begins.
#[derive(Clone, Copy)]
enum Begin {
    /// At the beginning, before the first solve.
    First,
    /// The day after the last solve.
    After(Date),
    /// When the review was started.
    Started(i64),
}

impl Begin {
    fn includes(self, when: Moment) -> bool {
        match self {
            Self::First => true,
            Self::After(day) => when.day > day,
            Self::Started(at) => when.at >= at,
        }
    }

    /// Whether code recorded then was there before. What starting the review itself kept was.
    fn is_after(self, made: Moment) -> bool {
        match self {
            Self::First => false,
            Self::After(_) => !self.includes(made),
            Self::Started(at) => made.at <= at,
        }
    }
}

/// What happened to a problem so far, one thing after another.
struct Walk {
    limit: u64,
    last: Option<Solve>,
    step: usize,
    mastered_on: Option<Date>,
    chosen: DateChoice,
    begin: Begin,
    failed: usize,
    opened: Vec<Struggle>,
    /// Every solve that counted, when asked for ([`solves`]).
    all: Option<Vec<Solve>>,
}

impl Walk {
    /// The worked-out date, whatever was chosen by hand.
    fn worked_out(&self) -> Option<Date> {
        day_after(self.last.as_ref()?.when.day, self.step)
    }

    /// Its date. One set by hand wins; never only hides the worked-out one, which auto brings back.
    fn date(&self) -> Option<Date> {
        match self.chosen {
            DateChoice::Day(day) => Some(day),
            DateChoice::Never | DateChoice::Auto => self.worked_out(),
        }
    }

    fn begin(&mut self, begin: Begin) {
        self.begin = begin;
        self.failed = 0;
        self.opened.clear();
    }

    fn opened(&mut self, event: &AttemptEvent) {
        if event.what == Happened::ReviewStarted {
            // A review is started once; until its solve it is the same one.
            if self.last.is_some() && !matches!(self.begin, Begin::Started(_)) {
                self.begin(Begin::Started(event.when.at));
            }
            return;
        }
        if !self.begin.includes(event.when) {
            return;
        }
        let struggle = match event.what {
            Happened::Solution => Struggle::Solution,
            Happened::Hint => Struggle::Hint,
            _ if event.made.is_some_and(|made| self.begin.is_after(made)) => Struggle::OlderCode,
            _ => return,
        };
        if !self.opened.contains(&struggle) {
            self.opened.push(struggle);
        }
    }

    fn submitted(&mut self, submit: &Submitted) {
        match submit.verdict.as_str() {
            ACCEPTED => self.solved(submit),
            INTERNAL_ERROR => {}
            _ if self.begin.includes(submit.when) => self.failed += 1,
            _ => {}
        }
    }

    fn solved(&mut self, submit: &Submitted) {
        let today = submit.when.day;
        // Only the first one of a day counts. Not `==`: where clocks go back over midnight, a day
        // can come twice.
        if self
            .last
            .as_ref()
            .is_some_and(|last| today <= last.when.day)
        {
            return;
        }
        let mut struggles = std::mem::take(&mut self.opened);
        if self.failed >= FAILED_SUBMITS {
            struggles.push(Struggle::FailedSubmits);
        }
        if submit.seconds.is_some_and(|seconds| seconds > self.limit) {
            struggles.push(Struggle::Slow);
        }
        let on_time = self.date().is_some_and(|day| day <= today);
        // A first solve starts at the first step, clean or not; before its date, the same gap
        // starts again from today.
        self.step = next_step(
            self.step,
            self.last.is_none() || !struggles.is_empty(),
            on_time,
        );
        if self.step < MASTERED {
            self.mastered_on = None;
        } else if self.mastered_on.is_none() {
            self.mastered_on = Some(today);
        }
        let solve = Solve {
            when: submit.when,
            seconds: submit.seconds,
            struggles,
            reviewed: on_time && self.chosen != DateChoice::Never,
        };
        if let Some(all) = &mut self.all {
            all.push(solve.clone());
        }
        self.last = Some(solve);
        if let DateChoice::Day(_) = self.chosen {
            self.chosen = DateChoice::Auto;
        }
        self.begin(Begin::After(today));
    }

    fn chose(&mut self, set: &DateSet) {
        // Without a solve there is nothing to bring back.
        if self.last.is_some() {
            self.chosen = set.choice;
        }
    }
}

enum Step<'a> {
    Event(&'a AttemptEvent),
    Submit(&'a Submitted),
    Date(&'a DateSet),
}

/// Walks through all that happened to a problem of this `difficulty`, in order.
fn walk(history: &ReviewHistory, difficulty: Difficulty, all: bool) -> Walk {
    let mut steps: Vec<(i64, Step<'_>)> = Vec::new();
    steps.extend(
        history
            .events
            .iter()
            .map(|it| (it.when.at, Step::Event(it))),
    );
    steps.extend(
        history
            .submits
            .iter()
            .map(|it| (it.when.at, Step::Submit(it))),
    );
    steps.extend(history.dates.iter().map(|it| (it.when.at, Step::Date(it))));
    // Stable: in one millisecond, something is opened, then submitted, then a date is set.
    steps.sort_by_key(|(at, _)| *at);

    let mut walk = Walk {
        limit: minutes(difficulty) * 60,
        last: None,
        step: FIRST,
        mastered_on: None,
        chosen: DateChoice::Auto,
        begin: Begin::First,
        failed: 0,
        opened: Vec::new(),
        all: all.then(Vec::new),
    };
    for (_, step) in steps {
        match step {
            Step::Event(event) => walk.opened(event),
            Step::Submit(submit) => walk.submitted(submit),
            Step::Date(set) => walk.chose(set),
        }
    }
    walk
}

/// Every solve of a problem of this `difficulty` that counted, oldest first: the first accepted
/// Submit of each day, as [`review`] reads them. The first is the first solve; later ones with
/// [`Solve::reviewed`] are the reviews done.
pub fn solves(history: &ReviewHistory, difficulty: Difficulty) -> Vec<Solve> {
    walk(history, difficulty, true).all.unwrap_or_default()
}

/// Where a problem of this `difficulty` stands `today`, worked out from all that happened to it.
pub fn review(history: &ReviewHistory, difficulty: Difficulty, today: Date) -> Review {
    let walk = walk(history, difficulty, false);
    let day = walk.date().filter(|_| walk.chosen != DateChoice::Never);
    let step = walk
        .last
        .as_ref()
        .filter(|_| walk.step < MASTERED)
        .map(|_| walk.step as u32);
    let standing = match day {
        _ if walk.last.is_none() => Standing::Unsolved,
        _ if walk.chosen == DateChoice::Never => Standing::Never,
        None => Standing::Finished,
        Some(day) if day <= today => Standing::Due,
        Some(_) => Standing::Coming,
    };
    Review {
        standing,
        day,
        days: day.map(|day| day.days_since(today)),
        step,
        if_passed: step.map(|step| match days_of(step + 1) {
            Some(days) => IfPassed::Days(days),
            None => IfPassed::Mastered,
        }),
        mastered_on: walk.mastered_on,
        by_hand: walk.chosen != DateChoice::Auto,
        started_at: match walk.begin {
            Begin::Started(at) => Some(at),
            _ => None,
        },
        last: walk.last,
    }
}

/// Problems of any kind, each with its review.
pub type Reviewed<T> = Vec<(T, Review)>;

/// What is due today and what else has a date, of every problem with its [`Review`], as `(today,
/// coming)`. Both go by date, the longest overdue first, then by difficulty and title, so `coming`
/// goes on where `today` ends. At most [`A_DAY`] are for today, less the reviews done today; the
/// others that are due are the first of `coming`.
pub fn queue<T>(
    problems: Reviewed<T>,
    today: Date,
    order: impl Fn(&T) -> (Difficulty, String),
) -> (Reviewed<T>, Reviewed<T>) {
    let done = problems
        .iter()
        .filter_map(|(_, review)| review.last.as_ref())
        .filter(|last| last.reviewed && last.when.day == today)
        .count();
    let mut dated: Vec<_> = problems
        .into_iter()
        .filter(|(_, review)| review.day.is_some())
        .collect();
    dated.sort_by_cached_key(|(problem, review)| {
        let (difficulty, title) = order(problem);
        (review.day, difficulty as u8, title)
    });
    let due = dated
        .iter()
        .take(A_DAY.saturating_sub(done))
        .take_while(|(_, review)| review.standing == Standing::Due)
        .count();
    let coming = dated.split_off(due);
    (dated, coming)
}
