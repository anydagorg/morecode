import fc from "fast-check";
import { expect, test } from "vitest";
import { type Origin, originQuery, readOrigin } from "./origin";
import { problemPath } from "./ProblemTable";

const text = fc.string({ minLength: 1, maxLength: 24 });
const origins = fc.oneof(
  fc.record({
    from: fc.constant("roadmap" as const),
    roadmap: text,
    topic: text,
    set: fc.option(text, { nil: undefined }),
  }),
  fc.record({ from: fc.constant("wiki" as const), page: text }),
  fc.constant<Origin>({ from: "progress" }),
  fc.constant<Origin>({ from: "review" }),
  fc.record({
    from: fc.constant("review" as const),
    queue: fc.array(fc.stringMatching(/^[a-z0-9]+(-[a-z0-9]+)*$/), { minLength: 1, maxLength: 5 }),
  }),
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
  // A roadmap counted within a set says which in `in`: `set` would be the older origin.
  expect(
    problemPath("two-sum", {
      from: "roadmap",
      roadmap: "neetcode",
      topic: "Stack",
      set: "blind-75",
    }),
  ).toBe("/problems/two-sum?from=roadmap&roadmap=neetcode&topic=Stack&in=blind-75");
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

test("an older roadmap address, with no set, is all problems", () => {
  expect(readOrigin(new URLSearchParams("from=roadmap&roadmap=neetcode&topic=Stack"))).toEqual({
    from: "roadmap",
    roadmap: "neetcode",
    topic: "Stack",
  });
});

test("a review carries the queue it goes through, in order", () => {
  expect(problemPath("a", { from: "review", queue: ["a", "b", "c"] })).toBe(
    "/problems/a?from=review&queue=a%2Cb%2Cc",
  );
  expect(problemPath("a", { from: "review", queue: [] })).toBe("/problems/a?from=review");
  expect(readOrigin(new URLSearchParams("from=review&queue=a,,b"))).toEqual({
    from: "review",
    queue: ["a", "b"],
  });
  expect(readOrigin(new URLSearchParams("from=review&queue="))).toEqual({ from: "review" });
});
