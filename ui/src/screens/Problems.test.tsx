import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createHashRouter, createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, json, refuse } from "../api/mock";
import { routes } from "../routes";
import { thousand } from "../test/problems";

async function open(path = "/problems", mock = createMockApi(), reactStrictMode = false) {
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
const chosen = (name: string) => screen.getByRole<HTMLSelectElement>("combobox", { name }).value;
const chip = (name: string) => screen.getByRole("button", { name });
const starredOnly = () => screen.getByRole("button", { name: "Starred only" });
const titles = () =>
  Array.from(document.querySelectorAll(".mc-row .mc-title"), (link) => link.textContent);
const starOf = (title: string) => screen.getByRole("button", { name: `Star ${title}` });

const TWO = "Two Sum";
const LONGEST = "Longest Substring Without Repeating Characters";
const MERGE = "Merge k Sorted Lists";

test("shows each problem with its dot, name, topic, difficulty and a star", async () => {
  await open();
  expect(titles()).toEqual([TWO, LONGEST, MERGE]);
  const row = screen.getByRole("row", { name: /Two Sum/ });
  expect(within(row).getByRole("img", { name: "Done" })).toBeTruthy();
  for (const text of ["Easy", "Arrays & Hashing"]) {
    expect(within(row).getByText(text)).toBeTruthy();
  }
  expect(within(screen.getByRole("row", { name: /Longest/ })).getByRole("img").ariaLabel).toBe(
    "In progress",
  );
  expect(within(screen.getByRole("row", { name: /Merge/ })).getByRole("img").ariaLabel).toBe(
    "Not started",
  );
  expect(starOf(TWO).getAttribute("aria-pressed")).toBe("false");
  expect(starOf(LONGEST).getAttribute("aria-pressed")).toBe("true");
  // The design's table has no runtime column.
  expect(screen.queryByText("1.2 ms")).toBeNull();
});

test("says its count once, over the filters, and nothing under the list", async () => {
  await open();
  const line = () => screen.getByRole("status");
  expect(line().textContent).toBe("3 problems · 1 solved");
  // It is the screen's first line, under the tabs, and the list has no count of its own.
  expect(screen.getByRole("tabpanel").contains(line())).toBe(true);
  expect(line().previousElementSibling).toBeNull();
  expect(document.querySelector(".mc-count")).toBeNull();
  await type("sort");
  expect(line().textContent).toBe("1 of 3 problems · 1 solved");
  await type("");
  await click(starredOnly());
  expect(line().textContent).toBe("1 starred · 1 solved");
});

test("lists the problems in the learning path's order, whatever the pack's", async () => {
  const mock = createMockApi();
  mock.data.problems.reverse();
  await open("/problems", mock);
  expect(titles()).toEqual([TWO, LONGEST, MERGE]);
});

test("shows the main topic first, and finds a problem under any of its topics", async () => {
  const mock = createMockApi();
  for (const problem of mock.data.problems) {
    if (problem.slug === "two-sum") problem.topics = ["Two Pointers", "Arrays & Hashing"];
  }
  await open("/problems", mock);
  const row = screen.getByRole("row", { name: /Two Sum/ });
  const tags = Array.from(row.querySelectorAll(".mc-topic-tag"));
  expect(tags.map((tag) => tag.textContent)).toEqual(["Two Pointers", "Arrays & Hashing"]);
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

test("has one row of filters: search, Set, Topic, Difficulty, Status and Starred only", async () => {
  await open();
  const row = document.querySelector(".mc-filters");
  const controls = Array.from(row?.querySelectorAll("input, select, button") ?? [], (one) =>
    one.getAttribute("aria-label"),
  );
  expect(controls).toEqual([
    "Search problems",
    "Set",
    "Topic",
    "Difficulty",
    "Status",
    "Starred only",
  ]);
  const options = (name: string) =>
    Array.from(
      screen.getByRole("combobox", { name }).querySelectorAll("option"),
      (option) => option.textContent,
    );
  expect(options("Set")).toEqual(["Set", "Blind 75"]);
  expect(options("Difficulty")).toEqual(["Difficulty", "Easy", "Medium", "Hard"]);
  expect(options("Status")).toEqual(["Status", "Solved", "Not solved"]);
  expect(options("Topic")[0]).toBe("Topic");
});

test("a select reads its name until a value is chosen, and keeps it for a screen reader", async () => {
  await open("/problems?set=blind-75&difficulty=easy&difficulty=hard");
  const reads = (name: string) =>
    screen.getByRole<HTMLSelectElement>("combobox", { name }).selectedOptions[0]?.textContent;
  // What the address has shows as chosen, and each is still found by its name.
  expect(reads("Set")).toBe("Blind 75");
  expect(reads("Difficulty")).toBe("Easy, Hard");
  expect(reads("Topic")).toBe("Topic");
  expect(reads("Status")).toBe("Status");
  await choose("Status", "solved");
  expect(reads("Status")).toBe("Solved");
  await choose("Set", "");
  expect(reads("Set")).toBe("Set");
});

test("the star toggles Starred only, and says its name and its state", async () => {
  await open();
  // A button of the page's own, so the keyboard's Enter and Space press it as a click does.
  expect(starredOnly().tagName).toBe("BUTTON");
  expect(starredOnly().title).toBe("Starred only");
  expect(starredOnly().textContent).toBe("");
  expect(starredOnly().getAttribute("aria-pressed")).toBe("false");
  await click(starredOnly());
  expect(starredOnly().getAttribute("aria-pressed")).toBe("true");
  expect(titles()).toEqual([LONGEST]);
  await click(starredOnly());
  expect(starredOnly().getAttribute("aria-pressed")).toBe("false");
  expect(titles()).toHaveLength(3);
});

test.each([
  ["text", "/problems?text=sort", [MERGE], async () => type("sort")],
  ["set", "/problems?set=blind-75", [TWO, LONGEST, MERGE], async () => choose("Set", "blind-75")],
  [
    "topic",
    "/problems?topic=Sliding+Window",
    [LONGEST],
    async () => choose("Topic", "Sliding Window"),
  ],
  ["difficulty", "/problems?difficulty=hard", [MERGE], async () => choose("Difficulty", "hard")],
  ["solved", "/problems?status=solved", [TWO], async () => choose("Status", "solved")],
  [
    "not solved",
    "/problems?status=unsolved",
    [LONGEST, MERGE],
    async () => choose("Status", "unsolved"),
  ],
  ["starred only", "/problems?starred=true", [LONGEST], async () => click(starredOnly())],
])("the %s filter, alone, is kept in the address", async (_, address, expected, apply) => {
  const { location } = await open();
  await apply();
  await waitFor(() => expect(titles()).toEqual(expected));
  expect(location()).toBe(address);

  // The address is what it is opened by, as after a reload.
  cleanup();
  const again = await open(address);
  expect(titles()).toEqual(expected);
  expect(again.location()).toBe(address);
});

test("the filters together narrow the list, and Clear filters empties them all", async () => {
  const mock = createMockApi();
  const { location } = await open("/problems", mock);
  await choose("Set", "blind-75");
  await choose("Difficulty", "medium");
  await choose("Status", "unsolved");
  await click(starredOnly());
  await choose("Topic", "Sliding Window");
  await type("long");
  expect(titles()).toEqual([LONGEST]);
  expect(location()).toBe(
    "/problems?set=blind-75&text=long&difficulty=medium&topic=Sliding+Window&status=unsolved&starred=true",
  );

  await choose("Difficulty", "hard");
  expect(titles()).toEqual([]);
  expect(screen.getByText("No problems match these filters.")).toBeTruthy();
  await click(chip("Clear filters"));
  expect(titles()).toHaveLength(3);
  expect(location()).toBe("/problems");
  expect(chosen("Set")).toBe("");
  expect(searchBox().value).toBe("");
});

test("keeps typing out of the history, and a letter is never lost", async () => {
  const { router } = await open();
  const before = router.state.historyAction;
  const length = window.history.length;
  for (const value of ["s", "so", "sor", "sort"]) await type(value);
  expect(searchBox().value).toBe("sort");
  expect(router.state.location.search).toBe("?text=sort");
  expect(router.state.historyAction).toBe(before === "POP" ? "REPLACE" : before);
  expect(window.history.length).toBe(length);
  // Several keys before the router has settled any of them.
  await act(async () => {
    for (const value of ["a", "ab", "abc"]) {
      fireEvent.change(searchBox(), { target: { value } });
    }
  });
  expect(searchBox().value).toBe("abc");
});

test("follows an address edited by hand (issue 335)", async () => {
  window.location.hash = "#/problems?set=blind-75";
  const router = createHashRouter(routes);
  const mock = createMockApi();
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await screen.findByRole("table");
  expect(chosen("Set")).toBe("blind-75");

  // As the address bar does: no state, so no key of its own.
  for (const [typed, expected, set] of [
    ["#/problems", [TWO, LONGEST, MERGE], ""],
    ["#/problems?text=sum", [TWO], ""],
    ["#/problems?set=blind-75&starred=true", [LONGEST], "blind-75"],
    ["#/problems?difficulty=hard", [MERGE], ""],
  ] as const) {
    await act(async () => {
      window.location.hash = typed;
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    await waitFor(() => expect(titles()).toEqual(expected));
    expect(chosen("Set")).toBe(set);
    expect(searchBox().value).toBe(new URLSearchParams(typed.split("?")[1]).get("text") ?? "");
  }
  window.location.hash = "";
});

test("reads a topic from the address, as the sidebar's learning path writes it", async () => {
  await open("/problems?topic=Linked+List");
  expect(titles()).toEqual([MERGE]);
  expect(chosen("Topic")).toBe("Linked List");
});

test("Algorithms and its Problems tab, pressed on the list, do nothing: the topic, the search and the filters stay", async () => {
  const list = "?difficulty=medium&topic=Sliding+Window&text=long";
  const { router } = await open(`/problems${list}`);
  expect(titles()).toEqual([LONGEST]);
  const { key } = router.state.location;
  await click(screen.getByRole("link", { name: "Algorithms" }));
  await click(screen.getByRole("tab", { name: /^Problems/ }));
  expect(router.state.location.search).toBe(list);
  // No move at all, not even to the same address.
  expect(router.state.location.key).toBe(key);
  expect(searchBox().value).toBe("long");
  expect(chosen("Difficulty")).toBe("medium");
  expect(titles()).toEqual([LONGEST]);
});

test("stars and unstars against the server, without opening the problem", async () => {
  const { mock, location } = await open();
  await click(starOf(TWO));
  expect(starOf(TWO).getAttribute("aria-pressed")).toBe("true");
  await waitFor(() => expect(mock.data.problems[0]?.starred).toBe(true));
  expect(mock.requests).toContain("PUT /api/stars/two-sum");
  expect(location()).toBe("/problems");

  await click(starredOnly());
  expect(titles()).toEqual([TWO, LONGEST]);
  await click(starOf(TWO));
  expect(titles()).toEqual([LONGEST]);
  await waitFor(() => expect(mock.data.problems[0]?.starred).toBe(false));
  expect(mock.requests).toContain("DELETE /api/stars/two-sum");
});

test("a star changes on the row and in the workspace", async () => {
  const { mock, router } = await open();
  await click(starOf(TWO));
  await waitFor(() => expect(mock.data.problems[0]?.starred).toBe(true));
  await act(() => router.navigate("/problems/two-sum"));
  const inWorkspace = await screen.findByRole("button", { name: `Star ${TWO}` });
  expect(inWorkspace.getAttribute("aria-pressed")).toBe("true");

  await click(inWorkspace);
  await waitFor(() => expect(mock.data.problems[0]?.starred).toBe(false));
  await act(() => router.navigate("/problems"));
  await screen.findByRole("table");
  expect(starOf(TWO).getAttribute("aria-pressed")).toBe("false");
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

test("says why Starred only is empty, and that no problem matches otherwise", async () => {
  const mock = createMockApi();
  for (const problem of mock.data.problems) problem.starred = false;
  await open("/problems?starred=true", mock);
  expect(titles()).toEqual([]);
  expect(
    screen.getByText("No starred problems yet. Star a problem to find it here later."),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
  expect(screen.getByRole("status").textContent).toBe("0 starred · 1 solved");
});

test("a click on a row opens its problem", async () => {
  const { location } = await open();
  await click(screen.getByText("Sliding Window", { selector: ".mc-topic-tag" }));
  expect(location()).toBe("/problems/longest-substring?set=");
});

test("a set that cannot be opened says so, and shows every problem on request", async () => {
  const mock = createMockApi();
  const router = createMemoryRouter(routes, { initialEntries: ["/problems?set=gone"] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  expect((await screen.findByRole("alert")).textContent).toContain("gone");
  await click(chip("Show all problems"));
  await screen.findByRole("table");
  expect(titles()).toHaveLength(3);
  expect(router.state.location.search).toBe("");
});

// The dev server runs in strict mode, which runs each effect twice as a screen opens.
test.each([
  ["", false],
  [", in strict mode", true],
])(
  "Problems from a problem returns to the filtered list where it was left%s",
  async (_, strict) => {
    const mock = createMockApi();
    mock.data.problems = thousand();
    const { location } = await open("/problems", mock, strict);
    await choose("Difficulty", "medium");
    expect(location()).toBe("/problems?difficulty=medium");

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
    expect(location()).toBe(`/problems/${slug}?set=`);

    // The sidebar's Problems goes back to the same list, at the same place.
    await click(screen.getByRole("link", { name: "Problems" }));
    await screen.findByRole("table");
    expect(location()).toBe("/problems?difficulty=medium");
    expect(chosen("Difficulty")).toBe("medium");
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
  expect(location()).toBe("/problems/merge-k-sorted-lists?set=");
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

test("the arrows reach rows that are not drawn yet", async () => {
  const mock = createMockApi();
  mock.data.problems = thousand();
  await open("/problems", mock);
  searchBox().focus();
  for (let i = 0; i < 60; i += 1) await press("ArrowDown");
  expect(document.activeElement?.getAttribute("href")).toBe("/problems/problem-59?set=");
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
  expect(focusedHref).toBe("/problems/two-sum?set=");
});
