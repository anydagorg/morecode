import fc from "fast-check";
import { describe, expect, test } from "vitest";
import type { Schemas } from "../api/client";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
import { saveBlind } from "../blind";
import { nameMatcher, nameOf } from "../screens/problems/filters";
import {
  cachedProblems,
  cachedTopics,
  isJumpKey,
  jumpLessons,
  jumpPractice,
  jumpResults,
  jumpSectionLessons,
  MAX_LESSONS,
  MAX_PRACTICE,
  MAX_RESULTS,
  rememberProblems,
  rememberTopics,
} from "./jump";

type Problem = Schemas["ProblemSummary"];
type Topic = Schemas["PathItem"];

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

/** A topic of the path whose lesson has these pages; the first is the overview when `overview`. */
const topic = (
  name: string,
  pages: readonly string[],
  { overview = true, state = "not_started" }: { overview?: boolean; state?: Topic["state"] } = {},
): Topic => ({
  number: 1,
  slug: name.toLowerCase().replace(/\W+/g, "-"),
  name,
  group: null,
  builds_on: [],
  lesson: {
    minutes: pages.length * 3,
    read: false,
    parts: pages.map((title, at) => ({
      // Unique within the topic, as the catalog's slugs are: the position makes it so.
      slug: `${title.toLowerCase().replace(/\W+/g, "-")}${at > 0 && pages.indexOf(title) !== at ? `-${at}` : ""}`,
      title,
      overview: overview && at === 0,
      minutes: 3,
      read: false,
      read_at: null,
    })),
  },
  problems: [],
  solved: 0,
  total: 0,
  cards: 0,
  known: 0,
  due: 0,
  state,
});

const WINDOW = topic("Sliding Window", ["Sliding Window", "Fixed window", "Window with a deque"]);

describe("the jump box's lessons", () => {
  test("a topic's lesson and its parts, in the path's order, with where each one opens", () => {
    const topics = [topic("Two Pointers", ["Two Pointers"]), WINDOW];
    const hits = jumpLessons(topics, "window");
    expect(hits.map((hit) => [hit.kind, hit.title, hit.to])).toEqual([
      ["lesson", "Sliding Window", "/learn/sliding-window"],
      ["part", "Fixed window", "/learn/sliding-window/fixed-window"],
      ["part", "Window with a deque", "/learn/sliding-window/window-with-a-deque"],
    ]);
    expect(hits.map((hit) => hit.topic)).toEqual([
      "Sliding Window",
      "Sliding Window",
      "Sliding Window",
    ]);
    expect(hits[0]?.minutes).toBe(9);
    expect(hits[1]?.minutes).toBe(3);
  });

  test("the overview is its topic's own row, not a part, and a lesson with no page is not offered", () => {
    expect(jumpLessons([WINDOW], "sliding").map((hit) => hit.kind)).toEqual(["lesson"]);
    expect(jumpLessons([topic("Heap", [])], "heap")).toEqual([]);
  });

  test("a topic whose first page is no overview opens at the lesson's own address", () => {
    const loose = topic("Bit Tricks", ["Masks"], { overview: false });
    expect(jumpLessons([loose], "masks")).toMatchObject([
      { kind: "part", title: "Masks", to: "/learn/bit-tricks" },
    ]);
  });

  test("the dot is the topic's state, and a part's whether it is read", () => {
    const [lesson, part] = jumpLessons(
      [
        {
          ...WINDOW,
          state: "in_progress",
          lesson: {
            ...WINDOW.lesson,
            parts: WINDOW.lesson.parts.map((one, at) => ({ ...one, read: at === 1 })),
          },
        },
      ],
      "window",
    );
    expect(lesson?.status).toBe("progress");
    expect(part?.status).toBe("done");
  });

  test("nothing typed gives no lesson, so the first row is the first problem", () => {
    expect(jumpLessons([WINDOW], "")).toEqual([]);
    expect(jumpLessons([WINDOW], "  ")).toEqual([]);
  });

  test("an exact name comes first, then word starts, then text inside", () => {
    const topics = [
      topic("Windowing", ["Windowing"]),
      topic("Sliding Window", ["Sliding Window"]),
      topic("Stack", ["Stack", "Shadow window"]),
    ];
    expect(jumpLessons(topics, "window").map((hit) => hit.title)).toEqual([
      "Windowing",
      "Sliding Window",
      "Shadow window",
    ]);
    expect(jumpLessons(topics, "sliding window").map((hit) => hit.title)).toEqual([
      "Sliding Window",
    ]);
  });

  test("keeps at most five", () => {
    const topics = Array.from({ length: 12 }, (_, at) => topic(`Window ${at}`, [`Window ${at}`]));
    expect(jumpLessons(topics, "window")).toHaveLength(MAX_LESSONS);
  });

  test("for any path and query: every hit matches the list's name rule, none twice, at most five", () => {
    const word = fc.constantFrom("Window", "Sliding", "Deque", "Stack", "Café", "x", "Heap");
    const title = fc.array(word, { minLength: 1, maxLength: 3 }).map((words) => words.join(" "));
    const topics = fc
      .array(
        fc.record({
          name: title,
          pages: fc.array(title, { maxLength: 4 }),
          overview: fc.boolean(),
        }),
        { maxLength: 10 },
      )
      .map((list) =>
        list.map((one, at) => ({ ...topic(`${one.name} ${at}`, one.pages, one), slug: `t-${at}` })),
      );
    const query = fc.oneof(
      title,
      word.map((one) => one.slice(0, 2)),
      fc.string({ maxLength: 5 }),
    );
    fc.assert(
      fc.property(topics, query, (path, asked) => {
        const hits = jumpLessons(path, asked);
        expect(hits.length).toBeLessThanOrEqual(MAX_LESSONS);
        expect(new Set(hits.map((hit) => hit.key)).size).toBe(hits.length);
        if (asked.trim() === "") expect(hits).toEqual([]);
        for (const hit of hits) {
          expect(nameMatcher(asked.trim().replace(/\s+/g, " "))("", nameOf(hit.title))).toBe(true);
          // Every hit is a topic with a page, or a page of the topic that is not its overview.
          const [, slug, page] = /^(?:lesson|part):([^/]+)\/?(.*)$/.exec(hit.key) ?? [];
          const owner = path.find((one) => one.slug === slug);
          expect(owner?.lesson.parts.length).toBeGreaterThan(0);
          if (hit.kind === "part") {
            expect(owner?.lesson.parts.find((part) => part.slug === page)?.overview).toBe(false);
          }
        }
      }),
      { numRuns: 300 },
    );
  });
});

describe("the topics the jump box remembers", () => {
  test("are kept per API client", () => {
    const api = createApi({ baseUrl: "http://mock", fetch: async () => new Response() });
    const other = createApi({ baseUrl: "http://mock", fetch: async () => new Response() });
    expect(cachedTopics(api)).toBeUndefined();
    rememberTopics(api, [WINDOW]);
    expect(cachedTopics(api)).toEqual([WINDOW]);
    expect(cachedTopics(other)).toBeUndefined();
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

describe("the jump box with sections (S15)", () => {
  const CACHING = topic("Caching", ["Caching", "Eviction"]);
  const deck = (name: string, over: Partial<Schemas["DeckState"]> = {}): Schemas["DeckState"] => ({
    subject: "system-design",
    topic: name.toLowerCase(),
    name,
    group: null,
    cards: 5,
    known: 0,
    due: 0,
    new: 5,
    mastered: 0,
    answered_at: null,
    due_day: null,
    due_days: null,
    parts: [],
    ...over,
  });
  const quiz = (
    title: string,
    over: Partial<Schemas["QuizSummary"]> = {},
  ): Schemas["QuizSummary"] => ({
    slug: title.toLowerCase().replaceAll(" ", "-"),
    title,
    pack: "system-design",
    subject: "system-design",
    topic: "Caching",
    question_count: 10,
    part: null,
    pass_percent: 80,
    attempts: 0,
    passed: false,
    best: null,
    ...over,
  });
  const names = (subject: string) => (subject === "algorithms" ? "Algorithms" : "System design");

  test("both paths' lessons are ranked as one, each saying its section and opening in it", () => {
    const hits = jumpSectionLessons(
      [
        { subject: "algorithms", name: "Algorithms", topics: [WINDOW] },
        { subject: "system-design", name: "System design", topics: [CACHING] },
      ],
      "e",
    );
    expect(hits.find((hit) => hit.title === "Eviction")).toMatchObject({
      kind: "part",
      section: "System design",
      to: "/sd/learn/caching/eviction",
    });
    const caching = jumpSectionLessons(
      [{ subject: "system-design", name: "System design", topics: [CACHING] }],
      "caching",
    );
    expect(caching.map((hit) => [hit.title, hit.to, hit.section])).toEqual([
      ["Caching", "/sd/learn/caching", "System design"],
    ]);
    // With one subject the rows say no section, as before.
    expect(jumpLessons([WINDOW], "sliding")[0]?.section).toBeUndefined();
  });

  test("decks and quizzes match by name: a deck opens its due cards, or every card when none is due", () => {
    const decks = [deck("Caching", { due: 3, known: 2, new: 0 }), deck("Partitioning")];
    const quizzes = [
      quiz("Choosing a cache", {
        attempts: 1,
        best: { score: 7, questions: 10, passed: false, taken_at: 0 },
      }),
    ];
    const hits = jumpPractice(decks, quizzes, "cach", names);
    expect(hits.map((hit) => [hit.kind, hit.title, hit.detail, hit.to, hit.status])).toEqual([
      ["deck", "Caching", "flashcards · 3 due", "/study/system-design/caching", "progress"],
      ["quiz", "Choosing a cache", "quiz · best 7 of 10", "/quiz/choosing-a-cache", "progress"],
    ]);
    expect(jumpPractice(decks, quizzes, "partition", names)[0]).toMatchObject({
      detail: "flashcards · 5 cards",
      to: "/study/system-design/partitioning?all=1",
      status: "todo",
    });
    expect(jumpPractice(decks, quizzes, " ", names)).toEqual([]);
    const many = Array.from({ length: 9 }, (_, at) => deck(`Cache ${at}`));
    expect(jumpPractice(many, [], "cache", names)).toHaveLength(MAX_PRACTICE);
  });
});
