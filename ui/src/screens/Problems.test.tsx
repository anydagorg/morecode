import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "../App";
import { createApi, type Schemas } from "../api/client";
import { createMockApi, json, refuse } from "../api/mock";
import { routes } from "../routes";

async function open(path = "/problems", mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await screen.findByRole("table");
  const location = () => router.state.location.pathname + router.state.location.search;
  return { mock, router, location };
}

const searchBox = () =>
  screen.getByRole<HTMLInputElement>("searchbox", { name: "Search problems" });
const type = (value: string) =>
  act(async () => fireEvent.change(searchBox(), { target: { value } }));
const click = (element: Element) => act(async () => fireEvent.click(element));
const press = (key: string, on: Element = document.activeElement ?? document.body) =>
  act(async () => fireEvent.keyDown(on, { key }));
const choose = (name: string, value: string) =>
  act(async () => fireEvent.change(screen.getByRole("combobox", { name }), { target: { value } }));
const chip = (name: string) => screen.getByRole("button", { name });
const titles = () =>
  Array.from(document.querySelectorAll(".mc-row .mc-title"), (link) => link.textContent);
const starOf = (title: string) => screen.getByRole("button", { name: `Star ${title}` });

const TWO = "Two Sum";
const LONGEST = "Longest Substring Without Repeating Characters";
const MERGE = "Merge k Sorted Lists";

test("shows each problem with its status, difficulty, topic and best runtime", async () => {
  await open();
  expect(titles()).toEqual([TWO, LONGEST, MERGE]);
  const row = screen.getByRole("row", { name: /Two Sum/ });
  for (const text of ["Solved", "Easy", "Arrays & Hashing", "1.2 ms"]) {
    expect(within(row).getByText(text)).toBeTruthy();
  }
  expect(starOf(TWO).getAttribute("aria-pressed")).toBe("false");
  expect(starOf(LONGEST).getAttribute("aria-pressed")).toBe("true");
});

test("filters by text, difficulty, topic, status and star, and keeps them in the URL", async () => {
  const { location } = await open();

  await type("sort");
  expect(titles()).toEqual([MERGE]);
  expect(location()).toBe("/problems?text=sort");
  await type("");

  await click(chip("Easy"));
  await click(chip("Hard"));
  expect(titles()).toEqual([TWO, MERGE]);
  expect(location()).toBe("/problems?difficulty=easy&difficulty=hard");
  await click(chip("Easy"));
  await click(chip("Hard"));

  await choose("Topic", "Sliding Window");
  expect(titles()).toEqual([LONGEST]);
  await choose("Topic", "");

  await choose("Status", "todo");
  expect(titles()).toEqual([MERGE]);
  await choose("Status", "");

  await click(chip("Starred"));
  expect(titles()).toEqual([LONGEST]);
  expect(location()).toBe("/problems?starred=true");

  await click(chip("Hard"));
  expect(titles()).toEqual([]);
  expect(screen.getByText("No problem matches these filters.")).toBeTruthy();
  await click(chip("Clear filters"));
  expect(titles()).toHaveLength(3);
  expect(location()).toBe("/problems");
});

test("opens with the URL's filters, and follows it when it changes", async () => {
  const { router } = await open("/problems?difficulty=medium&topic=Sliding+Window&text=long");
  expect(titles()).toEqual([LONGEST]);
  expect(searchBox().value).toBe("long");
  expect(chip("Medium").getAttribute("aria-pressed")).toBe("true");

  await click(screen.getByRole("link", { name: "Problems" }));
  expect(titles()).toHaveLength(3);
  expect(searchBox().value).toBe("");

  await act(() => router.navigate(-1));
  expect(titles()).toEqual([LONGEST]);
});

test("stars and unstars against the server, without opening the problem", async () => {
  const { mock, location } = await open();
  await click(starOf(TWO));
  expect(starOf(TWO).getAttribute("aria-pressed")).toBe("true");
  await waitFor(() => expect(mock.data.problems[0]?.starred).toBe(true));
  expect(mock.requests).toContain("PUT /api/stars/two-sum");
  expect(location()).toBe("/problems");

  await click(chip("Starred"));
  expect(titles()).toEqual([TWO, LONGEST]);
  await click(starOf(TWO));
  expect(titles()).toEqual([LONGEST]);
  await waitFor(() => expect(mock.data.problems[0]?.starred).toBe(false));
  expect(mock.requests).toContain("DELETE /api/stars/two-sum");
});

test("takes a refused star back and says why", async () => {
  const mock = createMockApi();
  mock.on("PUT /api/stars/{slug}", () => refuse(500, "internal_error", "the disk is full"));
  await open("/problems", mock);
  await click(starOf(TWO));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Could not star Two Sum: the disk is full",
  );
  expect(starOf(TWO).getAttribute("aria-pressed")).toBe("false");
});

test("a click on a row opens its workspace", async () => {
  const { location } = await open();
  await click(screen.getByText("Sliding Window", { selector: "td" }));
  expect(location()).toBe("/workspace/longest-substring");
});

test("/ goes to the search, the arrows through the rows, Enter opens", async () => {
  const { location } = await open();
  const focused = () => document.activeElement?.textContent;

  await press("/", document.body);
  expect(document.activeElement).toBe(searchBox());
  await press("ArrowDown");
  expect(focused()).toBe(TWO);
  await press("ArrowDown");
  await press("ArrowDown");
  await press("ArrowDown");
  expect(focused()).toBe(MERGE);
  await press("ArrowUp");
  expect(focused()).toBe(LONGEST);
  await press("ArrowUp");
  await press("ArrowUp");
  expect(document.activeElement).toBe(searchBox());

  // A focused title is a link, so the browser's Enter opens it; from the search it is the first.
  await type("merge");
  await press("Enter");
  expect(location()).toBe("/workspace/merge-k-sorted-lists");
});

test("leaves the keys of a select to the select", async () => {
  await open();
  const topic = screen.getByRole("combobox", { name: "Topic" });
  topic.focus();
  await press("ArrowDown");
  await press("/");
  expect(document.activeElement).toBe(topic);
});

test("says so when the list cannot be loaded, and loads it again", async () => {
  const mock = createMockApi();
  mock.on("GET /api/problems", () => refuse(500, "internal_error", "no database"));
  const router = createMemoryRouter(routes, { initialEntries: ["/problems"] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  expect((await screen.findByRole("alert")).textContent).toContain("no database");
  mock.on("GET /api/problems", () => json(mock.data.problems));
  await click(chip("Try again"));
  await screen.findByRole("table");
});

function thousand(): Schemas["ProblemSummary"][] {
  const words = ["Binary", "Tree", "Sum", "Window", "Median", "Path", "Merge", "Interval"];
  const word = (i: number) => words[i % words.length] ?? "";
  return Array.from({ length: 1000 }, (_, i) => ({
    slug: `problem-${i}`,
    pack: "starter",
    title: `${word(i)} ${word(i * 7 + 3)} ${i}`,
    difficulty: (["easy", "medium", "hard"] as const)[i % 3] ?? "easy",
    topics: [word(i * 3)],
    status: (["todo", "attempted", "solved"] as const)[i % 3] ?? "todo",
    starred: i % 11 === 0,
    best_runtime_ns: i % 3 === 2 ? i * 1000 : null,
  }));
}

test("with 1,000 problems, draws only the rows in view and a keystroke takes under 16 ms", async () => {
  const mock = createMockApi();
  mock.data.problems = thousand();
  await open("/problems", mock);
  const rows = () => document.querySelectorAll(".mc-row").length;
  expect(screen.getByText("1000 of 1000 problems")).toBeTruthy();
  expect(rows()).toBeLessThan(60);

  // Typing and erasing: lists that change entirely, and ones that barely do.
  const typed = ["m", "me", "med", "medi", "media", "median", "media", "medi", "med", "me", "m"];
  const keys = [...typed, "", "t", "tr", "tre", "tree", "tree ", "tree s", "tree ", "tree", ""];
  const box = searchBox();
  const times: number[] = [];
  // The first round only warms the code up.
  for (const round of [0, 1, 2]) {
    for (const value of keys) {
      const before = performance.now();
      await act(async () => fireEvent.change(box, { target: { value } }));
      if (round > 0) times.push(performance.now() - before);
      expect(rows()).toBeLessThan(60);
    }
  }
  /*
   * The other test files and the machine's neighbours only ever add time, so the lower quartile is
   * what is closest to the keystroke's own cost. jsdom and React's development build are slower
   * than the app; drawing all 1,000 rows would take hundreds of milliseconds.
   */
  const typical = times.sort((a, b) => a - b)[Math.floor(times.length / 4)] ?? Number.NaN;
  console.info(`keystroke over 1,000 problems: ${typical.toFixed(1)} ms`);
  expect(typical).toBeLessThan(16);
});

test("the arrows reach rows that are not drawn yet", async () => {
  const mock = createMockApi();
  mock.data.problems = thousand();
  await open("/problems", mock);
  searchBox().focus();
  for (let i = 0; i < 60; i += 1) await press("ArrowDown");
  expect(document.activeElement?.getAttribute("href")).toBe("/workspace/problem-59");
});

test("an arrow pressed the moment the table is drawn already moves the focus", async () => {
  const mock = createMockApi();
  const router = createMemoryRouter(routes, { initialEntries: ["/problems"] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  // Runs in the same task as the commit that draws the table, before any passive effect has run.
  const focusedHref = await new Promise<string | null | undefined>((resolve) => {
    const watch = new MutationObserver(() => {
      if (!document.querySelector("table")) return;
      watch.disconnect();
      fireEvent.keyDown(document.body, { key: "ArrowDown" });
      resolve(document.activeElement?.getAttribute("href"));
    });
    watch.observe(document.body, { childList: true, subtree: true });
  });
  expect(focusedHref).toBe("/workspace/two-sum");
});
