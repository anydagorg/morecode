import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { createApi, type Schemas } from "../api/client";
import { createMockApi, json, refuse } from "../api/mock";
import { routes } from "../routes";
import { whenSaid } from "./progress/RecentSubmissions";

/* The middle of a day, so "2 hours ago" is the same day whenever the tests run. */
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date(2026, 11, 14, 15, 0) });
});
afterEach(() => {
  vi.useRealTimers();
});

const WEEK_STARTS = [
  "2026-09-28",
  "2026-10-05",
  "2026-10-12",
  "2026-10-19",
  "2026-10-26",
  "2026-11-02",
  "2026-11-09",
  "2026-11-16",
  "2026-11-23",
  "2026-11-30",
  "2026-12-07",
  "2026-12-14",
];
const WEEK_VALUES: readonly (readonly [number, number])[] = [
  [1, 0],
  [4, 2],
  [0, 2],
  [1, 0],
  [0, 0],
  [0, 0],
  [0, 0],
  [0, 0],
  [0, 0],
  [0, 0],
  [0, 0],
  [0, 0],
];

/** The stats of the hand-written history in crates/morecode-core/tests/stats.rs. */
const HAND_STATS: Schemas["Stats"] = {
  solved: 6,
  total: 8,
  by_difficulty: {
    easy: { solved: 4, total: 4 },
    medium: { solved: 1, total: 2 },
    hard: { solved: 1, total: 2 },
  },
  weeks: WEEK_STARTS.map((start, at) => ({
    start,
    new: WEEK_VALUES[at]?.[0] ?? 0,
    reviewed: WEEK_VALUES[at]?.[1] ?? 0,
  })),
  topics: [
    {
      name: "Alpha",
      total: 4,
      solved: 3,
      right_first_time: 2,
      usual_time_seconds: 240,
      ranked: true,
    },
    {
      name: "Beta",
      total: 2,
      solved: 1,
      right_first_time: 1,
      usual_time_seconds: 60,
      ranked: false,
    },
    {
      name: "Gamma",
      total: 1,
      solved: 1,
      right_first_time: 1,
      usual_time_seconds: null,
      ranked: false,
    },
    {
      name: "Solo",
      total: 1,
      solved: 1,
      right_first_time: 1,
      usual_time_seconds: 50,
      ranked: false,
    },
  ],
};

function submission(over: Partial<Schemas["SubmissionDetail"]> = {}): Schemas["SubmissionDetail"] {
  return {
    id: 1,
    slug: "two-sum",
    language: "python",
    mode: "submit",
    code: "",
    verdict: "accepted",
    passed: 3,
    total: 3,
    runtime_ns: 1_200_000,
    memory_kb: 12_800,
    ref_ratio: 1.25,
    error: null,
    solve_time_seconds: 120,
    created_at: Date.now() - 2 * 3600_000,
    cases: [],
    ...over,
  };
}

function start(path = "/progress", mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  const location = () => router.state.location.pathname + router.state.location.search;
  return { mock, router, location };
}

const click = (element: Element) => act(async () => fireEvent.click(element));

test("shows the numbers of the hand-written history: solved, the 12 weeks, the ranked topics and recent submissions", async () => {
  const mock = createMockApi({ progress: "full" });
  mock.on("GET /api/stats", () => json(HAND_STATS));
  mock.on("GET /api/submissions", () =>
    json([
      submission({
        id: 2,
        slug: "two-sum",
        solve_time_seconds: 120,
        created_at: Date.now() - 2 * 3600_000,
      }),
      submission({
        id: 1,
        slug: "longest-substring",
        verdict: "wrong_answer",
        solve_time_seconds: null,
        created_at: Date.now() - 26 * 3600_000,
      }),
    ]),
  );
  start("/progress", mock);

  expect(await screen.findByText("6")).toBeTruthy();
  expect(screen.getByText("of 8 problems")).toBeTruthy();
  for (const text of ["Easy", "4 of 4", "Medium", "Hard"]) {
    expect(screen.getByText(text)).toBeTruthy();
  }
  expect(screen.getAllByText("1 of 2")).toHaveLength(2);

  // The chart: 12 accessible controls with the numbers, the same numbers as a table, and the words.
  const weeks = screen.getAllByRole("button", { name: /^Week of / });
  expect(weeks).toHaveLength(12);
  // Tab stops at the chart once, at this week, and then at the week last looked at.
  const stops = () => weeks.filter((week) => week.tabIndex === 0);
  expect(stops()).toEqual([weeks[11]]);
  const october = screen.getByRole("button", { name: "Week of 5 October: 4 new, 2 reviewed" });
  fireEvent.focus(october);
  expect(screen.getByText("Week of 5 October: 4 new, 2 reviewed")).toBeTruthy();
  fireEvent.keyDown(october, { key: "ArrowRight" });
  expect(document.activeElement).toBe(weeks[2]);
  expect(stops()).toEqual([weeks[2]]);
  expect(screen.getByText("Week of 12 October: 0 new, 2 reviewed")).toBeTruthy();
  expect(document.querySelector(".mc-weeks-svg")?.textContent).toContain("10");
  const table = screen.getByRole("table", { name: "Last 12 weeks" });
  const row = within(table).getByRole("rowheader", { name: "5 October" }).closest("tr");
  expect(row?.textContent).toContain("4");
  expect(row?.textContent).toContain("2");

  // Only ranked topics are in the table, and the note is under it.
  const topics = screen.getByRole("table", { name: "Topics to work on" });
  expect(topics.textContent).toContain("Alpha");
  expect(topics.textContent).toContain("3 of 4");
  expect(topics.textContent).toContain("2 of 3");
  expect(topics.textContent).toContain("04:00");
  expect(topics.textContent).not.toContain("Beta");
  expect(topics.textContent).not.toContain("Gamma");
  expect(
    screen.getByText("A topic is ranked once you have solved three of its problems."),
  ).toBeTruthy();

  // Recent submissions: the verdict, the problem, the time it took and when; a row opens the problem.
  const recent = screen.getByRole("link", { name: /Accepted, Two Sum, 02:00/ });
  expect(recent.getAttribute("href")).toBe("/practice/two-sum?from=progress");
  expect(recent.textContent).toContain("2 hours ago");
  expect(
    screen.getByRole("link", { name: /Wrong answer, Longest Substring/ }).textContent,
  ).toContain("Yesterday");
  expect(
    screen.getByRole("link", { name: /Accepted, Two Sum/ }).querySelector(".mc-recent-time")
      ?.textContent,
  ).toBe("02:00");
});

test("before the first solve it says so, links to the Roadmap, and still shows what was run", async () => {
  const mock = createMockApi();
  mock.data.submissions = [
    submission({
      id: 1,
      slug: "two-sum",
      mode: "run",
      verdict: "wrong_answer",
      solve_time_seconds: null,
      created_at: Date.now() - 10 * 60_000,
    }),
  ];
  const { router, location } = start("/progress", mock);
  expect(await screen.findByText("Nothing solved yet. Your progress will show here.")).toBeTruthy();
  expect(screen.getByRole("link", { name: /Wrong answer, Two Sum/ })).toBeTruthy();
  await click(screen.getByRole("link", { name: "Open the Roadmap" }));
  expect(location()).toBe("/practice?view=roadmap");
  await screen.findByRole("heading", { level: 2, name: "NeetCode Roadmap" });
  expect(router.state.location.pathname).toBe("/practice");
});

test("one solve shows one problem solved, one new week and the ranking note alone", async () => {
  const mock = createMockApi();
  mock.data.submissions = [submission({ created_at: Date.now() - 60_000 })];
  for (const problem of mock.data.problems) {
    problem.status = problem.slug === "two-sum" ? "solved" : "todo";
  }
  start("/progress", mock);
  expect(await screen.findByText("1", { selector: ".mc-solved-total strong" })).toBeTruthy();
  expect(screen.getByText("of 3 problems")).toBeTruthy();
  expect(
    screen.getByText("A topic is ranked once you have solved three of its problems."),
  ).toBeTruthy();
  expect(document.querySelector(".mc-topics-table")).toBeNull();
  expect(screen.getByRole("button", { name: /: 1 new, 0 reviewed$/ })).toBeTruthy();
  expect(screen.getByRole("link", { name: /Accepted, Two Sum/ })).toBeTruthy();
});

test("a week of 40 and a very long topic name fit the scale and the table", async () => {
  const long = "Dynamic Programming Over Very Long Sequences And Intervals";
  const mock = createMockApi();
  const stats: Schemas["Stats"] = {
    ...HAND_STATS,
    weeks: HAND_STATS.weeks.map((week, at) => (at === 5 ? { ...week, new: 40 } : week)),
    topics: [
      {
        name: long,
        total: 40,
        solved: 40,
        right_first_time: 38,
        usual_time_seconds: 960,
        ranked: true,
      },
    ],
  };
  mock.on("GET /api/stats", () => json(stats));
  start("/progress", mock);
  await screen.findByText(long);
  const scale = document.querySelector(".mc-weeks-svg")?.textContent ?? "";
  expect(scale).toContain("50");
  expect(scale).toContain("25");
  expect(scale).not.toContain("40");
  const topic = screen.getByText(long).closest("tr");
  expect(topic?.textContent).toContain("40 of 40");
  expect(topic?.textContent).toContain("38 of 40");
  expect(topic?.textContent).toContain("16:00");
});

test("a topic link opens that topic on the Roadmap, a row clicks too, and a topic in no roadmap is plain text", async () => {
  const mock = createMockApi({ progress: "full" });
  const stats: Schemas["Stats"] = {
    ...HAND_STATS,
    topics: [
      {
        name: "Sliding Window",
        total: 4,
        solved: 3,
        right_first_time: 2,
        usual_time_seconds: 1350,
        ranked: true,
      },
      {
        name: "Not On A Roadmap",
        total: 3,
        solved: 3,
        right_first_time: 1,
        usual_time_seconds: 600,
        ranked: true,
      },
    ],
  };
  mock.on("GET /api/stats", () => json(stats));
  const { location } = start("/progress", mock);
  const rows = await screen.findAllByRole("row");
  const sliding = rows.find((row) => row.textContent?.includes("Sliding Window"));
  const plain = rows.find((row) => row.textContent?.includes("Not On A Roadmap"));
  expect(sliding).toBeTruthy();
  expect(plain).toBeTruthy();
  await waitFor(() =>
    expect(
      within(sliding as HTMLElement).getByRole("link", { name: "Sliding Window" }),
    ).toBeTruthy(),
  );
  expect(within(plain as HTMLElement).queryByRole("link")).toBeNull();
  // A click anywhere on the linked row goes to the topic, not just the link.
  await click(within(sliding as HTMLElement).getByText("3 of 4"));
  expect(location()).toBe("/practice?view=roadmap&topic=Sliding+Window");
  expect(await screen.findByRole("heading", { level: 2, name: "Sliding Window" })).toBeTruthy();
  expect(within(plain as HTMLElement).queryByRole("link")).toBeNull();
});

test("when recent submissions fail the rest still shows", async () => {
  const mock = createMockApi();
  mock.on("GET /api/stats", () => json(HAND_STATS));
  mock.on("GET /api/submissions", () => refuse(500, "internal_error", "no history"));
  start("/progress", mock);
  expect(await screen.findByText("6")).toBeTruthy();
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("Could not load recent submissions");
  expect(screen.getByText("Alpha", { exact: false })).toBeTruthy();
});

test("when the stats fail the recent submissions still show", async () => {
  const mock = createMockApi();
  mock.on("GET /api/stats", () => refuse(500, "internal_error", "no stats"));
  mock.on("GET /api/submissions", () => json([submission()]));
  start("/progress", mock);
  expect((await screen.findByRole("alert")).textContent).toContain("Could not load your progress");
  expect(await screen.findByRole("link", { name: /Accepted, Two Sum/ })).toBeTruthy();
});

test("a topic that only another roadmap has leads to that roadmap", async () => {
  const mock = createMockApi();
  const [alpha] = HAND_STATS.topics;
  mock.on("GET /api/stats", () =>
    json({
      ...HAND_STATS,
      topics: ["Shared", "Only Second"].map((name) => ({ ...alpha, name })),
    }),
  );
  const roadmap = (id: string, names: string[]) => ({
    id,
    name: id,
    description: "",
    topics: names.map((name) => ({ name, after: [], solved: 0, total: 1 })),
  });
  mock.on("GET /api/roadmaps", () => json([{ id: "one" }, { id: "my two" }]));
  mock.on("GET /api/roadmaps/{id}", (_request, params) =>
    json(
      params.id === "one"
        ? roadmap("one", ["Shared"])
        : roadmap("my two", ["Shared", "Only Second"]),
    ),
  );
  start("/progress", mock);
  const href = async (name: string) =>
    (await screen.findByRole("link", { name })).getAttribute("href");
  expect(await href("Shared")).toBe("/practice?view=roadmap&topic=Shared");
  expect(await href("Only Second")).toBe("/practice?view=roadmap&roadmap=my+two&topic=Only+Second");
});

test("yesterday is the day before, not a day of hours", () => {
  const now = new Date(2026, 11, 14, 9, 0).getTime();
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0).getTime();
  expect(whenSaid(at(14, 1), now)).toBe("8 hours ago");
  expect(whenSaid(at(13, 23), now)).toBe("Yesterday");
  expect(whenSaid(at(13, 1), now)).toBe("Yesterday");
  expect(whenSaid(at(12, 23), now)).toBe("2 days ago");
  expect(whenSaid(at(8, 23), now)).toBe("6 days ago");
  expect(whenSaid(at(7, 9), now)).toBe("7 Dec");
  expect(whenSaid(new Date(2025, 11, 31, 9, 0).getTime(), now)).toBe("31 Dec 2025");
  // Over midnight by a few minutes is still minutes.
  expect(whenSaid(now - 9 * 3600_000 - 60_000, now - 9 * 3600_000 + 60_000)).toBe("2 minutes ago");
});
