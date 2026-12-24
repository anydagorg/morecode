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
): Schemas["Reviews"] => ({
  queue: today.map((one) => ({ kind: "problem", ...one })),
  due: today.length,
  today,
  coming: more.coming ?? [],
  mastered: more.mastered ?? [],
});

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
  cards: 0,
  known: 0,
  due: 0,
  state: "not_started",
  ...over,
});

const path = (topics: Topic[], current: string | null = null): Schemas["Path"] => ({
  subject: "algorithms",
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
        cards: 0,
        cards_known: 0,
        steps,
        ...over,
      },
    ],
  }) satisfies Schemas["Today"];

/** The last seven days' activity: `week` has one count for each day from Monday. */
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
    const solved = weekday >= 0 ? (week[weekday] ?? 0) : 0;
    return {
      date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
      solved,
      reviewed: 0,
      read: 0,
      cards: 0,
      quizzes: 0,
      amount: solved,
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
    "6-day streak. One review today keeps it.",
    "3 due · about 25 min",
    "23 of 150 solved",
  ]);
  // What Review's tabs count is not here, nor a second way to it (C12).
  expect(screen.getByRole("main").textContent).not.toMatch(/in review|mastered|View queue/);

  // Due for review has no count: it is in the line and on the button. One subject has no label.
  const section = main()
    .getByRole("heading", { level: 2, name: "Due for review" })
    .closest("section") as HTMLElement;
  expect(section.textContent).not.toMatch(/\d+ (problems|·)|about/);
  expect(within(section).queryByRole("heading", { level: 3 })).toBeNull();

  // Three columns: the title, its topic and the chevron. The step, difficulty and last solved are on
  // the Review screen.
  const table = within(section).getByRole("table");
  expect(
    within(table)
      .getAllByRole("columnheader")
      .map((one) => one.textContent),
  ).toEqual(["Problem", "Topic", "Open"]);
  const rows = within(table).getAllByRole("row").slice(1);
  expect(rows).toHaveLength(3);
  expect(
    rows.map((row) => [...row.querySelectorAll("td")].map((cell) => cell.textContent)),
  ).toEqual([
    ["Group Anagrams", "Hash maps", ""],
    ["Two Sum", "Arrays", ""],
    ["Top K Frequent", "Hash maps", ""],
  ]);
  expect(within(table).queryByRole("img")).toBeNull();
  expect(within(table).queryByText("Medium")).toBeNull();
  expect(within(table).queryByText("Yesterday")).toBeNull();

  // Start review opens the first as a review.
  await click(screen.getByRole("link", { name: "Start review · 3" }));
  expect(where()).toBe("/problems/group-anagrams?from=review");
});

test("a row opens that problem as a review", async () => {
  const mock = serve(createMockApi(), {
    reviews: reviews([due("Group Anagrams"), due("Two Sum")]),
    activity: activity([]),
    today: totals(),
    path: path([topic(1, "Arrays")]),
  });
  const { where } = show(mock);
  await ready();
  await click(screen.getByRole("link", { name: "Two Sum, review" }));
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
  expect(table().getByRole("link", { name: "Group Anagrams, review" })).toBeTruthy();
});

test("nothing due: the empty state with Find a problem, no Start review, and the streak says what keeps it", async () => {
  const mock = serve(createMockApi(), {
    reviews: reviews([], { coming: [due("Valid Anagram", { state: "coming", days: 2 })] }),
    activity: activity([1, 1, 0, 0], { current: 2, longest: 2, today_done: false }),
    // An estimate for nothing is not said.
    today: totals({}, [
      { kind: "review", problems: [], estimate_seconds: 60 } as unknown as Schemas["Step"],
    ]),
    path: path([topic(1, "Arrays")]),
  });
  const { where } = show(mock);
  await ready();
  expect(screen.queryByRole("link", { name: /^Start review/ })).toBeNull();
  // Pick up has the action: Find a problem is not a primary button.
  expect(main().getByRole("link", { name: "Find a problem" }).className).not.toContain("primary");
  expect(
    main().getByText("Nothing to review today. Solve a new problem and it comes back tomorrow."),
  ).toBeTruthy();
  expect(main().queryByRole("table")).toBeNull();
  const numbers = main().getByRole("list", { name: "Your numbers" });
  expect(numbers.textContent).toContain("2-day streak. Solve a problem today to keep it.");
  expect(numbers.textContent).toContain("0 due");
  expect(numbers.textContent).not.toContain("about");
  await click(main().getByRole("link", { name: "Find a problem" }));
  expect(where()).toBe("/problems");
});

/** The primary buttons on the page: Start review, or Pick up's main one, never both. */
const primaries = () =>
  [...(screen.getByRole("main") as HTMLElement).querySelectorAll(".mc-button-primary")].map(
    (one) => one.textContent,
  );

const lessonOf = (title: string, minutes = 4): Topic["lesson"] => ({
  minutes,
  read: false,
  parts: [
    { slug: title.toLowerCase(), title, overview: true, minutes, read: false, read_at: null },
  ],
});

test("a fresh store: no streak, nothing solved, and Start here with the first lesson to read", async () => {
  const first = topic(1, "Arrays", {
    group: "Foundations",
    problems: [problem("two-sum", false), problem("valid-anagram", false)],
    total: 2,
    lesson: lessonOf("Arrays"),
  });
  const mock = serve(createMockApi(), {
    reviews: reviews([]),
    activity: activity([]),
    today: totals({ solved: 0 }),
    path: path([first, topic(2, "Two Pointers")], "arrays"),
  });
  const { where } = show(mock);
  await ready();
  const numbers = main().getByRole("list", { name: "Your numbers" });
  expect(
    within(numbers)
      .getAllByRole("listitem")
      .map((one) => one.textContent),
  ).toEqual(["Start a streak today.", "0 due", "0 of 150 solved"]);
  // Nothing read or solved: the card is headed Start here, with the topic's group and read time.
  expect(main().queryByRole("heading", { name: "Pick up where you left off" })).toBeNull();
  const pick = main()
    .getByRole("heading", { name: "Start here" })
    .closest("section") as HTMLElement;
  expect(pick.textContent).toContain("Arrays");
  expect(pick.textContent).toContain("Foundations · 4 min read");
  // A topic has no number or place out of the total (B13).
  expect(pick.textContent).not.toMatch(/Topic \d|\d+ of \d+ topics?\b/);
  // Its one button reads the lesson; the problem comes after.
  expect(within(pick).queryByRole("link", { name: /^Solve / })).toBeNull();
  expect(within(pick).queryByRole("link", { name: "Open lesson" })).toBeNull();
  const read = within(pick).getByRole("link", { name: "Read Arrays" });
  expect(read.getAttribute("href")).toBe("/learn/arrays");
  expect(primaries()).toEqual(["Read Arrays"]);
  expect(main().queryByText("Best: 0 days")).toBeNull();
  await click(read);
  expect(where()).toBe("/learn/arrays");
});

test("Start here for a topic with no problems has no progress bar, and with no lesson offers its problem", async () => {
  const bare = topic(1, "Big-O", { group: "Foundations", lesson: lessonOf("Big-O", 2) });
  const mock = serve(createMockApi(), {
    reviews: reviews([]),
    activity: activity([]),
    today: totals(),
    path: path([bare], "big-o"),
  });
  show(mock);
  await ready();
  let pick = main().getByRole("heading", { name: "Start here" }).closest("section") as HTMLElement;
  // Not "0 of 0 problems solved", and no empty track.
  expect(pick.textContent).toContain("Foundations · 2 min read");
  // A topic has no number or place out of the total (B13).
  expect(pick.textContent).not.toMatch(/Topic \d|\d+ of \d+ topics?\b/);
  expect(pick.textContent).not.toContain("problems solved");
  expect(within(pick).queryByRole("progressbar")).toBeNull();
  expect(within(pick).getByRole("link", { name: "Read Big-O" })).toBeTruthy();

  // A topic of a pack with no lesson: the first problem is the way in, and is the primary.
  document.body.innerHTML = "";
  const unread = topic(1, "Mine", {
    problems: [problem("two-sum", false)],
    total: 1,
  });
  serve(mock, { path: path([unread], "mine") });
  show(mock);
  await ready();
  pick = (await screen.findByRole("heading", { name: "Start here" })).closest(
    "section",
  ) as HTMLElement;
  expect(within(pick).getByRole("progressbar")).toBeTruthy();
  expect(within(pick).getByRole("link", { name: "Solve Two sum" })).toBeTruthy();
  expect(primaries()).toEqual(["Solve Two sum"]);
});

test("each state has one primary button: a first start, nothing due, and something due", async () => {
  const current = topic(2, "Two Pointers", {
    state: "in_progress",
    problems: [problem("a", true), problem("b", false)],
    solved: 1,
    total: 2,
    lesson: lessonOf("Two Pointers"),
  });
  const half = path([topic(1, "Arrays", { state: "done" }), current], "two-pointers");

  // Nothing due: Pick up's Solve is the one primary, and Find a problem is a plain button.
  const none = serve(createMockApi(), {
    reviews: reviews([]),
    activity: activity([]),
    today: totals(),
    path: half,
  });
  show(none);
  await ready();
  expect(primaries()).toEqual(["Solve B"]);
  expect(main().getByRole("link", { name: "Find a problem" }).className).not.toContain("primary");

  // Something due: Start review is the one primary, and Pick up keeps its plain Solve button.
  document.body.innerHTML = "";
  serve(none, { reviews: reviews([due("Two Sum")]) });
  show(none);
  await ready();
  expect(await screen.findByRole("link", { name: "Solve B" })).toBeTruthy();
  expect(primaries()).toEqual(["Start review · 1"]);
});

test("the tile on Pick up is the topic's own drawing, not the braces", async () => {
  const mock = serve(createMockApi(), {
    reviews: reviews([]),
    activity: activity([]),
    today: totals(),
    path: path([topic(1, "Stack", { lesson: lessonOf("Stack") })], "stack"),
  });
  show(mock);
  await ready();
  const tile = document.querySelector(".mc-today-tile") as HTMLElement;
  expect(tile.querySelector("svg.mc-topic-icon")).not.toBeNull();
  expect(tile.querySelector(".lucide-braces")).toBeNull();
});

test("Today has no Progress by topic: the learning path is shown on Learn and in the sidebar", async () => {
  const started = Array.from({ length: 3 }, (_, index) =>
    topic(index + 1, `Topic ${index + 1}`, {
      state: "in_progress",
      solved: 1,
      total: 3,
      problems: [problem(`p${index + 1}`, true)],
    }),
  );
  const mock = serve(createMockApi(), {
    reviews: reviews([], {
      coming: started.map((one) =>
        due(`p${one.number}`, { state: "coming", days: 2 }, { slug: `p${one.number}` }),
      ),
    }),
    activity: activity([]),
    today: totals(),
    path: path(started, "topic-1"),
  });
  show(mock);
  await ready();
  expect(main().queryByRole("heading", { name: "Progress by topic" })).toBeNull();
  expect(main().queryByRole("link", { name: "All topics" })).toBeNull();
  expect(main().queryByText("Topics you start show up here.")).toBeNull();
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
  expect(pick.textContent).toContain("lesson read · 2 of 5 problems solved");
  // A topic has no number or place out of the total (B13).
  expect(pick.textContent).not.toMatch(/Topic \d|\d+ of \d+ topics?\b/);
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

test("Activity: the last year with the sums, today framed, and the best streak", async () => {
  const asked: string[] = [];
  const mock = serve(createMockApi(), {
    reviews: reviews([]),
    today: totals(),
    path: path([topic(1, "Arrays")]),
  });
  mock.on("GET /api/activity", (request) => {
    asked.push(new URL(request.url).search);
    const found = activity([2, 0, 6, 0], { current: 0, longest: 11, today_done: false });
    // A day of 12 cards alone is drawn by the server's amount, not by how many they are.
    const days = found.days.map((day, at) => (at === 4 ? { ...day, cards: 12, amount: 2 } : day));
    return json({ ...found, days });
  });
  show(mock);
  await ready();
  expect(asked).toEqual(["?weeks=53"]);
  const section = main()
    .getByRole("heading", { level: 2, name: "Activity" })
    .closest("section") as HTMLElement;
  expect(within(section).getByText("Best streak: 11 days")).toBeTruthy();
  const map = within(section).getByRole("img", {
    name: "The last year: 8 solved, 0 reviewed, 0 read, 12 cards, 0 quizzes",
  });
  // The newest week is the first in the page, so that a narrow window keeps it.
  const week = map.querySelector(".mc-map-week") as HTMLElement;
  const days = [...week.querySelectorAll<HTMLElement>(".mc-map-day")];
  expect(days.map((day) => [day.title, day.dataset.level])).toEqual([
    ["Monday 14 December: 2 solved", "2"],
    ["Tuesday 15 December: 12 cards", "2"],
    ["Wednesday 16 December: 6 solved", "4"],
    ["Today: nothing yet", "0"],
  ]);
  expect(map.querySelectorAll("[data-today]")).toHaveLength(1);
  expect(days[3]?.dataset.today).toBe("true");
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
      : json(path([topic(1, "Arrays", { state: "in_progress" })], "arrays")),
  );
  show(mock);
  await ready();
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("Could not load your path");
  expect(alert.textContent).toContain("the path is broken");
  // The due table and the numbers are still there.
  expect(main().getByRole("link", { name: "Two Sum, review" })).toBeTruthy();
  expect(main().getByRole("list", { name: "Your numbers" })).toBeTruthy();
  failing = false;
  await click(within(alert).getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  // Nothing is started, so the card is Start here.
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
  expect(screen.queryByRole("link", { name: /^Start review/ })).toBeNull();
  expect(await screen.findByRole("heading", { name: "Activity" })).toBeTruthy();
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

test("Pick up has no tile for a topic with no drawing, and the text starts at the card's padding", async () => {
  const mock = serve(createMockApi(), {
    reviews: reviews([]),
    activity: activity([]),
    today: totals(),
    path: path(
      [topic(1, "A user's own topic", { lesson: lessonOf("A user's own topic") })],
      "a-user's-own-topic",
    ),
  });
  show(mock);
  await ready();
  const card = screen.getByRole("main").querySelector(".mc-today-pick") as HTMLElement;
  expect(within(card).getByText("A user's own topic")).toBeTruthy();
  expect(card.querySelector(".mc-today-tile")).toBeNull();
  expect(card.querySelector("svg")).toBeNull();
  // The text is the card's first child: no empty box before it.
  expect(card.firstElementChild?.classList).toContain("mc-today-pick-text");
});

test("Continue has no tile while topics are hidden, and one primary button", async () => {
  const mock = createMockApi();
  mock.data.settings.blind = true;
  const { router } = show(mock, "/problems/longest-substring");
  await screen.findByRole("heading", { level: 1, name: LONGEST, hidden: true });
  await act(async () => void (await router.navigate("/today")));
  await ready();
  const pick = pickUp();
  await within(pick).findByText(`Continue ${LONGEST}`);
  expect(pick.querySelector(".mc-today-tile")).toBeNull();
  expect(pick.querySelector("svg.mc-topic-icon")).toBeNull();
  const card = pick.querySelector(".mc-today-pick") as HTMLElement;
  expect(card.firstElementChild?.classList).toContain("mc-today-pick-text");
});

test("Continue has the topic's own drawing, and one primary button", async () => {
  const mock = createMockApi();
  const { router } = show(mock, "/problems/longest-substring");
  await screen.findByRole("heading", { level: 1, name: LONGEST, hidden: true });
  await act(async () => void (await router.navigate("/today")));
  await ready();
  const pick = pickUp();
  await within(pick).findByText(`Continue ${LONGEST}`);
  const tile = pick.querySelector(".mc-today-tile") as HTMLElement;
  expect(tile.querySelector("svg.mc-topic-icon")).not.toBeNull();
  expect(tile.querySelector(".lucide-braces")).toBeNull();
  // With nothing due, Continue is the one primary.
  const primaries = () => [...screen.getByRole("main").querySelectorAll(".mc-button-primary")];
  expect(primaries().map((one) => one.textContent)).toEqual(["Continue"]);
});

test("Continue is an ordinary button while Start review is the screen's primary", async () => {
  const mock = createMockApi();
  mock.on("GET /api/reviews", () => json(reviews([due("Two Sum")])));
  const { router } = show(mock, "/problems/longest-substring");
  await screen.findByRole("heading", { level: 1, name: LONGEST, hidden: true });
  await act(async () => void (await router.navigate("/today")));
  await ready();
  await within(pickUp()).findByText(`Continue ${LONGEST}`);
  const primaries = [...screen.getByRole("main").querySelectorAll(".mc-button-primary")];
  expect(primaries.map((one) => one.textContent)).toEqual(["Start review · 1"]);
});

test("Pick up follows the server's current topic, the one worked on last, after a half-done problem", async () => {
  const mock = createMockApi();
  // Two Sum (Arrays & Hashing) is solved and Longest Substring (Sliding Window) attempted; a part
  // of Sliding Window read last makes it the current topic, though it comes later on the path.
  const path = (await (
    await mock.fetch(new Request("http://mock/api/path"))
  ).json()) as Schemas["Path"];
  const part = path.topics.find((one) => one.slug === "sliding-window")?.lesson.parts[0]?.slug;
  if (!part) throw new Error("Sliding Window has no lesson");
  await mock.fetch(new Request(`http://mock/api/wiki/${part}/read`, { method: "PUT" }));
  const { router } = show(mock);
  await ready();
  const lesson = () => within(pickUp()).findByRole("link", { name: "Open lesson" });
  expect((await lesson()).getAttribute("href")).toBe("/learn/sliding-window");
  expect(within(pickUp()).getByText("Sliding Window")).toBeTruthy();

  // A problem left half done still comes first.
  await act(async () => void (await router.navigate("/problems/merge-k-sorted-lists")));
  await screen.findByRole("heading", { level: 1, name: "Merge k Sorted Lists", hidden: true });
  await act(async () => void (await router.navigate("/today")));
  await ready();
  expect(await within(pickUp()).findByText("Continue Merge k Sorted Lists")).toBeTruthy();
});
