// @vitest-environment node
import fc from "fast-check";
import { expect, test } from "vitest";
import { diffLines, valueLines } from "./diff";

// Few distinct lines, so that two lists often have some in common.
const lines = fc.array(fc.constantFrom("a", "b", "c", ""), { maxLength: 30 });

const side = (diff: ReturnType<typeof diffLines>, other: "removed" | "added") =>
  diff.filter(({ kind }) => kind !== other).map(({ text }) => text);

test("the lines kept and removed are the old, the lines kept and added the new", () => {
  fc.assert(
    fc.property(lines, lines, (before, after) => {
      const diff = diffLines(before, after);
      expect(side(diff, "added")).toEqual(before);
      expect(side(diff, "removed")).toEqual(after);
    }),
  );
});

test("keeps as many lines as the two have in common", () => {
  const common = (a: readonly string[], b: readonly string[]): number =>
    a.length === 0 || b.length === 0
      ? 0
      : a[0] === b[0]
        ? 1 + common(a.slice(1), b.slice(1))
        : Math.max(common(a.slice(1), b), common(a, b.slice(1)));
  const short = fc.array(fc.constantFrom("a", "b", "c"), { maxLength: 7 });
  fc.assert(
    fc.property(short, short, (before, after) => {
      const kept = diffLines(before, after).filter(({ kind }) => kind === "same");
      expect(kept).toHaveLength(common(before, after));
    }),
  );
});

test("does not fill a huge table: everything between is removed and added", () => {
  const before = ["head", ...Array.from({ length: 3000 }, (_, i) => `a${i}`), "tail"];
  const after = ["head", ...Array.from({ length: 3000 }, (_, i) => `b${i}`), "tail"];
  const diff = diffLines(before, after);
  expect(side(diff, "added")).toEqual(before);
  expect(side(diff, "removed")).toEqual(after);
  expect(diff.filter(({ kind }) => kind === "same")).toHaveLength(2);
});

test("writes a value one element to a line", () => {
  expect(valueLines([[1, 2], [3]])).toEqual(["[", "  [1,2],", "  [3],", "]"]);
  expect(valueLines([])).toEqual(["[]"]);
  expect(valueLines(null)).toEqual(["null"]);
  expect(valueLines("a\nb")).toEqual(["a", "b"]);
});
