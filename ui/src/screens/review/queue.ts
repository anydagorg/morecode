/*
 * The words of the Review screen (docs/design/mvp.md, "Review"), from what `GET /api/reviews` says.
 * Nothing here works out a date: the server's rule is the only one (docs/architecture/core.md,
 * "Reviews").
 */
import { studyAddress } from "../../addresses";
import type { Schemas } from "../../api/client";
import { daysAgo, type Review } from "../../reviews";
import { openedFrom } from "../cards/origin";
import { problemPath } from "../problems/ProblemTable";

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
export const firstReviewDone = (
  reviews: Pick<Schemas["Reviews"], "today" | "coming" | "mastered">,
): boolean =>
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

/** A row of today's queue (`GET /api/reviews`'s `queue`, S11): a problem, or a deck with cards due. */
export type QueueRow = Schemas["QueueRow"];
export type DeckRow = Extract<QueueRow, { kind: "deck" }>;

/** Unique among the rows: a problem by its slug, a deck by its subject and topic. */
export const rowKey = (row: QueueRow): string =>
  row.kind === "deck" ? `deck:${row.subject}/${row.topic}` : `problem:${row.problem.slug}`;

/** A row's name: the problem's title, or the deck's topic. */
export const rowName = (row: QueueRow): string =>
  row.kind === "deck" ? row.name : row.problem.title;

/** What opening a row of the queue does, for its link's name (C3). */
export const rowDoes = (row: QueueRow): string =>
  row.kind === "deck" ? `flashcards, ${row.due} due, review` : "review";

/** "3 cards", "1 card": how many of a deck's cards are due. */
export const dueCards = (deck: Pick<DeckRow, "due">): string =>
  `${deck.due} ${deck.due === 1 ? "card" : "cards"}`;

/** "6 of 14 known". */
export const knownWords = (deck: Pick<DeckRow, "known" | "cards">): string =>
  `${deck.known} of ${deck.cards} known`;

/** What the If you pass column says of a deck: each card keeps its own days. */
export const DECK_IF_PASSED = "Each card on its own";

/** When a deck was last studied, as a list says it: "Today", "Yesterday", "3 days ago". */
export function lastDoneLabel(deck: Pick<DeckRow, "answered_at">, now = new Date()): string {
  return lastSolvedLabel({ solved_at: deck.answered_at }, now);
}

/**
 * Where a row opens: the problem as a review, whose arrows go along the problems due, or a session
 * of the deck's due cards, whose back says "‹ Review".
 */
export const rowAddress = (row: QueueRow): string =>
  row.kind === "deck"
    ? openedFrom(studyAddress(row.subject, row.topic), { from: "review" })
    : problemPath(row.problem.slug, { from: "review" });

/** The name of a subject, as a deck row's pill says it. */
export const SUBJECT_NAMES: Readonly<Record<Schemas["Subject"], string>> = {
  algorithms: "Algorithms",
  "system-design": "System design",
};
