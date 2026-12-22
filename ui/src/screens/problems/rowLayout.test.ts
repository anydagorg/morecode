import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { anchored, averageHeight, layRows } from "./rowLayout";

const slugs = (count: number) => Array.from({ length: count }, (_, i) => `p-${i}`);

/** Rows, the heights some were measured at, and a place to scroll to. */
const lists = fc.record({
  count: fc.integer({ min: 1, max: 60 }),
  heights: fc.dictionary(
    fc.integer({ min: 0, max: 59 }).map((i) => `p-${i}`),
    fc.integer({ min: 20, max: 200 }),
  ),
  y: fc.integer({ min: -50, max: 15_000 }),
});

describe("where the rows are", () => {
  test("a row not measured counts as the average of those that are, or as the fallback", () => {
    const heights = new Map([
      ["p-0", 40],
      ["p-2", 60],
    ]);
    expect(averageHeight(new Map(), 36)).toBe(36);
    expect(averageHeight(heights, 36)).toBe(50);
    const layout = layRows(slugs(3), heights, 36);
    expect([0, 1, 2, 3].map(layout.top)).toEqual([0, 40, 90, 150]);
    expect(layout.total).toBe(150);
    expect(layRows(slugs(3), new Map(), 36).total).toBe(108);
  });

  test("an empty list is no height, and its first row is the first", () => {
    const layout = layRows([], new Map(), 36);
    expect([layout.total, layout.top(0), layout.top(1), layout.at(100)]).toEqual([0, 0, 0, 0]);
  });

  test("the row at a place holds it, or is the first or the last", () => {
    fc.assert(
      fc.property(lists, ({ count, heights, y }) => {
        const layout = layRows(slugs(count), new Map(Object.entries(heights)), 36);
        const row = layout.at(y);
        if (y < 0) expect(row).toBe(0);
        else if (y >= layout.total) expect(row).toBe(count - 1);
        else {
          expect(layout.top(row)).toBeLessThanOrEqual(y);
          expect(layout.top(row + 1)).toBeGreaterThan(y);
        }
      }),
    );
  });

  test("the row at the top of the view stays there, whatever the heights turn out to be", () => {
    fc.assert(
      fc.property(lists, lists, (was, is) => {
        const before = layRows(slugs(was.count), new Map(Object.entries(was.heights)), 36);
        const after = layRows(slugs(was.count), new Map(Object.entries(is.heights)), 54);
        const scrollTop = Math.max(0, Math.min(was.y, before.total - 1));
        const row = before.at(scrollTop);
        const to = anchored(scrollTop, before, after);
        expect(to).toBeGreaterThanOrEqual(after.top(row));
        expect(to).toBeLessThanOrEqual(after.top(row + 1));
        // The top of the list stays the top, and the same heights move nothing.
        expect(anchored(0, before, after)).toBe(0);
        expect(anchored(scrollTop, before, before)).toBeCloseTo(scrollTop);
      }),
    );
  });
});
