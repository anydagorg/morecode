import fc from "fast-check";
import { expect, test } from "vitest";
import { type Origin, originQuery, readOrigin } from "./origin";
import { problemPath } from "./ProblemTable";

const text = fc.string({ minLength: 1, maxLength: 24 });
const origins = fc.oneof(
  fc.record({ from: fc.constant("roadmap" as const), roadmap: text, topic: text }),
  fc.record({ from: fc.constant("wiki" as const), page: text }),
  fc.constant<Origin>({ from: "progress" }),
  fc.constant<Origin>({ from: "review" }),
);

test("an origin read back from its address is the same origin, whatever its text", () => {
  fc.assert(
    fc.property(origins, (origin) => {
      expect(readOrigin(new URLSearchParams(originQuery(origin)))).toEqual(origin);
    }),
  );
});

test("a problem's address carries its origin, and a set's stays as it was", () => {
  expect(problemPath("two-sum")).toBe("/problems/two-sum");
  expect(problemPath("two-sum", "")).toBe("/problems/two-sum?set=");
  expect(problemPath("two-sum", "blind-75")).toBe("/problems/two-sum?set=blind-75");
  expect(problemPath("two-sum", { from: "progress" })).toBe("/problems/two-sum?from=progress");
  expect(
    problemPath("a b", { from: "roadmap", roadmap: "neetcode", topic: "Sliding Window" }),
  ).toBe("/problems/a%20b?from=roadmap&roadmap=neetcode&topic=Sliding+Window");
  expect(problemPath("two-sum", { from: "wiki", page: "two-pointers" })).toBe(
    "/problems/two-sum?from=wiki&page=two-pointers",
  );
});

test("a query without a known origin, or without what it needs, has none", () => {
  for (const query of [
    "",
    "from=",
    "from=elsewhere",
    "from=roadmap",
    "from=roadmap&roadmap=neetcode",
    "from=roadmap&topic=Trees",
    "from=wiki",
    "from=wiki&page=",
    "topic=Trees&roadmap=neetcode",
  ]) {
    expect(readOrigin(new URLSearchParams(query))).toBeNull();
  }
});
