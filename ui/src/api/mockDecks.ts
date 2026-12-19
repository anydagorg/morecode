/*
 * The decks of the mock API: how far the user is in each deck of the sample System design pack,
 * and today's queue with the decks that have cards due among the problems (`GET /api/reviews`'s
 * `queue`, S11). The rules are the server's (`docs/architecture/core.md`, "Flashcards" and
 * "Reviews") as far as a screen can tell them apart: a test says where a deck stands with
 * `createMockApi({ decks })`.
 */
import type { Schemas } from "./client";

/** Where the user is in one deck; a deck with none was never studied. */
export interface MockDeckProgress {
  readonly known: number;
  /** Cards due: their day has come, or their last answer was wrong. */
  readonly due: number;
  /** How many days from today the earliest due card's day is: 0 or less. */
  readonly due_days?: number;
  /** When a card of it was last answered, in milliseconds since the Unix epoch. */
  readonly answered_at?: number;
}

const DAY = 86_400_000;

/** A topic's deck as `GET /api/decks` gives it, from the path's topic and where the user is in it. */
export function mockDeck(
  topic: Pick<Schemas["PathItem"], "slug" | "name" | "group" | "cards">,
  progress: MockDeckProgress | undefined,
  today: number,
): Schemas["DeckState"] {
  const known = Math.min(progress?.known ?? 0, topic.cards);
  const due = Math.min(progress?.due ?? 0, topic.cards);
  const days = due > 0 ? Math.min(0, progress?.due_days ?? 0) : null;
  const answered = progress === undefined ? 0 : Math.max(known + due, 1);
  return {
    subject: "system-design",
    topic: topic.slug,
    name: topic.name,
    group: topic.group,
    cards: topic.cards,
    known,
    due,
    new: Math.max(0, topic.cards - answered),
    mastered: 0,
    answered_at: progress?.answered_at ?? null,
    due_day: days === null ? null : new Date(today + days * DAY).toISOString().slice(0, 10),
    due_days: days,
  };
}

/**
 * Today's queue: the problems due and the decks with cards due, the most overdue first, a problem
 * before a deck on the same day, each list in its own order (`reviews::Queue::due`).
 */
export function mockQueue(
  problems: readonly Schemas["Review"][],
  decks: readonly Schemas["DeckState"][],
): Schemas["QueueRow"][] {
  const byDay = [...decks]
    .filter((deck) => deck.due > 0)
    .map((deck, at) => ({ deck, at }))
    .sort((a, b) => (a.deck.due_days ?? 0) - (b.deck.due_days ?? 0) || a.at - b.at)
    .map(({ deck }) => deck);
  const rows: Schemas["QueueRow"][] = [];
  let p = 0;
  let d = 0;
  while (p < problems.length || d < byDay.length) {
    const problem = problems[p];
    const deck = byDay[d];
    if (deck && (!problem || (deck.due_days ?? 0) < (problem.days ?? 0))) {
      rows.push({ kind: "deck", ...deck });
      d += 1;
    } else if (problem) {
      rows.push({ kind: "problem", ...problem });
      p += 1;
    }
  }
  return rows;
}

/**
 * The dev server's decks (`npm run dev:mock`): Caching has three cards due since yesterday and
 * Requirements two due today, so Today and Review show two deck rows among the problems.
 */
export function seededDecks(now: number): Map<string, MockDeckProgress> {
  return new Map([
    ["requirements", { known: 2, due: 2, due_days: 0, answered_at: now - 3 * DAY }],
    ["caching", { known: 1, due: 3, due_days: -1, answered_at: now - DAY }],
  ]);
}
