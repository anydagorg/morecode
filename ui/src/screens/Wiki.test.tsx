import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, refuse } from "../api/mock";
import { routes } from "../routes";
import { byTopic } from "./wiki/WikiIndex";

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
const article = () => within(screen.getByRole("article"));
const searchBox = () =>
  screen.getByRole<HTMLInputElement>("searchbox", { name: "Search the wiki" });
const listed = () => within(index()).getAllByRole("link");
const titles = () => listed().map((link) => link.textContent);

test("the top bar opens the list of pages, grouped by topic", async () => {
  const { at } = open("/problems");
  await click(screen.getByRole("link", { name: "Wiki" }));
  expect(at()).toBe("/wiki");
  expect(await heading("Wiki")).toBeTruthy();
  expect(
    within(index())
      .getAllByRole("heading", { level: 2 })
      .map((one) => one.textContent),
  ).toEqual(["Arrays & Hashing", "Sliding Window", "Two Pointers"]);
  for (const one of within(index()).getAllByRole("heading", { level: 2 })) {
    expect(one.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  }
  expect(titles()).toEqual(["Hash map lookup", "Sliding window", "Two pointers"]);
});

test("a page is listed under each of its topics, and one without a topic last", () => {
  const page = (slug: string, topics: string[]) => ({ slug, pack: "p", title: slug, topics });
  const groups = byTopic([page("a", []), page("b", ["Trees", "Graphs"]), page("c", ["Trees"])]);
  expect(groups.map(([topic, pages]) => [topic, pages.map((one) => one.slug)])).toEqual([
    ["Graphs", ["b"]],
    ["Trees", ["b", "c"]],
    ["Other", ["a"]],
  ]);
});

test("searches without asking the server again, and works from the keyboard", async () => {
  const { mock, at } = open("/wiki");
  await heading("Wiki");
  await key(document.body, "/");
  expect(document.activeElement).toBe(searchBox());

  fireEvent.change(searchBox(), { target: { value: "wind" } });
  expect(titles()).toEqual(["Sliding window"]);
  fireEvent.change(searchBox(), { target: { value: "zzz" } });
  expect(index().textContent).toContain("No page matches.");
  fireEvent.change(searchBox(), { target: { value: "" } });
  expect(mock.requests.filter((request) => request.startsWith("GET /api/wiki"))).toHaveLength(1);

  await key(searchBox(), "ArrowDown");
  expect(document.activeElement).toBe(listed()[0]);
  await key(listed()[0] as Element, "ArrowDown");
  expect(document.activeElement).toBe(listed()[1]);
  await key(listed()[1] as Element, "ArrowUp");
  await key(listed()[0] as Element, "ArrowUp");
  expect(document.activeElement).toBe(searchBox());

  fireEvent.change(searchBox(), { target: { value: "two" } });
  await key(searchBox(), "Enter");
  expect(at()).toBe("/wiki/two-pointers");
  expect(await heading("Two pointers")).toBeTruthy();
  // The search stays while pages are read, and the open one is marked.
  expect(searchBox().value).toBe("two");
  expect(within(index()).getByRole("link", { current: "page" }).textContent).toBe("Two pointers");
});

test("shows a page with its image, its problems and the pages that link to it", async () => {
  const { at } = open("/wiki/two-pointers");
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
  const { router, at } = open("/wiki/two-pointers");
  await heading("Two pointers");
  const problems = within(article().getByRole("region", { name: "Problems" }));
  await click(problems.getByRole("link", { name: "Two Sum" }));
  expect(at()).toBe("/problems/two-sum");
  await act(() => router.navigate(-1));
  expect(await heading("Two pointers")).toBeTruthy();
  expect(at()).toBe("/wiki/two-pointers");
});

test("a wiki link in a page opens the page at its section", async () => {
  const scrolled: string[] = [];
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolled.push(this.textContent ?? "");
  };
  const { at } = open("/wiki/hash-map-lookup");
  await heading("Hash map lookup");
  await click(article().getByRole("link", { name: "two pointers" }));
  expect(at()).toBe("/wiki/two-pointers#traps");
  await heading("Two pointers");
  await waitFor(() => expect(scrolled).toEqual(["Traps"]));
  expect(document.activeElement?.textContent).toBe("Traps");

  await click(screen.getByRole("button", { name: "Back" }));
  expect(at()).toBe("/wiki/hash-map-lookup");
});

test("says when there is no such page, no page at all, or no answer", async () => {
  const { router } = open("/wiki/nothing");
  expect(await heading("No such page")).toBeTruthy();
  // Nothing to go back to: the app opened here.
  expect(screen.queryByRole("button", { name: "Back" })).toBeNull();

  const empty = createMockApi();
  empty.data.wiki = [];
  await act(() => router.navigate("/problems"));
  open("/wiki", empty);
  expect(await screen.findByText("No problem pack has a wiki page to show.")).toBeTruthy();
});

test("offers to try again when the list or a page fails", async () => {
  const mock = createMockApi();
  const broken = vi.fn(() => refuse(500, "broken", "no wiki"));
  mock.on("GET /api/wiki", broken);
  open("/wiki", mock);
  expect((await screen.findByRole("alert")).textContent).toContain("no wiki");
  await click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(broken).toHaveBeenCalledTimes(2));

  const other = createMockApi();
  other.on("GET /api/wiki/{slug}", () => refuse(500, "broken", "no page"));
  document.body.replaceChildren();
  open("/wiki/two-pointers", other);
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

  await click(screen.getByRole("button", { name: "Open in Wiki" }));
  expect(at()).toBe("/wiki/two-pointers");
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

    await click(screen.getByRole("button", { name: "Open in Wiki" }));
    expect(at()).toBe("/wiki/sliding-window");
    expect(await heading("Sliding window")).toBeTruthy();
  },
);
