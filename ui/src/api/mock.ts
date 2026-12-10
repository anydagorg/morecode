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
  };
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
    ["PUT /api/stars/{slug}", star(true)],
    ["DELETE /api/stars/{slug}", star(false)],
    ["GET /api/settings", () => json(data.settings)],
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
