import fc from "fast-check";
import { expect, test } from "vitest";
import type { Schemas } from "../../api/client";
import {
  aboutMinutes,
  currentTopic,
  dayWords,
  inReview,
  lessonWords,
  nextProblem,
  type Path,
  type PathItem,
  type Review,
  type Reviews,
  share,
  started,
  streakWords,
  TOPICS_SHOWN,
  weekdayOf,
  weekOf,
} from "./model";

type Day = Schemas["Day"];

const isoOf = (day: number) => new Date(day * 86_400_000).toISOString().slice(0, 10);
/** `length` days ending on `last` (a day number), each with the counts `counts` gives. */
const daysEnding = (last: number, length: number, counts: (at: number) => number): Day[] =>
  Array.from({ length }, (_, at) => ({
    date: isoOf(last - length + 1 + at),
    solved: counts(at),
    reviewed: 0,
    read: 0,
  }));

test("a week is Monday to Sunday, today in its place, and no day after it is done", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 20_000, max: 25_000 }),
      fc.integer({ min: 1, max: 60 }),
      fc.array(fc.integer({ min: 0, max: 3 }), { minLength: 60, maxLength: 60 }),
      (last, length, counts) => {
        const days = daysEnding(last, length, (at) => counts[at] ?? 0);
        const week = weekOf(days);
        expect(week).toHaveLength(7);
        const today = weekdayOf(isoOf(last));
        expect(week.filter((one) => one.isToday)).toHaveLength(1);
        expect(week[today]?.isToday).toBe(true);
        week.forEach((one, at) => {
          expect(one.ahead).toBe(at > today);
          if (one.ahead) expect(one.done || one.day !== null).toBe(false);
          // Each day listed is where its own weekday puts it.
          if (one.day) expect(weekdayOf(one.day.date)).toBe(at);
          // Every day from Monday to today that the server listed is shown, none is lost.
          if (!one.ahead) expect(one.day !== null).toBe(today - at < length);
          if (one.day) expect(one.done).toBe(one.day.solved > 0);
        });
      },
    ),
  );
});

test("a week with no day listed is seven days to come or missed, and a word for each", () => {
  const week = weekOf([]);
  expect(week).toHaveLength(7);
  expect(week.every((one) => one.day === null && !one.done)).toBe(true);
  expect(dayWords({ ...week[0], ahead: true } as (typeof week)[number], 0)).toBe("Monday: to come");
});

test("each day says its state in words: done, nothing, today and to come", () => {
  // Thursday 17 December 2026, with Monday and Thursday done.
  const last = Date.UTC(2026, 11, 17) / 86_400_000;
  const days = daysEnding(last, 4, (at) => (at === 0 || at === 3 ? 1 : 0));
  const words = weekOf(days).map((one, at) => dayWords(one, at));
  expect(words).toEqual([
    "Monday: done",
    "Tuesday: nothing",
    "Wednesday: nothing",
    "Thursday, today: done",
    "Friday: to come",
    "Saturday: to come",
    "Sunday: to come",
  ]);
  const quiet = weekOf(daysEnding(last, 4, () => 0)).map((one, at) => dayWords(one, at));
  expect(quiet[3]).toBe("Thursday, today: nothing yet");
});

test("the streak line says what keeps it", () => {
  const streak = (current: number, today_done = false): Schemas["Streak"] => ({
    current,
    longest: Math.max(current, 3),
    today_done,
  });
  expect(streakWords(streak(0), 3)).toEqual({ lead: null, rest: "Start a streak today." });
  expect(streakWords(streak(6), 2)).toEqual({
    lead: "6-day streak",
    rest: "Review 1 problem today to keep it.",
  });
  expect(streakWords(streak(6), 0)).toEqual({
    lead: "6-day streak",
    rest: "Solve a problem today to keep it.",
  });
  expect(streakWords(streak(6, true), 2)).toEqual({
    lead: "6-day streak",
    rest: "Done for today.",
  });
  expect(streakWords(streak(1), 0).lead).toBe("1-day streak");
});

test("the time says at least a minute, and nothing without an estimate", () => {
  expect(aboutMinutes(1500)).toBe("about 25 min");
  expect(aboutMinutes(10)).toBe("about 1 min");
  expect(aboutMinutes(null)).toBe("");
  expect(aboutMinutes(undefined)).toBe("");
});

const review = (slug: string, over: Partial<Review> = {}): Review => ({
  problem: {
    slug,
    pack: "starter",
    title: slug,
    difficulty: "easy",
    topics: [],
    status: "solved",
    starred: false,
    best_runtime_ns: null,
    topics_hidden: false,
  },
  state: "coming",
  day: null,
  days: 2,
  step: 0,
  if_passed: null,
  mastered_on: null,
  by_hand: false,
  started_at: null,
  solved_at: null,
  solve_time_seconds: null,
  struggles: [],
  ...over,
});

test("the problems in review are those with a day: due or coming, not mastered or never", () => {
  const reviews: Reviews = {
    today: [review("a", { state: "due" })],
    coming: [review("b", { state: "due" }), review("c"), review("d", { state: "never" })],
    mastered: [review("e", { state: "finished" })],
  };
  expect(inReview(reviews)).toBe(3);
});

const topic = (number: number, over: Partial<PathItem> = {}): PathItem => ({
  number,
  slug: `topic-${number}`,
  name: `Topic ${number}`,
  group: null,
  builds_on: [],
  lesson: { minutes: 0, read: false, parts: [] },
  problems: [],
  solved: 0,
  total: 0,
  state: "not_started",
  ...over,
});
const pathOf = (topics: PathItem[], current: string | null = null): Path => ({
  roadmap: "neetcode",
  topics,
  current,
  done: topics.filter((one) => one.state === "done").length,
  total: topics.length,
});

test("started topics are the most recent first, at most six, and never a topic not started", () => {
  const states = fc.constantFrom<PathItem["state"]>("not_started", "in_progress", "done");
  fc.assert(
    fc.property(
      fc.array(fc.record({ state: states, read_at: fc.option(fc.integer({ min: 1, max: 1e6 })) }), {
        maxLength: 20,
      }),
      (specs) => {
        const topics = specs.map((one, at) =>
          topic(at + 1, {
            state: one.state,
            lesson: {
              minutes: 1,
              read: false,
              parts: [
                {
                  slug: `p${at}`,
                  title: "p",
                  overview: true,
                  minutes: 1,
                  read: one.read_at !== null,
                  read_at: one.read_at,
                },
              ],
            },
          }),
        );
        const shown = started(pathOf(topics), { today: [], coming: [], mastered: [] });
        expect(shown.length).toBeLessThanOrEqual(TOPICS_SHOWN);
        expect(shown.every((one) => one.topic.state !== "not_started")).toBe(true);
        for (let at = 1; at < shown.length; at += 1) {
          const [before, after] = [shown[at - 1], shown[at]];
          if (!before || !after) continue;
          expect(before.at).toBeGreaterThanOrEqual(after.at);
          // Ties keep the path's order.
          if (before.at === after.at) expect(before.topic.number).toBeLessThan(after.topic.number);
        }
        // Nothing started is left out for a topic that was started less recently.
        const everyStarted = topics.filter((one) => one.state !== "not_started").length;
        expect(shown).toHaveLength(Math.min(everyStarted, TOPICS_SHOWN));
      },
    ),
  );
});

test("a solve moves its topic up, and so does a lesson page read", () => {
  const solved = (slug: string) => ({
    slug,
    title: slug,
    difficulty: "easy" as const,
    status: "solved" as const,
    solved: true,
    topics_hidden: false,
  });
  const topics = [
    topic(1, { state: "in_progress", problems: [solved("one")], solved: 1, total: 1 }),
    topic(2, { state: "in_progress", problems: [solved("two")], solved: 1, total: 1 }),
    topic(3, {
      state: "in_progress",
      lesson: {
        minutes: 1,
        read: true,
        parts: [{ slug: "p", title: "p", overview: true, minutes: 1, read: true, read_at: 500 }],
      },
    }),
  ];
  const reviews: Reviews = {
    today: [],
    coming: [review("one", { solved_at: 100 }), review("two", { solved_at: 900 })],
    mastered: [],
  };
  expect(started(pathOf(topics), reviews).map((one) => one.topic.number)).toEqual([2, 3, 1]);
});

test("the current topic, its next problem and how much of its lesson is read", () => {
  const unsolved = (slug: string) => ({
    slug,
    title: slug,
    difficulty: "easy" as const,
    status: "todo" as const,
    solved: false,
    topics_hidden: false,
  });
  const second = topic(2, {
    problems: [{ ...unsolved("a"), solved: true, status: "solved" }, unsolved("b"), unsolved("c")],
    lesson: {
      minutes: 3,
      read: false,
      parts: [
        { slug: "x", title: "x", overview: true, minutes: 1, read: true, read_at: 1 },
        { slug: "y", title: "y", overview: false, minutes: 1, read: false, read_at: null },
      ],
    },
  });
  const path = pathOf([topic(1), second], "topic-2");
  expect(currentTopic(path)?.number).toBe(2);
  expect(currentTopic(pathOf([topic(1)], null))).toBeNull();
  expect(nextProblem(second)?.slug).toBe("b");
  expect(nextProblem(topic(1))).toBeUndefined();
  expect(lessonWords(second)).toBe("1 of 2 lesson parts read");
  expect(lessonWords(topic(1))).toBeNull();
  expect(
    lessonWords(topic(1, { lesson: { minutes: 1, read: true, parts: second.lesson.parts } })),
  ).toBe("lesson read");
  expect(
    lessonWords(
      topic(1, {
        lesson: {
          minutes: 1,
          read: false,
          parts: [
            { slug: "y", title: "y", overview: true, minutes: 1, read: false, read_at: null },
          ],
        },
      }),
    ),
  ).toBe("lesson not read");
});

test("a share is a number from 0 to 100, and 0 of nothing", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 500 }),
      fc.integer({ min: 0, max: 500 }),
      (part, whole) => {
        const result = share(part, whole);
        expect(result).toBeGreaterThanOrEqual(0);
        expect(result).toBeLessThanOrEqual(100);
        if (whole === 0) expect(result).toBe(0);
      },
    ),
  );
});
