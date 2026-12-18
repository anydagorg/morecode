import fc from "fast-check";
import { describe, expect, test } from "vitest";
import type { Schemas } from "../api/client";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
import { saveBlind } from "../blind";
import { nameMatcher, nameOf } from "../screens/problems/filters";
import { cachedProblems, isJumpKey, jumpResults, MAX_RESULTS, rememberProblems } from "./jump";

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

/** The words of a name, without case or accents, as a person reads them. */
const plainWords = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^\p{Alphabetic}\p{N}]+/u)
    .filter(Boolean);

/**
 * The list's own search, by name alone (no slug), with the spaces typed taken as one: what the jump
 * box may show at all.
 */
const matchesName = (problem: Problem, query: string) =>
  nameMatcher(query.trim().replace(/\s+/g, " "))("", nameOf(problem.title));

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

  test("for any list and query: the list's name matches, exact names then word starts first, at most eight", () => {
    const names = ["Sum", "Two Sum", "3Sum", "Subarray Sum Equals K", "Café", "Longest Substring"];
    const word = fc.constantFrom(
      ...names.flatMap((name) => name.split(" ")),
      "café",
      "CAFE",
      "length",
      "x",
      "-",
    );
    const title = fc.array(word, { minLength: 1, maxLength: 4 }).map((words) => words.join(" "));
    const problems = fc
      .array(title, { maxLength: 25 })
      .map((titles) => titles.map((one, at) => problem(`p-${at}`, one)));
    // Typed queries are mostly parts of those names, so every group gets used.
    const query = fc.oneof(
      title,
      word.map((one) => one.slice(0, 2)),
      word.map((one) => one.slice(1)),
      fc.string({ maxLength: 6 }),
    );

    fc.assert(
      fc.property(problems, query, (list, asked) => {
        const results = jumpResults(list, asked);
        const slugs = results.map((one) => one.slug);
        const typed = plainWords(asked);
        const exact = (one: Problem) =>
          one.title.toLowerCase() === asked.trim().replace(/\s+/g, " ").toLowerCase();
        const starts = (one: Problem) =>
          typed.length > 0 &&
          typed.every((token) => plainWords(one.title).some((word) => word.startsWith(token)));
        const group = (one: Problem) => (exact(one) ? 0 : starts(one) ? 1 : 2);

        // At most eight, none twice, every one from the list.
        expect(results.length).toBeLessThanOrEqual(MAX_RESULTS);
        expect(new Set(slugs).size).toBe(slugs.length);
        // Exactly as many as the list's search finds by name, up to eight.
        const all = list.filter((one) => asked.trim() === "" || matchesName(one, asked));
        expect(results.length).toBe(Math.min(all.length, MAX_RESULTS));
        for (const one of results) expect(all).toContain(one);
        // Exact names, then word starts, then the rest; the server's order within each.
        const groups = results.map(group);
        expect(groups).toEqual([...groups].sort((a, b) => a - b));
        for (let at = 1; at < results.length; at++) {
          const [before, after] = [results[at - 1] as Problem, results[at] as Problem];
          if (group(before) === group(after)) {
            expect(list.indexOf(before)).toBeLessThan(list.indexOf(after));
          }
        }
        // Nothing left out ranks before something kept.
        const last = groups.at(-1);
        if (last !== undefined && results.length === MAX_RESULTS) {
          for (const one of all) {
            if (!results.includes(one)) expect(group(one)).toBeGreaterThanOrEqual(last);
          }
        }
      }),
      { numRuns: 300 },
    );
  });

  test("the problem left half done comes first when it matches, and the rest keep their order", () => {
    const word = fc.constantFrom("two", "sum", "window", "tree", "path", "max", "k");
    const title = fc.array(word, { minLength: 1, maxLength: 3 }).map((words) => words.join(" "));
    const problems = fc
      .array(title, { minLength: 1, maxLength: 25 })
      .map((titles) => titles.map((one, at) => problem(`p-${at}`, one)));
    const query = fc.oneof(
      fc.constant(""),
      word,
      word.map((one) => one.slice(0, 2)),
    );
    fc.assert(
      fc.property(problems, query, fc.nat(), (list, asked, pick) => {
        const half = list[pick % list.length] as Problem;
        const plain = jumpResults(list, asked);
        const results = jumpResults(list, asked, half.slug);
        const slugs = results.map((one) => one.slug);
        expect(results.length).toBe(plain.length);
        expect(new Set(slugs).size).toBe(slugs.length);
        const matches = asked.trim() === "" || matchesName(half, asked);
        if (matches) {
          // First, even when it would have been past the eighth.
          expect(slugs[0]).toBe(half.slug);
        } else {
          expect(slugs).not.toContain(half.slug);
        }
        // The others in the order they had without it.
        const others = slugs.filter((slug) => slug !== half.slug);
        const before = plain.map((one) => one.slug).filter((slug) => slug !== half.slug);
        expect(others).toEqual(before.slice(0, others.length));
        // A slug that is not in the list changes nothing.
        expect(jumpResults(list, asked, "nowhere")).toEqual(plain);
      }),
      { numRuns: 300 },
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

  test("are dropped when the hidden topics are switched, so no topic shows before a fresh read", async () => {
    const mock = createMockApi();
    const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
    rememberProblems(api, [problem("two-sum", "Two Sum")]);
    await saveBlind(api, true);
    expect(cachedProblems(api)).toBeUndefined();
    rememberProblems(api, [problem("two-sum", "Two Sum")]);
    await saveBlind(api, false);
    expect(cachedProblems(api)).toBeUndefined();
  });
});

describe("the key that opens the jump box", () => {
  const key = (init: KeyboardEventInit) => new KeyboardEvent("keydown", init);
  test("is Ctrl K or Cmd K, with no other modifier", () => {
    expect(isJumpKey(key({ key: "k", ctrlKey: true }))).toBe(true);
    expect(isJumpKey(key({ key: "K", metaKey: true }))).toBe(true);
    expect(isJumpKey(key({ key: "k" }))).toBe(false);
    expect(isJumpKey(key({ key: "k", ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(isJumpKey(key({ key: "k", ctrlKey: true, altKey: true }))).toBe(false);
    expect(isJumpKey(key({ key: "k", ctrlKey: true, isComposing: true }))).toBe(false);
    expect(isJumpKey(key({ key: "j", ctrlKey: true }))).toBe(false);
  });
});
