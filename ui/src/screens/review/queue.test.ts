import fc from "fast-check";
import { expect, test } from "vitest";
import { mockReview } from "../../api/mockReviews";
import type { Review } from "../../reviews";
import { firstReviewDone, ifPassedLabel, lastSolvedLabel } from "./queue";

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

test("a first review is done once a problem is past Day 1 or mastered", () => {
  const reviews = (today: Review[], coming: Review[] = [], mastered: Review[] = []) => ({
    today,
    coming,
    mastered,
  });
  expect(firstReviewDone(reviews([]))).toBe(false);
  // Solved and waiting for its first review: step 0, Day 1.
  expect(firstReviewDone(reviews([review(0, { step: 0 })], [review(1, { step: 0 })]))).toBe(false);
  expect(firstReviewDone(reviews([review(0, { step: 1 })]))).toBe(true);
  expect(firstReviewDone(reviews([], [review(5, { step: 3 })]))).toBe(true);
  expect(firstReviewDone(reviews([], [], [review(0, { step: null })]))).toBe(true);
});

test("whatever the queue holds, a first review is done exactly when a step is past Day 1 or one is mastered", () => {
  const step = fc.constantFrom(0, 1, 2, 3, null);
  fc.assert(
    fc.property(
      fc.array(step, { maxLength: 8 }),
      fc.array(step, { maxLength: 8 }),
      fc.integer({ min: 0, max: 2 }),
      (today, coming, mastered) => {
        const found = firstReviewDone({
          today: today.map((one) => review(0, { step: one })),
          coming: coming.map((one) => review(2, { step: one })),
          mastered: Array.from({ length: mastered }, () => review(0, { step: null })),
        });
        const past = [...today, ...coming].some((one) => one !== null && one >= 1);
        expect(found).toBe(past || mastered > 0);
      },
    ),
  );
});
