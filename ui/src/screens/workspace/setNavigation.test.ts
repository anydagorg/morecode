import fc from "fast-check";
import { expect, test } from "vitest";
import { nextUnsolved, stepsAt } from "./setNavigation";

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
