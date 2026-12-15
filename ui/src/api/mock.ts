/*
 * The API without a server: a `fetch` for `createApi`, used by tests and by `npm run dev:mock`.
 * A screen that needs a route adds it here (or per test with `on`), typed by the schema.
 */
import { index, inSet, parseFilters, search } from "../screens/problems/filters";
import type { Fetch, Schemas } from "./client";
import { type MockReview, mockReview, mockReviews, TODAY } from "./mockReviews";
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
    images: {},
    wiki: [],
  };
}

/** A set as the mock keeps it: a pack's, which is read-only, or one of the user's. */
export interface MockSet {
  id: string;
  /** Null for one of the user's. */
  pack: string | null;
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
  const missing: Schemas["MissingProblem"][] = [];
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
      } else {
        missing.push({ slug, position });
      }
      position += 1;
    }
    return { title, problems: entries };
  });
  const { id, pack, title, description } = set;
  return { id, pack, title, description, counts, sections, missing };
}

/** The routes of the problem sets, refusing what the server refuses. */
function setRoutes(
  data: { sets: MockSet[] },
  problems: () => Schemas["ProblemSummary"][],
): [string, MockHandler][] {
  let last = 0;
  const forSet =
    (answer: (set: MockSet, request: Request, slug: string) => Response | Promise<Response>) =>
    (request: Request, { id = "", slug = "" }: Record<string, string>) => {
      const set = data.sets.find((s) => s.id === id);
      if (!set) return refuse(404, "unknown_set", `there is no set \`${id}\``);
      return answer(set, request, slug);
    };
  /** A write: only to the user's, whose one section holds the problems. */
  const forOwn = (
    answer: (set: MockSet, slugs: string[], request: Request, slug: string) => Promise<Response>,
  ) =>
    forSet((set, request, slug) => {
      const slugs = set.sections[0]?.problems;
      if (set.pack !== null || !slugs) {
        return refuse(422, "set_read_only", `\`${set.id}\` is a pack's set and is read-only`);
      }
      return answer(set, slugs, request, slug);
    });
  const view = (set: MockSet, status = 200) => json(viewSet(set, problems()), status);
  const untitled = () => refuse(422, "invalid_set", "a set needs a title");
  const notInSet = (set: MockSet, slug: string) =>
    refuse(404, "not_in_set", `the set \`${set.id}\` does not hold \`${slug}\``);

  return [
    [
      "GET /api/sets",
      () =>
        json(
          data.sets.map((set) => {
            const { sections: _, missing: __, ...summary } = viewSet(set, problems());
            return summary satisfies Schemas["SetSummary"];
          }),
        ),
    ],
    ["GET /api/sets/{id}", forSet((set) => view(set))],
    [
      "POST /api/sets",
      async (request) => {
        const { title, description = "" } = (await request.json()) as Schemas["NewSet"];
        if (!title.trim()) return untitled();
        last += 1;
        const set: MockSet = {
          id: `my-${last}`,
          pack: null,
          title: title.trim(),
          description: description.trim(),
          sections: [{ title: null, problems: [] }],
        };
        data.sets.push(set);
        return view(set, 201);
      },
    ],
    [
      "PATCH /api/sets/{id}",
      forOwn(async (set, _slugs, request) => {
        const { title, description } = (await request.json()) as Schemas["SetUpdate"];
        if (title != null && !title.trim()) return untitled();
        if (title != null) set.title = title.trim();
        if (description != null) set.description = description.trim();
        return view(set);
      }),
    ],
    [
      "DELETE /api/sets/{id}",
      forOwn(async (set) => {
        data.sets.splice(data.sets.indexOf(set), 1);
        return new Response(null, { status: 204 });
      }),
    ],
    [
      "PUT /api/sets/{id}/problems/{slug}",
      forOwn(async (set, slugs, _request, slug) => {
        if (!problems().some((p) => p.slug === slug)) {
          return refuse(404, "unknown_problem", `there is no problem \`${slug}\``);
        }
        if (!slugs.includes(slug)) slugs.push(slug);
        return view(set);
      }),
    ],
    [
      "PATCH /api/sets/{id}/problems/{slug}",
      forOwn(async (set, slugs, request, slug) => {
        const { position } = (await request.json()) as Schemas["SetMove"];
        const from = slugs.indexOf(slug);
        if (from < 0) return notInSet(set, slug);
        slugs.splice(position, 0, ...slugs.splice(from, 1));
        return view(set);
      }),
    ],
    [
      "DELETE /api/sets/{id}/problems/{slug}",
      forOwn(async (set, slugs, _request, slug) => {
        const from = slugs.indexOf(slug);
        if (from < 0) return notInSet(set, slug);
        slugs.splice(from, 1);
        return view(set);
      }),
    ],
  ];
}

/** `packs/neetcode-150/roadmaps/neetcode.toml`: each topic, then the ones it comes after. */
const NEETCODE: readonly (readonly [string, ...string[]])[] = [
  ["Arrays & Hashing"],
  ["Two Pointers", "Arrays & Hashing"],
  ["Stack", "Arrays & Hashing"],
  ["Binary Search", "Two Pointers"],
  ["Sliding Window", "Two Pointers"],
  ["Linked List", "Two Pointers"],
  ["Trees", "Binary Search", "Linked List"],
  ["Tries", "Trees"],
  ["Heap / Priority Queue", "Trees"],
  ["Backtracking", "Trees"],
  ["Intervals", "Heap / Priority Queue"],
  ["Greedy", "Heap / Priority Queue"],
  ["Advanced Graphs", "Heap / Priority Queue", "Graphs"],
  ["Graphs", "Backtracking"],
  ["1-D Dynamic Programming", "Backtracking"],
  ["2-D Dynamic Programming", "Graphs", "1-D Dynamic Programming"],
  ["Bit Manipulation", "1-D Dynamic Programming"],
  ["Math & Geometry", "2-D Dynamic Programming", "Bit Manipulation"],
];

const ROADMAP: Omit<Schemas["RoadmapSummary"], "topics"> = {
  id: "neetcode",
  pack: "neetcode-150",
  subject: "algorithms",
  title: "NeetCode Roadmap",
  description: "The topics of the NeetCode roadmap, each after the ones it builds on.",
};

/** `testdata/dev-packs/system-design/roadmaps/foundations.toml`, the second subject's. */
const FOUNDATIONS: readonly (readonly [string, ...string[]])[] = [
  ["Requirements"],
  ["Caching", "Requirements"],
];

const FOUNDATIONS_ROADMAP: Omit<Schemas["RoadmapSummary"], "topics"> = {
  id: "foundations",
  pack: "system-design",
  subject: "system-design",
  title: "Foundations",
  description: "What to know before designing a system in an interview.",
};

/** The topics in the order to read them: the file's order, each after the ones it builds on. */
function readingOrder(graph: readonly (readonly [string, ...string[]])[]): string[] {
  const left = [...graph];
  const read: string[] = [];
  while (left.length > 0) {
    const ready = left.findIndex(([, ...before]) => before.every((name) => read.includes(name)));
    const [[name]] = left.splice(Math.max(ready, 0), 1) as [readonly [string, ...string[]]];
    read.push(name);
  }
  return read;
}

/** The roadmap laid out with the progress on `problems`, as the server does it. */
function roadmap(
  problems: readonly MockProblem[],
  graph: readonly (readonly [string, ...string[]])[] = NEETCODE,
  summary: Omit<Schemas["RoadmapSummary"], "topics"> = ROADMAP,
): Schemas["Roadmap"] {
  const reading = readingOrder(graph);
  const after = new Map(graph.map(([name, ...before]) => [name, before]));
  /** The longest path to a topic from one with no prerequisites. */
  const layerOf = (name: string): number =>
    Math.max(0, ...(after.get(name) ?? []).map((before) => layerOf(before) + 1));
  const layers = graph.map(([name]) => layerOf(name));
  const topics = graph.map(([name], at): Schemas["RoadmapTopic"] => {
    const of = problems.filter((problem) => problem.topics[0] === name);
    const tally = (list: typeof of) => ({
      total: list.length,
      solved: list.filter(({ status }) => status === "solved").length,
    });
    const { total, solved } = tally(of);
    const layer = layers[at] ?? 0;
    return {
      name,
      layer,
      position: layers.slice(0, at).filter((other) => other === layer).length,
      order: reading.indexOf(name),
      total,
      solved,
      attempted: of.filter(({ status }) => status === "attempted").length,
      by_difficulty: {
        easy: tally(of.filter(({ difficulty }) => difficulty === "easy")),
        medium: tally(of.filter(({ difficulty }) => difficulty === "medium")),
        hard: tally(of.filter(({ difficulty }) => difficulty === "hard")),
      },
      done: total > 0 && solved === total,
      problems: of.map(({ slug, title, difficulty, status }) => ({
        slug,
        title,
        difficulty,
        status,
      })),
    };
  });
  return {
    ...summary,
    topics: topics.sort((a, b) => a.layer - b.layer || a.position - b.position),
    edges: graph.flatMap(([to, ...before]) => before.map((from) => ({ from, to }))),
  };
}

/** `GET /api/stats`: counted from the mock's problems and submissions, as the server counts them. */
function stats(
  problems: readonly MockProblem[],
  submissions: readonly Schemas["SubmissionDetail"][],
  now = new Date(),
): Schemas["Stats"] {
  const DAY = 86_400_000;
  const dayOf = (ms: number) => {
    const date = new Date(ms);
    return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY);
  };
  const isoOf = (days: number) => new Date(days * DAY).toISOString().slice(0, 10);
  const mondayOf = (days: number) => days - ((((days + 3) % 7) + 7) % 7);

  type History = { days: Set<number>; first: boolean | null; timed: number[] };
  const histories = new Map<string, History>();
  for (const one of [...submissions].sort((a, b) => a.id - b.id)) {
    const history = histories.get(one.slug) ?? {
      days: new Set<number>(),
      first: null,
      timed: [],
    };
    const accepted = one.mode === "submit" && one.verdict === "accepted";
    if (accepted) {
      history.days.add(dayOf(one.created_at));
      if (one.solve_time_seconds !== null) history.timed.push(one.solve_time_seconds);
    }
    if (one.mode === "submit" && one.verdict !== "internal_error" && history.first === null) {
      history.first = accepted;
    }
    histories.set(one.slug, history);
  }

  const tally = () => ({ solved: 0, total: 0 });
  const byDifficulty: Schemas["StatsByDifficulty"] = {
    easy: tally(),
    medium: tally(),
    hard: tally(),
  };
  type Topic = { total: number; solved: number; right: number; timed: number[] };
  const byTopic = new Map<string, Topic>();
  let solved = 0;
  for (const problem of problems) {
    byDifficulty[problem.difficulty].total += 1;
    const history = histories.get(problem.slug);
    const done = history !== undefined && history.days.size > 0;
    if (done) {
      solved += 1;
      byDifficulty[problem.difficulty].solved += 1;
    }
    const topicName = problem.topics[0];
    if (topicName !== undefined) {
      const topic = byTopic.get(topicName) ?? { total: 0, solved: 0, right: 0, timed: [] };
      topic.total += 1;
      if (done && history !== undefined) {
        topic.solved += 1;
        if (history.first === true) topic.right += 1;
        topic.timed.push(...history.timed);
      }
      byTopic.set(topicName, topic);
    }
  }

  const median = (times: readonly number[]): number | null => {
    if (times.length === 0) return null;
    const sorted = [...times].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 1) return sorted[middle] ?? null;
    return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
  };
  const topics: Schemas["StatsTopic"][] = [...byTopic].map(([name, topic]) => ({
    name,
    total: topic.total,
    solved: topic.solved,
    right_first_time: topic.right,
    usual_time_seconds: median(topic.timed),
    ranked: topic.solved >= 3,
  }));
  topics.sort((a, b) => {
    if (a.ranked !== b.ranked) return a.ranked ? -1 : 1;
    if (a.ranked) {
      const share = a.right_first_time * b.solved - b.right_first_time * a.solved;
      if (share !== 0) return share;
      if (a.usual_time_seconds !== null && b.usual_time_seconds !== null) {
        if (a.usual_time_seconds !== b.usual_time_seconds) {
          return b.usual_time_seconds - a.usual_time_seconds;
        }
      } else if (a.usual_time_seconds !== null) return -1;
      else if (b.usual_time_seconds !== null) return 1;
    }
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  });

  const currentMonday = mondayOf(dayOf(now.getTime()));
  const firstMonday = currentMonday - 7 * 11;
  const weeks: Schemas["StatsWeek"][] = Array.from({ length: 12 }, (_, at) => ({
    start: isoOf(firstMonday + 7 * at),
    new: 0,
    reviewed: 0,
  }));
  const weekOf = (day: number) => {
    const offset = mondayOf(day) - firstMonday;
    if (offset < 0 || offset % 7 !== 0) return -1;
    const index = offset / 7;
    return index < weeks.length ? index : -1;
  };
  for (const history of histories.values()) {
    const days = [...history.days].sort((a, b) => a - b);
    const [first, ...rest] = days;
    if (first === undefined) continue;
    const week = weekOf(first);
    const entry = weeks[week];
    if (entry) entry.new += 1;
    for (const day of rest) {
      const index = weekOf(day);
      const review = weeks[index];
      if (review) review.reviewed += 1;
    }
  }

  return { solved, total: problems.length, by_difficulty: byDifficulty, weeks, topics };
}

/** A wiki page as the mock keeps it; its problems and backlinks are worked out on request. */
type MockPage = Schemas["WikiPageSummary"] & {
  /** The slugs of the problems it walks through. */
  problems: string[];
  markdown: string;
  images: Record<string, string>;
  visuals?: Record<string, Schemas["PageVisual"]>;
};

const ARROWS =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='16'%3E%3Cpath d='M0 8l12-6v12zM120 8l-12-6v12z'/%3E%3C/svg%3E";

/** In the server's order: the pages about no topic, then by topic, each topic's overview first. */
function wikiPages(): MockPage[] {
  return [
    {
      slug: "big-o",
      pack: "starter",
      subject: "algorithms",
      title: "Big-O at a glance",
      topics: [],
      overview: null,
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
        "Walk a sorted list from both ends.\n\n![Two pointers closing in](arrows.svg)\n\n## Template\n\n```\nlo, hi = 0, len(nums) - 1\n```\n\n## Traps\n\nOn an unsorted list, a [hash map](wiki:hash-map-lookup) does the same work.",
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

/** The second subject's lessons: `testdata/dev-packs/system-design/wiki/`, in its roadmap's order. */
function lessonPages(): MockPage[] {
  return [
    {
      slug: "requirements",
      pack: "system-design",
      subject: "system-design",
      title: "Requirements",
      topics: ["Requirements"],
      overview: "Ask what it must do before how",
      problems: [],
      markdown:
        "Start an interview by agreeing on what the system must do.\n\n## How much it takes\n\nThese numbers decide where the [cache](wiki:caching) goes.",
      images: {},
    },
    {
      slug: "caching",
      pack: "system-design",
      subject: "system-design",
      title: "Caching",
      topics: ["Caching"],
      overview: "Keep what is read often close",
      problems: [],
      markdown:
        "A cache keeps a copy of what is read often.\n\n![A read that the cache answers, and one that goes on to the database](visuals/cache-read.json)\n\n## When it helps\n\nCheck [the requirements](wiki:requirements) first.",
      images: {},
      visuals,
    },
  ];
}

const pageSummary = ({
  slug,
  pack,
  subject,
  title,
  topics,
  overview,
}: MockPage): Schemas["WikiPageSummary"] => ({ slug, pack, subject, title, topics, overview });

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
    const { code_size_px, app_text_percent, blind } = update;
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
    if (blind != null) data.settings.blind = blind;
    return json(data.settings);
  });
}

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

/** The subjects a mock server has: Algorithms alone, as a release build, or with System design. */
export type MockSubjects = "one" | "two";

export function createMockApi(options: { progress?: DemoProgress; subjects?: MockSubjects } = {}) {
  /* Fresh on every call, and mutable: handlers that write change it. */
  const preset = options.progress ?? (SEED_HISTORY ? "full" : undefined);
  const demo = preset ? demoData(preset, Date.now()) : null;
  const data = {
    problems: demo ? demo.problems : problems(),
    wiki: options.subjects === "two" ? [...wikiPages(), ...lessonPages()] : wikiPages(),
    /** The subjects the packs teach, by id. */
    subjects: options.subjects === "two" ? ["algorithms", "system-design"] : ["algorithms"],
    /** The roadmaps, as the packs list them. */
    roadmaps: options.subjects === "two" ? [ROADMAP, FOUNDATIONS_ROADMAP] : [ROADMAP],
    /** The packs' sets, then the user's, oldest first. */
    sets: sets(),
    settings: {
      theme: "system",
      code_size_px: 13,
      app_text_percent: 100,
      blind: false,
    } as Schemas["Settings"],
    machine: machine(),
    agents: agents(),
    /** Saved drafts by slug; a problem without one shows its starter code. */
    drafts: new Map<string, Schemas["Draft"]>(
      // The first problem to review was left half done: starting it keeps that under Not run.
      demo
        ? demo.problems
            .filter((problem) => problem.status === "solved")
            .slice(0, 1)
            .map((problem): [string, Schemas["Draft"]] => [
              problem.slug,
              {
                code: "class Solution:\n    def twoSum(self, nums, target):\n        seen = {}\n        # half done, never run\n",
                saved_at: Date.now() - 2 * 86_400_000,
              },
            ])
        : [],
    ),
    /** The user's test cases by slug, oldest first. */
    cases: new Map<string, Schemas["TestCase"][]>(),
    /** Newest first. */
    submissions: demo ? demo.submissions : [],
    /** Which of `count` problems `GET /api/pick` answers, from 0; a test sets its own. */
    choose: (count: number) => Math.floor(Math.random() * count),
    /** When each solved problem comes back, by slug. */
    reviews: new Map<string, MockReview>(
      demo
        ? demo.problems
            .filter((problem) => problem.status === "solved")
            // One late, two today, then one a day and further apart.
            .map((problem, at) => [
              problem.slug,
              mockReview(
                [-1, 0, 0, 1, 3][at] ?? 5 * at,
                at === 0 ? { solve_time_seconds: 1120 } : {},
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
   * its main topic, then those that explain it too.
   */
  const pagesAbout = ({ slug, topics }: MockProblem) => {
    const [main = ""] = topics;
    const rank = (page: MockPage) =>
      page.topics[0] === main ? 0 : page.topics.includes(main) ? 1 : 2;
    return data.wiki
      .filter(
        (page) => page.problems.includes(slug) || page.topics.some((one) => topics.includes(one)),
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
  const reviews = mockReviews(data, answered, starterOf, now);
  let saves = 0;
  const star =
    (starred: boolean): MockHandler =>
    (_request, { slug = "" }) => {
      const problem = data.problems.find((p) => p.slug === slug);
      if (!problem) return refuse(404, "unknown_problem", `No pack has a problem "${slug}"`);
      problem.starred = starred;
      return json({ slug, starred } satisfies Schemas["Star"]);
    };
  const casesOf = (slug: string) => data.cases.get(slug) ?? [];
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
        const within = problemsOf(new URL(request.url).searchParams.get("set"));
        if (within instanceof Response) return within;
        const ordered = inSet(within.map(index), null, data.settings.blind);
        return json(ordered.map(({ problem }) => problem));
      },
    ],
    [
      "GET /api/pick",
      (request) => {
        const filters = parseFilters(new URL(request.url).searchParams);
        const within = problemsOf(filters.set || null);
        if (within instanceof Response) return within;
        const unsolved = search(within.map(index), filters).filter((p) => p.status !== "solved");
        const picked = unsolved[data.choose(unsolved.length)];
        return picked
          ? json(picked)
          : refuse(404, "nothing_to_pick", "every problem that passes these filters is solved");
      },
    ],
    ...setRoutes(data, listed),
    ...reviews.routes,
    [
      "GET /api/subjects",
      () => {
        const of = (id: string) => ({
          roadmaps: data.roadmaps.filter((one) => one.subject === id).map(({ id }) => id),
          pages: data.wiki.filter((page) => page.subject === id).length,
        });
        const subjects: Schemas["Subject"][] = data.subjects.map((id) =>
          id === "algorithms"
            ? {
                id,
                title: "Algorithms",
                packs: ["starter", "neetcode-150"],
                ...of(id),
                topics: data.roadmaps.includes(ROADMAP) ? NEETCODE.length : 0,
                problems: data.problems.length,
                solved: data.problems.filter(({ status }) => status === "solved").length,
              }
            : {
                id,
                title: "System design",
                packs: ["system-design"],
                ...of(id),
                topics: data.roadmaps.includes(FOUNDATIONS_ROADMAP) ? FOUNDATIONS.length : 0,
                problems: 0,
                solved: 0,
              },
        );
        return json(subjects);
      },
    ],
    [
      "GET /api/roadmaps",
      (request) => {
        const subject = new URL(request.url).searchParams.get("subject");
        if (subject !== null && !data.subjects.includes(subject)) {
          return refuse(404, "unknown_subject", `there is no subject \`${subject}\``);
        }
        return json(
          data.roadmaps
            .filter((one) => subject === null || one.subject === subject)
            .map((one) => ({
              ...one,
              topics: (one === ROADMAP ? NEETCODE : FOUNDATIONS).length,
            })),
        );
      },
    ],
    [
      "GET /api/roadmaps/{id}",
      (_request, { id = "" }) => {
        const found = data.roadmaps.find((one) => one.id === id);
        if (!found) return refuse(404, "unknown_roadmap", `there is no roadmap \`${id}\``);
        return json(
          found === ROADMAP
            ? roadmap(data.problems)
            : roadmap(data.problems, FOUNDATIONS, FOUNDATIONS_ROADMAP),
        );
      },
    ],
    ["GET /api/problems/{slug}", forProblem((problem) => json(detail(problem)))],
    ["GET /api/drafts/{slug}", forProblem((problem) => json(draftOf(problem)))],
    [
      "PUT /api/drafts/{slug}",
      forProblem(async (problem, request) => {
        const { code, keep_current } = (await request.json()) as Schemas["NewDraft"];
        if (keep_current && data.drafts.get(problem.slug)?.code !== code) reviews.keep(problem);
        saves += 1;
        data.drafts.set(problem.slug, { code, saved_at: saves });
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
      "GET /api/wiki",
      (request) => {
        const params = new URL(request.url).searchParams;
        const text = (params.get("text") ?? "").trim().toLowerCase();
        const subject = params.get("subject");
        if (subject !== null && !data.subjects.includes(subject)) {
          return refuse(404, "unknown_subject", `there is no subject \`${subject}\``);
        }
        return json(
          data.wiki
            .filter(
              ({ slug, title, topics: [topic = ""] }) =>
                slug.includes(text) || `${topic} ${title}`.trim().toLowerCase().includes(text),
            )
            .filter((page) => subject === null || page.subject === subject)
            .map(pageSummary),
        );
      },
    ],
    [
      "GET /api/wiki/{slug}",
      (_request, { slug = "" }) => {
        const page = data.wiki.find((one) => one.slug === slug);
        if (!page) return refuse(404, "unknown_page", `there is no wiki page \`${slug}\``);
        const same = data.wiki.filter((other) => other.topics[0] === page.topics[0]);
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
    ["GET /api/stats", () => json(stats(data.problems, data.submissions))],
    ["GET /api/settings", () => json(data.settings)],
    ["PATCH /api/settings", (request) => updateSettings(data, request)],
    ["GET /api/machine", () => json(data.machine)],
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
