import fc from "fast-check";
import { expect, test } from "vitest";
import type { Schemas } from "../../api/client";
import {
  DIFFICULTIES,
  type Difficulty,
  type Filters,
  filterParams,
  index,
  inSet,
  NO_FILTERS,
  parseFilters,
  STATUSES,
  type Status,
  search,
} from "./filters";

type Problem = Schemas["ProblemSummary"];

const problem = (slug: string, title: string, more: Partial<Problem> = {}): Problem => ({
  slug,
  pack: "starter",
  title,
  difficulty: "easy",
  topics: [],
  topics_hidden: false,
  status: "todo",
  starred: false,
  best_runtime_ns: null,
  ...more,
});

const found = (list: Problem[], filters: Partial<Filters>) =>
  search(list.map(index), { ...NO_FILTERS, ...filters }).map((p) => p.slug);

test("text finds what the server's search finds", () => {
  const list = [
    problem("two-sum", "Two Sum"),
    problem("longest-substring", "Longest Substring Without Repeating Characters"),
    problem("cafe", "Café (Médian)"),
  ];
  const find = (text: string) => found(list, { text });
  expect(find("  ")).toEqual(["two-sum", "longest-substring", "cafe"]);
  expect(find("WO SU")).toEqual(["two-sum"]); // a part of the title
  expect(find("longest-sub")).toEqual(["longest-substring"]); // a part of the slug
  expect(find("sub long rep")).toEqual(["longest-substring"]); // starts of words, any order
  expect(find("median cafe")).toEqual(["cafe"]); // without accents
  expect(find("um tw")).toEqual([]); // the middle of a word is not its start
  expect(find("((")).toEqual([]); // no word, and no title holds it
});

const difficulty = fc.constantFrom(...(Object.keys(DIFFICULTIES) as Difficulty[]));
const status = fc.constantFrom(...(Object.keys(STATUSES) as Status[]));
const topic = fc.constantFrom("Trees", "Stack", "Arrays & Hashing");

const filters: fc.Arbitrary<Filters> = fc.record({
  set: fc.constantFrom("", "blind-75", "my-1", "my sets & more"),
  text: fc.oneof(fc.constant(""), fc.string()),
  difficulties: fc
    .subarray(Object.keys(DIFFICULTIES) as Difficulty[])
    .map((d) => d as readonly Difficulty[]),
  topic: fc.oneof(fc.constant(""), topic),
  status: fc.oneof(fc.constant("" as const), status),
  starred: fc.boolean(),
});

test("the URL keeps every filter", () => {
  fc.assert(
    fc.property(filters, (f) => {
      const written = new URLSearchParams(filterParams(f).toString());
      expect(parseFilters(written)).toEqual(f);
    }),
  );
});

test("a URL with values nobody offers filters nothing by them", () => {
  const params = new URLSearchParams("difficulty=brutal&status=toString&starred=1");
  expect(parseFilters(params)).toEqual(NO_FILTERS);
});

test("a search returns exactly what passes every filter, in the list's order", () => {
  const problems = fc.uniqueArray(
    fc.record({
      slug: fc.stringMatching(/^[a-z]{3,8}$/),
      difficulty,
      status,
      starred: fc.boolean(),
      topics: fc.uniqueArray(topic),
    }),
    { selector: (p) => p.slug },
  );
  fc.assert(
    fc.property(problems, filters, (generated, f) => {
      const list = generated.map((p) => problem(p.slug, p.slug.toUpperCase(), p));
      const passes = (p: Problem) =>
        (f.difficulties.length === 0 || f.difficulties.includes(p.difficulty)) &&
        (!f.topic || p.topics.includes(f.topic)) &&
        (!f.status || p.status === f.status) &&
        (!f.starred || p.starred);
      expect(found(list, { ...f, text: "" })).toEqual(list.filter(passes).map((p) => p.slug));
    }),
  );
});

test("while topics are hidden, the easiest is first, then by title, whatever the pack's order", () => {
  const list = [
    problem("b", "Apple", { difficulty: "hard" }),
    problem("e", "same title"),
    problem("d", "Same Title"),
    problem("c", "apple"),
    problem("a", "Árbol", { difficulty: "hard" }),
    problem("f", "Banana"),
  ];
  const slugs = (shown: readonly Problem[], of: readonly string[] | null, hidden: boolean) =>
    inSet(shown.map(index), of, hidden).map((entry) => entry.problem.slug);
  expect(slugs(list, null, false)).toEqual(list.map((p) => p.slug));
  const solved = list.map((p, i): Problem => ({ ...p, status: i % 2 ? "solved" : "todo" }));
  expect(slugs(solved, null, true)).toEqual(slugs(list, null, true));
  // The server's test asks for the same (`crates/morecode-core/tests/catalog.rs`).
  fc.assert(
    fc.property(fc.shuffledSubarray(list, { minLength: list.length }), (shuffled) => {
      const own = shuffled.map((p) => p.slug);
      expect(slugs(shuffled, null, true)).toEqual(["c", "f", "d", "e", "b", "a"]);
      expect(slugs(list, own, true)).toEqual(["c", "f", "d", "e", "b", "a"]);
      expect(slugs(list, own, false)).toEqual(own);
    }),
  );
});
