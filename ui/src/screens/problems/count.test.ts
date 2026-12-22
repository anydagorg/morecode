import fc from "fast-check";
import { expect, test } from "vitest";
import { countLine } from "./count";

test("says the count and the solved ones, in one line", () => {
  expect(countLine(152, 152, 48, false)).toBe("152 problems · 48 solved");
  expect(countLine(1, 1, 0, false)).toBe("1 problem · 0 solved");
  expect(countLine(75, 152, 30, false)).toBe("75 of 152 problems · 30 solved");
  expect(countLine(12, 150, 9, true)).toBe("12 starred · 9 solved");
});

test("always says each of its two facts once, and its found count first", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 500 }),
      fc.integer({ min: 0, max: 500 }),
      fc.integer({ min: 0, max: 500 }),
      fc.boolean(),
      (a, b, solved, starred) => {
        const found = Math.min(a, b);
        const all = Math.max(a, b);
        const line = countLine(found, all, solved, starred);
        const [first, second, ...rest] = line.split(" · ");
        expect(rest).toEqual([]);
        expect(first?.startsWith(`${found} `)).toBe(true);
        expect(second).toBe(`${solved} solved`);
        // The line does not say a count twice: one "of", and only when something is filtered out.
        expect(line.split(" of ").length - 1).toBe(!starred && found !== all ? 1 : 0);
        expect(line.includes("starred")).toBe(starred);
      },
    ),
  );
});
