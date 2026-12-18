import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { createApi, type Schemas } from "../api/client";
import { createMockApi, json, refuse } from "../api/mock";
import { routes } from "../routes";

type Mock = ReturnType<typeof createMockApi>;
type Step = Schemas["Step"];

afterEach(() => {
  localStorage.clear();
  vi.useRealTimers();
});

function show(mock: Mock = createMockApi(), path = "/today") {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  return { mock, router, at: () => router.state.location.pathname + router.state.location.search };
}

/** The screen beside the sidebar. */
const main = () => document.querySelector(".mc-main") as HTMLElement;
const click = (element: Element) => act(async () => fireEvent.click(element));
const summary = (title: string, over: Partial<Schemas["ProblemSummary"]> = {}) =>
  ({
    slug: title.toLowerCase().replaceAll(" ", "-"),
    pack: "starter",
    title,
    difficulty: "medium",
    topics: ["Sliding Window"],
    status: "todo",
    starred: false,
    best_runtime_ns: null,
    topics_hidden: false,
    ...over,
  }) satisfies Schemas["ProblemSummary"];
const due = (title: string, over: Partial<Schemas["ProblemSummary"]> = {}): Schemas["Review"] => ({
  problem: summary(title, over),
  state: "due",
  day: "2026-12-01",
  days: 0,
  step: 1,
  if_passed: { kind: "next_step", days: 7 },
  mastered_on: null,
  by_hand: false,
  started_at: null,
  solved_at: null,
  solve_time_seconds: null,
  struggles: [],
});

/** What the server says today: one area, with these steps. */
function steps(list: Step[], over: Partial<Schemas["Area"]> = {}, mock = createMockApi()) {
  mock.on("GET /api/today", () =>
    json({
      areas: [
        {
          id: "algorithms",
          name: "Algorithms",
          solved: 64,
          total: 152,
          solved_this_week: 7,
          steps: list,
          ...over,
        },
      ],
    } satisfies Schemas["Today"]),
  );
  return mock;
}

/** 112 days ending on Tuesday 15 December 2026, each as `counts` says (from the oldest). */
function activity(
  counts: (at: number) => Partial<Schemas["Day"]> = () => ({}),
  streak: Schemas["Streak"] = { current: 0, longest: 0, today_done: false },
): Schemas["Activity"] {
  const last = Date.UTC(2026, 11, 15) / 86_400_000;
  return {
    days: Array.from({ length: 112 }, (_, at) => ({
      date: new Date((last - 111 + at) * 86_400_000).toISOString().slice(0, 10),
      solved: 0,
      reviewed: 0,
      read: 0,
      ...counts(at),
    })),
    streak,
  };
}

const ready = () => screen.findByRole("heading", { level: 2, name: "Algorithms" });
const stepOf = (title: RegExp | string) => screen.getByText(title).closest("li") as HTMLElement;

test("Review: the problems' titles and the time, and Start opens the first, as the list's card did", async () => {
  const mock = steps([
    {
      kind: "review",
      problems: [due("Two Sum", { difficulty: "easy" }), due("Longest Substring")],
      estimate_seconds: 540,
    },
  ]);
  const { at } = show(mock);
  await ready();
  const found = stepOf("Review 2 problems");
  expect(found.textContent).toContain("Two Sum, Longest Substring · ~9 min");
  const start = within(found).getByRole("button", { name: "Start: Two Sum" });
  expect(start.getAttribute("aria-describedby")).toBeTruthy();
  await click(start);
  expect(at()).toBe("/problems/two-sum?from=review");
});

test("Review: one problem is said in the singular, and without a time it says none", async () => {
  show(steps([{ kind: "review", problems: [due("Two Sum")] }]));
  await ready();
  const found = stepOf("Review 1 problem");
  expect(found.textContent).not.toContain("min");
});

test("Continue: the problem, its difficulty, topic and saved draft, and Open opens it", async () => {
  const saved = Date.now() - 3 * 86_400_000;
  const day = new Intl.DateTimeFormat("en-GB", { weekday: "long" }).format(saved);
  const mock = steps([
    {
      kind: "continue",
      problem: summary("Minimum Window Substring", { difficulty: "hard" }),
      last_worked_at: saved,
      draft_saved_at: saved,
      usual_seconds: 2400,
    },
  ]);
  const { at } = show(mock);
  await ready();
  const found = stepOf("Continue Minimum Window Substring");
  expect(found.textContent).toContain(
    `Hard · Sliding Window · your draft from ${day} is kept · ~40 min`,
  );
  await click(within(found).getByRole("button", { name: "Open: Minimum Window Substring" }));
  expect(at()).toBe("/problems/minimum-window-substring");
});

test("Continue: a draft saved today, none, and hidden topics each read right", async () => {
  const now = Date.now();
  const mock = steps([
    {
      kind: "continue",
      problem: summary("Min Stack", { topics_hidden: true }),
      last_worked_at: now,
      draft_saved_at: now,
    },
  ]);
  show(mock);
  await ready();
  const found = stepOf("Continue Min Stack");
  // The topic is not said while the problem is blind.
  expect(found.textContent).toContain("Medium · your draft from today is kept");
  expect(found.textContent).not.toContain("Sliding Window");

  document.body.innerHTML = "";
  steps([{ kind: "continue", problem: summary("Min Stack"), last_worked_at: now }], {}, mock);
  show(mock);
  await ready();
  expect(stepOf("Continue Min Stack").textContent).toContain("Medium · Sliding Window");
  expect(screen.queryByText(/draft/)).toBeNull();
});

test("Next topic: the topic and its counts, and Read opens its first lesson", async () => {
  const lesson: Schemas["WikiPageSummary"] = {
    slug: "monotonic-stack",
    pack: "starter",
    title: "Monotonic stack",
    topics: ["Stack"],
    read: false,
  };
  const mock = steps([
    { kind: "next_topic", topic: "Stack", roadmap: "neetcode", solved: 0, total: 7, lesson },
  ]);
  const { at } = show(mock);
  await ready();
  const found = stepOf("Next on the roadmap: Stack");
  expect(found.textContent).toContain("0 of 7 · read Monotonic stack first, in Learn");
  await click(within(found).getByRole("button", { name: "Read: Monotonic stack" }));
  expect(at()).toBe("/wiki/monotonic-stack");
});

test("Next topic without a lesson opens the topic's problems", async () => {
  const mock = steps([
    { kind: "next_topic", topic: "Binary Search", roadmap: "neetcode", solved: 2, total: 7 },
  ]);
  const { at } = show(mock);
  await ready();
  expect(stepOf("Next on the roadmap: Binary Search").textContent).toContain("2 of 7");
  await click(screen.getByRole("button", { name: "Open: Binary Search" }));
  expect(at()).toBe("/problems?topic=Binary+Search");
});

test("the steps are numbered in the server's order, and the card has its numbers and links", async () => {
  const mock = steps([
    { kind: "review", problems: [due("Two Sum")] },
    { kind: "continue", problem: summary("Min Stack"), last_worked_at: 1 },
    { kind: "next_topic", topic: "Stack", roadmap: "neetcode", solved: 0, total: 7 },
  ]);
  const { at } = show(mock);
  await ready();
  const items = within(main().querySelector("ol") as HTMLElement).getAllByRole("listitem");
  expect(items.map((item) => item.textContent?.[0])).toEqual(["1", "2", "3"]);
  expect(items.map((item) => item.querySelector("b")?.textContent)).toEqual([
    "Review 1 problem",
    "Continue Min Stack",
    "Next on the roadmap: Stack",
  ]);
  expect(screen.getByText("64 of 152 solved")).toBeTruthy();
  expect(screen.getByText("7 this week")).toBeTruthy();
  const meter = screen.getByRole("progressbar", { name: "Algorithms: solved" });
  expect(meter.getAttribute("aria-valuenow")).toBe("64");
  expect(meter.getAttribute("aria-valuemax")).toBe("152");
  // The card's own link, not the tab of the same name.
  const link = screen.getAllByRole("link", { name: "Problems" }).find((one) => !one.closest("nav"));
  await click(link as Element);
  expect(at()).toBe("/problems");
});

test("the card's Learn leads to the learning path, and there is no Progress any more", async () => {
  const mock = steps([]);
  const { at } = show(mock);
  await ready();
  const card = within(screen.getByRole("region", { name: "Algorithms" }));
  await click(card.getByRole("link", { name: "Learn" }));
  expect(at()).toBe("/learn");
  expect(screen.queryByRole("link", { name: "See progress" })).toBeNull();
});

test("with nothing left for today it says so", async () => {
  show(steps([]));
  await ready();
  expect(screen.getByText(/Nothing left for today/)).toBeTruthy();
});

test("a first start: the strip is empty, and the roadmap's first topic is the one step", async () => {
  const mock = steps(
    [{ kind: "next_topic", topic: "Arrays & Hashing", roadmap: "neetcode", solved: 0, total: 9 }],
    { solved: 0, solved_this_week: 0 },
  );
  mock.on("GET /api/activity", () => json(activity()));
  show(mock);
  await ready();
  expect(screen.getByText("No streak yet")).toBeTruthy();
  expect(screen.getByText("Do one thing today to start one.")).toBeTruthy();
  expect(document.querySelectorAll(".mc-heat-cell.mc-heat-0")).toHaveLength(112);
  expect(
    document.querySelectorAll(".mc-heat-cell:not(.mc-heat-0):not(.mc-heat-none)"),
  ).toHaveLength(0);
  const items = within(main()).getAllByRole("listitem");
  expect(items).toHaveLength(1);
  expect(items[0]?.textContent).toContain("Start the roadmap: Arrays & Hashing");
  expect(screen.getByText("0 of 152 solved")).toBeTruthy();
  expect(screen.getByText("0 this week")).toBeTruthy();
});

test("the strip: the heat map by week, the streak, and the rule for a day", async () => {
  const mock = steps([]);
  mock.on("GET /api/activity", () =>
    json(
      activity(
        (at) =>
          at === 111
            ? { solved: 2, reviewed: 1, read: 2 }
            : at === 110
              ? { solved: 1 }
              : at === 100
                ? { read: 2 }
                : {},
        { current: 9, longest: 9, today_done: true },
      ),
    ),
  );
  show(mock);
  await ready();
  expect(screen.getByText("Your last 16 weeks, every area")).toBeTruthy();
  const map = screen.getByRole("img", {
    name: /^The last 16 weeks: 3 solved, 1 reviewed, 4 read$/,
  });
  // Tuesday today: 17 columns, the first begins on a Wednesday.
  expect(map.querySelectorAll(".mc-heat-column")).toHaveLength(17);
  expect(map.querySelectorAll(".mc-heat-cell:not(.mc-heat-none)")).toHaveLength(112);
  expect(
    map.querySelector('[title="Tuesday 15 December: 2 solved, 1 reviewed, 2 read"]')?.className,
  ).toContain("mc-heat-4");
  expect(map.querySelector('[title^="Monday 14 December"]')?.className).toContain("mc-heat-1");
  expect(map.querySelector('[title^="Friday 4 December"]')?.className).toContain("mc-heat-2");
  expect(document.querySelector(".mc-heat-key")?.textContent).toBe("LessMore");
  expect(document.querySelectorAll(".mc-heat-swatch")).toHaveLength(5);
  expect(screen.getByText("9 days")).toBeTruthy();
  expect(screen.getByText("streak, your longest yet. Done for today.")).toBeTruthy();
  expect(
    screen.getByText(
      "A day counts when you solve a problem, do a review or read a lesson, in any area.",
    ),
  ).toBeTruthy();
});

test("This week: what was solved, the practice days and a bar for each day", async () => {
  const mock = steps([]);
  mock.on("GET /api/activity", () =>
    json(
      activity((at) =>
        at === 110 ? { solved: 3, reviewed: 1 } : at === 111 ? { solved: 2 } : { solved: 5 },
      ),
    ),
  );
  show(mock);
  await ready();
  const week = screen.getByRole("region", { name: "This week" });
  // Monday and Tuesday count; the days before them belong to the weeks before.
  expect(within(week).getByText("5").nextSibling?.textContent).toBe("solved");
  expect(within(week).getByText("2").nextSibling?.textContent).toBe("practice days");
  const bars = week.querySelectorAll<HTMLElement>(".mc-home-bar");
  expect(bars).toHaveLength(7);
  expect([...bars].map((bar) => bar.style.height)).toEqual([
    "100%",
    "50%",
    "0%",
    "0%",
    "0%",
    "0%",
    "0%",
  ]);
  expect(within(week).getByText("Mon")).toBeTruthy();
  expect(within(week).getByText("Sun")).toBeTruthy();
  expect(screen.getByText("More areas")).toBeTruthy();
});

test("the heading is today's date, with a greeting for the hour", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 15, 9, 30));
  show(steps([]));
  expect(screen.getByText("Tuesday 15 December")).toBeTruthy();
  expect(screen.getByText("Good morning")).toBeTruthy();
  await ready();
});

test("while it loads it says so, and the heading is there at once", async () => {
  const mock = steps([]);
  mock.on("GET /api/today", () => new Promise<Response>(() => {}));
  mock.on("GET /api/activity", () => new Promise<Response>(() => {}));
  show(mock);
  expect(screen.getByRole("heading", { level: 1, name: "Home" })).toBeTruthy();
  expect(screen.getByText("Loading today's steps…")).toBeTruthy();
  expect(screen.getByText("Loading your activity…")).toBeTruthy();
});

test("when the steps cannot be read it says so with Try again, and the strip stays", async () => {
  const mock = createMockApi();
  let broken = true;
  mock.on("GET /api/today", () =>
    broken ? refuse(500, "internal_error", "no steps") : json({ areas: [] }),
  );
  show(mock);
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("Could not load today's steps");
  expect(alert.textContent).toContain("no steps");
  expect(screen.getByRole("img", { name: /^The last 16 weeks/ })).toBeTruthy();
  broken = false;
  await click(within(alert).getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
});

test("when the activity cannot be read, the card is still there", async () => {
  const mock = steps([{ kind: "review", problems: [due("Two Sum")] }]);
  mock.on("GET /api/activity", () => refuse(500, "internal_error", "no activity"));
  show(mock);
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("Could not load your activity");
  await ready();
  expect(screen.getByRole("button", { name: "Start: Two Sum" })).toBeTruthy();
  expect(screen.queryByRole("region", { name: "This week" })).toBeNull();
});

test("the mock's own Home is whole: its review, its draft and its next topic", async () => {
  const mock = createMockApi();
  mock.data.reviews.clear();
  const two = mock.data.problems.find((one) => one.slug === "two-sum");
  if (two) two.status = "solved";
  mock.data.reviews.set("two-sum", {
    state: "due",
    day: "2026-12-01",
    days: 0,
    step: 1,
    if_passed: { kind: "next_step", days: 7 },
    mastered_on: null,
    by_hand: false,
    started_at: null,
    solved_at: null,
    solve_time_seconds: null,
    struggles: [],
  });
  show(mock);
  await ready();
  expect(screen.getByRole("button", { name: "Start: Two Sum" })).toBeTruthy();
  expect(screen.getByText(/^Next on the roadmap: /)).toBeTruthy();
  expect(screen.getByText("1 of 3 solved")).toBeTruthy();
});
