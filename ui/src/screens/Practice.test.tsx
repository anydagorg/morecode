import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, json, refuse } from "../api/mock";
import { routes } from "../routes";
import { thousand } from "../test/problems";

async function open(path = "/practice", mock = createMockApi(), reactStrictMode = false) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />, {
    reactStrictMode,
  });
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

test("shows the main topic first, and finds a problem under any of its topics", async () => {
  const mock = createMockApi();
  for (const problem of mock.data.problems) {
    if (problem.slug === "two-sum") problem.topics = ["Two Pointers", "Arrays & Hashing"];
  }
  await open("/practice", mock);
  const row = screen.getByRole("row", { name: /Two Sum/ });
  const tags = Array.from(row.querySelectorAll(".mc-topic-tag"));
  expect(tags.map((tag) => tag.textContent)).toEqual(["Two Pointers", "Arrays & Hashing"]);
  for (const tag of tags) {
    expect(tag.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  }
  expect(row.querySelector(".mc-topics")?.getAttribute("title")).toBe(
    "Two Pointers, Arrays & Hashing",
  );
  // The whole list is still the cell's (and so the row's) accessible name.
  expect(row.querySelector(".mc-topics")?.getAttribute("aria-label")).toBe(
    "Two Pointers, Arrays & Hashing",
  );
  for (const topic of ["Two Pointers", "Arrays & Hashing"]) {
    await choose("Topic", topic);
    expect(titles()).toEqual([TWO]);
  }
});

test("filters by text, difficulty, topic, status and star, and keeps them in the URL", async () => {
  const { location } = await open();

  await type("sort");
  expect(titles()).toEqual([MERGE]);
  expect(location()).toBe("/practice?text=sort");
  await type("");

  await click(chip("Easy"));
  await click(chip("Hard"));
  expect(titles()).toEqual([TWO, MERGE]);
  expect(location()).toBe("/practice?difficulty=easy&difficulty=hard");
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
  expect(location()).toBe("/practice?starred=true");

  await click(chip("Hard"));
  expect(titles()).toEqual([]);
  expect(screen.getByText("No problem matches these filters.")).toBeTruthy();
  await click(chip("Clear filters"));
  expect(titles()).toHaveLength(3);
  expect(location()).toBe("/practice");
});

test("opens with the URL's filters, and follows it when it changes", async () => {
  const { router } = await open("/practice?difficulty=medium&topic=Sliding+Window&text=long");
  expect(titles()).toEqual([LONGEST]);
  expect(searchBox().value).toBe("long");
  expect(chip("Medium").getAttribute("aria-pressed")).toBe("true");

  // One level up at a time: the topic first, then the search and the filters.
  await click(screen.getByRole("link", { name: "Practice" }));
  expect(router.state.location.search).toBe("?text=long&difficulty=medium");
  expect(searchBox().value).toBe("long");
  await click(screen.getByRole("link", { name: "Practice" }));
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
  expect(location()).toBe("/practice");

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
  await open("/practice", mock);
  await click(starOf(TWO));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Could not star Two Sum: the disk is full",
  );
  expect(starOf(TWO).getAttribute("aria-pressed")).toBe("false");
});

test("a click on a row opens its problem", async () => {
  const { location } = await open();
  await click(screen.getByText("Sliding Window", { selector: ".mc-topic-tag span" }));
  expect(location()).toBe("/practice/longest-substring?set=");
});

// The dev server runs in strict mode, which runs each effect twice as a screen opens.
test.each([
  ["", false],
  [", in strict mode", true],
])(
  "Practice from a problem returns to the filtered list where it was left%s",
  async (_, strict) => {
    const mock = createMockApi();
    mock.data.problems = thousand();
    const { location } = await open("/practice", mock, strict);
    await click(chip("Medium"));
    expect(location()).toBe("/practice?difficulty=medium");

    const view = () => document.querySelector<HTMLDivElement>(".mc-table-view");
    const box = view();
    if (!box) throw new Error("There is no table view");
    await act(async () => {
      box.scrollTop = 900;
      fireEvent.scroll(box);
    });
    expect(box.scrollTop).toBe(900);

    const first = document.querySelector<HTMLAnchorElement>(".mc-row .mc-title");
    if (!first) throw new Error("No row is in view");
    const slug = decodeURIComponent(
      first.getAttribute("href")?.split("/").pop()?.split("?")[0] ?? "",
    );
    await click(first);
    expect(location()).toBe(`/practice/${slug}?set=`);

    // The top bar's Practice goes back to the same list, at the same place.
    await click(screen.getByRole("link", { name: "Practice" }));
    await screen.findByRole("table");
    expect(location()).toBe("/practice?difficulty=medium");
    expect(chip("Medium").getAttribute("aria-pressed")).toBe("true");
    expect(view()?.scrollTop).toBe(900);
  },
);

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
  expect(location()).toBe("/practice/merge-k-sorted-lists?set=");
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
  const router = createMemoryRouter(routes, { initialEntries: ["/practice"] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  expect((await screen.findByRole("alert")).textContent).toContain("no database");
  mock.on("GET /api/problems", () => json(mock.data.problems));
  await click(chip("Try again"));
  await screen.findByRole("table");
});

test("the arrows reach rows that are not drawn yet", async () => {
  const mock = createMockApi();
  mock.data.problems = thousand();
  await open("/practice", mock);
  searchBox().focus();
  for (let i = 0; i < 60; i += 1) await press("ArrowDown");
  expect(document.activeElement?.getAttribute("href")).toBe("/practice/problem-59?set=");
});

test("an arrow pressed the moment the table is drawn already moves the focus", async () => {
  const mock = createMockApi();
  const router = createMemoryRouter(routes, { initialEntries: ["/practice"] });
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
  expect(focusedHref).toBe("/practice/two-sum?set=");
});
