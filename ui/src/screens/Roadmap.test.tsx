import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, json, refuse } from "../api/mock";
import { routes } from "../routes";

/** The roadmap view of Practice; a topic or another roadmap goes in the query. */
const ROADMAP = "/practice?view=roadmap";

function start(path = ROADMAP, mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  const location = () => router.state.location.pathname + router.state.location.search;
  return { mock, router, location };
}

async function open(path = ROADMAP, mock = createMockApi()) {
  const started = start(path, mock);
  await screen.findByRole("heading", { level: 2 });
  return started;
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const nodes = () => Array.from(document.querySelectorAll<SVGAElement>(".mc-node"));
const node = (name: string) =>
  screen.getByRole("link", { name: new RegExp(`^${name}, \\d+ of \\d+ solved(, none .*)?$`) });
const panel = () => screen.getByRole("complementary", { name: "Topic" });
const heading = () => within(panel()).getByRole("heading", { level: 2 }).textContent;
const problemLinks = () =>
  within(within(panel()).getByRole("list", { name: "Problems" })).getAllByRole("link");
const reading = () => within(panel()).queryByRole("list", { name: "Related reading" });

test("draws the NeetCode roadmap's 20 topics and 21 edges, in layers", async () => {
  const { location } = await open();
  expect(location()).toBe(ROADMAP);
  expect(nodes()).toHaveLength(20);
  expect(document.querySelectorAll(".mc-edge")).toHaveLength(21);

  const tops = new Map(
    nodes().map((one) => [
      one.querySelector("title")?.textContent ?? "",
      Number(one.querySelector(".mc-node-box")?.getAttribute("y")),
    ]),
  );
  expect(new Set(tops.values()).size).toBe(8);
  for (const edge of document.querySelectorAll<SVGPathElement>(".mc-edge")) {
    const { from = "", to = "" } = edge.dataset;
    expect(tops.get(from)).toBeLessThan(tops.get(to) ?? 0);
  }
  // Layer 0 is above layer 1, and Tab goes through them in that order: the two lessons that have
  // no problems come first, as the roadmap file lists them, then Arrays & Hashing.
  expect(nodes()[2]?.getAttribute("aria-label")).toBe("Arrays & Hashing, 1 of 1 solved");
  expect(heading()).toBe("NeetCode Roadmap");
});

test("draws a done topic as done, and the others with their share solved", async () => {
  await open();
  expect(node("Arrays & Hashing").classList).toContain("mc-node-done");
  const fill = (name: string) => node(name).querySelector(".mc-node-fill")?.getAttribute("width");
  expect(fill("Arrays & Hashing")).toBe("92");
  // Attempted, not solved.
  expect(node("Sliding Window").classList).not.toContain("mc-node-done");
  expect(fill("Sliding Window")).toBe("0");
  // No problem is not done.
  expect(node("Tries").classList).not.toContain("mc-node-done");
  expect(node("Tries").getAttribute("aria-label")).toBe("Tries, 0 of 0 solved");
});

test("selects a topic and lists its problems, and a problem opens it", async () => {
  const { location, mock } = await open();
  await click(node("Sliding Window"));
  expect(location()).toBe(`${ROADMAP}&topic=Sliding+Window`);
  expect(node("Sliding Window").getAttribute("aria-current")).toBe("true");
  expect(heading()).toBe("Sliding Window");
  expect(panel().textContent).toContain("0 of 1 solved · after Two Pointers");
  const [problem, ...others] = problemLinks();
  expect(others).toEqual([]);
  for (const text of ["Attempted", "Longest Substring", "Medium"]) {
    expect(problem?.textContent).toContain(text);
  }
  // Selecting does not read the roadmap again.
  expect(mock.requests.filter((one) => one === "GET /api/roadmaps/neetcode")).toHaveLength(1);

  // The problem knows where it came from: the roadmap, and the topic.
  await click(problem as Element);
  expect(location()).toBe(
    "/practice/longest-substring?from=roadmap&roadmap=neetcode&topic=Sliding+Window",
  );
});

test("a node is a focusable link, which is what Tab and Enter work with", async () => {
  const { router } = await open();
  const trees = node("Trees");
  trees.focus();
  expect(document.activeElement).toBe(trees);
  expect(trees.localName).toBe("a");
  expect(trees.getAttribute("href")).toBe(`${ROADMAP}&topic=Trees`);
  expect(trees.getAttribute("tabindex")).toBeNull();
  await click(trees);
  expect(heading()).toBe("Trees");
  expect(panel().textContent).toContain("after Binary Search, Linked List");
  expect(panel().textContent).toContain("No problem has this as its main topic yet.");
  // Selecting replaces the entry, so Back leaves the roadmap rather than stepping through topics.
  expect(router.state.historyAction).toBe("REPLACE");
});

test("Up and Down move through a topic's problems", async () => {
  const mock = createMockApi();
  for (const problem of mock.data.problems) problem.topics = ["Stack"];
  await open(`${ROADMAP}&topic=Stack`, mock);
  const [first, second, third] = problemLinks();
  first?.focus();
  const press = (key: string) => fireEvent.keyDown(document.activeElement as Element, { key });
  press("ArrowDown");
  expect(document.activeElement).toBe(second);
  press("ArrowDown");
  press("ArrowDown");
  expect(document.activeElement).toBe(third);
  press("ArrowUp");
  expect(document.activeElement).toBe(second);
});

test("Show in the list is the switch, with the topic kept: the list is filtered by it", async () => {
  const { location } = await open(`${ROADMAP}&topic=Arrays+%26+Hashing`);
  await click(within(panel()).getByRole("link", { name: "Show in the list" }));
  expect(location()).toBe("/practice?topic=Arrays+%26+Hashing");
  await screen.findByRole("table");
  expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Topic" }).value).toBe(
    "Arrays & Hashing",
  );
  expect(document.querySelectorAll(".mc-row")).toHaveLength(1);
});

test("a problem counts under its main topic only, and Show in the list finds it under the others", async () => {
  const mock = createMockApi();
  for (const problem of mock.data.problems) {
    if (problem.slug === "longest-substring") problem.topics = ["Sliding Window", "Tries"];
  }
  const { location } = await open(`${ROADMAP}&topic=Sliding+Window`, mock);
  expect(problemLinks()).toHaveLength(1);
  expect(node("Sliding Window").getAttribute("aria-label")).toBe("Sliding Window, 0 of 1 solved");

  await click(node("Tries"));
  expect(node("Tries").getAttribute("aria-label")).toBe("Tries, 0 of 0 solved");
  expect(panel().textContent).toContain("No problem has this as its main topic yet.");
  await click(within(panel()).getByRole("link", { name: "Show in the list" }));
  expect(location()).toBe("/practice?topic=Tries");
  const table = await screen.findByRole("table");
  expect(document.querySelectorAll(".mc-row")).toHaveLength(1);
  const topics = Array.from(table.querySelectorAll(".mc-topic-tag"), (tag) => tag.textContent);
  expect(topics).toEqual(["Sliding Window", "Tries"]);
});

test("lists the topic's wiki pages, read once, and one click opens a page", async () => {
  const { location, mock } = await open();
  await click(node("Sliding Window"));
  await waitFor(() => expect(reading()).toBeTruthy());
  const titles = () =>
    within(reading() as HTMLElement)
      .getAllByRole("link")
      .map((link) => link.textContent);
  // The wiki's order: the overview, then the topic's other pages.
  expect(titles()).toEqual(["Sliding window", "Variable window", "Fixed window"]);
  // A topic no page explains has no heading either.
  await click(node("Trees"));
  expect(reading()).toBeNull();
  expect(panel().textContent).not.toContain("Related reading");
  await click(node("Two Pointers"));
  const links = within(reading() as HTMLElement).getAllByRole("link");
  expect(links.map((link) => link.textContent)).toEqual(["Two pointers"]);
  expect(mock.requests.filter((one) => one === "GET /api/wiki")).toHaveLength(1);

  await click(links[0] as Element);
  expect(location()).toBe("/wiki/two-pointers");
  expect(await screen.findByRole("heading", { level: 1, name: "Two pointers" })).toBeTruthy();
});

test("shows the roadmap without the pages when the wiki cannot be read", async () => {
  const mock = createMockApi();
  mock.on("GET /api/wiki", () => refuse(500, "broken", "no wiki"));
  await open(`${ROADMAP}&topic=Two+Pointers`, mock);
  await waitFor(() => expect(mock.requests).toContain("GET /api/wiki"));
  expect(heading()).toBe("Two Pointers");
  expect(reading()).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("reads the progress again each time the screen is shown", async () => {
  const { mock, router } = await open(`${ROADMAP}&roadmap=neetcode&topic=Linked+List`);
  expect(panel().textContent).toContain("0 of 1 solved");
  expect(mock.requests).not.toContain("GET /api/roadmaps");

  await act(() => router.navigate("/practice/merge-k-sorted-lists"));
  const merge = mock.data.problems.find((p) => p.slug === "merge-k-sorted-lists");
  if (merge) merge.status = "solved";
  await act(() => router.navigate(-1));

  await waitFor(() => expect(panel().textContent).toContain("1 of 1 solved"));
  expect(node("Linked List").classList).toContain("mc-node-done");
});

test("the Practice tab is current on the roadmap, and the switch says which view is open", async () => {
  await open(`${ROADMAP}&roadmap=neetcode`);
  const nav = screen.getByRole("navigation", { name: "Main" });
  expect(within(nav).getByRole("link", { name: "Practice" }).getAttribute("aria-current")).toBe(
    "page",
  );
  expect(within(nav).queryByRole("link", { name: "Roadmap" })).toBeNull();
  const views = within(screen.getByRole("navigation", { name: "View" }));
  expect(views.getByRole("link", { name: "Roadmap" }).getAttribute("aria-current")).toBe("true");
  expect(views.getByRole("link", { name: "List" }).getAttribute("aria-current")).toBeNull();
});

test("says so when there is no roadmap, or none of that name", async () => {
  const empty = createMockApi();
  empty.on("GET /api/roadmaps", () => json([]));
  start(ROADMAP, empty);
  expect(await screen.findByText("No problem pack has a roadmap.")).toBeTruthy();
});

test("shows a refusal, and tries again", async () => {
  const mock = createMockApi();
  mock.on("GET /api/roadmaps/{id}", () => refuse(404, "unknown_roadmap", "there is no roadmap"));
  start(`${ROADMAP}&roadmap=nope`, mock);
  expect((await screen.findByRole("alert")).textContent).toContain("there is no roadmap");
  mock.on("GET /api/roadmaps/{id}", () => refuse(500, "broken", "still no"));
  await click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("still no"));
});

/** Every problem is under Stack, and Blind 75 holds two of them and one that no topic has. */
function within_blind_75() {
  const mock = createMockApi();
  for (const problem of mock.data.problems) problem.topics = ["Stack"];
  const [two, longest, merge] = mock.data.problems;
  if (!two || !longest || !merge) throw new Error("The mock has three problems");
  merge.topics = ["Not on the roadmap"];
  const set = mock.data.sets[0];
  if (!set) throw new Error("The mock has Blind 75");
  set.sections = [{ title: null, problems: [two.slug, longest.slug, merge.slug] }];
  return mock;
}

test("within a set, the graph and the panel count and list only the set's problems", async () => {
  const { location } = await open(`${ROADMAP}&set=blind-75&topic=Stack`, within_blind_75());
  expect(node("Stack").getAttribute("aria-label")).toBe("Stack, 1 of 2 solved");
  expect(panel().textContent).toContain("1 of 2 in Blind 75 · after Arrays & Hashing");
  const links = problemLinks();
  expect(links).toHaveLength(2);
  // The problem knows the set it was counted within.
  expect(links[0]?.getAttribute("href")).toBe(
    "/practice/two-sum?from=roadmap&roadmap=neetcode&topic=Stack&in=blind-75",
  );
  expect(location()).toBe(`${ROADMAP}&set=blind-75&topic=Stack`);
});

test("a topic the set has nothing of is dimmed, and one the filters leave empty too", async () => {
  await open(`${ROADMAP}&set=blind-75&topic=Stack`, within_blind_75());
  expect(node("Stack").classList).not.toContain("mc-node-dim");
  expect(node("Tries").classList).toContain("mc-node-dim");
  expect(node("Tries").getAttribute("aria-label")).toBe("Tries, 0 of 0 solved, none in Blind 75");
  // Still a link: it can be selected, and says why it is empty.
  await click(node("Tries"));
  expect(panel().textContent).toContain("Blind 75 has no problem with this as its main topic.");

  // Under All problems a topic no pack has anything for is drawn as it always was.
  cleanup();
  await open(`${ROADMAP}&topic=Stack`, within_blind_75());
  expect(node("Tries").classList).not.toContain("mc-node-dim");
  expect(node("Stack").classList).not.toContain("mc-node-dim");
});

test("the filters dim the topics they leave empty and narrow the panel's list", async () => {
  await open(`${ROADMAP}&set=blind-75&topic=Stack&text=longest`, within_blind_75());
  expect(node("Stack").classList).not.toContain("mc-node-dim");
  // The counts stay the set's; the list is what the filters let through.
  expect(panel().textContent).toContain("1 of 2 in Blind 75");
  expect(problemLinks()).toHaveLength(1);

  cleanup();
  await open(`${ROADMAP}&set=blind-75&topic=Stack&text=nothing-is-called-this`, within_blind_75());
  expect(node("Stack").classList).toContain("mc-node-dim");
  expect(node("Stack").getAttribute("aria-label")).toBe(
    "Stack, 1 of 2 solved, none match the filters",
  );
  expect(panel().textContent).toContain("No problem here matches the filters.");
});

test("with no topic selected the panel says how many of the set are on no topic", async () => {
  await open(`${ROADMAP}&set=blind-75`, within_blind_75());
  expect(panel().textContent).toContain("1 problem of Blind 75 is on no topic here.");

  cleanup();
  await open(ROADMAP, within_blind_75());
  expect(panel().textContent).not.toContain("on no topic");
});

test("a set that does not exist is an error with a way to try again", async () => {
  start(`${ROADMAP}&set=nope`);
  expect(await screen.findByText("Could not load the roadmap")).toBeTruthy();
});
