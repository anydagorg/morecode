/*
 * One Practice tab with a List | Roadmap switch (#382, docs/architecture/ui.md, "Practice"): the
 * old addresses go to it with a `replace`, the two views share one query, a problem lights the tab
 * whatever opened it, and the Wiki tab leads back to the page that did.
 */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
import { routes } from "../routes";

function start(path: string, mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: ["/home", path], initialIndex: 1 });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  const at = () => router.state.location.pathname + router.state.location.search;
  return { api, router, at, mock };
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const nav = () => within(screen.getByRole("navigation", { name: "Main" }));
const views = () => within(screen.getByRole("navigation", { name: "View" }));
const node = (name: string) =>
  screen.getByRole("link", { name: new RegExp(`^${name}, \\d+ of \\d+ solved$`) });
const search = () => screen.getByRole<HTMLInputElement>("searchbox", { name: "Search problems" });
const onProblem = (title: string) =>
  screen.findByRole("heading", { level: 1, hidden: true, name: title });

test("the tabs are Home, Practice, Wiki and Progress", () => {
  start("/practice");
  expect(
    nav()
      .getAllByRole("link")
      .map((link) => link.textContent),
  ).toEqual(["Home", "Practice", "Wiki", "Progress"]);
  expect(nav().queryByRole("link", { name: "Problems" })).toBeNull();
  expect(nav().queryByRole("link", { name: "Roadmap" })).toBeNull();
});

test.each([
  ["the list", "/problems", "/practice"],
  [
    "the list with filters",
    "/problems?set=blind-75&difficulty=medium&topic=Linked+List",
    "/practice?set=blind-75&difficulty=medium&topic=Linked+List",
  ],
  ["a problem with a set", "/problems/two-sum?set=blind-75", "/practice/two-sum?set=blind-75"],
  ["a problem from the whole list", "/problems/two-sum?set=", "/practice/two-sum?set="],
  [
    "a problem with a roadmap origin",
    "/problems/two-sum?from=roadmap&roadmap=neetcode&topic=Stack",
    "/practice/two-sum?from=roadmap&roadmap=neetcode&topic=Stack",
  ],
  [
    "a problem with a wiki origin",
    "/problems/two-sum?from=wiki&page=two-pointers",
    "/practice/two-sum?from=wiki&page=two-pointers",
  ],
  ["the first roadmap", "/roadmap", "/practice?view=roadmap"],
  [
    "the first roadmap with a topic",
    "/roadmap?topic=Sliding+Window",
    "/practice?view=roadmap&topic=Sliding+Window",
  ],
  [
    "a roadmap by its id, with a topic",
    "/roadmap/neetcode?topic=Stack",
    "/practice?view=roadmap&roadmap=neetcode&topic=Stack",
  ],
  ["the old workspace address of a problem", "/workspace/two-sum", "/practice/two-sum"],
  [
    "the old workspace address, with its query",
    "/workspace/two-sum?set=blind-75",
    "/practice/two-sum?set=blind-75",
  ],
  ["the old workspace address with no problem", "/workspace", "/practice"],
])(
  "%s: the old address opens the same under #/practice, replacing its own entry",
  async (_, old, now) => {
    const { at, router } = start(old);
    await waitFor(() => expect(at()).toBe(now));
    // Back does not bounce through the old address: it goes to the screen before.
    expect(router.state.historyAction).toBe("REPLACE");
    await act(() => router.navigate(-1));
    expect(at()).toBe("/home");
  },
);

test("the old addresses open what they name", async () => {
  start("/roadmap/neetcode?topic=Stack");
  expect((await screen.findByRole("heading", { level: 2, name: "Stack" })).textContent).toBe(
    "Stack",
  );
  expect(node("Stack").getAttribute("aria-current")).toBe("true");
});

test("a new data directory opens Practice on the List, and Practice returns to its place, the view included", async () => {
  const { at } = start("/home");
  await screen.findByRole("heading", { level: 1, name: "Home" });
  await click(nav().getByRole("link", { name: "Practice" }));
  await screen.findByRole("table");
  expect(at()).toBe("/practice");
  expect(views().getByRole("link", { name: "List" }).getAttribute("aria-current")).toBe("true");

  await click(views().getByRole("link", { name: "Roadmap" }));
  await screen.findByRole("heading", { level: 2 });
  await click(nav().getByRole("link", { name: "Wiki" }));
  await click(nav().getByRole("link", { name: "Practice" }));
  await screen.findByRole("heading", { level: 2 });
  expect(at()).toBe("/practice?view=roadmap");
});

test("switching to the Roadmap and back keeps the set, the search and the filters", async () => {
  const { at } = start("/practice?set=blind-75");
  await screen.findByRole("table");
  fireEvent.change(search(), { target: { value: "sub" } });
  await click(screen.getByRole("button", { name: "Medium" }));
  expect(at()).toBe("/practice?set=blind-75&text=sub&difficulty=medium");

  await click(views().getByRole("link", { name: "Roadmap" }));
  await screen.findByRole("heading", { level: 2 });
  expect(at()).toBe("/practice?set=blind-75&view=roadmap&text=sub&difficulty=medium");
  expect(search().value).toBe("sub");
  expect(screen.getByRole("button", { name: "Medium" }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("button", { name: "Problem set: Blind 75" })).toBeTruthy();

  // A filter written on the roadmap keeps the view.
  await click(screen.getByRole("button", { name: "Easy" }));
  expect(at()).toBe(
    "/practice?set=blind-75&view=roadmap&text=sub&difficulty=easy&difficulty=medium",
  );

  await click(views().getByRole("link", { name: "List" }));
  await screen.findByRole("table");
  expect(at()).toBe("/practice?set=blind-75&text=sub&difficulty=easy&difficulty=medium");
  expect(search().value).toBe("sub");
});

test("with Sliding Window selected on the Roadmap, the List of a set with sections scrolls to its section and marks it", async () => {
  const { at } = start("/practice?set=blind-75&view=roadmap");
  await screen.findByRole("heading", { level: 2 });
  await click(node("Sliding Window"));
  expect(at()).toBe("/practice?set=blind-75&view=roadmap&topic=Sliding+Window");

  await click(views().getByRole("link", { name: "List" }));
  await screen.findByRole("table");
  expect(at()).toBe("/practice?set=blind-75&topic=Sliding+Window");
  const marked = document.querySelector(".mc-section[aria-current]");
  expect(marked?.textContent).toBe("Sliding Window");
  // Not a filter: the other sections are still in the list, above it.
  expect(Array.from(document.querySelectorAll(".mc-section"), (row) => row.textContent)).toEqual([
    "Arrays & Hashing",
    "Linked List",
    "Sliding Window",
  ]);
  expect(document.querySelectorAll(".mc-row")).toHaveLength(3);
  const view = document.querySelector<HTMLElement>(".mc-table-view");
  expect(view?.scrollTop).toBeGreaterThan(0);
  expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Topic" }).value).toBe(
    "Sliding Window",
  );

  // And back: the Roadmap selects the same topic.
  await click(views().getByRole("link", { name: "Roadmap" }));
  await screen.findByRole("heading", { level: 2, name: "Sliding Window" });
  expect(node("Sliding Window").getAttribute("aria-current")).toBe("true");
});

test("without a set, the topic filters the list, as the Topic filter always did", async () => {
  const { at } = start("/practice?view=roadmap&topic=Sliding+Window");
  await screen.findByRole("heading", { level: 2, name: "Sliding Window" });
  await click(views().getByRole("link", { name: "List" }));
  await screen.findByRole("table");
  expect(at()).toBe("/practice?topic=Sliding+Window");
  expect(document.querySelectorAll(".mc-row")).toHaveLength(1);
  expect(document.querySelector(".mc-section[aria-current]")).toBeNull();
});

test("the switch is a step in the history: Back returns to the view before", async () => {
  const { at, router } = start("/practice?set=blind-75");
  await screen.findByRole("table");
  await click(views().getByRole("link", { name: "Roadmap" }));
  await screen.findByRole("heading", { level: 2 });
  await act(() => router.navigate(-1));
  await screen.findByRole("table");
  expect(at()).toBe("/practice?set=blind-75");
});

test("a problem opened from a wiki page lights Practice, Wiki leads back to the page, and Practice back to the problem", async () => {
  const { at } = start("/wiki/two-pointers");
  await screen.findByRole("heading", { level: 1, name: "Two pointers" });
  const problems = screen.getByRole("region", { name: "Problems" });
  await click(within(problems).getByRole("link", { name: /Two Sum/ }));
  await onProblem("Two Sum");
  const opened = at();
  expect(opened).toBe("/practice/two-sum?from=wiki&page=two-pointers");
  expect(nav().getByRole("link", { name: "Practice" }).getAttribute("aria-current")).toBe("page");
  expect(nav().getByRole("link", { name: "Wiki" }).getAttribute("aria-current")).toBeNull();

  await click(nav().getByRole("link", { name: "Wiki" }));
  await screen.findByRole("heading", { level: 1, name: "Two pointers" });
  expect(at()).toBe("/wiki/two-pointers");
  expect(nav().getByRole("link", { name: "Practice" }).getAttribute("aria-current")).toBeNull();
  await click(nav().getByRole("link", { name: "Practice" }));
  await onProblem("Two Sum");
  expect(at()).toBe(opened);
});

test.each([
  ["the list", "/practice/two-sum?set=blind-75"],
  ["Progress", "/practice/two-sum?from=progress"],
  ["a review", "/practice/two-sum?from=review"],
  ["the roadmap", "/practice/two-sum?from=roadmap&roadmap=neetcode&topic=Arrays+%26+Hashing"],
  ["nothing", "/practice/two-sum"],
])("a problem opened from %s lights Practice, and it is the open problem", async (_, address) => {
  const { api } = start(address);
  await onProblem("Two Sum");
  expect(nav().getByRole("link", { name: "Practice" }).getAttribute("aria-current")).toBe("page");
  const { lastOpened } = await import("./problems/lastOpened");
  expect(lastOpened(api)?.slug).toBe("two-sum");
});
