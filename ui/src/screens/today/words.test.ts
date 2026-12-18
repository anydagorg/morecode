import fc from "fast-check";
import { expect, test } from "vitest";
import { savedDay, todayHeading } from "./words";

/** Thursday 17 December 2026, at ten in the morning where the test runs. */
const NOW = new Date(2026, 11, 17, 10).getTime();
const day = (daysAgo: number, hour = 12) => new Date(2026, 11, 17 - daysAgo, hour).getTime();

test("today's heading is the weekday, the day and the month", () => {
  expect(todayHeading(new Date(NOW))).toBe("Thursday 17 December");
});

test("a draft's day: today, yesterday, a weekday within the week, then its date", () => {
  expect(savedDay(day(0, 1), NOW)).toBe("today");
  // Just before midnight is yesterday, however few hours ago.
  expect(savedDay(day(1, 23), NOW)).toBe("yesterday");
  expect(savedDay(day(2), NOW)).toBe("Tuesday");
  expect(savedDay(day(6), NOW)).toBe("Friday");
  expect(savedDay(day(7), NOW)).toBe("10 December");
  expect(savedDay(new Date(2025, 11, 30).getTime(), NOW)).toBe("30 December 2025");
  // A clock a little ahead of this one: today, not a day to come.
  expect(savedDay(NOW + 60_000, NOW)).toBe("today");
});

test("whenever it was saved, the day reads as one of those four kinds", () => {
  const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 800 * 86_400_000 }), (ago) => {
      const words = savedDay(NOW - ago, NOW);
      const days = Math.floor(ago / 86_400_000);
      if (words === "today" || words === "yesterday") expect(days).toBeLessThanOrEqual(1);
      else if (weekdays.includes(words)) expect(days).toBeLessThan(7);
      else expect(words).toMatch(/^\d{1,2} [A-Z][a-z]+( \d{4})?$/);
    }),
    { numRuns: 300 },
  );
});
