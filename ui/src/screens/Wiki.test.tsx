import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, refuse } from "../api/mock";
import { routes } from "../routes";
import { byTopic } from "./wiki/topics";

const LONGEST = "Longest Substring Without Repeating Characters";

// jsdom has none; the test of sections puts one in.
afterEach(() => Reflect.deleteProperty(Element.prototype, "scrollIntoView"));

function open(path: string, mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  const at = () => `${router.state.location.pathname}${router.state.location.hash}`;
  return { mock, router, at };
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const key = (element: Element, name: string) =>
  act(async () => void fireEvent.keyDown(element, { key: name }));
const heading = (name: string) => screen.findByRole("heading", { level: 1, name });
const index = () => screen.getByRole("navigation", { name: "Wiki pages" });
/** Waits for the list of pages beside a lesson. */
const pagesShown = () => screen.findByRole("navigation", { name: "Wiki pages" });
const article = () => within(screen.getByRole("article"));
const searchBox = () =>
  screen.getByRole<HTMLInputElement>("searchbox", { name: "Search the wiki" });
const listed = () => within(index()).getAllByRole("link");
const titles = () => listed().map((link) => link.textContent);

const topics = () =>
  within(index())
    .getAllByRole("button")
    .map((button) => button.textContent);
const topic = (name: RegExp) => within(index()).getByRole("button", { name });
const isOpen = (name: RegExp) => topic(name).getAttribute("aria-expanded") === "true";

test("the list has one topic open at a time, and opening one goes to its overview", async () => {
  const { at, router } = open("/learn/big-o");
  await pagesShown();
  // The open page's topic is open; again closes it, and the page stays.
  expect(isOpen(/Basics/)).toBe(true);
  await click(topic(/Basics/));
  expect(at()).toBe("/learn/big-o");
  expect(topics()).toEqual([
    "Basics1 page",
    "Arrays & Hashing1 page",
    "Two Pointers1 page",
    "Sliding Window3 pages",
  ]);
  for (const button of within(index()).getAllByRole("button")) {
    expect(button.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  }
  expect(within(index()).queryAllByRole("link")).toEqual([]);

  await click(topic(/Sliding Window/));
  expect(at()).toBe("/learn/sliding-window");
  expect(titles()).toEqual(["Overview", "Variable window", "Fixed window"]);
  expect(within(index()).getByRole("link", { current: "page" }).textContent).toBe("Overview");

  // Without an overview, its first page.
  await click(topic(/Arrays/));
  expect(at()).toBe("/learn/hash-map-lookup");
  expect(titles()).toEqual(["Hash map lookup"]);
  // Again closes it, and the page stays.
  await click(topic(/Arrays/));
  expect(within(index()).queryAllByRole("link")).toEqual([]);
  expect(at()).toBe("/learn/hash-map-lookup");
  await click(topic(/Arrays/));
  expect(isOpen(/Arrays/)).toBe(true);

  // A link from elsewhere opens the page's topic.
  await act(() => router.navigate("/learn/fixed-window"));
  expect(titles()).toEqual(["Overview", "Variable window", "Fixed window"]);
});

test("a page is under the first topic it names, and the order is the server's", () => {
  const page = (slug: string, topics: string[], overview: string | null = null) => ({
    ...{ slug, pack: "p", subject: "algorithms", title: slug, topics, overview },
  });
  const groups = byTopic([
    page("a", []),
    page("b", ["Trees", "Graphs"], "One root"),
    page("d", ["Trees"]),
    page("c", ["Graphs"]),
  ]);
  expect(groups.map(({ name, idea, pages }) => [name, idea, pages.map((p) => p.slug)])).toEqual([
    ["Basics", "Read these once", ["a"]],
    ["Trees", "One root", ["b", "d"]],
    ["Graphs", null, ["c"]],
  ]);
});

test("a page has its topic above the title, and the topic's pages before and after it", async () => {
  const { at } = open("/learn/variable-window");
  await heading("Variable window");
  expect(screen.getByRole("article").textContent).toMatch(/^Sliding WindowAll lessonsVariable/);
  const beside = () =>
    within(article().getByRole("navigation", { name: "More in Sliding Window" }));
  expect(
    beside()
      .getAllByRole("link")
      .map((link) => link.textContent),
  ).toEqual(["←Overview", "Fixed window→"]);
  await click(beside().getByRole("link", { name: "Overview" }));
  expect(at()).toBe("/learn/sliding-window");
  await heading("Sliding window");
  expect(
    beside()
      .getAllByRole("link")
      .map((link) => link.textContent),
  ).toEqual(["Variable window→"]);

  // Alone in its topic.
  await click(topic(/Basics/));
  await heading("Big-O at a glance");
  expect(screen.getByRole("article").textContent).toMatch(/^BackBasics/);
  expect(article().queryByRole("navigation")).toBeNull();
});

test("searches without asking the server again, and works from the keyboard", async () => {
  const { mock, at } = open("/learn/big-o");
  await pagesShown();
  await click(topic(/Basics/));
  await key(document.body, "/");
  expect(document.activeElement).toBe(searchBox());

  fireEvent.change(searchBox(), { target: { value: "wind" } });
  // The topic's name counts too, and every topic with a match is open.
  expect(titles()).toEqual(["Overview", "Variable window", "Fixed window"]);
  fireEvent.change(searchBox(), { target: { value: "o" } });
  expect(titles()).toEqual([
    "Big-O at a glance",
    "Hash map lookup",
    "Overview",
    "Overview",
    "Variable window",
    "Fixed window",
  ]);
  fireEvent.change(searchBox(), { target: { value: "zzz" } });
  expect(index().textContent).toContain("No page matches.");
  fireEvent.change(searchBox(), { target: { value: "" } });
  expect(mock.requests.filter((request) => request === "GET /api/wiki")).toHaveLength(1);

  // Up and Down go through the topics and the pages shown.
  await key(searchBox(), "ArrowDown");
  expect(document.activeElement).toBe(topic(/Basics/));
  await key(topic(/Basics/), "ArrowDown");
  expect(document.activeElement).toBe(topic(/Arrays/));
  await key(topic(/Arrays/), "ArrowUp");
  await key(topic(/Basics/), "ArrowUp");
  expect(document.activeElement).toBe(searchBox());

  fireEvent.change(searchBox(), { target: { value: "two" } });
  await key(searchBox(), "ArrowDown");
  await key(topic(/Two Pointers/), "ArrowDown");
  expect(document.activeElement).toBe(listed()[0]);
  await key(searchBox(), "Enter");
  expect(at()).toBe("/learn/two-pointers");
  expect(await heading("Two pointers")).toBeTruthy();
  // The search stays while pages are read, and the open one is marked.
  expect(searchBox().value).toBe("two");
  expect(within(index()).getByRole("link", { current: "page" }).textContent).toBe("Overview");
});

test("shows a page with its image, its problems and the pages that link to it", async () => {
  const { at } = open("/learn/two-pointers");
  await heading("Two pointers");
  const image = article().getByRole("img", { name: "Two pointers closing in" });
  expect(image.getAttribute("src")).toMatch(/^data:image\//);

  const problems = within(article().getByRole("region", { name: "Problems" }));
  expect(problems.getByText("Solved")).toBeTruthy();
  expect(problems.getByText("Easy")).toBeTruthy();
  const backlinks = within(article().getByRole("region", { name: "Linked from" }));
  expect(backlinks.getAllByRole("link").map((link) => link.textContent)).toEqual([
    "Hash map lookup",
    "Sliding window",
  ]);

  await click(problems.getByRole("link", { name: "Two Sum" }));
  expect(at()).toBe("/problems/two-sum");
});

test("the browser's Back returns to the page a problem was opened from", async () => {
  const { router, at } = open("/learn/two-pointers");
  await heading("Two pointers");
  const problems = within(article().getByRole("region", { name: "Problems" }));
  await click(problems.getByRole("link", { name: "Two Sum" }));
  expect(at()).toBe("/problems/two-sum");
  await act(() => router.navigate(-1));
  expect(await heading("Two pointers")).toBeTruthy();
  expect(at()).toBe("/learn/two-pointers");
});

test("a wiki link in a page opens the page at its section", async () => {
  const scrolled: string[] = [];
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolled.push(this.textContent ?? "");
  };
  const { at } = open("/learn/hash-map-lookup");
  await heading("Hash map lookup");
  await click(article().getByRole("link", { name: "two pointers" }));
  expect(at()).toBe("/learn/two-pointers#traps");
  await heading("Two pointers");
  await waitFor(() => expect(scrolled).toEqual(["Traps"]));
  expect(document.activeElement?.textContent).toBe("Traps");

  await click(screen.getByRole("button", { name: "Back" }));
  expect(at()).toBe("/learn/hash-map-lookup");
});

test("says when there is no such page", async () => {
  open("/learn/nothing");
  expect(await heading("No such page")).toBeTruthy();
  // Nothing to go back to: the app opened here.
  expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
});

test("the old wiki addresses lead to Learn, with the section", async () => {
  const bare = open("/wiki");
  expect(await heading("Algorithms")).toBeTruthy();
  expect(bare.at()).toBe("/learn");
  expect(bare.router.state.historyAction).toBe("REPLACE");

  cleanup();
  const page = open("/learn/two-pointers#traps");
  expect(await heading("Two pointers")).toBeTruthy();
  expect(page.at()).toBe("/learn/two-pointers#traps");
});

test("a lesson lists the pages of its subject alone, and leads back to that subject", async () => {
  const { at } = open("/learn/caching", createMockApi({ subjects: "two" }));
  expect(await heading("Caching")).toBeTruthy();
  await pagesShown();
  expect(topics()).toEqual(["Requirements1 page", "Caching1 page"]);
  expect(article().getByRole("figure", { name: /A read that the cache answers/ })).toBeTruthy();
  await click(article().getByRole("link", { name: "All lessons" }));
  expect(at()).toBe("/learn");
  expect(await heading("Learn")).toBeTruthy();
  expect(screen.getByRole("button", { name: /System design/ }).getAttribute("aria-pressed")).toBe(
    "true",
  );
});

test("offers to try again when the list or a page fails", async () => {
  const mock = createMockApi();
  const broken = vi.fn(() => refuse(500, "broken", "no wiki"));
  mock.on("GET /api/wiki", broken);
  open("/learn/two-pointers", mock);
  expect((await screen.findByRole("alert")).textContent).toContain("no wiki");
  await click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(broken).toHaveBeenCalledTimes(2));

  const other = createMockApi();
  other.on("GET /api/wiki/{slug}", () => refuse(500, "broken", "no page"));
  document.body.replaceChildren();
  open("/learn/two-pointers", other);
  await waitFor(() => expect(document.body.textContent).toContain("Could not open the page"));
});

test("a problem shows its main topic first, in its topics and in its related pages", async () => {
  const mock = createMockApi();
  for (const problem of mock.data.problems) {
    if (problem.slug === "two-sum") problem.topics = ["Two Pointers", "Arrays & Hashing"];
  }
  open("/workspace/two-sum", mock);
  const reading = within(await screen.findByRole("navigation", { name: "Related reading" }));
  expect(reading.getAllByRole("link").map((link) => link.textContent)).toEqual([
    "Two pointers",
    "Hash map lookup",
  ]);
  const pills = Array.from(document.querySelectorAll(".mc-ws-pills .mc-pill"));
  expect(pills.map((pill) => pill.textContent)).toEqual([
    "Easy",
    "Two Pointers",
    "Arrays & Hashing",
  ]);
  // The main topic, `topics[0]`, is the one with the accent; the others keep the quiet pill.
  expect(pills[1]?.classList).toContain("mc-pill-main");
  expect(pills[2]?.classList).not.toContain("mc-pill-main");
  for (const pill of pills.slice(1)) {
    expect(pill.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  }
});

test("a problem with no topic has only its difficulty pill", async () => {
  const mock = createMockApi();
  for (const problem of mock.data.problems) {
    if (problem.slug === "two-sum") problem.topics = [];
  }
  open("/workspace/two-sum", mock);
  await heading("Two Sum");
  const pills = Array.from(document.querySelectorAll(".mc-ws-pills .mc-pill"));
  expect(pills.map((pill) => pill.textContent)).toEqual(["Easy"]);
});

test("a problem lists its related pages, and one click opens one beside it", async () => {
  const { at } = open("/problems/two-sum");
  const reading = within(await screen.findByRole("navigation", { name: "Related reading" }));
  expect(reading.getAllByRole("link").map((link) => link.textContent)).toEqual([
    "Hash map lookup",
    "Two pointers",
  ]);
  await click(reading.getByRole("link", { name: "Two pointers" }));
  expect(at()).toBe("/problems/two-sum");
  const panel = within(await screen.findByRole("region", { name: "Wiki" }));
  expect(await panel.findByRole("heading", { level: 1, name: "Two pointers" })).toBeTruthy();

  await click(screen.getByRole("button", { name: "Open in Learn" }));
  expect(at()).toBe("/learn/two-pointers");
  expect(await heading("Two pointers")).toBeTruthy();
});

test("a problem without a page has no related reading", async () => {
  open("/problems/merge-k-sorted-lists");
  await heading("Merge k Sorted Lists");
  expect(screen.queryByRole("navigation", { name: "Related reading" })).toBeNull();
});

test.each(["Question", "Hints", "Solution"])(
  "a wiki link in the %s opens the page beside the problem",
  async (tab) => {
    const mock = createMockApi();
    const { at, router } = open("/problems", mock);
    const detail = await createApi({ baseUrl: "http://mock", fetch: mock.fetch }).client.GET(
      "/api/problems/{slug}",
      { params: { path: { slug: "longest-substring" } } },
    );
    const link = "See [the window](wiki:sliding-window).";
    mock.on("GET /api/problems/{slug}", () =>
      Response.json({
        ...detail.data,
        wiki: [],
        statement: tab === "Question" ? link : "",
        hints: tab === "Hints" ? [link] : [],
        solution: tab === "Solution" ? link : "",
      }),
    );
    await act(() => router.navigate("/problems/longest-substring"));
    await heading(LONGEST);
    await click(screen.getByRole("tab", { name: tab }));
    if (tab === "Hints") await click(screen.getByText("Hint 1"));
    await click(within(screen.getByRole("tabpanel")).getByRole("link", { name: "the window" }));
    expect(at()).toBe("/problems/longest-substring");
    const panel = within(await screen.findByRole("region", { name: "Wiki" }));
    expect(await panel.findByRole("heading", { level: 1, name: "Sliding window" })).toBeTruthy();

    await click(screen.getByRole("button", { name: "Open in Learn" }));
    expect(at()).toBe("/learn/sliding-window");
    expect(await heading("Sliding window")).toBeTruthy();
  },
);
