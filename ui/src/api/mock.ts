/*
 * The API without a server: a `fetch` for `createApi`, used by tests and by `npm run dev:mock`.
 * A screen that needs a route adds it here (or per test with `on`), typed by the schema.
 */
import { index, inListOrder } from "../screens/problems/filters";
import { PRIMARIES, type Primary } from "../theme/primary";
import type { Fetch, Schemas } from "./client";
import { mockCards } from "./mockCards";
import { type MockDeckProgress, mockDeck, SYSTEM_DESIGN_DECKS } from "./mockDecks";
import { mockHome } from "./mockHome";
import {
  DATA_ENGINEERING_SMALL,
  deckName,
  type MockPack,
  type MockPacks,
  SUBJECT_NAMES,
  SYSTEM_DESIGN_SMALL,
} from "./mockPacks";
import { mockQuizzes, sampleQuizzes } from "./mockQuizzes";
import { type MockReview, mockMastered, mockReview, mockReviews, TODAY } from "./mockReviews";
import { visuals } from "./mockVisuals";

export type MockHandler = (
  request: Request,
  params: Record<string, string>,
) => Response | Promise<Response>;

export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

export function refuse(status: number, code: string, message: string): Response {
  return json({ code, message } satisfies Schemas["Error"], status);
}

/** A finished event stream; each `data` is sent as JSON. */
export function eventStream(events: readonly { event?: string; data: unknown }[]): Response {
  const text = events
    .map(
      ({ event, data }) => `${event ? `event: ${event}\n` : ""}data: ${JSON.stringify(data)}\n\n`,
    )
    .join("");
  return new Response(text, { headers: { "content-type": "text/event-stream" } });
}

/** A problem as the mock keeps it: whether its topics are hidden is said as it is answered. */
export type MockProblem = Omit<Schemas["ProblemSummary"], "topics_hidden">;

function problems(): MockProblem[] {
  return [
    {
      slug: "two-sum",
      pack: "starter",
      title: "Two Sum",
      difficulty: "easy",
      topics: ["Arrays & Hashing"],
      status: "solved",
      starred: false,
      best_runtime_ns: 1_200_000,
    },
    {
      slug: "longest-substring",
      pack: "starter",
      title: "Longest Substring Without Repeating Characters",
      difficulty: "medium",
      topics: ["Sliding Window"],
      status: "attempted",
      starred: true,
      best_runtime_ns: null,
    },
    {
      slug: "merge-k-sorted-lists",
      pack: "starter",
      title: "Merge k Sorted Lists",
      difficulty: "hard",
      topics: ["Linked List"],
      status: "todo",
      starred: false,
      best_runtime_ns: null,
    },
  ];
}

function details(summary: Schemas["ProblemSummary"], method: string): Schemas["ProblemDetail"] {
  return {
    ...summary,
    signature: {
      class: "Solution",
      method,
      params: [{ name: "s", type: "str" }],
      returns: "int",
    },
    design: null,
    round_trip: null,
    checker: { kind: "exact" },
    limits: { time_factor: 50, memory_mb: 256, extra_memory_mb: 100 },
    video: "https://example.org/videos/walkthrough",
    statement: `Solve **${summary.title}**.\n\n## Constraints\n\n- \`0 <= len(s) <= 5 * 10^4\``,
    hints: ["Think of a window.", "Slide it along."],
    solution: "## Sliding window\n\nGrow the window one character at a time.",
    starter: `class Solution:\n    def ${method}(self, s: str) -> int:\n        pass\n`,
    examples: [
      { number: 1, args: ["abcabcbb"], expected: 3 },
      { number: 2, args: ["abba"], expected: 2 },
    ],
    // The examples and the case a Submit adds to them (`HIDDEN_CASE`).
    case_count: 3,
    images: {},
    wiki: [],
  };
}

/** A set as the mock keeps it: a pack's, read-only. */
export interface MockSet {
  id: string;
  pack: string;
  title: string;
  description: string;
  sections: { title: string | null; problems: string[] }[];
}

function sets(): MockSet[] {
  return [
    {
      id: "blind-75",
      pack: "starter",
      title: "Blind 75",
      description: "The 75 problems most interviews draw from.",
      sections: [
        { title: "Arrays & Hashing", problems: ["two-sum"] },
        { title: "Linked List", problems: ["merge-k-sorted-lists"] },
        { title: "Sliding Window", problems: ["longest-substring"] },
      ],
    },
  ];
}

/**
 * `npm run dev:mock` opens with a full history; `?progress=empty`, `?progress=single` and
 * `?progress=stress` before the `#` pick the others. A test starts with the three problems and an
 * empty history unless it asks for a preset.
 */
const SEED_HISTORY = import.meta.env.MODE === "mock";

export type DemoProgress = "full" | "empty" | "single" | "stress";

const DEMO_PROBLEMS: readonly {
  slug: string;
  title: string;
  difficulty: Schemas["Difficulty"];
  topics: string[];
}[] = [
  { slug: "two-sum", title: "Two Sum", difficulty: "easy", topics: ["Arrays & Hashing"] },
  {
    slug: "group-anagrams",
    title: "Group Anagrams",
    difficulty: "medium",
    topics: ["Arrays & Hashing"],
  },
  { slug: "sort-colors", title: "Sort Colors", difficulty: "medium", topics: ["Arrays & Hashing"] },
  { slug: "3sum", title: "3Sum", difficulty: "medium", topics: ["Two Pointers"] },
  {
    slug: "trapping-rain-water",
    title: "Trapping Rain Water",
    difficulty: "hard",
    topics: ["Two Pointers"],
  },
  { slug: "valid-parentheses", title: "Valid Parentheses", difficulty: "easy", topics: ["Stack"] },
  { slug: "min-stack", title: "Min Stack", difficulty: "medium", topics: ["Stack"] },
  {
    slug: "longest-substring",
    title: "Longest Substring Without Repeating Characters",
    difficulty: "medium",
    topics: ["Sliding Window"],
  },
  {
    slug: "longest-repeating-character-replacement",
    title: "Longest Repeating Character Replacement",
    difficulty: "medium",
    topics: ["Sliding Window"],
  },
  {
    slug: "minimum-window-substring",
    title: "Minimum Window Substring",
    difficulty: "hard",
    topics: ["Sliding Window"],
  },
  {
    slug: "sliding-window-maximum",
    title: "Sliding Window Maximum",
    difficulty: "hard",
    topics: ["Sliding Window"],
  },
  {
    slug: "merge-k-sorted-lists",
    title: "Merge k Sorted Lists",
    difficulty: "hard",
    topics: ["Linked List"],
  },
  {
    slug: "reverse-linked-list",
    title: "Reverse Linked List",
    difficulty: "easy",
    topics: ["Linked List"],
  },
  {
    slug: "linked-list-cycle",
    title: "Linked List Cycle",
    difficulty: "easy",
    topics: ["Linked List"],
  },
  {
    slug: "maximum-depth-of-binary-tree",
    title: "Maximum Depth of Binary Tree",
    difficulty: "easy",
    topics: ["Trees"],
  },
  {
    slug: "validate-binary-search-tree",
    title: "Validate Binary Search Tree",
    difficulty: "medium",
    topics: ["Trees"],
  },
  {
    slug: "binary-tree-level-order-traversal",
    title: "Binary Tree Level Order Traversal",
    difficulty: "medium",
    topics: ["Trees"],
  },
  {
    slug: "number-of-islands",
    title: "Number of Islands",
    difficulty: "medium",
    topics: ["Graphs"],
  },
  { slug: "clone-graph", title: "Clone Graph", difficulty: "medium", topics: ["Graphs"] },
  { slug: "course-schedule", title: "Course Schedule", difficulty: "medium", topics: ["Graphs"] },
];

interface DemoSubmission {
  readonly slug: string;
  readonly daysAgo: number;
  readonly hour: number;
  readonly minute?: number;
  /** The solve's time; without one, the submission was a wrong answer. `null` is a solve not timed. */
  readonly seconds?: number | null;
  readonly mode?: "run";
}

/** The full history: solves spread over the 12 weeks, reviews, failed first tries and timed solves. */
const FULL_HISTORY: readonly DemoSubmission[] = [
  { slug: "two-sum", daysAgo: 60, hour: 9, seconds: 754 },
  { slug: "two-sum", daysAgo: 20, hour: 11, seconds: 600 },
  { slug: "two-sum", daysAgo: 2, hour: 8 },
  { slug: "longest-substring", daysAgo: 55, hour: 10 },
  { slug: "longest-substring", daysAgo: 54, hour: 10, seconds: 1500 },
  { slug: "longest-substring", daysAgo: 33, hour: 21, seconds: 1200 },
  { slug: "longest-substring", daysAgo: 0, hour: 0, mode: "run" },
  { slug: "longest-repeating-character-replacement", daysAgo: 52, hour: 14, seconds: 900 },
  { slug: "longest-repeating-character-replacement", daysAgo: 31, hour: 20, seconds: 1100 },
  { slug: "minimum-window-substring", daysAgo: 48, hour: 8, seconds: 2400 },
  { slug: "minimum-window-substring", daysAgo: 19, hour: 19, seconds: 1800 },
  { slug: "number-of-islands", daysAgo: 50, hour: 16, seconds: 1200 },
  { slug: "number-of-islands", daysAgo: 15, hour: 11, seconds: 1000 },
  { slug: "clone-graph", daysAgo: 49, hour: 10 },
  { slug: "clone-graph", daysAgo: 47, hour: 15, seconds: 1800 },
  { slug: "clone-graph", daysAgo: 14, hour: 18, seconds: 1600 },
  { slug: "course-schedule", daysAgo: 45, hour: 9, seconds: 900 },
  { slug: "course-schedule", daysAgo: 12, hour: 13, seconds: 800 },
  { slug: "merge-k-sorted-lists", daysAgo: 44, hour: 10 },
  { slug: "merge-k-sorted-lists", daysAgo: 43, hour: 12, seconds: 1000 },
  { slug: "merge-k-sorted-lists", daysAgo: 10, hour: 17, seconds: 900 },
  { slug: "reverse-linked-list", daysAgo: 42, hour: 10, seconds: 600 },
  { slug: "reverse-linked-list", daysAgo: 8, hour: 9, seconds: 500 },
  { slug: "linked-list-cycle", daysAgo: 41, hour: 15, seconds: 1200 },
  { slug: "linked-list-cycle", daysAgo: 7, hour: 8, seconds: 1100 },
  { slug: "maximum-depth-of-binary-tree", daysAgo: 40, hour: 11, seconds: 420 },
  { slug: "maximum-depth-of-binary-tree", daysAgo: 6, hour: 16, seconds: 380 },
  { slug: "binary-tree-level-order-traversal", daysAgo: 38, hour: 14, seconds: 780 },
  { slug: "valid-parentheses", daysAgo: 36, hour: 9, seconds: 300 },
  { slug: "valid-parentheses", daysAgo: 1, hour: 8, seconds: 485 },
  { slug: "group-anagrams", daysAgo: 35, hour: 10, seconds: 900 },
  { slug: "group-anagrams", daysAgo: 1, hour: 17, seconds: 720 },
];

function stamp(now: number, daysAgo: number, hour = 10, minute = 0): number {
  const date = new Date(now);
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hour, minute, 0, 0);
  return date.getTime();
}

/** Two Sum has real code, so putting an old submission's code back can be tried. */
const TWO_SUM_CODE =
  "class Solution:\n    def twoSum(self, nums: list[int], target: int) -> list[int]:\n" +
  "        seen = {}\n        for i, n in enumerate(nums):\n" +
  "            if target - n in seen:\n                return [seen[target - n], i]\n" +
  "            seen[n] = i\n        return []\n";

/** The stored submissions, newest first as the history keeps them. */
function demoSubmissions(
  specs: readonly DemoSubmission[],
  now: number,
): Schemas["SubmissionDetail"][] {
  return specs
    .map((spec) => ({ ...spec, created_at: stamp(now, spec.daysAgo, spec.hour, spec.minute) }))
    .sort((a, b) => a.created_at - b.created_at)
    .map(({ slug, mode, seconds, created_at }, at): Schemas["SubmissionDetail"] => {
      const solved = seconds !== undefined;
      return {
        id: at + 1,
        slug,
        language: "python",
        mode: mode ?? "submit",
        code: slug === "two-sum" ? TWO_SUM_CODE : "class Solution:\n    pass\n",
        verdict: solved ? "accepted" : "wrong_answer",
        passed: solved ? 3 : 1,
        total: 3,
        runtime_ns: 1_200_000,
        memory_kb: 12_800,
        ref_ratio: solved ? 1.25 : null,
        error: null,
        solve_time_seconds: seconds ?? null,
        created_at,
        cases: [],
      };
    })
    .reverse();
}

function statusesOf(
  submissions: readonly Schemas["SubmissionDetail"][],
): Map<string, Schemas["Status"]> {
  const status = new Map<string, Schemas["Status"]>();
  for (const { slug, mode, verdict } of submissions) {
    if (mode === "submit" && verdict === "accepted") status.set(slug, "solved");
    else if (!status.has(slug)) status.set(slug, "attempted");
  }
  return status;
}

function demoProblems(
  base: readonly {
    slug: string;
    title: string;
    difficulty: Schemas["Difficulty"];
    topics: string[];
  }[],
  status: ReadonlyMap<string, Schemas["Status"]>,
): MockProblem[] {
  return base.map((one) => ({
    ...one,
    pack: "starter",
    status: status.get(one.slug) ?? "todo",
    starred: false,
    best_runtime_ns: status.get(one.slug) === "solved" ? 1_200_000 : null,
  }));
}

function demoData(
  preset: DemoProgress,
  now: number,
): { problems: MockProblem[]; submissions: Schemas["SubmissionDetail"][] } {
  if (preset === "stress") {
    const longName = "Dynamic Programming Over Very Long Sequences And Intervals";
    const base = [
      ...Array.from({ length: 40 }, (_, at) => ({
        slug: `stress-${at + 1}`,
        title: `Stress Problem ${at + 1}`,
        difficulty: (["easy", "medium", "hard"] as const)[at % 3] ?? "easy",
        topics: [longName],
      })),
      ...Array.from({ length: 4 }, (_, at) => ({
        slug: `graph-${at + 1}`,
        title: `Graph Problem ${at + 1}`,
        difficulty: "medium" as const,
        topics: ["Graphs"],
      })),
    ];
    const submissions = demoSubmissions(
      base.map(({ slug }, at) =>
        at < 40
          ? { slug, daysAgo: 14, hour: 10, seconds: 600 + at * 10 }
          : { slug, daysAgo: 30, hour: 10, seconds: null },
      ),
      now,
    );
    return { problems: demoProblems(base, statusesOf(submissions)), submissions };
  }
  const opened = new Date(now);
  const history: Record<Exclude<DemoProgress, "stress">, readonly DemoSubmission[]> = {
    full: FULL_HISTORY,
    empty: [],
    single: [
      {
        slug: "two-sum",
        daysAgo: 0,
        hour: opened.getHours(),
        minute: Math.max(0, opened.getMinutes() - 5),
        seconds: 90,
      },
    ],
  };
  const submissions = demoSubmissions(history[preset], now);
  return { problems: demoProblems(DEMO_PROBLEMS, statusesOf(submissions)), submissions };
}

/** `GET /api/sets/{id}`: the set's problems with their progress, and what it adds up to. */
function viewSet(set: MockSet, problems: Schemas["ProblemSummary"][]): Schemas["ProblemSet"] {
  const tally = () => ({ total: 0, solved: 0 });
  const counts: Schemas["SetCounts"] = {
    total: 0,
    solved: 0,
    attempted: 0,
    easy: tally(),
    medium: tally(),
    hard: tally(),
  };
  let position = 0;
  const sections = set.sections.map(({ title, problems: slugs }) => {
    const entries: Schemas["SetEntry"][] = [];
    for (const slug of slugs) {
      const problem = problems.find((p) => p.slug === slug);
      if (problem) {
        const solved = problem.status === "solved" ? 1 : 0;
        counts.total += 1;
        counts.solved += solved;
        counts.attempted += problem.status === "attempted" ? 1 : 0;
        counts[problem.difficulty].total += 1;
        counts[problem.difficulty].solved += solved;
        entries.push({ ...problem, position });
      }
      position += 1;
    }
    return { title, problems: entries };
  });
  const { id, pack, title, description } = set;
  return { id, pack, title, description, counts, sections };
}

/** The routes of the problem sets. */
function setRoutes(
  data: { sets: MockSet[] },
  problems: () => Schemas["ProblemSummary"][],
): [string, MockHandler][] {
  const view = (set: MockSet) => json(viewSet(set, problems()));
  return [
    [
      "GET /api/sets",
      () =>
        json(
          data.sets.map((set) => {
            const { sections: _, ...summary } = viewSet(set, problems());
            return summary satisfies Schemas["SetSummary"];
          }),
        ),
    ],
    [
      "GET /api/sets/{id}",
      (_request, { id = "" }: Record<string, string>) => {
        const set = data.sets.find((s) => s.id === id);
        if (!set) return refuse(404, "unknown_set", `there is no set \`${id}\``);
        return view(set);
      },
    ],
  ];
}

/**
 * `packs/neetcode-150/roadmaps/neetcode.toml`: each topic, then the ones it comes after, in the
 * file's order (the learning path's; a test holds this list to the file).
 */
const NEETCODE: readonly (readonly [string, ...string[]])[] = [
  ["Big-O"],
  ["Python for interviews"],
  ["Arrays & Hashing"],
  ["Two Pointers", "Arrays & Hashing"],
  ["Sliding Window", "Two Pointers"],
  ["Stack", "Arrays & Hashing"],
  ["Binary Search", "Two Pointers"],
  ["Linked List", "Two Pointers"],
  ["Trees", "Binary Search", "Linked List"],
  ["Tries", "Trees"],
  ["Heap / Priority Queue", "Trees"],
  ["Backtracking", "Trees"],
  ["Graphs", "Backtracking"],
  ["Advanced Graphs", "Heap / Priority Queue", "Graphs"],
  ["Intervals", "Heap / Priority Queue"],
  ["Greedy", "Heap / Priority Queue"],
  ["1-D Dynamic Programming", "Backtracking"],
  ["2-D Dynamic Programming", "Graphs", "1-D Dynamic Programming"],
  ["Bit Manipulation", "1-D Dynamic Programming"],
  ["Math & Geometry", "2-D Dynamic Programming", "Bit Manipulation"],
];

/** The pack's groups of the path (M9), by the first topic of each; a group runs to the next. */
const GROUPS: readonly (readonly [string, string])[] = [
  ["Big-O", "Foundations"],
  ["Two Pointers", "Core patterns"],
  ["Linked List", "Data structures"],
  ["Backtracking", "Search and graphs"],
  ["Intervals", "Ranges and choices"],
  ["1-D Dynamic Programming", "Dynamic programming"],
  ["Bit Manipulation", "Extras"],
];

/** The group of each topic of a path, from the groups that begin at the topics they name. */
function groupsFor(
  topics: readonly (readonly [string, ...string[]])[],
  groups: readonly (readonly [string, string])[],
): Map<string, string> {
  const of = new Map<string, string>();
  let group: string | null = null;
  for (const [name] of topics) {
    group = groups.find(([first]) => first === name)?.[1] ?? group;
    if (group) of.set(name, group);
  }
  return of;
}

/** The group of each topic of the path, as the pack's file gives it. */
const groupOf = groupsFor(NEETCODE, GROUPS);

/**
 * `testdata/dev-packs/system-design/roadmaps/foundations.toml`: the sample pack System design is
 * made of in a debug build, each topic with the ones it comes after, in the file's order.
 */
const SYSTEM_DESIGN_TOPICS: readonly (readonly [string, ...string[]])[] = [
  ["Requirements"],
  ["Load balancing", "Requirements"],
  ["Caching", "Requirements"],
  ["Partitioning data", "Caching"],
];

/**
 * How far the user is in a topic's deck, by `deckName` (the topic's name for System design): the
 * cards whose last answer was right
 * (`known`) and the cards due. The mock answers no card, so a test or the dev server says where the
 * decks stand with `options.cards`.
 */
export type MockDecks = ReadonlyMap<string, MockDeckProgress>;

/**
 * The dev server's decks: Requirements all known with two back today, Caching started with three
 * due since yesterday, and Data engineering's Foundations with two due today, so Today and Review
 * show deck rows among the problems.
 */
const SEED_DECKS: MockDecks = new Map([
  ["Requirements", { known: 4, due: 2, due_days: 0 }],
  ["Caching", { known: 2, due: 3, due_days: -1 }],
  [deckName("data-engineering", "Foundations"), { known: 1, due: 2, due_days: 0 }],
]);

const SYSTEM_DESIGN_GROUPS: readonly (readonly [string, string])[] = [
  ["Requirements", "Foundations"],
  ["Load balancing", "Building blocks"],
];

/** `Heap / Priority Queue` as `heap-priority-queue`, as the server writes a topic's slug. */
const topicSlug = (name: string): string =>
  name
    .replaceAll("&", " and ")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .join("-") || "topic";

/**
 * `GET /api/path`: the path's topics in its file's order, as the server gives them
 * (`catalog/path.rs`): a topic's lesson is the wiki pages whose first topic it is, its overview
 * first, and its state and the current topic follow the server's rules: the current topic is the one
 * in progress worked on last (a part read, or a Run, a Submit or a draft of one of its problems, by
 * `workedAt`), else the first not started.
 */
function learningPath(
  problems: readonly Schemas["ProblemSummary"][],
  wiki: readonly MockPage[],
  workedAt: (slug: string) => number | null = () => null,
  subject: Schemas["Subject"] = "algorithms",
  decks: MockDecks = new Map(),
  packs: MockPacks = {},
): Schemas["Path"] {
  const worked = new Map<string, number | null>();
  const pack = packs[subject];
  const spec = pack ? pack.topics : NEETCODE;
  const groups = pack ? groupsFor(spec, pack.groups) : groupOf;
  const numberOf = new Map(spec.map(([name], at) => [name, at + 1]));
  const topics = spec.map(([name, ...before], at): Schemas["PathItem"] => {
    // Only Algorithms has problems: another subject's topics are lessons and decks of cards.
    const of = pack ? [] : problems.filter((problem) => problem.topics[0] === name);
    const pages = wiki
      .filter((page) => page.subject === subject && page.topics[0] === name)
      .sort((a, b) => Number(Boolean(b.overview)) - Number(Boolean(a.overview)));
    const parts = pages.map((page): Schemas["LessonPart"] => ({
      slug: page.slug,
      title: page.title,
      overview: Boolean(page.overview),
      minutes: Math.max(1, Math.ceil(page.markdown.split(/\s+/).length / 200)),
      read: (page.read_at ?? null) !== null,
      read_at: page.read_at ?? null,
    }));
    const read = parts.filter((part) => part.read).length;
    const solved = of.filter(({ status }) => status === "solved").length;
    const started = of.filter(({ status }) => status !== "todo").length;
    const cards = pack?.decks.get(name)?.length ?? 0;
    const deck = pack ? decks.get(deckName(subject, name)) : undefined;
    const { known, due } = deck ?? { known: 0, due: 0 };
    // A card was answered when it is known or due (the mock keeps no more than that).
    const answered = known + due > 0;
    const state: Schemas["TopicState"] =
      parts.length + of.length + cards > 0 &&
      read === parts.length &&
      solved === of.length &&
      known === cards
        ? "done"
        : read > 0 || started > 0 || answered
          ? "in_progress"
          : "not_started";
    const times = [
      ...parts.map((part) => part.read_at),
      ...of.map((problem) => workedAt(problem.slug)),
      deck?.answered_at ?? null,
    ].filter((time) => time !== null && time !== undefined);
    worked.set(topicSlug(name), times.length > 0 ? Math.max(...times) : null);
    return {
      number: at + 1,
      slug: topicSlug(name),
      name,
      group: groups.get(name) ?? null,
      builds_on: before.map((one) => ({
        name: one,
        number: numberOf.get(one) ?? 0,
        slug: topicSlug(one),
      })),
      lesson: {
        parts,
        minutes: parts.reduce((sum, part) => sum + part.minutes, 0),
        read: parts.length > 0 && read === parts.length,
      },
      problems: of.map(({ slug, title, difficulty, status, topics_hidden }) => ({
        slug,
        title,
        difficulty,
        status,
        solved: status === "solved",
        topics_hidden,
      })),
      solved,
      total: of.length,
      cards,
      known,
      due,
      state,
    };
  });
  // The latest, and the first on the path of those worked on at the same moment.
  const time = (topic: Schemas["PathItem"]) => worked.get(topic.slug) ?? -1;
  const current =
    topics
      .filter((topic) => topic.state === "in_progress")
      .reduce<Schemas["PathItem"] | undefined>(
        (last, topic) => (last && time(last) >= time(topic) ? last : topic),
        undefined,
      ) ?? topics.find((topic) => topic.state === "not_started");
  return {
    subject,
    topics,
    total: topics.length,
    done: topics.filter((topic) => topic.state === "done").length,
    current: current?.slug ?? null,
  };
}

/** A wiki page as the mock keeps it; its problems and backlinks are worked out on request. */
type MockPage = Omit<Schemas["WikiPageSummary"], "read" | "read_at"> & {
  /** When the page was marked read, if it was. */
  read_at?: number | null;
  /** The slugs of the problems it walks through. */
  problems: string[];
  markdown: string;
  images: Record<string, string>;
  visuals?: Record<string, Schemas["PageVisual"]>;
};

const ARROWS =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='16'%3E%3Cpath d='M0 8l12-6v12zM120 8l-12-6v12z'/%3E%3C/svg%3E";

/** In the server's order: the pages about no topic, then by topic, each topic's overview first. */
function wikiPages(packs: MockPacks): MockPage[] {
  return [
    ...algorithmsPages(),
    ...Object.entries(packs).flatMap(([subject, pack]) =>
      pack.pages.map(
        ({ topic, ...page }): MockPage => ({
          ...page,
          pack: pack.pack,
          subject: subject as Schemas["Subject"],
          topics: [topic],
          problems: [],
          images: {},
        }),
      ),
    ),
  ];
}

function algorithmsPages(): MockPage[] {
  return [
    {
      slug: "interview-day",
      pack: "starter",
      subject: "algorithms",
      title: "On the day",
      topics: [],
      overview: null,
      problems: [],
      markdown: "Say what you are about to write before you write it.",
      images: {},
    },
    {
      slug: "big-o",
      pack: "starter",
      subject: "algorithms",
      title: "Big-O at a glance",
      topics: ["Big-O"],
      overview: "How the cost grows",
      problems: [],
      markdown: "What an operation costs as the input grows.",
      images: {},
    },
    {
      slug: "hash-map-lookup",
      pack: "starter",
      subject: "algorithms",
      title: "Hash map lookup",
      topics: ["Arrays & Hashing"],
      overview: null,
      problems: [],
      markdown:
        "Remember what you have seen in a `dict`.\n\nWhen the input is sorted, [two pointers](wiki:two-pointers#traps) need no extra memory.\n\n## Remembering answers\n\n![Measuring the height of a tree, bottom-up](visuals/tree-height.json)\n\n![What children report, and what parents hand down](visuals/up-and-down.json)\n\n![Finding how far each friend is from A](visuals/fewest-steps.json)\n\n![Filling a table with the fewest coins for each amount from 0 to 6](visuals/fewest-coins.json)\n\n![The calls made by ways(5)](visuals/repeated-calls.json)\n\n![Filling a table for the longest common subsequence of ace and abcde](visuals/common-letters.json)",
      images: {},
      visuals,
    },
    {
      slug: "two-pointers",
      pack: "starter",
      subject: "algorithms",
      title: "Two pointers",
      topics: ["Two Pointers"],
      overview: "Both ends close in",
      problems: ["two-sum"],
      markdown:
        "Walk a sorted list from both ends.\n\n**Key idea.** Each step rules out one end for good.\n\n![Two pointers closing in](arrows.svg)\n\n## Template\n\n```\nlo, hi = 0, len(nums) - 1\n```\n\n## Traps\n\nOn an unsorted list, a [hash map](wiki:hash-map-lookup) does the same work.",
      images: { "arrows.svg": ARROWS },
    },
    {
      slug: "sliding-window",
      pack: "starter",
      subject: "algorithms",
      title: "Sliding window",
      topics: ["Sliding Window"],
      overview: "A frame moves over a row",
      problems: ["longest-substring"],
      markdown:
        "Keep a window over the input and slide it.\n\n## When to reach for it\n\nThe answer is a run of neighbours. It is [two pointers](wiki:two-pointers) going the same way.\n\n![A window of fixed width, and one that grows and shrinks](visuals/two-windows.json)\n\n## Traps\n\nShrink the window until it is valid again, not just once.",
      images: {},
      visuals,
    },
    {
      slug: "variable-window",
      pack: "starter",
      subject: "algorithms",
      title: "Variable window",
      topics: ["Sliding Window"],
      overview: null,
      problems: ["longest-substring"],
      markdown:
        "Grow the window on the right, and shrink it from the left when it breaks the rule.\n\n![Finding the longest stretch with no repeated letter in abcbad](visuals/longest-window.json)",
      images: {},
      visuals,
    },
    {
      slug: "fixed-window",
      pack: "starter",
      subject: "algorithms",
      title: "Fixed window",
      topics: ["Sliding Window"],
      overview: null,
      problems: [],
      markdown: "Move a window of one width along the row.",
      images: {},
    },
  ];
}

/**
 * The pages of the sample System design pack (`testdata/dev-packs/system-design/wiki/`), in the
 * server's order: each topic's overview first. Only the mock of a subject list that has it has them.
 */
function systemDesignPages(): MockPack["pages"] {
  const page = (
    slug: string,
    title: string,
    topic: string,
    markdown: string,
    overview: string | null = null,
  ) => ({ slug, title, topic, markdown, overview });
  return [
    page(
      "requirements",
      "Requirements",
      "Requirements",
      "Say what the system must do, and how well, before drawing a box.\n\n## Ask first\n\nWho uses it, how many of them, and what may be slow or out of date.",
      "What the system is for",
    ),
    page(
      "estimates",
      "Estimates",
      "Requirements",
      "Turn the requirements into a few numbers: requests a second, data a day, data in five years.\n\n## Round numbers\n\nA day has about 100,000 seconds.",
    ),
    page(
      "load-balancing",
      "Load balancing",
      "Load balancing",
      "Spread the requests over several servers, so that none is the one that fails the rest.\n\n## What it needs\n\nSee [the requirements](wiki:requirements) for how many servers.",
      "Share the work out",
    ),
    page(
      "balancing-strategies",
      "Balancing strategies",
      "Load balancing",
      "Round robin, least connections, and hashing: what each assumes about the requests.",
    ),
    page(
      "caching",
      "Caching",
      "Caching",
      "A cache keeps a copy of what is read often, nearer to the reader than the database is.\n\n## When it helps\n\nWhen the same things are read far more often than they change. Check [the requirements](wiki:requirements) first.",
      "Keep what is read often close",
    ),
    page(
      "cache-eviction",
      "Eviction",
      "Caching",
      "A cache is smaller than what it caches, so it forgets: the least recently used goes first.",
    ),
    page(
      "cache-invalidation",
      "Invalidation",
      "Caching",
      "When the data changes, the copy must too: expire it, or tell the cache.",
    ),
    page(
      "partitioning",
      "Partitioning",
      "Partitioning data",
      "Split the data over several machines by a key, so that each holds a share.",
      "Split the data by a key",
    ),
    page(
      "consistent-hashing",
      "Consistent hashing",
      "Partitioning data",
      "Place keys and servers on one ring, so that a server added or lost moves only its neighbours' keys.",
    ),
  ];
}

const pageSummary = ({
  slug,
  pack,
  subject,
  title,
  topics,
  overview,
  read_at = null,
}: MockPage): Schemas["WikiPageSummary"] => ({
  slug,
  pack,
  subject,
  title,
  topics,
  overview,
  read: read_at !== null,
  read_at,
});

/** A pack case that is no example, so only a Submit tries it. */
const HIDDEN_CASE = { number: 3, args: ["bbbbb"], expected: 1 };

type Judged = Omit<Schemas["SubmissionCase"], "index" | "input" | "stderr" | "time_ns"> & {
  input: unknown[];
  stdout: string;
};

/**
 * The judge, as far as the screens can tell: `return 3` answers 3 to every case, `raise` raises,
 * a `def` without its colon does not compile, `pass` answers `None`, and anything else is right.
 */
function judge(
  code: string,
  cases: readonly { name: string; input: unknown[]; expected: unknown }[],
  mode: Schemas["Mode"],
): { cases: Judged[]; syntax: Schemas["SyntaxError"] | null } {
  const lines = code.split("\n");
  const bad = lines.findIndex((line) => /^\s*def [^:]*$/.test(line));
  if (bad >= 0) {
    const syntax = {
      type: "SyntaxError",
      line: bad + 1,
      column: null,
      message: "expected ':'",
      text: lines[bad] ?? null,
    };
    return { cases: [], syntax };
  }
  const returned = /^\s*return (-?\d+)\s*$/m.exec(code)?.[1];
  const raises = /^\s*raise\b/m.test(code);
  const judged: Judged[] = [];
  for (const { name, input, expected } of cases) {
    const output = raises
      ? null
      : returned !== undefined
        ? Number(returned)
        : /^\s*pass\s*$/m.test(code)
          ? null
          : (expected ?? 0);
    const verdict = raises
      ? "runtime_error"
      : expected === null || output === expected
        ? "accepted"
        : "wrong_answer";
    judged.push({
      name,
      input,
      expected,
      output,
      verdict,
      stdout: code.includes("print(") ? "seen\n" : "",
      message: raises
        ? 'Traceback (most recent call last):\n  File "solution.py", line 3\nValueError'
        : null,
    });
    if (mode === "submit" && verdict !== "accepted") break;
  }
  return { cases: judged, syntax: null };
}

const MB = 1024 * 1024;

/**
 * How a right solution compares with the reference. A comment in the code says what it costs:
 * `# slow`, `# heavy` (both may be there), `# tip`, or `# stuck`, which the time limit stops at
 * the last case.
 */
function compare(code: string): {
  verdict: Schemas["Verdict"];
  runtime_ns: number;
  memory_bytes: number;
  comparison: Schemas["Comparison"];
} {
  const has = (word: string) => code.includes(`# ${word}`);
  const stopped = has("stuck");
  const too_slow = stopped || has("slow");
  const too_much_memory = !stopped && has("heavy");
  const faster_approach = !too_slow && has("tip");
  const ratio = stopped ? 971 : too_slow ? 852.4 : faster_approach ? 12.9 : 1.25;
  const reference_runtime_ns = 10_300_000;
  const over = [too_slow && "too_slow", too_much_memory && "too_much_memory"].filter(Boolean);
  return {
    verdict: stopped ? "time_limit" : ((over.join("_and_") || "accepted") as Schemas["Verdict"]),
    runtime_ns: ratio * reference_runtime_ns,
    memory_bytes: (too_much_memory ? 195.5 : 12.5) * MB,
    comparison: {
      reference_runtime_ns,
      reference_memory_bytes: 12.4 * MB,
      ratio,
      time_factor: 50,
      extra_memory_bytes: 100 * MB,
      too_slow,
      too_much_memory,
      faster_approach,
      stopped,
    },
  };
}

/** What ruff says about the one mistake the mock knows: an import that is never used. */
function lint(code: string): Schemas["Lint"] {
  const diagnostics: Schemas["Diagnostic"][] = [];
  for (const found of code.matchAll(/^import (\w+)\n?/gm)) {
    const [line, name = ""] = found;
    if (new RegExp(`\\b${name}\\b`).test(code.replace(line, ""))) continue;
    const from = found.index + "import ".length;
    diagnostics.push({
      code: "F401",
      message: `\`${name}\` imported but unused`,
      span: { from, to: from + name.length },
      fix: {
        message: `Remove unused import: \`${name}\``,
        applicability: "safe",
        edits: [{ span: { from: found.index, to: found.index + line.length }, insert: "" }],
      },
    });
  }
  return { diagnostics };
}

/** The sandbox a machine reports at each level, as `morecode doctor` would describe it. */
export function sandbox(level: Schemas["Sandbox"]["level"]): Schemas["Sandbox"] {
  if (level === "container") {
    return {
      level,
      report:
        "sandbox: container: each run gets its own uid; submitted code shares the container's network",
      layers: [
        { name: "bubblewrap", available: false, detail: "the container is the sandbox" },
        { name: "cgroup v2", available: false, detail: "the container's limits apply" },
        { name: "rlimits", available: true, detail: "file and process limits" },
      ],
    };
  }
  if (level === "degraded") {
    return {
      level,
      report:
        "sandbox: DEGRADED: submitted code is not fully isolated; it may read what this user can (files, other processes' environments) and reach local sockets\n  bubblewrap    no   user namespaces are restricted on this system\n  cgroup v2     no   no delegated cgroup\n  rlimits       yes  file and process limits",
      layers: [
        { name: "bubblewrap", available: false, detail: "user namespaces are restricted here" },
        { name: "cgroup v2", available: false, detail: "no delegated cgroup" },
        { name: "rlimits", available: true, detail: "file and process limits" },
      ],
    };
  }
  return {
    level,
    report: "bubblewrap: available\ncgroup v2: available\nrlimits: available",
    layers: [
      { name: "bubblewrap", available: true, detail: "new user, PID and network namespaces" },
      { name: "cgroup v2", available: true, detail: "CPU and memory limits" },
      { name: "rlimits", available: true, detail: "file and process limits" },
    ],
  };
}

/** The server's setup of each agent (`docs/architecture/cli-mcp.md`), outside an AppImage, and an
 * agent that listed the problems a few minutes ago. */
function agents(): Schemas["Agents"] {
  return {
    setup: [
      {
        agent: "claude-code",
        name: "Claude Code",
        steps: [
          {
            what: "For every project of yours (leave out `--scope user` for this one only):",
            kind: "command",
            text: "claude mcp add --scope user morecode -- morecode mcp",
          },
        ],
      },
      {
        agent: "opencode",
        name: "OpenCode",
        steps: [
          {
            what: "OpenCode 2.x, for every project (leave out `--global` for this one only):",
            kind: "command",
            text: "opencode mcp add --global morecode -- morecode mcp",
          },
          {
            what: "Or by hand, in its `opencode.json`:",
            kind: "json",
            text: '{\n  "mcp": {\n    "servers": {\n      "morecode": { "type": "local", "command": ["morecode", "mcp"] }\n    }\n  }\n}',
          },
        ],
      },
      {
        agent: "other",
        name: "Other",
        steps: [
          {
            what: "Any other MCP client, in the `mcpServers` of its configuration:",
            kind: "json",
            text: '{\n  "mcpServers": {\n    "morecode": { "command": "morecode", "args": ["mcp"] }\n  }\n}',
          },
        ],
      },
    ],
    last_use: { client: "claude-code", tool: "list_problems", at: Date.now() - 5 * 60_000 },
  };
}

/** A machine with 8 cores and 16 GB, the limits the server would report for it. */
function machine(): Schemas["Machine"] {
  return {
    cores: 8,
    memory_mb: 16384,
    cpu_limited_by_cgroup: false,
    memory_limited_by_cgroup: false,
    workers: 4,
    memory_budget_mb: 4096,
    load: { used_workers: 0, reserved_mb: 0, queued: 0, running: 0 },
    sandbox: sandbox("full"),
    data_dir: "/home/you/.local/share/morecode",
  };
}

/** `PATCH /api/settings` as the server answers it: the same refusals for the same values. */
function updateSettings(
  data: { settings: Schemas["Settings"] },
  request: Request,
): Promise<Response> | Response {
  return request.json().then((update: Schemas["SettingsUpdate"]) => {
    if (update.theme != null && !["system", "paper", "paper-dark"].includes(update.theme)) {
      return refuse(422, "invalid_theme", `There is no theme called ${update.theme}.`);
    }
    if (update.primary != null && !PRIMARIES.includes(update.primary as Primary)) {
      return refuse(
        422,
        "invalid_primary",
        "primary must be green, blue, purple, rose or graphite",
      );
    }
    const { code_size_px, app_text_percent, blind, remember_place, timer_on_typing } = update;
    const { open_decks, open_topics } = update;
    const kept = new RegExp(`^(${Object.keys(SUBJECT_NAMES).join("|")})/[a-z0-9-]+$`);
    if (open_decks != null && !open_decks.every((deck) => kept.test(deck))) {
      return refuse(
        422,
        "invalid_open_decks",
        "open_decks is a list of decks, each as `<subject>/<topic slug>`",
      );
    }
    if (open_topics != null && !open_topics.every((topic) => kept.test(topic))) {
      return refuse(
        422,
        "invalid_open_topics",
        "open_topics is a list of topics, each as `<subject>/<topic slug>`",
      );
    }
    if (code_size_px != null && (code_size_px < 10 || code_size_px > 28)) {
      return refuse(422, "invalid_code_size_px", "code_size_px must be from 10 to 28");
    }
    if (app_text_percent != null && ![90, 100, 110, 125, 150].includes(app_text_percent)) {
      return refuse(
        422,
        "invalid_app_text_percent",
        "app_text_percent must be 90, 100, 110, 125 or 150",
      );
    }
    if (code_size_px != null) data.settings.code_size_px = code_size_px;
    if (app_text_percent != null) data.settings.app_text_percent = app_text_percent;
    if (update.theme != null) data.settings.theme = update.theme;
    if (update.primary != null) data.settings.primary = update.primary;
    if (blind != null) data.settings.blind = blind;
    if (remember_place != null) data.settings.remember_place = remember_place;
    if (timer_on_typing != null) data.settings.timer_on_typing = timer_on_typing;
    // Each once, as it was first opened.
    if (open_decks != null) data.settings.open_decks = [...new Set(open_decks)];
    if (open_topics != null) data.settings.open_topics = [...new Set(open_topics)];
    return json(data.settings);
  });
}

const isSubject = (word: string): word is Schemas["Subject"] => Object.hasOwn(SUBJECT_NAMES, word);

/** Matches `/api/problems/{slug}` against a path, returning the parameters. */
function match(pattern: string, path: string): Record<string, string> | null {
  const wanted = pattern.split("/");
  const got = path.split("/");
  if (wanted.length !== got.length) return null;
  const params: Record<string, string> = {};
  for (const [i, part] of wanted.entries()) {
    const value = got[i] ?? "";
    if (part.startsWith("{") && value) params[part.slice(1, -1)] = decodeURIComponent(value);
    else if (part !== value) return null;
  }
  return params;
}

/** The version the mock says it is, by `GET /api/health`. */
const MOCK_VERSION = "0.5.0";
/** What `POST /api/restore` takes, as the server (`RESTORE_LIMIT`). */
const RESTORE_LIMIT = 512 << 20;
/** The first bytes of every SQLite file; the mock's backup is these and then its data as JSON. */
const SQLITE_HEADER = "SQLite format 3\0";
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** What a backup of the mock holds: everything of the user's, nothing the packs have. */
interface MockBackup {
  readonly morecode: number;
  readonly problems: MockProblem[];
  readonly drafts: [string, Schemas["Draft"]][];
  readonly cases: [string, Schemas["TestCase"][]][];
  readonly submissions: Schemas["Submission"][];
  readonly reviews: [string, MockReview][];
  readonly notRun: Schemas["NotRunDetail"][];
  readonly read: [string, number | null][];
  readonly settings: Schemas["Settings"];
}

/** The part of the mock's data a backup, a restore and a reset touch. */
interface UserData {
  problems: MockProblem[];
  drafts: Map<string, Schemas["Draft"]>;
  cases: Map<string, Schemas["TestCase"][]>;
  submissions: Schemas["Submission"][];
  reviews: Map<string, MockReview>;
  notRun: Schemas["NotRunDetail"][];
  wiki: MockPage[];
  settings: Schemas["Settings"];
}

function backupOf(data: UserData): Uint8Array<ArrayBuffer> {
  const kept: MockBackup = structuredClone({
    morecode: 12,
    problems: data.problems,
    drafts: [...data.drafts],
    cases: [...data.cases],
    submissions: data.submissions,
    reviews: [...data.reviews],
    notRun: data.notRun,
    read: data.wiki.map((page): [string, number | null] => [page.slug, page.read_at ?? null]),
    settings: data.settings,
  });
  return encoder.encode(SQLITE_HEADER + JSON.stringify(kept));
}

/** A backup's data, `"newer"` for one a newer MoreCode made, or `null` for a file that is none. */
function readBackup(bytes: Uint8Array): MockBackup | "newer" | null {
  const text = decoder.decode(bytes);
  if (!text.startsWith(SQLITE_HEADER)) return null;
  try {
    const kept = JSON.parse(text.slice(SQLITE_HEADER.length)) as MockBackup;
    if (typeof kept.morecode !== "number" || !Array.isArray(kept.problems)) return null;
    return kept.morecode > 12 ? "newer" : kept;
  } catch {
    return null;
  }
}

/** The user's data as a backup has it; the packs' stay. */
function putBack(data: UserData, kept: MockBackup): void {
  data.problems.splice(0, data.problems.length, ...kept.problems);
  data.drafts.clear();
  for (const [slug, draft] of kept.drafts) data.drafts.set(slug, draft);
  data.cases.clear();
  for (const [slug, list] of kept.cases) data.cases.set(slug, list);
  data.submissions.splice(0, data.submissions.length, ...kept.submissions);
  data.reviews.clear();
  for (const [slug, review] of kept.reviews) data.reviews.set(slug, review);
  data.notRun.splice(0, data.notRun.length, ...kept.notRun);
  const read = new Map(kept.read);
  for (const page of data.wiki) page.read_at = read.get(page.slug) ?? null;
  Object.assign(data.settings, kept.settings);
}

/** What Reset all progress does to the mock: every problem as on a first start; settings stay. */
function clearProgress(data: UserData): void {
  for (const problem of data.problems) {
    problem.status = "todo";
    problem.starred = false;
    problem.best_runtime_ns = null;
  }
  data.drafts.clear();
  data.cases.clear();
  data.submissions.splice(0);
  data.reviews.clear();
  data.notRun.splice(0);
  for (const page of data.wiki) page.read_at = null;
}

export function createMockApi(
  options: {
    progress?: DemoProgress;
    /**
     * The subjects the installed packs teach: only Algorithms, as a release build has them, except
     * in the dev server (`npm run dev:mock`), which has the others too.
     */
    subjects?: readonly Schemas["Subject"][];
    /**
     * Where the decks stand, by `deckName`; none is answered by default (`SEED_DECKS` in dev).
     */
    cards?: MockDecks;
    /**
     * System design is the small pack whose topics are named as Data engineering's are
     * (`mockPacks.ts`), in place of the sample pack.
     */
    sameTopics?: boolean;
  } = {},
) {
  const decks = options.cards ?? (SEED_HISTORY ? SEED_DECKS : new Map());
  const subjects =
    options.subjects ??
    (SEED_HISTORY ? ["algorithms", "system-design", "data-engineering"] : ["algorithms"]);
  const design: MockPack = options.sameTopics
    ? SYSTEM_DESIGN_SMALL
    : {
        pack: "system-design",
        topics: SYSTEM_DESIGN_TOPICS,
        groups: SYSTEM_DESIGN_GROUPS,
        pages: systemDesignPages(),
        decks: SYSTEM_DESIGN_DECKS,
        quizzes: sampleQuizzes(),
      };
  const others: MockPacks = {
    "system-design": design,
    "data-engineering": DATA_ENGINEERING_SMALL,
  };
  /** The packs of the installed subjects with no problems, in the subjects' order. */
  const packs: MockPacks = Object.fromEntries(
    subjects.flatMap((subject) => {
      const pack = others[subject];
      return pack ? [[subject, pack] as const] : [];
    }),
  );
  /* Fresh on every call, and mutable: handlers that write change it. */
  const preset = options.progress ?? (SEED_HISTORY ? "full" : undefined);
  const demo = preset ? demoData(preset, Date.now()) : null;
  const data = {
    problems: demo ? demo.problems : problems(),
    wiki: wikiPages(packs),
    /** The packs' sets, in the packs' load order. */
    sets: sets(),
    settings: {
      theme: "system",
      primary: "green",
      code_size_px: 13,
      app_text_percent: 100,
      blind: false,
      remember_place: true,
      timer_on_typing: true,
      open_decks: [],
      open_topics: null,
    } as Schemas["Settings"],
    machine: machine(),
    agents: agents(),
    /** Saved drafts by slug; a problem without one shows its starter code. */
    drafts: new Map<string, Schemas["Draft"]>(
      // The first problem to review was left half done: starting it keeps that under Not run. One
      // that is not solved has a draft too, for Home's Continue step.
      demo
        ? [
            ...demo.problems
              .filter((problem) => problem.status === "solved")
              .slice(0, 1)
              .map((problem): [string, Schemas["Draft"]] => [
                problem.slug,
                {
                  code: "class Solution:\n    def twoSum(self, nums, target):\n        seen = {}\n        # half done, never run\n",
                  saved_at: Date.now() - 2 * 86_400_000,
                },
              ]),
            ...demo.problems
              .filter((problem) => problem.slug === "sliding-window-maximum")
              .map((problem): [string, Schemas["Draft"]] => [
                problem.slug,
                {
                  code: "class Solution:\n    def slidingWindowMaximum(self, s):\n        window = []\n",
                  saved_at: Date.now() - 3 * 86_400_000,
                },
              ]),
          ]
        : [],
    ),
    /** The user's test cases by slug, oldest first. */
    cases: new Map<string, Schemas["TestCase"][]>(),
    /** Newest first. */
    submissions: demo ? demo.submissions : [],
    /** When each solved problem comes back, by slug. */
    reviews: new Map<string, MockReview>(
      demo
        ? demo.problems
            .filter((problem) => problem.status === "solved")
            // One late, two today, then one a day and further apart, on each of the four steps;
            // from the sixth, every third is mastered.
            .map((problem, at): [string, MockReview] => [
              problem.slug,
              at >= 5 && at % 3 === 2
                ? mockMastered(at)
                : mockReview(
                    [-1, 0, 0, 1, 3][at] ?? 5 * at,
                    at === 0 ? { solve_time_seconds: 1120, step: 1 } : { step: at % 4 },
                  ),
            ])
        : [["two-sum", mockReview(3)]],
    ),
    /** Code that was kept and never run, newest first. */
    notRun: [] as Schemas["NotRunDetail"][],
  };
  let minutes = 0;
  /** In a test every moment is a minute after the one before, on the mock's today. */
  const now = () => {
    if (SEED_HISTORY) return Date.now();
    minutes += 1;
    return TODAY + (9 * 60 + minutes) * 60_000;
  };
  /**
   * A problem as the server answers it: its topics are hidden until it is solved, and again from the
   * day it comes back until it is solved again.
   */
  const answered = (problem: MockProblem): Schemas["ProblemSummary"] => ({
    ...problem,
    topics_hidden:
      data.settings.blind &&
      (problem.status !== "solved" || data.reviews.get(problem.slug)?.state === "due"),
  });
  const listed = () => data.problems.map(answered);
  /** The events of each run, by its id. */
  const runs = new Map<number, Schemas["RunEvent"][]>();
  let lastCase = 0;
  let nextSubmission = data.submissions.length + 1;
  /** A route of one problem: 404 for a slug no pack has. */
  const forProblem =
    (
      answer: (problem: MockProblem, request: Request) => Response | Promise<Response>,
    ): MockHandler =>
    (request, { slug = "" }) => {
      const problem = data.problems.find((p) => p.slug === slug);
      if (!problem) return refuse(404, "unknown_problem", `No pack has a problem "${slug}"`);
      return answer(problem, request);
    };
  /**
   * A problem's `wiki`: the pages of its topics and those that name it, first those that belong to
   * its main topic, then those that explain it too. Another subject may have a topic of the same
   * name, and its pages are not about the problem's.
   */
  const pagesAbout = ({ slug, topics }: MockProblem) => {
    const [main = ""] = topics;
    const its = (page: MockPage) => (page.subject === "algorithms" ? page.topics : []);
    const rank = (page: MockPage) => (its(page)[0] === main ? 0 : its(page).includes(main) ? 1 : 2);
    return data.wiki
      .filter(
        (page) => page.problems.includes(slug) || its(page).some((one) => topics.includes(one)),
      )
      .sort((a, b) => rank(a) - rank(b))
      .map(pageSummary);
  };
  const detail = (problem: MockProblem): Schemas["ProblemDetail"] => {
    const base = details(
      answered(problem),
      problem.slug.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase()),
    );
    const wiki = pagesAbout(problem);
    const [first] = wiki;
    if (!first) return base;
    const link = `[${first.title}](wiki:${first.slug})`;
    return { ...base, wiki, statement: `${base.statement}\n\nNew to the pattern? Read ${link}.` };
  };
  const starterOf = (problem: MockProblem) => detail(problem).starter;
  const draftOf = (problem: MockProblem): Schemas["Draft"] =>
    data.drafts.get(problem.slug) ?? { code: starterOf(problem), saved_at: null };
  const pathOf = (subject: Schemas["Subject"]) =>
    learningPath(listed(), data.wiki, workedAt, subject, decks, packs);
  /** Every deck of the installed subjects, subject by subject in each path's order. */
  const decksOf = (): Schemas["DeckState"][] =>
    subjects.flatMap((subject) => {
      const pack = packs[subject];
      if (!pack) return [];
      return pathOf(subject)
        .topics.filter((topic) => topic.cards > 0)
        .map((topic) =>
          mockDeck(
            topic,
            decks.get(deckName(subject, topic.name)),
            TODAY,
            subject,
            pack.decks.get(topic.name),
          ),
        );
    });
  const reviews = mockReviews(data, answered, starterOf, now, () =>
    decksOf().filter((deck) => deck.due > 0),
  );
  /** When a problem was last worked on: its draft saved, or its last Run or Submit. */
  const workedAt = (slug: string): number | null => {
    const times = data.submissions.filter((one) => one.slug === slug).map((one) => one.created_at);
    const draft = data.drafts.get(slug)?.saved_at;
    if (draft !== undefined && draft !== null) times.push(draft);
    return times.length > 0 ? Math.max(...times) : null;
  };
  const star =
    (starred: boolean): MockHandler =>
    (_request, { slug = "" }) => {
      const problem = data.problems.find((p) => p.slug === slug);
      if (!problem) return refuse(404, "unknown_problem", `No pack has a problem "${slug}"`);
      problem.starred = starred;
      return json({ slug, starred } satisfies Schemas["Star"]);
    };
  const casesOf = (slug: string) => data.cases.get(slug) ?? [];
  /** Marks a wiki page read, or takes the mark away; a page already marked keeps its day. */
  const markRead =
    (read: boolean): MockHandler =>
    (_request, { slug = "" }) => {
      const page = data.wiki.find((one) => one.slug === slug);
      if (!page) return refuse(404, "unknown_page", `there is no wiki page \`${slug}\``);
      page.read_at = read ? (page.read_at ?? now()) : null;
      return json({ slug, read, read_at: page.read_at } satisfies Schemas["LessonRead"]);
    };
  /** Judges a Run or a Submit at once; its stream is ready when it is read. */
  const queue =
    (mode: Schemas["Mode"]): MockHandler =>
    async (request) => {
      const { slug, code, elapsed_seconds } = (await request.json()) as Schemas["NewRun"];
      const problem = data.problems.find((p) => p.slug === slug);
      if (!problem) return refuse(404, "unknown_problem", `No pack has a problem "${slug}"`);
      const { examples } = detail(problem);
      const packCase = ({ number, args, expected }: Schemas["Example"]) => ({
        name: `pack:${number}`,
        input: args,
        expected,
      });
      const wanted =
        mode === "submit"
          ? [...examples, HIDDEN_CASE].map(packCase)
          : [
              ...examples.map(packCase),
              ...casesOf(slug).map(({ id, input, expected }) => ({
                name: `custom:${id}`,
                input: input as unknown[],
                expected,
              })),
            ];
      const { cases, syntax } = judge(code, wanted, mode);
      const right = !syntax && cases.every(({ verdict }) => verdict === "accepted");
      const cost = mode === "submit" && right ? compare(code) : null;
      const last = cases.at(-1);
      if (cost?.comparison.stopped && last) {
        Object.assign(last, { verdict: "time_limit", output: null });
      }
      const failed = cases.findIndex(({ verdict }) => verdict !== "accepted");
      const verdict = syntax
        ? "syntax_error"
        : (cases[failed]?.verdict ?? cost?.verdict ?? "accepted");
      /** The last case is the big one. */
      const time = (index: number) => (index === cases.length - 1 ? 9 : 1) * 1_000_000;
      const passed = cases.filter((one) => one.verdict === "accepted").length;
      if (mode === "submit" && verdict === "accepted") problem.status = "solved";
      else if (problem.status === "todo") problem.status = "attempted";
      const id = runs.size + 1;
      const submission = nextSubmission;
      nextSubmission += 1;
      const runtime_ns = syntax ? null : (cost?.runtime_ns ?? 38_000_000);
      const memory_bytes = syntax ? null : (cost?.memory_bytes ?? 12.5 * MB);
      const comparison = cost?.comparison ?? null;
      const ref_ratio = comparison && !comparison.stopped ? comparison.ratio : null;
      data.submissions.unshift({
        id: submission,
        slug,
        language: "python",
        mode,
        code,
        verdict,
        passed,
        total: wanted.length,
        runtime_ns,
        memory_kb: memory_bytes === null ? null : memory_bytes / 1024,
        ref_ratio,
        error: syntax ? `SyntaxError on line ${syntax.line}: ${syntax.message}` : null,
        solve_time_seconds:
          mode === "submit" && verdict === "accepted" ? (elapsed_seconds ?? null) : null,
        created_at: now(),
        cases: cases.map(({ stdout: _, ...one }, index) => ({
          ...one,
          index,
          stderr: null,
          time_ns: time(index),
        })),
      });
      if (mode === "submit" && verdict === "accepted")
        reviews.solved(slug, elapsed_seconds ?? null);
      runs.set(id, [
        { event: "queued", position: 0 },
        { event: "started", total: wanted.length },
        ...(mode === "submit" ? (["reference", "solution"] as const) : []).map(
          (step): Schemas["RunEvent"] => ({ event: "step", step }),
        ),
        ...cases.map((one, index): Schemas["RunEvent"] => ({
          ...one,
          event: "case",
          index,
          output_truncated: false,
          stderr: "",
          time_ns: time(index),
        })),
        {
          event: "finished",
          verdict,
          passed,
          total: wanted.length,
          runtime_ns,
          memory_bytes,
          comparison,
          ref_ratio,
          cpu_time_ns: null,
          wall_time_ns: comparison?.stopped ? 10_200_000_000 : null,
          failed_case: failed < 0 ? null : failed,
          error: null,
          syntax_error: syntax,
          stdout: "",
          stderr: "",
          submission,
          record_error: null,
        },
      ]);
      return json({ id, total: wanted.length, skipped: [] } satisfies Schemas["QueuedRun"], 202);
    };
  /** The problems of the set `id` in its order, or every one; or the refusal of an unknown set. */
  const problemsOf = (id: string | null) => {
    if (id === null) return listed();
    const set = data.sets.find((s) => s.id === id);
    if (!set) return refuse(404, "unknown_set", `there is no set \`${id}\``);
    const slugs = set.sections.flatMap((section) => section.problems);
    return slugs.flatMap((slug) => listed().find((p) => p.slug === slug) ?? []);
  };
  const routes = new Map<string, MockHandler>([
    [
      "GET /api/problems",
      (request) => {
        // Of the route's filters only `set`: the app does the others in the page.
        const params = new URL(request.url).searchParams;
        const within = problemsOf(params.get("set"));
        if (within instanceof Response) return within;
        if (params.get("sort") === "path") {
          // The learning path's order, given even while topics are hidden: topic by topic as the
          // path has them, a topic's problems in pack order, the rest last.
          const place = (problem: MockProblem) => {
            const at = NEETCODE.findIndex(([name]) => name === problem.topics[0]);
            return at < 0 ? NEETCODE.length : at;
          };
          return json([...within].sort((a, b) => place(a) - place(b)));
        }
        const ordered = inListOrder(within.map(index), null, data.settings.blind);
        return json(ordered.map(({ problem }) => problem));
      },
    ],
    ...setRoutes(data, listed),
    ...reviews.routes,
    // The sample pack's quizzes are listed with or without it, as tests ask for them by name.
    ...mockQuizzes(now, [...design.quizzes, ...(packs["data-engineering"]?.quizzes ?? [])]),
    ...mockCards(
      now,
      (subject) => pathOf(subject).topics,
      (slug) => data.wiki.find((page) => page.slug === slug)?.title ?? null,
      subjects,
      packs,
      decks,
    ),
    ...mockHome(data, {
      subjects,
      decks: decksOf,
      reviews: () => reviews.queue().today,
      topics: () => learningPath(listed(), data.wiki).topics,
      lesson: (topic) => {
        const first = data.wiki.find((page) => page.topics[0] === topic);
        return first ? pageSummary(first) : null;
      },
    }),
    [
      "GET /api/path",
      (request) => {
        const asked = new URL(request.url).searchParams.get("subject") ?? "algorithms";
        if (!isSubject(asked)) {
          return refuse(400, "invalid_query", `\`${asked}\` is not a subject`);
        }
        if (!subjects.includes(asked)) {
          return refuse(404, "unknown_subject", `no installed pack teaches \`${asked}\``);
        }
        return json(pathOf(asked));
      },
    ],
    [
      "GET /api/subjects",
      () =>
        json(
          subjects.map((id): Schemas["SubjectSummary"] => {
            const path = pathOf(id);
            const pages = data.wiki.filter((page) => page.subject === id);
            const own = id === "algorithms" ? listed() : [];
            return {
              id,
              name: SUBJECT_NAMES[id],
              packs: id === "algorithms" ? ["starter", "neetcode-150"] : [packs[id]?.pack ?? id],
              topics: path.total,
              topics_done: path.done,
              pages: pages.length,
              pages_read: pages.filter((page) => page.read_at != null).length,
              problems: own.length,
              solved: own.filter((problem) => problem.status === "solved").length,
            };
          }),
        ),
    ],
    [
      "GET /api/decks",
      (request) => {
        // The sample pack's decks, as far as `options.cards` says they are studied.
        const query = new URL(request.url).searchParams;
        const asked = query.get("subject");
        const found = decksOf().filter((deck) => asked === null || deck.subject === asked);
        return json(query.get("due") === "true" ? found.filter((deck) => deck.due > 0) : found);
      },
    ],
    ["GET /api/problems/{slug}", forProblem((problem) => json(detail(problem)))],
    ["GET /api/drafts/{slug}", forProblem((problem) => json(draftOf(problem)))],
    [
      "PUT /api/drafts/{slug}",
      forProblem(async (problem, request) => {
        const { code, keep_current } = (await request.json()) as Schemas["NewDraft"];
        if (keep_current && data.drafts.get(problem.slug)?.code !== code) reviews.keep(problem);
        data.drafts.set(problem.slug, { code, saved_at: now() });
        return json(draftOf(problem));
      }),
    ],
    [
      "DELETE /api/drafts/{slug}",
      forProblem((problem) => {
        data.drafts.delete(problem.slug);
        return json(draftOf(problem));
      }),
    ],
    [
      "GET /api/problems/{slug}/solve-times",
      forProblem((problem) => {
        const times = data.submissions
          .flatMap((one) =>
            one.slug === problem.slug && one.solve_time_seconds !== null
              ? [
                  {
                    submission: one.id,
                    seconds: one.solve_time_seconds,
                    created_at: one.created_at,
                  } satisfies Schemas["SolveTime"],
                ]
              : [],
          )
          .sort((a, b) => a.submission - b.submission);
        const best = times.reduce<Schemas["SolveTime"] | null>(
          (found, one) =>
            found === null ||
            one.seconds < found.seconds ||
            (one.seconds === found.seconds && one.submission < found.submission)
              ? one
              : found,
          null,
        );
        return json({ times, best } satisfies Schemas["SolveTimes"]);
      }),
    ],
    [
      "POST /api/lint",
      async (request) => json(lint(((await request.json()) as Schemas["Code"]).code)),
    ],
    [
      "POST /api/format",
      async (request) => {
        const { code } = (await request.json()) as Schemas["Code"];
        return json({ code: `${code.replace(/[ \t]+$/gm, "").trimEnd()}\n` });
      },
    ],
    ["PUT /api/wiki/{slug}/read", markRead(true)],
    ["DELETE /api/wiki/{slug}/read", markRead(false)],
    ["PUT /api/stars/{slug}", star(true)],
    ["DELETE /api/stars/{slug}", star(false)],
    ["GET /api/problems/{slug}/cases", forProblem(({ slug }) => json(casesOf(slug)))],
    [
      "POST /api/problems/{slug}/cases",
      forProblem(async ({ slug }, request) => {
        const body = (await request.json()) as Schemas["NewCase"];
        let { input, expected = null } = body;
        if (body.submission != null) {
          const from = data.submissions.find(({ id }) => id === body.submission);
          const kept = from?.cases[body.index ?? -1];
          if (!kept) return refuse(404, "unknown_submission", "There is no such case");
          input = kept.input as unknown[];
          expected = kept.expected ?? null;
        }
        if (!input || input.some((value) => typeof value !== "string")) {
          return refuse(422, "invalid_case", "invalid test case: s (str): not a string");
        }
        lastCase += 1;
        const added: Schemas["TestCase"] = {
          id: lastCase,
          input,
          expected,
          origin: body.submission == null ? "typed" : "kept",
          source_submission: body.submission ?? null,
          created_at: Date.UTC(2026, 11, 1, 10, lastCase),
        };
        data.cases.set(slug, [...casesOf(slug), added]);
        return json(added, 201);
      }),
    ],
    [
      "DELETE /api/problems/{slug}/cases/{id}",
      (_request, { slug = "", id = "" }) => {
        const left = casesOf(slug).filter((one) => String(one.id) !== id);
        if (left.length === casesOf(slug).length) {
          return refuse(404, "unknown_case", `There is no test case ${id}`);
        }
        data.cases.set(slug, left);
        return new Response(null, { status: 204 });
      },
    ],
    ["POST /api/runs", queue("run")],
    ["POST /api/submissions", queue("submit")],
    [
      "GET /api/runs/{id}/events",
      (_request, { id = "" }) => {
        const events = runs.get(Number(id));
        if (!events) return refuse(404, "unknown_run", `there is no run \`${id}\``);
        return eventStream(events.map((event) => ({ event: event.event, data: event })));
      },
    ],
    // A run of the mock has finished before it can be cancelled.
    ["DELETE /api/runs/{id}", () => refuse(409, "run_finished", "That run has already finished")],
    [
      "GET /api/submissions",
      (request) => {
        const slug = new URL(request.url).searchParams.get("slug");
        return json(
          data.submissions
            .filter((one) => slug === null || one.slug === slug)
            .map(({ code: _, cases: __, ...one }) => one satisfies Schemas["Submission"]),
        );
      },
    ],
    [
      "GET /api/submissions/{id}",
      (_request, { id = "" }) => {
        const found = data.submissions.find((one) => String(one.id) === id);
        if (!found) return refuse(404, "unknown_submission", `there is no submission \`${id}\``);
        return json(found);
      },
    ],
    [
      "GET /api/wiki/{slug}",
      (_request, { slug = "" }) => {
        const page = data.wiki.find((one) => one.slug === slug);
        if (!page) return refuse(404, "unknown_page", `there is no wiki page \`${slug}\``);
        const same = data.wiki.filter(
          (other) => other.subject === page.subject && other.topics[0] === page.topics[0],
        );
        const at = same.indexOf(page);
        const beside = (other: MockPage | undefined) => (other ? pageSummary(other) : null);
        const linksHere = new RegExp(`\\]\\(wiki:${page.slug}[)#]`);
        return json({
          ...pageSummary(page),
          markdown: page.markdown,
          images: page.images,
          visuals: page.visuals ?? {},
          problems: page.problems.flatMap(
            (named) => listed().find((one) => one.slug === named) ?? [],
          ),
          backlinks: data.wiki
            .filter((other) => other !== page && linksHere.test(other.markdown))
            .map(pageSummary),
          previous: beside(same[at - 1]),
          next: beside(same[at + 1]),
        } satisfies Schemas["WikiPage"]);
      },
    ],
    ["GET /api/settings", () => json(data.settings)],
    ["PATCH /api/settings", (request) => updateSettings(data, request)],
    ["GET /api/machine", () => json(data.machine)],
    [
      "GET /api/health",
      () =>
        json({
          status: "ok",
          version: MOCK_VERSION,
          problems: data.problems.length,
        } satisfies Schemas["Health"]),
    ],
    [
      "GET /api/backup",
      () =>
        new Response(backupOf(data), {
          headers: {
            "Content-Type": "application/vnd.sqlite3",
            "Content-Disposition": 'attachment; filename="morecode-backup-2026-12-18.db"',
          },
        }),
    ],
    [
      "POST /api/restore",
      async (request) => {
        const bytes = new Uint8Array(await request.arrayBuffer());
        if (bytes.length > RESTORE_LIMIT) {
          return refuse(413, "too_large", `a backup is at most ${RESTORE_LIMIT >> 20} MiB`);
        }
        const kept = readBackup(bytes);
        if (kept === "newer") {
          return refuse(
            422,
            "backup_too_new",
            "that backup is from a newer MoreCode (schema version 99; this one reads up to 12)",
          );
        }
        if (!kept) {
          return refuse(
            422,
            "not_a_backup",
            "not a MoreCode backup: the file is damaged or is not a database",
          );
        }
        const before = `/home/you/.local/share/morecode/backups/morecode-before-restore-2026-12-18-${String(now()).slice(-6)}.db`;
        putBack(data, kept);
        return json({
          from_version: 12,
          schema_version: 12,
          rows: {
            submissions: data.submissions.length,
            drafts: data.drafts.size,
            custom_cases: [...data.cases.values()].reduce((n, list) => n + list.length, 0),
          },
          before_restore: before,
        } satisfies Schemas["RestoreAnswer"]);
      },
    ],
    [
      "POST /api/reset",
      async (request) => {
        const { confirm } = (await request.json().catch(() => ({}))) as { confirm?: string };
        if (confirm !== "RESET") {
          return refuse(
            422,
            "confirmation_required",
            'send {"confirm": "RESET"} to clear all your progress',
          );
        }
        const cleared = {
          submissions: data.submissions.length,
          drafts: data.drafts.size,
          custom_cases: [...data.cases.values()].reduce((n, list) => n + list.length, 0),
        };
        clearProgress(data);
        return json({
          before_reset: `/home/you/.local/share/morecode/backups/morecode-before-reset-2026-12-18-${String(now()).slice(-6)}.db`,
          cleared,
        } satisfies Schemas["ResetAnswer"]);
      },
    ],
    ["GET /api/agents", () => json(data.agents)],
  ]);
  const requests: string[] = [];

  const fetch: Fetch = async (request) => {
    request.signal.throwIfAborted();
    const path = new URL(request.url).pathname;
    requests.push(`${request.method} ${path}`);
    for (const [route, handler] of routes) {
      const [method, pattern = ""] = route.split(" ");
      if (method !== request.method) continue;
      const params = match(pattern, path);
      if (params) return handler(request, params);
    }
    return refuse(404, "not_found", `The mock server has no ${request.method} ${path}`);
  };

  return {
    data,
    /** Every request so far, as `GET /api/settings`. */
    requests,
    fetch,
    /** Adds or replaces a route, e.g. `on("PUT /api/stars/{slug}", …)`. */
    on(
      route: `${"GET" | "POST" | "PUT" | "PATCH" | "DELETE"} /api/${string}`,
      handler: MockHandler,
    ) {
      routes.set(route, handler);
    },
  };
}
