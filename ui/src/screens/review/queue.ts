/*
 * The words of the Review screen (docs/design/mvp.md, "Review"), from what `GET /api/reviews` says.
 * Nothing here works out a date: the server's rule is the only one (docs/architecture/core.md,
 * "Reviews").
 */
import type { Schemas } from "../../api/client";
import { daysAgo, type Review } from "../../reviews";

/** "Back in 3 days" for a problem that comes back after the next step; "Mastered" for the last one. */
export function ifPassedLabel(review: Pick<Review, "if_passed">): string {
  const passed = review.if_passed;
  // `null` is a problem with no step: one mastered, which the user gave a date by hand.
  if (passed?.kind !== "next_step") return "Mastered";
  return `Back in ${passed.days} ${passed.days === 1 ? "day" : "days"}`;
}

/** When it was last solved, as a list says it: "Today", "Yesterday", "3 days ago". */
export function lastSolvedLabel(review: Pick<Review, "solved_at">, now = new Date()): string {
  if (review.solved_at === null) return "";
  const days = daysAgo(review.solved_at, now);
  if (days <= 0) return "Today";
  return days === 1 ? "Yesterday" : `${days} days ago`;
}

/**
 * Whether a first review is done: a problem that passed one is on a later step than Day 1, or is
 * mastered. (A miss sends a problem back to Day 1, which the queue cannot tell from a first solve.)
 */
export const firstReviewDone = (reviews: Schemas["Reviews"]): boolean =>
  reviews.mastered.length > 0 ||
  [...reviews.today, ...reviews.coming].some((one) => (one.step ?? 0) >= 1);

export type Tab = "due" | "upcoming" | "mastered";

export const TABS: readonly { readonly id: Tab; readonly label: string }[] = [
  { id: "due", label: "Due today" },
  { id: "upcoming", label: "Upcoming" },
  { id: "mastered", label: "Mastered" },
];

/** The reviews each tab lists. */
export function inTab(reviews: Schemas["Reviews"], tab: Tab): readonly Review[] {
  return tab === "due" ? reviews.today : tab === "upcoming" ? reviews.coming : reviews.mastered;
}
