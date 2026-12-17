import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, json, refuse } from "../api/mock";
import { routes } from "../routes";

type Mock = ReturnType<typeof createMockApi>;

const TWO = "Two Sum";
const LONGEST = "Longest Substring Without Repeating Characters";
const MERGE = "Merge k Sorted Lists";
const SOLUTION =
  "class Solution:\n    def longestSubstring(self, s: str) -> int:\n        return len(s)\n";
const FROM_STACK = "from=roadmap&roadmap=neetcode&topic=Stack";

/** Every problem has the same main topic, so that the topic holds all three. */
function stacked(): Mock {
  const mock = createMockApi();
  for (const problem of mock.data.problems) problem.topics = ["Stack"];
  return mock;
}

function start(path: string, mock: Mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  const at = () => router.state.location.pathname + router.state.location.search;
  return { mock, router, at };
}

const view = () => {
  const editor = document.querySelector<HTMLElement>(".cm-editor");
  const found = editor && EditorView.findFromDOM(editor);
  if (!found) throw new Error("There is no editor");
  return found;
};

async function arrived(name: string, hasRow = true) {
  await screen.findByRole("heading", { level: 1, name });
  await waitFor(() => view());
  if (hasRow) await waitFor(() => expect(row()).toBeTruthy());
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const row = () => document.querySelector<HTMLElement>(".mc-ws-set");
const rowText = () => row()?.textContent ?? "";
const count = () => row()?.querySelector(".mc-ws-set-count")?.textContent;
const back = () => within(row() as HTMLElement).getByRole("link");
const arrow = (which: "Next" | "Previous") =>
  screen.getByRole("button", { name: new RegExp(`^${which}: `) });
const altKey = async (key: "n" | "p") => {
  view().focus();
  await act(
    async () =>
      void fireEvent.keyDown(view().contentDOM, {
        key,
        code: key === "n" ? "KeyN" : "KeyP",
        altKey: true,
      }),
  );
};

test("a problem opened from a roadmap topic says so, with its place among the topic's problems", async () => {
  const { at } = start("/practice?view=roadmap&topic=Stack", stacked());
  await screen.findByRole("heading", { level: 2, name: "Stack" });
  const panel = screen.getByRole("complementary", { name: "Topic" });
  const shown = within(within(panel).getByRole("list", { name: "Problems" })).getAllByRole("link");
  expect(shown).toHaveLength(3);
  await click(shown[0] as Element);

  await arrived(TWO);
  expect(at()).toBe(`/practice/two-sum?${FROM_STACK}`);
  expect(rowText()).toContain("Stack");
  expect(rowText()).toContain("· roadmap");
  expect(count()).toBe("1 of 3");
  expect(arrow("Previous").getAttribute("aria-disabled")).toBe("true");
  expect(arrow("Next").getAttribute("aria-label")).toBe(`Next: ${LONGEST} (Alt+N)`);

  // The arrows and the keys follow the panel's order and keep the origin in the address.
  await click(arrow("Next"));
  await arrived(LONGEST);
  expect(at()).toBe(`/practice/longest-substring?${FROM_STACK}`);
  expect(count()).toBe("2 of 3");
  await altKey("n");
  await arrived(MERGE);
  expect(count()).toBe("3 of 3");
  expect(arrow("Next").getAttribute("aria-disabled")).toBe("true");
  await altKey("p");
  await arrived(LONGEST);
  await click(arrow("Previous"));
  await arrived(TWO);
  expect(count()).toBe("1 of 3");
});

test("opened from a topic within a set, the row names the set and the order is the set's", async () => {
  const mock = stacked();
  const set = mock.data.sets[0];
  if (set) set.sections = [{ title: null, problems: ["two-sum", "merge-k-sorted-lists"] }];
  const IN = `${FROM_STACK}&in=blind-75`;
  const { at } = start("/practice?set=blind-75&view=roadmap&topic=Stack", mock);
  await screen.findByRole("heading", { level: 2, name: "Stack" });
  const panel = screen.getByRole("complementary", { name: "Topic" });
  const shown = within(within(panel).getByRole("list", { name: "Problems" })).getAllByRole("link");
  expect(shown).toHaveLength(2);
  await click(shown[0] as Element);

  await arrived(TWO);
  expect(at()).toBe(`/practice/two-sum?${IN}`);
  expect(rowText()).toContain("Stack");
  expect(rowText()).toContain("· Blind 75 roadmap");
  expect(count()).toBe("1 of 2");
  expect(back().getAttribute("href")).toBe(
    "/practice?set=blind-75&view=roadmap&roadmap=neetcode&topic=Stack",
  );
  // Next goes through the topic's problems of the set and stops at the last: Longest is not in it.
  await click(arrow("Next"));
  await arrived(MERGE);
  expect(at()).toBe(`/practice/merge-k-sorted-lists?${IN}`);
  expect(count()).toBe("2 of 2");
  expect(arrow("Next").getAttribute("aria-disabled")).toBe("true");
});

test("the row's way back returns to the roadmap with the topic selected", async () => {
  const { at } = start(`/practice/longest-substring?${FROM_STACK}`, stacked());
  await arrived(LONGEST);
  expect(back().getAttribute("href")).toBe("/practice?view=roadmap&roadmap=neetcode&topic=Stack");
  await click(back());
  await screen.findByRole("heading", { level: 2, name: "Stack" });
  expect(at()).toBe("/practice?view=roadmap&roadmap=neetcode&topic=Stack");
});

test("Accepted on a topic's problem offers the topic's next unsolved one", async () => {
  const { at } = start(`/practice/longest-substring?${FROM_STACK}`, stacked());
  await arrived(LONGEST);
  const region = screen.getByRole("region", { name: "Console" });
  await act(async () =>
    view().dispatch({
      changes: { from: 0, to: view().state.doc.length, insert: SOLUTION },
      userEvent: "input.type",
    }),
  );
  await click(screen.getByRole("button", { name: "Submit" }));
  await waitFor(() => expect(region.textContent).toContain("Stack · 2 of 3 solved"));
  await click(within(region).getByRole("button", { name: `Next: ${MERGE}` }));
  await arrived(MERGE);
  expect(at()).toBe(`/practice/merge-k-sorted-lists?${FROM_STACK}`);
  expect(count()).toBe("3 of 3");
});

test("a problem the topic does not list keeps the way back, with no arrows", async () => {
  start("/practice/two-sum?from=roadmap&roadmap=neetcode&topic=Sliding+Window");
  await arrived(TWO);
  expect(rowText()).toContain("Sliding Window");
  expect(rowText()).toContain("· roadmap");
  expect(row()?.querySelector(".mc-ws-set-steps")).toBeNull();
  expect(back().getAttribute("href")).toBe(
    "/practice?view=roadmap&roadmap=neetcode&topic=Sliding+Window",
  );
});

test("a roadmap or topic that does not exist gives no row and no error", async () => {
  start("/practice/two-sum?from=roadmap&roadmap=neetcode&topic=Nowhere");
  await arrived(TWO, false);
  expect(row()).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a problem opened from a wiki page leads back to it, with no arrows", async () => {
  const { at } = start("/wiki/two-pointers");
  await screen.findByRole("heading", { level: 1, name: "Two pointers" });
  const problems = screen.getByRole("region", { name: "Problems" });
  await click(within(problems).getByRole("link", { name: new RegExp(TWO) }));
  await arrived(TWO);
  expect(at()).toBe("/practice/two-sum?from=wiki&page=two-pointers");
  expect(rowText()).toContain("Two pointers");
  expect(rowText()).toContain("· wiki");
  expect(row()?.querySelector(".mc-ws-set-steps")).toBeNull();
  // No order of its own: the keys do nothing.
  await altKey("n");
  expect(at()).toBe("/practice/two-sum?from=wiki&page=two-pointers");

  await click(back());
  await screen.findByRole("heading", { level: 1, name: "Two pointers" });
  expect(at()).toBe("/wiki/two-pointers");
});

test("a wiki page that cannot be read still leads back, under its address", async () => {
  const mock = createMockApi();
  mock.on("GET /api/wiki/{slug}", () => refuse(500, "internal", "no"));
  start("/practice/two-sum?from=wiki&page=two-pointers", mock);
  await arrived(TWO);
  expect(rowText()).toContain("two-pointers");
  expect(back().getAttribute("href")).toBe("/wiki/two-pointers");
});

test("a problem opened from Progress leads back to Progress", async () => {
  const { at } = start("/practice/two-sum?from=progress");
  await arrived(TWO);
  expect(rowText()).toContain("Progress");
  expect(row()?.querySelector(".mc-ws-set-steps")).toBeNull();
  await click(back());
  expect(at()).toBe("/progress");
});

test("a problem opened from Home's review step leads back to Home", async () => {
  const { at } = start("/practice/two-sum?from=review");
  await arrived(TWO);
  expect(rowText()).toContain("Home");
  expect(rowText()).toContain("· review");
  expect(row()?.querySelector(".mc-ws-set-steps")).toBeNull();
  await click(back());
  expect(at()).toBe("/home");
});

test("a set wins over an origin, and an origin that is not one gives no row", async () => {
  start("/practice/two-sum?set=blind-75&from=progress");
  await arrived(TWO);
  expect(rowText()).toContain("Blind 75");
  expect(rowText()).not.toContain("Progress");
  expect(row()?.querySelector(".mc-ws-set-origin")).toBeNull();
  expect(count()).toBe("1 of 3");
});

for (const bad of ["from=somewhere", "from=wiki", "from=roadmap&roadmap=neetcode", "from="]) {
  test(`${bad} is no origin`, async () => {
    start(`/practice/two-sum?${bad}`);
    await arrived(TWO, false);
    expect(row()).toBeNull();
  });
}

test("the way back to a roadmap does not need the default roadmap", async () => {
  const mock = stacked();
  mock.on("GET /api/roadmaps", () => json([]));
  start(`/practice/two-sum?${FROM_STACK}`, mock);
  await arrived(TWO);
  expect(back().getAttribute("href")).toBe("/practice?view=roadmap&roadmap=neetcode&topic=Stack");
});
