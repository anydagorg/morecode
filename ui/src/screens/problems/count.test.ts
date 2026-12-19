import fc from "fast-check";
import { expect, test } from "vitest";
import { countLine } from "./count";

test("says the count, the solved ones and the order, in one line", () => {
  expect(countLine(20, 20, 14, false, false)).toBe(
    "20 problems · 14 solved · by topic, easiest first",
  );
  expect(countLine(1, 1, 0, false, false)).toBe("1 problem · 0 solved · by topic, easiest first");
  expect(countLine(3, 20, 14, false, false)).toBe(
    "3 of 20 problems · 14 solved · by topic, easiest first",
  );
  expect(countLine(12, 150, 9, true, false)).toBe(
    "12 starred · 9 solved · by topic, easiest first",
  );
  // The order word is the easiest first while topics are hidden.
  expect(countLine(3, 3, 1, false, true)).toBe("3 problems · 1 solved · easiest first");
});

test("always says each of its three facts once, and its found count first", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 500 }),
      fc.integer({ min: 0, max: 500 }),
      fc.integer({ min: 0, max: 500 }),
      fc.boolean(),
      fc.boolean(),
      (a, b, solved, starred, blind) => {
        const found = Math.min(a, b);
        const shown = Math.max(a, b);
        const line = countLine(found, shown, solved, starred, blind);
        const [first, second, order, ...rest] = line.split(" · ");
        expect(rest).toEqual([]);
        expect(first?.startsWith(`${found} `)).toBe(true);
        expect(second).toBe(`${solved} solved`);
        expect(order).toBe(blind ? "easiest first" : "by topic, easiest first");
        // The line does not say a count twice: one "of", and only when something is filtered out.
        expect(line.split(" of ").length - 1).toBe(!starred && found !== shown ? 1 : 0);
        expect(line.includes("starred")).toBe(starred);
      },
    ),
  );
});
