import fc from "fast-check";
import { expect, test } from "vitest";
import { type ActivityDay, columns, levelOf, thisWeek, total, weekdayOf } from "./calendar";
import { streakWords } from "./words";

const DAY = 86_400_000;
const iso = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);

/** `count` days ending on the day number `last`, each with `solved` taken from `counts`. */
function daysEnding(last: number, count: number, counts: (at: number) => number = () => 0) {
  return Array.from({ length: count }, (_, at): ActivityDay => {
    const day = last - count + 1 + at;
    return { date: iso(day), solved: counts(at), reviewed: 0, read: 0 };
  });
}

// 2026-12-15, a Tuesday.
const TUESDAY = Date.UTC(2026, 11, 15) / DAY;

test("a day's weekday counts from Monday", () => {
  expect(weekdayOf("2026-12-14")).toBe(0);
  expect(weekdayOf("2026-12-15")).toBe(1);
  expect(weekdayOf("2026-12-20")).toBe(6);
});

test("the shade steps are 0, 1, 2, 3 to 4 and 5 or more, as the CLI draws them", () => {
  expect([0, 1, 2, 3, 4, 5, 40].map(levelOf)).toEqual([0, 1, 2, 3, 3, 4, 4]);
});

test("112 days ending on a Tuesday are 17 columns that start on Mondays", () => {
  const cols = columns(daysEnding(TUESDAY, 112));
  expect(cols).toHaveLength(17);
  expect(cols.every((column) => column.length === 7)).toBe(true);
  // The first day was a Wednesday: Monday and Tuesday of its week are no days.
  expect(cols[0]?.map(({ day }) => day === null)).toEqual([
    true,
    true,
    false,
    false,
    false,
    false,
    false,
  ]);
  // Today is Tuesday: the rest of its week is still to come.
  expect(cols[16]?.map(({ day }) => day === null)).toEqual([
    false,
    false,
    true,
    true,
    true,
    true,
    true,
  ]);
  expect(cols[16]?.[1]?.day?.date).toBe("2026-12-15");
});

test("on a Sunday the same days are 16 whole columns", () => {
  const cols = columns(daysEnding(TUESDAY + 5, 112));
  expect(cols).toHaveLength(16);
  expect(cols.flat().every(({ day }) => day !== null)).toBe(true);
});

test("whatever the end, every day is drawn once, in order, on its weekday's row", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 60 }),
      fc.integer({ min: 1, max: 120 }),
      (shift, count) => {
        const days = daysEnding(TUESDAY + shift, count);
        const cells = columns(days).flat();
        expect(cells.flatMap(({ day }) => (day ? [day.date] : []))).toEqual(
          days.map((d) => d.date),
        );
        cells.forEach(({ day }, at) => {
          if (day) expect(weekdayOf(day.date)).toBe(at % 7);
        });
        const keys = cells.map(({ key }) => key);
        expect(new Set(keys).size).toBe(keys.length);
      },
    ),
  );
});

test("this week is Monday to today, and the days still to come are none", () => {
  const days = daysEnding(TUESDAY, 112, (at) => at);
  const week = thisWeek(days);
  expect(week).toHaveLength(7);
  expect(week.map(({ day }) => day?.date ?? null)).toEqual([
    "2026-12-14",
    "2026-12-15",
    null,
    null,
    null,
    null,
    null,
  ]);
  expect(thisWeek(daysEnding(TUESDAY + 5, 112)).every(({ day }) => day !== null)).toBe(true);
  expect(thisWeek([])).toEqual([]);
});

test("a history shorter than the week leaves its first days out", () => {
  const week = thisWeek(daysEnding(TUESDAY + 3, 2));
  expect(week.map(({ day }) => day?.date ?? null)).toEqual([
    null,
    null,
    null,
    "2026-12-17",
    "2026-12-18",
    null,
    null,
  ]);
});

test("a day's total adds solves, reviews and lessons", () => {
  expect(total({ date: "2026-12-15", solved: 1, reviewed: 2, read: 3 })).toBe(6);
});

test("the streak says what it is, what is longest and what one more does", () => {
  const words = (current: number, longest: number, today_done: boolean, first = false) =>
    streakWords({ current, longest, today_done }, first);
  expect(words(9, 9, false)).toEqual({
    big: "9 days",
    small: "streak, your longest yet. One more today keeps it.",
  });
  expect(words(1, 1, true)).toEqual({ big: "1 day", small: "streak. Done for today." });
  expect(words(3, 12, false).small).toBe(
    "streak, your longest is 12 days. One more today keeps it.",
  );
  expect(words(0, 0, false, true)).toEqual({
    big: "No streak yet",
    small: "Do one thing today to start one.",
  });
  expect(words(0, 1, false)).toEqual({
    big: "No streak now",
    small: "Your longest was 1 day. Do one thing today to start another.",
  });
});
