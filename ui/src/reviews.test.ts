import { expect, test } from "vitest";
import { mockReview } from "./api/mockReviews";
import {
  dayLabel,
  daysAgo,
  formatDay,
  formatWeekdayDay,
  joined,
  type Review,
  solvedLine,
  thenLine,
} from "./reviews";

/** Tuesday 1 December 2026, at noon where the tests run. */
const NOW = new Date(2026, 11, 1, 12);

test("a list says how soon a day is, from late to a date", () => {
  expect(dayLabel(-3, "2026-11-28", NOW)).toBe("3 days late");
  expect(dayLabel(-1, "2026-11-30", NOW)).toBe("1 day late");
  expect(dayLabel(0, "2026-12-01", NOW)).toBe("Today");
  expect(dayLabel(1, "2026-12-02", NOW)).toBe("Tomorrow");
  expect(dayLabel(2, "2026-12-03", NOW)).toBe("Thursday");
  expect(dayLabel(6, "2026-12-07", NOW)).toBe("Monday");
  expect(dayLabel(7, "2026-12-08", NOW)).toBe("8 December");
  expect(dayLabel(34, "2027-01-04", NOW)).toBe("4 January 2027");
});

test("a day is written without its year in this one", () => {
  expect(formatDay("2026-12-22", NOW)).toBe("22 December");
  expect(formatDay("2027-01-04", NOW)).toBe("4 January 2027");
});

test("the result panel's day has its weekday, and no comma when it has its year", () => {
  expect(formatWeekdayDay("2026-12-18", NOW)).toBe("Friday 18 December");
  expect(formatWeekdayDay("2027-01-17", NOW)).toBe("Sunday 17 January 2027");
});

test("what follows the day is the steps still to come, or mastered after the last", () => {
  const at = (step: number | null, by_hand = false) => ({ ...mockReview(0), step, by_hand });
  expect(thenLine(at(0))).toBe("Then on day 3, 7 and 30.");
  expect(thenLine(at(2))).toBe("Then on day 30.");
  expect(thenLine(at(3))).toBe("Pass it and it is mastered.");
  expect(thenLine(at(null))).toBeNull();
  expect(thenLine(at(1, true))).toBeNull();
});

test("days ago are calendar days where the user is, not spans of 24 hours", () => {
  const lateLastNight = new Date(2026, 10, 30, 23, 59).getTime();
  expect(daysAgo(lateLastNight, new Date(2026, 11, 1, 0, 1))).toBe(1);
  expect(daysAgo(new Date(2026, 11, 1, 0, 1).getTime(), NOW)).toBe(0);
  expect(daysAgo(new Date(2026, 10, 24, 23).getTime(), NOW)).toBe(7);
});

test("the bar says when it was solved, and in how long when that is known", () => {
  const solved = (daysBack: number, seconds: number | null): Review => ({
    ...mockReview(0, {
      solved_at: new Date(2026, 11, 1 - daysBack, 9).getTime(),
      solve_time_seconds: seconds,
    }),
    problem: {
      slug: "two-sum",
      title: "Two Sum",
      difficulty: "easy",
      pack: "starter",
      status: "solved",
      starred: false,
      topics: [],
      topics_hidden: false,
      best_runtime_ns: null,
    },
  });
  expect(solvedLine(solved(7, 1120), NOW)).toBe("Solved 7 days ago in 18:40.");
  expect(solvedLine(solved(1, null), NOW)).toBe("Solved yesterday.");
  expect(solvedLine(solved(0, 65), NOW)).toBe("Solved today in 01:05.");
});

test("reasons are joined as a sentence says them", () => {
  expect(joined([])).toBe("");
  expect(joined(["a"])).toBe("a");
  expect(joined(["a", "b"])).toBe("a and b");
  expect(joined(["a", "b", "c"])).toBe("a, b and c");
});
