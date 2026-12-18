import fc from "fast-check";
import { describe, expect, test } from "vitest";
import type { Schemas } from "../api/client";
import { createApi } from "../api/client";
import { nameOf } from "../screens/problems/filters";
import { cachedProblems, jumpResults, MAX_RESULTS, rememberProblems } from "./jump";

type Problem = Schemas["ProblemSummary"];

const problem = (slug: string, title: string): Problem => ({
  slug,
  title,
  pack: "starter",
  difficulty: "easy",
  topics: ["Arrays & Hashing"],
  status: "todo",
  starred: false,
  best_runtime_ns: null,
  topics_hidden: false,
});

/** Exact name (0), word start (1), only holds the text (2), or no match (3). */
function tier(problem: Problem, query: string): 0 | 1 | 2 | 3 {
  const asked = query.trim().replace(/\s+/g, " ");
  if (asked === "") return 0;
  const wanted = nameOf(asked);
  const name = nameOf(problem.title);
  if (name.title === wanted.title) return 0;
  if (
    wanted.words.length > 0 &&
    wanted.words.every((token) => name.words.some((word) => word.startsWith(token)))
  ) {
    return 1;
  }
  return name.title.includes(wanted.title) ? 2 : 3;
}

describe("the jump box's matching", () => {
  test("with nothing typed shows the first problems in the server's order", () => {
    const problems = Array.from({ length: 12 }, (_, at) => problem(`p-${at}`, `Problem ${at}`));
    expect(jumpResults(problems, "").map((one) => one.slug)).toEqual(
      problems.slice(0, MAX_RESULTS).map((one) => one.slug),
    );
    expect(jumpResults(problems, "   ")).toHaveLength(MAX_RESULTS);
  });

  test("finds names, words starting with what was typed first, then text inside a word", () => {
    const problems = [
      problem("3sum", "3Sum"),
      problem("two-sum", "Two Sum"),
      problem("subarray-sum", "Subarray Sum Equals K"),
    ];
    expect(jumpResults(problems, "sum").map((one) => one.slug)).toEqual([
      "two-sum",
      "subarray-sum",
      "3sum",
    ]);
    expect(jumpResults(problems, "SUM").map((one) => one.slug)).toEqual([
      "two-sum",
      "subarray-sum",
      "3sum",
    ]);
    expect(jumpResults(problems, "two sum").map((one) => one.slug)).toEqual(["two-sum"]);
    expect(jumpResults(problems, "two-sum").map((one) => one.slug)).toEqual(["two-sum"]);
  });

  test("the name typed exactly comes first, before a title whose words start with it", () => {
    const problems = [
      problem("sum-of-two-integers", "Sum of Two Integers"),
      problem("two-sum", "Two Sum"),
    ];
    expect(jumpResults(problems, "Two Sum").map((one) => one.slug)).toEqual([
      "two-sum",
      "sum-of-two-integers",
    ]);
  });

  test("folds accents as the list's search does", () => {
    const problems = [problem("cafe", "Café orders")];
    expect(jumpResults(problems, "cafe")).toHaveLength(1);
    expect(jumpResults(problems, "café")).toHaveLength(1);
  });

  test("keeps at most eight", () => {
    const problems = Array.from({ length: 30 }, (_, at) => problem(`sum-${at}`, `Sum ${at}`));
    expect(jumpResults(problems, "sum")).toHaveLength(MAX_RESULTS);
  });

  test("for any list and query: at most eight, exact then word starts, in the server's order", () => {
    const names = ["Sum", "Two Sum", "3Sum", "Subarray Sum Equals K", "Café", "Longest Substring"];
    const title = fc
      .array(fc.constantFrom(...names.flatMap((name) => name.split(" ")), "café", "length", "x"), {
        minLength: 1,
        maxLength: 4,
      })
      .map((words) => words.join(" "));
    const problems = fc
      .array(title, { maxLength: 25 })
      .map((titles) => titles.map((one, at) => problem(`p-${at}`, one)));
    const query = fc.string({ maxLength: 16 });

    fc.assert(
      fc.property(problems, query, (list, asked) => {
        const results = jumpResults(list, asked);
        expect(results.length).toBeLessThanOrEqual(MAX_RESULTS);
        const expected = list
          .map((one, at) => ({ one, at, tier: tier(one, asked) }))
          .filter(({ tier: found }) => found < 3)
          .map(({ one, at, tier: found }) => ({ one, at, tier: found }))
          .sort((a, b) => a.tier - b.tier || a.at - b.at)
          .slice(0, MAX_RESULTS)
          .map(({ one }) => one.slug);
        expect(results.map((one) => one.slug)).toEqual(expected);
        const tiers = results.map((one) => tier(one, asked));
        expect(tiers).toEqual([...tiers].sort((a, b) => a - b));
      }),
      { numRuns: 60 },
    );
  });
});

describe("the problems the jump box remembers", () => {
  test("are kept per API client", () => {
    const api = createApi({ baseUrl: "http://mock", fetch: async () => new Response() });
    const other = createApi({ baseUrl: "http://mock", fetch: async () => new Response() });
    const problems = [problem("two-sum", "Two Sum")];
    expect(cachedProblems(api)).toBeUndefined();
    rememberProblems(api, problems);
    expect(cachedProblems(api)).toBe(problems);
    expect(cachedProblems(other)).toBeUndefined();
  });
});
