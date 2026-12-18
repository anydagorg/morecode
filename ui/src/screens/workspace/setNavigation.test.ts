import fc from "fast-check";
import { expect, test } from "vitest";
import { keepPlace, nextUnsolved, stepsAt } from "./setNavigation";

const orders = fc
  .uniqueArray(fc.string({ minLength: 1, maxLength: 12 }), { minLength: 1, maxLength: 40 })
  .map((slugs) => slugs.map((slug) => ({ slug, title: `Title of ${slug}`, status: "todo" })));

test("Previous then Next returns to the same problem, and Next then Previous too", () => {
  fc.assert(
    fc.property(orders, fc.nat(), (ordered, pick) => {
      const at = pick % ordered.length;
      const here = ordered[at]?.slug;
      const previous = stepsAt(ordered, at).previous;
      if (previous) {
        const there = ordered.findIndex((one) => one.slug === previous.slug);
        expect(stepsAt(ordered, there).next?.slug).toBe(here);
      }
      const next = stepsAt(ordered, at).next;
      if (next) {
        const there = ordered.findIndex((one) => one.slug === next.slug);
        expect(stepsAt(ordered, there).previous?.slug).toBe(here);
      }
    }),
  );
});

test("the place is from 1 to the total, and only the ends lack a neighbour", () => {
  fc.assert(
    fc.property(orders, fc.nat(), (ordered, pick) => {
      const at = pick % ordered.length;
      const steps = stepsAt(ordered, at);
      expect(steps.position).toBe(at + 1);
      expect(steps.total).toBe(ordered.length);
      expect(steps.previous === undefined).toBe(at === 0);
      expect(steps.next === undefined).toBe(at === ordered.length - 1);
    }),
  );
});

test("the next unsolved problem goes round the end and is never the problem itself", () => {
  const status = (...states: string[]) =>
    states.map((state, n) => ({ slug: `p${n}`, title: `P${n}`, status: state }));
  expect(nextUnsolved(status("solved", "todo", "solved"), 0)?.slug).toBe("p1");
  expect(nextUnsolved(status("todo", "solved", "solved"), 2)?.slug).toBe("p0");
  expect(nextUnsolved(status("todo", "solved", "solved"), 0)).toBeUndefined();
  expect(nextUnsolved(status("solved"), 0)).toBeUndefined();
  expect(nextUnsolved(status("todo", "todo"), -1)).toBeUndefined();
});

const neighbors = fc
  .uniqueArray(fc.string({ minLength: 1, maxLength: 8 }), { minLength: 1, maxLength: 20 })
  .map((slugs) => slugs.map((slug) => ({ slug, title: `Title of ${slug}` })));

test("an accepted review keeps its place among the problems still due, and no other comes back", () => {
  fc.assert(
    fc.property(neighbors, fc.nat(), fc.array(fc.boolean()), (before, pick, kept) => {
      const at = pick % before.length;
      const here = before[at];
      if (!here) return;
      // What is still due: some of the others, in the same order; this one is done.
      const due = before.filter((_, i) => i !== at && (kept[i] ?? true));
      const order = keepPlace(before, due, here.slug);
      expect(order.filter((problem) => problem.slug !== here.slug)).toEqual(due);
      const place = order.findIndex((problem) => problem.slug === here.slug);
      const steps = stepsAt(order, place);
      // Its arrows lead to the nearest problems on either side that are still due.
      const still = (problem: { slug: string }) => due.includes(problem as (typeof due)[number]);
      expect(steps.previous?.slug).toBe(before.slice(0, at).filter(still).at(-1)?.slug);
      expect(steps.next?.slug).toBe(before.slice(at + 1).find(still)?.slug);
    }),
  );
});

test("a problem still due, or never in the list, is not put back", () => {
  const list = [
    { slug: "a", title: "A" },
    { slug: "b", title: "B" },
  ];
  expect(keepPlace(list, list, "a")).toBe(list);
  expect(keepPlace(undefined, list, "c")).toBe(list);
  expect(keepPlace(list, [], "c")).toEqual([]);
  // The last one done: it is the list, alone, with no arrows.
  expect(keepPlace([{ slug: "c", title: "C" }], [], "c")).toEqual([{ slug: "c", title: "C" }]);
});
