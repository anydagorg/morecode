import fc from "fast-check";
import { expect, test } from "vitest";
import type { Schemas } from "./client";
import { mockDeck, mockQueue } from "./mockDecks";
import { mockReview } from "./mockReviews";

const problem = (slug: string, days: number): Schemas["Review"] => ({
  problem: {
    slug,
    title: slug,
    pack: "starter",
    difficulty: "easy",
    topics: [],
    status: "solved",
    starred: false,
    best_runtime_ns: null,
    topics_hidden: false,
  },
  ...mockReview(days),
});

const deck = (slug: string, days: number) =>
  mockDeck(
    { slug, name: slug, group: null, cards: 5, lesson: { parts: [], minutes: 0, read: false } },
    { known: 1, due: 2, due_days: days },
    0,
  );

const keyOf = (row: Schemas["QueueRow"]) =>
  row.kind === "deck" ? `deck ${row.topic}` : row.problem.slug;

test("the queue merges the problems and the decks by how overdue each is, a problem first on a tie", () => {
  const rows = mockQueue([problem("a", -2), problem("b", 0)], [deck("x", 0), deck("y", -1)]);
  expect(rows.map(keyOf)).toEqual(["a", "deck y", "b", "deck x"]);
  expect(mockQueue([problem("a", 0)], []).map(keyOf)).toEqual(["a"]);
});

test("whatever is due, the queue has every row once and each list keeps its own order", () => {
  const days = fc.array(fc.integer({ min: -5, max: 0 }), { maxLength: 6 });
  fc.assert(
    fc.property(days, days, (problemDays, deckDays) => {
      const problems = [...problemDays]
        .sort((a, b) => a - b)
        .map((one, at) => problem(`p${at}`, one));
      const decks = deckDays.map((one, at) => deck(`d${at}`, one));
      const rows = mockQueue(problems, decks);
      expect(rows).toHaveLength(problems.length + decks.length);
      const only = (kind: string) => rows.filter((row) => row.kind === kind).map(keyOf);
      expect(only("problem")).toEqual(problems.map((one) => one.problem.slug));
      const overdue = rows.map((row) =>
        row.kind === "deck" ? (row.due_days ?? 0) : (row.days ?? 0),
      );
      expect(overdue).toEqual([...overdue].sort((a, b) => a - b));
    }),
  );
});
