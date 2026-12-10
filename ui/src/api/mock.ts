/*
 * The API without a server: a `fetch` for `createApi`, used by tests and by `npm run dev:mock`.
 * A screen that needs a route adds it here (or per test with `on`), typed by the schema.
 */
import type { Fetch, Schemas } from "./client";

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

function problems(): Schemas["ProblemSummary"][] {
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
    checker: { kind: "exact" },
    limits: { time_factor: 3, memory_mb: 256 },
    video: "https://example.org/videos/walkthrough",
    statement: `Solve **${summary.title}**.\n\n## Constraints\n\n- \`0 <= len(s) <= 5 * 10^4\``,
    hints: ["Think of a window.", "Slide it along."],
    solution: "## Sliding window\n\nGrow the window one character at a time.",
    starter: `class Solution:\n    def ${method}(self, s: str) -> int:\n        pass\n`,
    examples: [{ number: 1, args: ["abcabcbb"], expected: 3 }],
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

/** A machine with 8 cores and 16 GB, the limits the server would report for it. */
function machine(): Schemas["Machine"] {
  return {
    cores: 8,
    memory_mb: 16384,
    cpu_limited_by_cgroup: false,
    memory_limited_by_cgroup: false,
    min_memory_budget_mb: 256,
    max_memory_budget_mb: 12288,
    workers: 4,
    memory_budget_mb: 2048,
    load: { used_workers: 0, reserved_mb: 0, queued: 0, running: 0 },
    calibration: {
      speed_factor: 1.25,
      calibrated_at: Date.UTC(2026, 11, 1, 9, 30),
      current: true,
    },
    sandbox: {
      level: "full",
      report: "bubblewrap: available\ncgroup v2: available\nrlimits: available",
      layers: [
        { name: "bubblewrap", available: true, detail: "new user, PID and network namespaces" },
        { name: "cgroup v2", available: true, detail: "CPU and memory limits" },
        { name: "rlimits", available: true, detail: "file and process limits" },
      ],
    },
  };
}

/** `POST /api/machine/calibration`: a calibration that has already run when the stream is read. */
function calibrate(data: { machine: Schemas["Machine"] }): Response {
  const speed_factor = 1.5;
  data.machine.calibration = { speed_factor, calibrated_at: Date.now(), current: true };
  const events: Schemas["CalibrationEvent"][] = [
    { event: "queued" },
    { event: "progress", done: 0, total: 4, slug: null },
    { event: "progress", done: 1, total: 4, slug: "two-sum" },
    {
      event: "finished",
      outcome: "calibrated",
      speed_factor,
      timed: 3,
      failed: [],
      error: null,
    },
  ];
  return eventStream(events.map((event) => ({ event: event.event, data: event })));
}

/** `PATCH /api/settings` as the server answers it: the same refusals for the same values. */
function updateSettings(
  data: { settings: Schemas["Settings"]; machine: Schemas["Machine"] },
  request: Request,
): Promise<Response> | Response {
  return request.json().then((update: Schemas["SettingsUpdate"]) => {
    const { cores, min_memory_budget_mb, max_memory_budget_mb } = data.machine;
    if (update.workers != null && (update.workers < 1 || update.workers > cores)) {
      return refuse(422, "invalid_workers", `Workers must be from 1 to the ${cores} cores here.`);
    }
    const budget = update.memory_budget_mb;
    if (budget != null && (budget < min_memory_budget_mb || budget > max_memory_budget_mb)) {
      return refuse(
        422,
        "invalid_memory_budget_mb",
        `The memory budget must be from ${min_memory_budget_mb} to ${max_memory_budget_mb} MB here.`,
      );
    }
    if (update.theme != null && !["system", "paper", "paper-dark"].includes(update.theme)) {
      return refuse(422, "invalid_theme", `There is no theme called ${update.theme}.`);
    }
    if (update.workers != null) data.settings.workers = update.workers;
    if (budget != null) data.settings.memory_budget_mb = budget;
    if (update.theme != null) data.settings.theme = update.theme;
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

export function createMockApi() {
  /* Fresh on every call, and mutable: handlers that write change it. */
  const data = {
    problems: problems(),
    settings: { theme: "system", workers: 4, memory_budget_mb: 2048 } as Schemas["Settings"],
    machine: machine(),
    /** Saved drafts by slug; a problem without one shows its starter code. */
    drafts: new Map<string, Schemas["Draft"]>(),
    /** Seconds spent by slug. */
    time: new Map<string, number>(),
  };
  /** A route of one problem: 404 for a slug no pack has. */
  const forProblem =
    (
      answer: (
        problem: Schemas["ProblemSummary"],
        request: Request,
      ) => Response | Promise<Response>,
    ): MockHandler =>
    (request, { slug = "" }) => {
      const problem = data.problems.find((p) => p.slug === slug);
      if (!problem) return refuse(404, "unknown_problem", `No pack has a problem "${slug}"`);
      return answer(problem, request);
    };
  const detail = (problem: Schemas["ProblemSummary"]) =>
    details(
      problem,
      problem.slug.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase()),
    );
  const draftOf = (problem: Schemas["ProblemSummary"]): Schemas["Draft"] =>
    data.drafts.get(problem.slug) ?? { code: detail(problem).starter, saved_at: null };
  let saves = 0;
  const star =
    (starred: boolean): MockHandler =>
    (_request, { slug = "" }) => {
      const problem = data.problems.find((p) => p.slug === slug);
      if (!problem) return refuse(404, "unknown_problem", `No pack has a problem "${slug}"`);
      problem.starred = starred;
      return json({ slug, starred } satisfies Schemas["Star"]);
    };
  const routes = new Map<string, MockHandler>([
    ["GET /api/problems", () => json(data.problems)],
    ["GET /api/problems/{slug}", forProblem((problem) => json(detail(problem)))],
    ["GET /api/drafts/{slug}", forProblem((problem) => json(draftOf(problem)))],
    [
      "PUT /api/drafts/{slug}",
      forProblem(async (problem, request) => {
        const { code } = (await request.json()) as Schemas["Code"];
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
      "GET /api/problems/{slug}/time",
      forProblem((problem) => json({ seconds: data.time.get(problem.slug) ?? 0 })),
    ],
    [
      "POST /api/problems/{slug}/time",
      forProblem(async (problem, request) => {
        const { seconds } = (await request.json()) as Schemas["AddTime"];
        const total = (data.time.get(problem.slug) ?? 0) + seconds;
        data.time.set(problem.slug, total);
        return json({ seconds: total } satisfies Schemas["TimeSpent"]);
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
    ["GET /api/settings", () => json(data.settings)],
    ["PATCH /api/settings", (request) => updateSettings(data, request)],
    ["GET /api/machine", () => json(data.machine)],
    ["POST /api/machine/calibration", () => calibrate(data)],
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
