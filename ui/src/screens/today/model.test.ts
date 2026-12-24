import fc from "fast-check";
import { expect, test } from "vitest";
import type { Schemas } from "../../api/client";
import {
  aboutMinutes,
  currentTopic,
  dayWords,
  firstStart,
  lessonWords,
  levelOf,
  nextProblem,
  type Path,
  type PathItem,
  pickUpState,
  readTime,
  share,
  streakWords,
  weekdayOf,
  weeksOf,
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
    cards: 0,
    quizzes: 0,
    amount: counts(at),
  }));

const dayNumber = (year: number, month: number, day: number) =>
  Date.UTC(year, month - 1, day) / 86_400_000;

test("the map has every day once, in order, on its weekday's row, and nothing after today", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 20_000, max: 25_000 }),
      fc.integer({ min: 1, max: 371 }),
      (last, length) => {
        const days = daysEnding(last, length, () => 1);
        const weeks = weeksOf(days);
        expect(weeks.every((week) => week.days.length === 7)).toBe(true);
        const places = weeks.flatMap((week) => week.days);
        expect(places.filter((day) => day !== null)).toEqual(days);
        places.forEach((day, at) => {
          if (day) expect(weekdayOf(day.date)).toBe(at % 7);
        });
        // Only the ends have places with no day: before the first, and after today.
        expect(weeks.slice(1, -1).every((week) => week.days.every((day) => day !== null))).toBe(
          true,
        );
        expect(new Set(weeks.map((week) => week.key)).size).toBe(weeks.length);
      },
    ),
  );
  expect(weeksOf([])).toEqual([]);
});

test("a year ending on a Thursday is 54 columns, each month named once over its first week", () => {
  const weeks = weeksOf(daysEnding(dayNumber(2026, 12, 24), 371, () => 0));
  expect(weeks).toHaveLength(54);
  expect(weeks.flatMap((week) => week.month ?? [])).toEqual([
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sept",
    "Oct",
    "Nov",
    "Dec",
  ]);
});

test("a day is as strong as the CLI draws it: 0, 1, 2, 3 to 4, 5 or more", () => {
  expect([0, 1, 2, 3, 4, 5, 40].map(levelOf)).toEqual([0, 1, 2, 3, 3, 4, 4]);
});

test("a day says what it holds", () => {
  const nothing = { solved: 0, reviewed: 0, read: 0, cards: 0, quizzes: 0, amount: 0 };
  const day = { ...nothing, date: "2026-12-14", solved: 2, read: 1 };
  expect(dayWords(day, false)).toBe("Monday 14 December: 2 solved, 1 read");
  expect(dayWords({ ...day, solved: 0, read: 0 }, false)).toBe("Monday 14 December: nothing");
  expect(dayWords({ ...day, solved: 0, read: 0 }, true)).toBe("Today: nothing yet");
  expect(dayWords({ ...day, reviewed: 3 }, true)).toBe("Today: 2 solved, 3 reviewed, 1 read");
  expect(dayWords({ ...day, ...nothing, cards: 12, quizzes: 1 }, true)).toBe(
    "Today: 12 cards, 1 quiz",
  );
  expect(dayWords({ ...day, ...nothing, cards: 1, quizzes: 2 }, true)).toBe(
    "Today: 1 card, 2 quizzes",
  );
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
    rest: "One review today keeps it.",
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
  cards: 0,
  known: 0,
  due: 0,
  state: "not_started",
  ...over,
});
const pathOf = (topics: PathItem[], current: string | null = null): Path => ({
  subject: "algorithms",
  topics,
  current,
  done: topics.filter((one) => one.state === "done").length,
  total: topics.length,
});

test("the card is Start here only while every topic is not started, with a topic to start", () => {
  const states = fc.constantFrom<PathItem["state"]>("not_started", "in_progress", "done");
  fc.assert(
    fc.property(fc.array(states, { maxLength: 12 }), (all) => {
      const topics = all.map((state, at) => topic(at + 1, { state }));
      // The server's rule: the first topic in progress, else the first not started.
      const current =
        topics.find((one) => one.state === "in_progress") ??
        topics.find((one) => one.state === "not_started");
      const path = pathOf(topics, current?.slug ?? null);
      const card = pickUpState(path);
      if (topics.length === 0) {
        expect(card).toBeNull();
      } else if (!current) {
        expect(card).toEqual({ kind: "done" });
      } else {
        expect(firstStart(path)).toBe(all.every((state) => state === "not_started"));
        expect(card).toEqual({ kind: firstStart(path) ? "start" : "next", topic: current });
      }
    }),
  );
});

test("a read time is in minutes, and empty for a topic with no lesson", () => {
  const lesson = (minutes: number): PathItem["lesson"] => ({ minutes, read: false, parts: [] });
  expect(readTime(topic(1, { lesson: lesson(2) }))).toBe("2 min read");
  expect(readTime(topic(1, { lesson: lesson(0) }))).toBe("");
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
