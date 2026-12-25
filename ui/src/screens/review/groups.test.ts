import fc from "fast-check";
import { expect, test } from "vitest";
import { countOf, dueGroups, subjectOf } from "./groups";
import type { QueueRow } from "./queue";

const problem = (slug: string) => ({ kind: "problem", problem: { slug } }) as QueueRow;
const deck = (topic: string, subject = "system-design") =>
  ({ kind: "deck", subject, topic }) as QueueRow;

const ALGORITHMS = { id: "algorithms", name: "Algorithms" } as const;
const DESIGN = { id: "system-design", name: "System design" } as const;
const DATA = { id: "data-engineering", name: "Data engineering" } as const;

test("a group per subject with something due, in the sidebar's order, whatever comes first in the queue", () => {
  const rows = [deck("caching"), problem("two-sum"), deck("queues"), problem("3sum")];
  expect(dueGroups(rows, [ALGORITHMS, DESIGN])).toEqual([
    { subject: "algorithms", name: "Algorithms", rows: [rows[1], rows[3]] },
    { subject: "system-design", name: "System design", rows: [rows[0], rows[2]] },
  ]);
  expect(dueGroups(rows, [DESIGN, ALGORITHMS]).map(({ name }) => name)).toEqual([
    "System design",
    "Algorithms",
  ]);
  // Nothing due in a subject: no group.
  expect(dueGroups([deck("caching")], [ALGORITHMS, DESIGN]).map(({ name }) => name)).toEqual([
    "System design",
  ]);
  expect(dueGroups([], [ALGORITHMS, DESIGN])).toEqual([]);
});

test("a third subject has its own group, also for a topic another subject has", () => {
  const rows = [
    deck("foundations", "data-engineering"),
    problem("two-sum"),
    deck("foundations", "system-design"),
  ];
  expect(dueGroups(rows, [ALGORITHMS, DESIGN, DATA])).toEqual([
    { subject: "algorithms", name: "Algorithms", rows: [rows[1]] },
    { subject: "system-design", name: "System design", rows: [rows[2]] },
    { subject: "data-engineering", name: "Data engineering", rows: [rows[0]] },
  ]);
  // Not read from the server yet: the UI's own name for it.
  expect(dueGroups([deck("foundations", "data-engineering")], [])[0]?.name).toBe(
    "Data engineering",
  );
});

test("the count names what is due, both kinds when a subject has both", () => {
  expect(countOf([problem("a")])).toBe("1 problem");
  expect(countOf([problem("a"), problem("b")])).toBe("2 problems");
  expect(countOf([deck("a")])).toBe("1 deck");
  expect(countOf([deck("a", "algorithms"), problem("a"), deck("b", "algorithms")])).toBe(
    "1 problem · 2 decks",
  );
});

test("whatever the queue and the subjects known, every row is in one group, in the queue's order", () => {
  const row = fc.oneof(
    fc.string().map(problem),
    fc
      .tuple(fc.string(), fc.constantFrom("algorithms", "system-design", "data-engineering"))
      .map(([topic, subject]) => deck(topic, subject)),
  );
  fc.assert(
    fc.property(fc.array(row), fc.subarray([ALGORITHMS, DESIGN, DATA]), (rows, subjects) => {
      const groups = dueGroups(rows, subjects);
      expect(groups.flatMap((group) => group.rows)).toHaveLength(rows.length);
      expect(new Set(groups.map(({ subject }) => subject)).size).toBe(groups.length);
      for (const group of groups) {
        expect(group.rows.length).toBeGreaterThan(0);
        expect(group.rows).toEqual(rows.filter((one) => subjectOf(one) === group.subject));
      }
    }),
  );
});
