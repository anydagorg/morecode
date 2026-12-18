import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { createApi, type Schemas } from "../api/client";
import { createMockApi, json, refuse } from "../api/mock";
import { routes } from "../routes";

type Mock = ReturnType<typeof createMockApi>;
type Review = Schemas["Review"];
type Topic = Schemas["PathItem"];

/** Thursday 17 December 2026, at ten in the morning where the test runs. */
const NOW = new Date(2026, 11, 17, 10);
const at = (daysAgo: number) => new Date(2026, 11, 17 - daysAgo, 12).getTime();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  localStorage.clear();
  vi.useRealTimers();
});

function show(mock: Mock = createMockApi(), path = "/today") {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  return {
    mock,
    router,
    where: () => router.state.location.pathname + router.state.location.search,
  };
}

const main = () => within(screen.getByRole("main"));
const click = (element: Element) => act(async () => fireEvent.click(element));
/** Today with its numbers and its due table read. */
const ready = () => screen.findByRole("heading", { level: 2, name: "Due for review" });

const summary = (title: string, over: Partial<Schemas["ProblemSummary"]> = {}) =>
  ({
    slug: title.toLowerCase().replaceAll(" ", "-"),
    pack: "starter",
    title,
    difficulty: "medium",
    topics: ["Hash maps"],
    status: "solved",
    starred: false,
    best_runtime_ns: null,
    topics_hidden: false,
    ...over,
  }) satisfies Schemas["ProblemSummary"];

const due = (
  title: string,
  over: Partial<Review> = {},
  problem: Partial<Schemas["ProblemSummary"]> = {},
): Review => ({
  problem: summary(title, problem),
  state: "due",
  day: "2026-12-17",
  days: 0,
  step: 1,
  if_passed: { kind: "next_step", days: 7 },
  mastered_on: null,
  by_hand: false,
  started_at: null,
  solved_at: at(3),
  solve_time_seconds: null,
  struggles: [],
  ...over,
});

const reviews = (
  today: Review[],
  more: { coming?: Review[]; mastered?: Review[] } = {},
): Schemas["Reviews"] => ({ today, coming: more.coming ?? [], mastered: more.mastered ?? [] });

const problem = (slug: string, solved: boolean): Topic["problems"][number] => ({
  slug,
  title: slug.replaceAll("-", " ").replace(/^./, (one) => one.toUpperCase()),
  difficulty: "medium",
  status: solved ? "solved" : "todo",
  solved,
  topics_hidden: false,
});

const topic = (number: number, name: string, over: Partial<Topic> = {}): Topic => ({
  number,
  slug: name.toLowerCase().replaceAll(" ", "-"),
  name,
  group: null,
  builds_on: [],
  lesson: { minutes: 0, read: false, parts: [] },
  problems: [],
  solved: 0,
  total: 0,
  state: "not_started",
  ...over,
});

const path = (topics: Topic[], current: string | null = null): Schemas["Path"] => ({
  topics,
  current,
  done: topics.filter((one) => one.state === "done").length,
  total: topics.length,
});

const totals = (over: Partial<Schemas["Area"]> = {}, steps: Schemas["Step"][] = []) =>
  ({
    areas: [
      {
        id: "algorithms",
        name: "Algorithms",
        solved: 23,
        total: 150,
        solved_this_week: 3,
        steps,
        ...over,
      },
    ],
  }) satisfies Schemas["Today"];

/** The week's activity: `week` has one count for each day from Monday. */
function activity(
  week: number[],
  streak: Schemas["Streak"] = { current: 0, longest: 0, today_done: false },
): Schemas["Activity"] {
  // Thursday: Monday is three days back; the seven days end today.
  const days = Array.from({ length: 7 }, (_, index): Schemas["Day"] => {
    const back = 6 - index;
    const date = new Date(2026, 11, 17 - back);
    const pad = (n: number) => String(n).padStart(2, "0");
    // Only the week's days up to today are counted; those before Monday are empty.
    const weekday = 3 - back;
    return {
      date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
      solved: weekday >= 0 ? (week[weekday] ?? 0) : 0,
      reviewed: 0,
      read: 0,
    };
  });
  return { days, streak };
}

function serve(
  mock: Mock,
  data: {
    reviews?: Schemas["Reviews"];
    path?: Schemas["Path"];
    activity?: Schemas["Activity"];
    today?: Schemas["Today"];
  },
) {
  if (data.reviews) mock.on("GET /api/reviews", () => json(data.reviews));
  if (data.path) mock.on("GET /api/path", () => json(data.path));
  if (data.activity) mock.on("GET /api/activity", () => json(data.activity));
  if (data.today) mock.on("GET /api/today", () => json(data.today));
  return mock;
}

test("with reviews due: the date, Today, Start review, the numbers and the table", async () => {
  const mock = serve(createMockApi(), {
    reviews: reviews(
      [
        due("Group Anagrams", { step: 1, solved_at: at(1) }, { difficulty: "medium" }),
        due("Two Sum", { step: 0, solved_at: at(3) }, { difficulty: "easy", topics: ["Arrays"] }),
        due(
          "Top K Frequent",
          { step: 3, if_passed: { kind: "mastered" }, solved_at: at(0) },
          { difficulty: "hard" },
        ),
      ],
      {
        coming: [
          due("Valid Anagram", { state: "coming", days: 2 }),
          due("Never Again", { state: "never" }),
        ],
        mastered: [due("Contains Duplicate", { state: "finished", step: null })],
      },
    ),
    activity: activity([1, 0, 1, 1], { current: 6, longest: 11, today_done: false }),
    today: totals({}, [
      { kind: "review", problems: [], estimate_seconds: 1500 } as unknown as Schemas["Step"],
    ]),
    path: path([topic(1, "Arrays")]),
  });
  const { where } = show(mock);
  await ready();
  expect(screen.getByText("Thursday 17 December")).toBeTruthy();
  expect(screen.getByRole("heading", { level: 1, name: "Today" })).toBeTruthy();

  // One line of numbers, with the streak first.
  const numbers = main().getByRole("list", { name: "Your numbers" });
  const items = within(numbers)
    .getAllByRole("listitem")
    .map((one) => one.textContent);
  expect(items).toEqual([
    "6-day streak. Review 1 problem today to keep it.",
    "23 of 150 solved",
    // Two with a day (one due, one coming; the one told never to come back is not in review).
    "4 in review",
    "1 mastered",
  ]);

  // Due for review · 3 · about 25 min, with View queue.
  const section = main()
    .getByRole("heading", { level: 2, name: "Due for review" })
    .closest("section") as HTMLElement;
  expect(section.textContent).toContain("3 · about 25 min");
  expect(within(section).getByRole("link", { name: "View queue" }).getAttribute("href")).toBe(
    "/review",
  );

  const rows = within(within(section).getByRole("table")).getAllByRole("row").slice(1);
  expect(rows).toHaveLength(3);
  const first = within(rows[0] as HTMLElement);
  expect(first.getByRole("link", { name: "Group Anagrams" })).toBeTruthy();
  expect(first.getByText("Hash maps")).toBeTruthy();
  expect(first.getByText("Medium")).toBeTruthy();
  expect(first.getByRole("img", { name: "Day 3 review, step 2 of 4" })).toBeTruthy();
  expect(first.getByText("Yesterday")).toBeTruthy();
  expect(within(rows[1] as HTMLElement).getByText("3 days ago")).toBeTruthy();
  expect(
    within(rows[1] as HTMLElement).getByRole("img", { name: "Day 1 review, step 1 of 4" }),
  ).toBeTruthy();
  expect(within(rows[2] as HTMLElement).getByText("Today")).toBeTruthy();
  expect(
    within(rows[2] as HTMLElement).getByRole("img", { name: "Day 30 review, step 4 of 4" }),
  ).toBeTruthy();

  // Start review opens the first as a review.
  await click(screen.getByRole("link", { name: "Start review" }));
  expect(where()).toBe("/problems/group-anagrams?from=review");
});

test("a row's Review button opens that problem as a review", async () => {
  const mock = serve(createMockApi(), {
    reviews: reviews([due("Group Anagrams"), due("Two Sum")]),
    activity: activity([]),
    today: totals(),
    path: path([topic(1, "Arrays")]),
  });
  const { where } = show(mock);
  await ready();
  await click(screen.getByRole("link", { name: "Review Two Sum" }));
  expect(where()).toBe("/problems/two-sum?from=review");
});

test("hiding the topics on the Settings page takes Today's Topic pills away when it is back", async () => {
  const mock = createMockApi();
  mock.data.settings.blind = false;
  // As the server says it: a problem not solved since has its topics hidden while the setting is on.
  mock.on("GET /api/reviews", () =>
    json(reviews([due("Group Anagrams", {}, { topics_hidden: mock.data.settings.blind })])),
  );
  show(mock);
  await ready();
  const table = () => within(main().getByRole("table"));
  expect(table().getByText("Hash maps")).toBeTruthy();

  const nav = () => within(screen.getByRole("navigation", { name: "Main" }));
  await click(nav().getByRole("link", { name: "Settings" }));
  const control = await waitFor(() => {
    const found = screen.getByRole<HTMLInputElement>("switch", {
      name: "Hide topics until solved",
    });
    expect(found.disabled).toBe(false);
    return found;
  });
  await click(control);
  await click(nav().getByRole("link", { name: "Today" }));
  await ready();
  await waitFor(() => expect(table().queryByText("Hash maps")).toBeNull());
  expect(table().getByRole("link", { name: "Group Anagrams" })).toBeTruthy();
});

test("nothing due: the empty state with Find a problem, no Start review, and the streak says what keeps it", async () => {
  const mock = serve(createMockApi(), {
    reviews: reviews([], { coming: [due("Valid Anagram", { state: "coming", days: 2 })] }),
    activity: activity([1, 1, 0, 0], { current: 2, longest: 2, today_done: false }),
    today: totals(),
    path: path([topic(1, "Arrays")]),
  });
  const { where } = show(mock);
  await ready();
  expect(screen.queryByRole("link", { name: "Start review" })).toBeNull();
  expect(
    main().getByText("Nothing to review today. Solve a new problem and it comes back tomorrow."),
  ).toBeTruthy();
  expect(main().queryByRole("table")).toBeNull();
  const numbers = main().getByRole("list", { name: "Your numbers" });
  expect(numbers.textContent).toContain("2-day streak. Solve a problem today to keep it.");
  expect(numbers.textContent).toContain("1 in review");
  await click(main().getByRole("link", { name: "Find a problem" }));
  expect(where()).toBe("/problems");
});

test("a fresh store: no streak, nothing solved, and the first topic to start", async () => {
  const first = topic(1, "Arrays", {
    problems: [problem("two-sum", false), problem("valid-anagram", false)],
    total: 2,
    lesson: {
      minutes: 4,
      read: false,
      parts: [
        { slug: "arrays", title: "Arrays", overview: true, minutes: 4, read: false, read_at: null },
      ],
    },
  });
  const mock = serve(createMockApi(), {
    reviews: reviews([]),
    activity: activity([]),
    today: totals({ solved: 0 }),
    path: path([first, topic(2, "Two Pointers")], "arrays"),
  });
  show(mock);
  await ready();
  const numbers = main().getByRole("list", { name: "Your numbers" });
  expect(
    within(numbers)
      .getAllByRole("listitem")
      .map((one) => one.textContent),
  ).toEqual(["Start a streak today.", "0 of 150 solved", "0 in review", "0 mastered"]);
  const pick = main()
    .getByRole("heading", { name: "Pick up where you left off" })
    .closest("section") as HTMLElement;
  expect(pick.textContent).toContain("Arrays");
  expect(pick.textContent).toContain("Topic 1 of 2 · lesson not read · 0 of 2 problems solved");
  expect(within(pick).getByRole("link", { name: "Solve Two sum" }).getAttribute("href")).toBe(
    "/problems/two-sum",
  );
  // Nothing started yet: Progress by topic has nothing to list, and says so.
  expect(main().getByText("Topics you start show up here.")).toBeTruthy();
  expect(main().queryByText("Best: 0 days")).toBeNull();
});

test("Pick up where you left off: the current topic, its bar, the lesson and its next problem", async () => {
  const current = topic(4, "Hash maps", {
    state: "in_progress",
    problems: [
      problem("group-anagrams", true),
      problem("top-k-frequent", true),
      problem("valid-sudoku", false),
      problem("longest-consecutive", false),
      problem("encode-and-decode", false),
    ],
    solved: 2,
    total: 5,
    lesson: {
      minutes: 6,
      read: true,
      parts: [
        {
          slug: "hash-map-basics",
          title: "Hash maps",
          overview: true,
          minutes: 3,
          read: true,
          read_at: at(2),
        },
        {
          slug: "hash-maps-counting",
          title: "Counting",
          overview: false,
          minutes: 3,
          read: true,
          read_at: at(2),
        },
      ],
    },
  });
  const mock = serve(createMockApi(), {
    reviews: reviews([]),
    activity: activity([]),
    today: totals(),
    path: path(
      [
        topic(1, "Arrays", { state: "done" }),
        topic(2, "A", { state: "done" }),
        topic(3, "B", { state: "done" }),
        current,
      ],
      "hash-maps",
    ),
  });
  const { where } = show(mock);
  await ready();
  const pick = main()
    .getByRole("heading", { name: "Pick up where you left off" })
    .closest("section") as HTMLElement;
  expect(pick.textContent).toContain("Topic 4 of 4 · lesson read · 2 of 5 problems solved");
  const bar = within(pick).getByRole("progressbar", { name: "Hash maps: problems solved" });
  expect(bar.getAttribute("aria-valuenow")).toBe("2");
  expect(bar.getAttribute("aria-valuemax")).toBe("5");
  // The lesson's own screen (`/learn/<topic>`, at its overview), not its first wiki page.
  expect(within(pick).getByRole("link", { name: "Open lesson" }).getAttribute("href")).toBe(
    "/learn/hash-maps",
  );
  await click(within(pick).getByRole("link", { name: "Solve Valid sudoku" }));
  expect(where()).toBe("/problems/valid-sudoku");
});

test("a topic whose problems are all solved has no Solve button, and a path that is done says so", async () => {
  const all = topic(1, "Arrays", {
    state: "in_progress",
    problems: [problem("two-sum", true)],
    solved: 1,
    total: 1,
    lesson: {
      minutes: 4,
      read: false,
      parts: [
        { slug: "arrays", title: "Arrays", overview: true, minutes: 4, read: false, read_at: null },
      ],
    },
  });
  const mock = serve(createMockApi(), {
    reviews: reviews([]),
    activity: activity([]),
    today: totals(),
    path: path([all], "arrays"),
  });
  show(mock);
  await ready();
  expect(main().queryByRole("link", { name: /^Solve / })).toBeNull();
  expect(main().getByRole("link", { name: "Open lesson" })).toBeTruthy();

  document.body.innerHTML = "";
  serve(mock, { path: path([topic(1, "Arrays", { state: "done" })], null) });
  show(mock);
  await ready();
  expect(await screen.findByText("Every topic on the path is done.")).toBeTruthy();
});

test("Progress by topic: six topics that were started, the latest first, with All topics", async () => {
  const started = Array.from({ length: 8 }, (_, index) =>
    topic(index + 1, `Topic ${index + 1}`, {
      state: "in_progress",
      solved: index + 1,
      total: 15,
      problems: [problem(`p${index + 1}`, true)],
    }),
  );
  const mock = serve(createMockApi(), {
    // The solves, most recent last: topic 8 is the latest, then 7.
    reviews: reviews([], {
      coming: started.map((one, index) =>
        due(
          `p${one.number}`,
          { state: "coming", days: 2, solved_at: at(20 - index) },
          { slug: `p${one.number}` },
        ),
      ),
    }),
    activity: activity([]),
    today: totals(),
    path: path([...started, topic(9, "Topic 9")], "topic-1"),
  });
  const { where } = show(mock);
  await ready();
  const section = main()
    .getByRole("heading", { level: 2, name: "Progress by topic" })
    .closest("section") as HTMLElement;
  const rows = within(section).getAllByRole("listitem");
  expect(rows.map((one) => one.textContent)).toEqual([
    "Topic 88/15",
    "Topic 77/15",
    "Topic 66/15",
    "Topic 55/15",
    "Topic 44/15",
    "Topic 33/15",
  ]);
  const bar = within(rows[0] as HTMLElement).getByRole("progressbar", {
    name: "Topic 8: problems solved",
  });
  expect(bar.getAttribute("aria-valuenow")).toBe("8");
  await click(within(section).getByRole("link", { name: "All topics" }));
  expect(where()).toBe("/learn");
});

test("This week: seven days, Monday to today, and the best streak", async () => {
  const mock = serve(createMockApi(), {
    reviews: reviews([]),
    activity: activity([2, 0, 1, 0], { current: 0, longest: 11, today_done: false }),
    today: totals(),
    path: path([topic(1, "Arrays")]),
  });
  show(mock);
  await ready();
  const section = main()
    .getByRole("heading", { level: 2, name: "This week" })
    .closest("section") as HTMLElement;
  expect(within(section).getByText("Best: 11 days")).toBeTruthy();
  const days = within(
    within(section).getByRole("list", { name: "This week, day by day" }),
  ).getAllByRole("listitem");
  expect(days.map((one) => one.textContent)).toEqual([
    "Monday: doneM",
    "Tuesday: nothingT",
    "Wednesday: doneW",
    "Thursday, today: nothing yetToday",
    "Friday: to comeF",
    "Saturday: to comeS",
    "Sunday: to comeS",
  ]);
  expect(days.map((one) => one.getAttribute("data-state"))).toEqual([
    "done",
    "missed",
    "done",
    "today",
    "ahead",
    "ahead",
    "ahead",
  ]);
});

test("a part that fails says so with Try again, and the rest still shows", async () => {
  const mock = serve(createMockApi(), {
    reviews: reviews([due("Two Sum")]),
    activity: activity([]),
    today: totals(),
    path: path([topic(1, "Arrays")]),
  });
  let failing = true;
  mock.on("GET /api/path", () =>
    failing
      ? refuse(500, "internal_error", "the path is broken")
      : json(path([topic(1, "Arrays")], "arrays")),
  );
  show(mock);
  await ready();
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("Could not load your path");
  expect(alert.textContent).toContain("the path is broken");
  // The due table and the numbers are still there.
  expect(main().getByRole("link", { name: "Two Sum" })).toBeTruthy();
  expect(main().getByRole("list", { name: "Your numbers" })).toBeTruthy();
  failing = false;
  await click(within(alert).getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  expect(await screen.findByRole("heading", { name: "Pick up where you left off" })).toBeTruthy();
});

test("the reviews failing leaves the numbers and the table saying so, and the other parts shown", async () => {
  const mock = serve(createMockApi(), {
    activity: activity([]),
    today: totals(),
    path: path([topic(1, "Arrays")]),
  });
  mock.on("GET /api/reviews", () => refuse(500, "internal_error", "no reviews"));
  show(mock);
  const alerts = await screen.findAllByRole("alert");
  expect(alerts.map((one) => one.textContent).join(" ")).toContain(
    "Could not load the problems due",
  );
  expect(screen.queryByRole("link", { name: "Start review" })).toBeNull();
  expect(await screen.findByRole("heading", { name: "This week" })).toBeTruthy();
});

test("the page has no colour of its own: the shell's main column paints it, with the theme's page colour", async () => {
  const mock = serve(createMockApi(), {
    reviews: reviews([]),
    activity: activity([]),
    today: totals(),
    path: path([topic(1, "Arrays")]),
  });
  show(mock);
  await ready();
  const page = document.querySelector(".mc-today") as HTMLElement;
  expect(page.classList.contains("mc-page")).toBe(true);
  expect(page.parentElement?.classList.contains("mc-main")).toBe(true);
});

const LONGEST = "Longest Substring Without Repeating Characters";
const pickUp = () =>
  main()
    .getByRole("heading", { name: "Pick up where you left off" })
    .closest("section") as HTMLElement;

test("with a problem left half done, Pick up offers to continue it: its draft, its clock, Continue", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(NOW);
  const mock = createMockApi();
  // Its draft was saved on Tuesday.
  mock.data.drafts.set("longest-substring", { code: "def f():\n    pass\n", saved_at: at(2) });
  const { router, where } = show(mock, "/problems/longest-substring?set=blind-75");
  await screen.findByRole("heading", { level: 1, name: LONGEST, hidden: true });
  await click(await screen.findByRole("button", { name: "Start the timer" }));
  await act(async () => void (await vi.advanceTimersByTimeAsync(751_000)));
  await act(async () => void (await router.navigate("/today")));
  await ready();

  const pick = pickUp();
  const name = await within(pick).findByText(`Continue ${LONGEST}`);
  expect(name).toBeTruthy();
  // The clock is where it was left, give or take the seconds the test itself took.
  expect(pick.textContent).toMatch(
    /Medium · Sliding Window · your draft from Tuesday is kept · 12:3\d on its clock/,
  );
  // No bar, and one primary button: Continue, beside the problem's own lesson.
  expect(within(pick).queryByRole("progressbar")).toBeNull();
  expect(within(pick).getByRole("link", { name: "Open lesson" }).getAttribute("href")).toBe(
    "/learn/sliding-window",
  );
  const buttons = pick.querySelectorAll(".mc-button-primary");
  expect(buttons).toHaveLength(1);
  const go = within(pick).getByRole("link", { name: `Continue ${LONGEST}` });
  expect(go.textContent).toBe("Continue");
  expect(buttons[0]).toBe(go);
  // To the address it was left at, its set and all.
  await click(go);
  expect(where()).toBe("/problems/longest-substring?set=blind-75");
});

test("a problem opened and left with no draft and no time says only its difficulty and topic", async () => {
  const { router } = show(createMockApi(), "/problems/merge-k-sorted-lists");
  await screen.findByRole("heading", { level: 1, name: "Merge k Sorted Lists", hidden: true });
  await act(async () => void (await router.navigate("/today")));
  await ready();
  const pick = pickUp();
  await within(pick).findByText("Continue Merge k Sorted Lists");
  expect(within(pick).getByText("Hard · Linked List")).toBeTruthy();
  // Its topic has no lesson: Continue alone.
  expect(within(pick).queryByRole("link", { name: "Open lesson" })).toBeNull();
});

test("once the half-done problem is solved, Pick up is the path's topic again", async () => {
  const mock = createMockApi();
  const { router } = show(mock, "/problems/merge-k-sorted-lists");
  await screen.findByRole("heading", { level: 1, name: "Merge k Sorted Lists", hidden: true });
  await act(async () => void (await router.navigate("/today")));
  await ready();
  await within(pickUp()).findByText("Continue Merge k Sorted Lists");

  const merge = mock.data.problems.find((one) => one.slug === "merge-k-sorted-lists");
  if (merge) merge.status = "solved";
  await act(async () => void (await router.navigate("/review")));
  await act(async () => void (await router.navigate("/today")));
  await ready();
  await waitFor(() => expect(within(pickUp()).queryByText(/^Continue /)).toBeNull());
  expect(within(pickUp()).getByRole("progressbar")).toBeTruthy();
  expect(main().queryByRole("link", { name: /^Continue / })).toBeNull();
});

test("with topics hidden, Continue does not give the problem's topic away", async () => {
  const mock = createMockApi();
  mock.data.settings.blind = true;
  const { router } = show(mock, "/problems/longest-substring");
  await screen.findByRole("heading", { level: 1, name: LONGEST, hidden: true });
  await act(async () => void (await router.navigate("/today")));
  await ready();
  const pick = pickUp();
  await within(pick).findByText(`Continue ${LONGEST}`);
  expect(pick.textContent).not.toContain("Sliding Window");
  expect(within(pick).getByText("Medium")).toBeTruthy();
  // Nor its lesson: Open lesson, if there is one, is the path's current topic's.
  const lesson = within(pick).queryByRole("link", { name: "Open lesson" });
  expect(lesson?.getAttribute("href")).not.toBe("/learn/sliding-window");
});
