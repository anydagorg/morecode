import fc from "fast-check";
import { expect, test } from "vitest";
import type { Schemas } from "../../api/client";
import {
  DIFFICULTIES,
  type Difficulty,
  type Filters,
  filterParams,
  index,
  inListOrder,
  NO_FILTERS,
  parseFilters,
  STATUS_FILTERS,
  type Status,
  type StatusFilter,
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
const status = fc.constantFrom<Status[]>("solved", "attempted", "todo");
const statusFilter = fc.constantFrom(...(Object.keys(STATUS_FILTERS) as StatusFilter[]));
const topic = fc.constantFrom("Trees", "Stack", "Arrays & Hashing");

const filters: fc.Arbitrary<Filters> = fc.record({
  set: fc.constantFrom("", "blind-75", "my-1", "my sets & more"),
  text: fc.oneof(fc.constant(""), fc.string()),
  difficulties: fc
    .subarray(Object.keys(DIFFICULTIES) as Difficulty[])
    .map((d) => d as readonly Difficulty[]),
  topic: fc.oneof(fc.constant(""), topic),
  status: fc.oneof(fc.constant("" as const), statusFilter),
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

test("the statuses earlier addresses wrote still filter, and the one that moved to Review does not", () => {
  const status = (text: string) => parseFilters(new URLSearchParams(text)).status;
  expect(status("status=todo")).toBe("unsolved");
  expect(status("status=attempted")).toBe("unsolved");
  expect(status("status=unsolved")).toBe("unsolved");
  expect(status("status=solved")).toBe("solved");
  expect(status("status=review")).toBe("");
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
        (f.status === "" || (f.status === "solved") === (p.status === "solved")) &&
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
  const slugs = (shown: readonly Problem[], members: ReadonlySet<string> | null, hidden: boolean) =>
    inListOrder(shown.map(index), members, hidden).map((entry) => entry.problem.slug);
  expect(slugs(list, null, false)).toEqual(list.map((p) => p.slug));
  const solved = list.map((p, i): Problem => ({ ...p, status: i % 2 ? "solved" : "todo" }));
  expect(slugs(solved, null, true)).toEqual(slugs(list, null, true));
  // The server's test asks for the same (`crates/morecode-core/tests/catalog.rs`).
  fc.assert(
    fc.property(fc.shuffledSubarray(list, { minLength: list.length }), (shuffled) => {
      const every = new Set(shuffled.map((p) => p.slug));
      expect(slugs(shuffled, null, true)).toEqual(["c", "f", "d", "e", "b", "a"]);
      expect(slugs(list, every, true)).toEqual(["c", "f", "d", "e", "b", "a"]);
      expect(slugs(shuffled, every, false)).toEqual(shuffled.map((p) => p.slug));
    }),
  );
});

test("the list keeps the order it was given, narrowed to a set, and is easiest first while topics are hidden", () => {
  const list = [
    problem("b", "Apple", { difficulty: "hard" }),
    problem("e", "same title"),
    problem("d", "Same Title"),
    problem("c", "apple"),
    problem("a", "Árbol", { difficulty: "hard" }),
    problem("f", "Banana"),
  ];
  const slugs = (members: ReadonlySet<string> | null, hidden: boolean) =>
    inListOrder(list.map(index), members, hidden).map((entry) => entry.problem.slug);
  expect(slugs(null, false)).toEqual(["b", "e", "d", "c", "a", "f"]);
  expect(slugs(new Set(["f", "b", "zzz", "c"]), false)).toEqual(["b", "c", "f"]);
  expect(slugs(null, true)).toEqual(["c", "f", "d", "e", "b", "a"]);
  fc.assert(
    fc.property(fc.subarray(list.map((p) => p.slug)), (own) => {
      const members = new Set(own);
      const narrowed = slugs(members, false);
      // In the list's order, and exactly the members.
      expect(narrowed).toEqual(slugs(null, false).filter((slug) => members.has(slug)));
      // Hiding changes the order and nothing else.
      expect([...slugs(members, true)].sort()).toEqual([...narrowed].sort());
    }),
  );
});
