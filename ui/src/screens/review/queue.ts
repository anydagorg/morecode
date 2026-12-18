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

/** A day with reviews coming back: how many problems, and how far off it is. */
export interface ComingDay {
  /** The day, as `2027-01-04`. */
  readonly day: string;
  /** How many days from today. */
  readonly days: number;
  readonly problems: number;
}

/**
 * The next days with reviews, soonest first, from tomorrow on: what is late or due and waiting for
 * another day belongs to the Upcoming tab, not to "Coming up".
 */
export function comingUp(coming: readonly Review[], limit: number): ComingDay[] {
  const found = new Map<string, ComingDay>();
  for (const { day, days } of coming) {
    if (day === null || days === null || days < 1) continue;
    const before = found.get(day);
    found.set(day, { day, days, problems: (before?.problems ?? 0) + 1 });
  }
  return [...found.values()].sort((a, b) => a.days - b.days).slice(0, limit);
}

/** "1 problem", "3 problems". */
export const problemCount = (count: number) => `${count} ${count === 1 ? "problem" : "problems"}`;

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
