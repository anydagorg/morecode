import fc from "fast-check";
import { expect, test } from "vitest";
import { mockReview } from "../../api/mockReviews";
import type { Review } from "../../reviews";
import { comingUp, ifPassedLabel, lastSolvedLabel, problemCount } from "./queue";

const NOW = new Date(2026, 11, 18, 12);
const DAY = 86_400_000;

/** A review of a made-up problem, coming back in `days` days. */
const review = (days: number, more: Parameters<typeof mockReview>[1] = {}): Review => ({
  ...mockReview(days, more),
  problem: {
    slug: `p${days}`,
    title: `P${days}`,
    difficulty: "easy",
    topics: ["Stack"],
    topics_hidden: false,
    pack: "starter",
    status: "solved",
    starred: false,
    best_runtime_ns: null,
  },
});

test("If you pass is the next step's wait, or Mastered at the last step and for a date set by hand", () => {
  expect(ifPassedLabel({ if_passed: { kind: "next_step", days: 3 } })).toBe("Back in 3 days");
  expect(ifPassedLabel({ if_passed: { kind: "next_step", days: 30 } })).toBe("Back in 30 days");
  expect(ifPassedLabel({ if_passed: { kind: "next_step", days: 1 } })).toBe("Back in 1 day");
  expect(ifPassedLabel({ if_passed: { kind: "mastered" } })).toBe("Mastered");
  // A mastered problem the user gave a date by hand has no step and so no `if_passed`.
  expect(ifPassedLabel(review(2, { step: null, by_hand: true }))).toBe("Mastered");
  // The mock gives each step what the server does.
  expect([0, 1, 2, 3].map((step) => ifPassedLabel(review(0, { step })))).toEqual([
    "Back in 3 days",
    "Back in 7 days",
    "Back in 30 days",
    "Mastered",
  ]);
});

test("last solved is said in whole days", () => {
  const ago = (days: number) => lastSolvedLabel({ solved_at: NOW.getTime() - days * DAY }, NOW);
  expect(ago(0)).toBe("Today");
  expect(ago(1)).toBe("Yesterday");
  expect(ago(3)).toBe("3 days ago");
  expect(lastSolvedLabel({ solved_at: null }, NOW)).toBe("");
});

test("Coming up has the days from tomorrow, soonest first, with how many problems each", () => {
  const coming = [
    review(-2),
    review(0),
    review(3),
    review(1),
    review(3, { step: 2 }),
    review(1, { step: 0 }),
    review(1, { step: 1 }),
    review(9),
  ];
  expect(comingUp(coming, 5).map(({ days, problems }) => [days, problems])).toEqual([
    [1, 3],
    [3, 2],
    [9, 1],
  ]);
  expect(comingUp(coming, 2)).toHaveLength(2);
  expect(comingUp([review(-1), review(0)], 5)).toEqual([]);
  expect(comingUp([], 5)).toEqual([]);
});

test("whatever comes back, Coming up counts each problem once, in order, within its limit", () => {
  fc.assert(
    fc.property(
      fc.array(fc.integer({ min: -5, max: 40 }), { maxLength: 30 }),
      fc.integer({ min: 0, max: 8 }),
      (days, limit) => {
        const days_ = comingUp(
          days.map((one) => review(one)),
          limit,
        );
        expect(days_.length).toBeLessThanOrEqual(limit);
        expect(days_.map((one) => one.days)).toEqual(
          [...days_.map((one) => one.days)].sort((a, b) => a - b),
        );
        expect(new Set(days_.map((one) => one.day)).size).toBe(days_.length);
        for (const one of days_) {
          expect(one.days).toBeGreaterThanOrEqual(1);
          expect(one.problems).toBe(days.filter((back) => back === one.days).length);
        }
        if (limit >= 41) return;
        const first = [...new Set(days.filter((back) => back >= 1))]
          .sort((a, b) => a - b)
          .slice(0, limit);
        expect(days_.map((one) => one.days)).toEqual(first);
      },
    ),
  );
});

test("problems are counted in words", () => {
  expect(problemCount(1)).toBe("1 problem");
  expect(problemCount(3)).toBe("3 problems");
});
