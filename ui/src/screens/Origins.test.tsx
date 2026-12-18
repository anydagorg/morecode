import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, json, refuse } from "../api/mock";
import { mockReview } from "../api/mockReviews";
import { routes } from "../routes";

type Mock = ReturnType<typeof createMockApi>;

const TWO = "Two Sum";
const LONGEST = "Longest Substring Without Repeating Characters";
const MERGE = "Merge k Sorted Lists";
const SOLUTION =
  "class Solution:\n    def longestSubstring(self, s: str) -> int:\n        return len(s)\n";
const FROM_STACK = "from=roadmap&roadmap=neetcode&topic=Stack";

/** A mock where these problems are solved and due for review, as the review queue lists them. */
function due(...slugs: string[]): Mock {
  const mock = createMockApi();
  mock.data.reviews.clear();
  for (const slug of slugs) {
    const found = mock.data.problems.find((problem) => problem.slug === slug);
    if (found) found.status = "solved";
    mock.data.reviews.set(slug, mockReview(0));
  }
  return mock;
}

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

/* The Roadmap view is gone (#390); an address an older version wrote still works as it did. */

test("a problem opened from a roadmap topic says so, with its place among the topic's problems", async () => {
  const { at } = start(`/problems/two-sum?${FROM_STACK}`, stacked());

  await arrived(TWO);
  expect(at()).toBe(`/problems/two-sum?${FROM_STACK}`);
  expect(rowText()).toContain("Stack");
  expect(rowText()).toContain("· roadmap");
  expect(count()).toBe("1 of 3");
  expect(arrow("Previous").getAttribute("aria-disabled")).toBe("true");
  expect(arrow("Next").getAttribute("aria-label")).toBe(`Next: ${LONGEST} (Alt+N)`);

  // The arrows and the keys follow the panel's order and keep the origin in the address.
  await click(arrow("Next"));
  await arrived(LONGEST);
  expect(at()).toBe(`/problems/longest-substring?${FROM_STACK}`);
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
  const { at } = start(`/problems/two-sum?${IN}`, mock);

  await arrived(TWO);
  expect(at()).toBe(`/problems/two-sum?${IN}`);
  expect(rowText()).toContain("Stack");
  expect(rowText()).toContain("· Blind 75 roadmap");
  expect(count()).toBe("1 of 2");
  expect(back().getAttribute("href")).toBe("/problems?set=blind-75&topic=Stack");
  // Next goes through the topic's problems of the set and stops at the last: Longest is not in it.
  await click(arrow("Next"));
  await arrived(MERGE);
  expect(at()).toBe(`/problems/merge-k-sorted-lists?${IN}`);
  expect(count()).toBe("2 of 2");
  expect(arrow("Next").getAttribute("aria-disabled")).toBe("true");
});

test("the row's way back returns to the list at the topic", async () => {
  const { at } = start(`/problems/longest-substring?${FROM_STACK}`, stacked());
  await arrived(LONGEST);
  expect(back().getAttribute("href")).toBe("/problems?topic=Stack");
  await click(back());
  await screen.findByRole("table");
  expect(at()).toBe("/problems?topic=Stack");
});

test("Accepted on a topic's problem offers the topic's next unsolved one", async () => {
  const { at } = start(`/problems/longest-substring?${FROM_STACK}`, stacked());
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
  expect(at()).toBe(`/problems/merge-k-sorted-lists?${FROM_STACK}`);
  expect(count()).toBe("3 of 3");
});

test("a problem the topic does not list keeps the way back, with no arrows", async () => {
  start("/problems/two-sum?from=roadmap&roadmap=neetcode&topic=Sliding+Window");
  await arrived(TWO);
  expect(rowText()).toContain("Sliding Window");
  expect(rowText()).toContain("· roadmap");
  expect(row()?.querySelector(".mc-ws-set-steps")).toBeNull();
  expect(back().getAttribute("href")).toBe("/problems?topic=Sliding+Window");
});

test("a roadmap or topic that does not exist gives no row and no error", async () => {
  start("/problems/two-sum?from=roadmap&roadmap=neetcode&topic=Nowhere");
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
  expect(at()).toBe("/problems/two-sum?from=wiki&page=two-pointers");
  expect(rowText()).toContain("Two pointers");
  expect(rowText()).toContain("· wiki");
  expect(row()?.querySelector(".mc-ws-set-steps")).toBeNull();
  // No order of its own: the keys do nothing.
  await altKey("n");
  expect(at()).toBe("/problems/two-sum?from=wiki&page=two-pointers");

  await click(back());
  await screen.findByRole("heading", { level: 1, name: "Two pointers" });
  expect(at()).toBe("/wiki/two-pointers");
});

test("a wiki page that cannot be read still leads back, under its address", async () => {
  const mock = createMockApi();
  mock.on("GET /api/wiki/{slug}", () => refuse(500, "internal", "no"));
  start("/problems/two-sum?from=wiki&page=two-pointers", mock);
  await arrived(TWO);
  expect(rowText()).toContain("two-pointers");
  expect(back().getAttribute("href")).toBe("/wiki/two-pointers");
});

test("a problem opened from Progress, a screen of an older version, leads back to Today", async () => {
  const { at } = start("/problems/two-sum?from=progress");
  await arrived(TWO);
  expect(rowText()).toContain("Today");
  expect(row()?.querySelector(".mc-ws-set-steps")).toBeNull();
  await click(back());
  expect(at()).toBe("/today");
});

test("a problem opened from Today's review step leads back to Today", async () => {
  const { at } = start("/problems/two-sum?from=review");
  await arrived(TWO);
  expect(rowText()).toContain("Today");
  expect(rowText()).toContain("· review");
  expect(row()?.querySelector(".mc-ws-set-steps")).toBeNull();
  await click(back());
  expect(at()).toBe("/today");
});

test("a review started from Today walks its queue with the arrows and keeps it in the address", async () => {
  const queue = "two-sum%2Clongest-substring%2Cmerge-k-sorted-lists";
  const { at } = start(
    `/problems/two-sum?from=review&queue=${queue}`,
    due("two-sum", "longest-substring", "merge-k-sorted-lists"),
  );
  await arrived(TWO);
  expect(rowText()).toContain("Today");
  expect(rowText()).toContain("· review");
  expect(count()).toBe("1 of 3");
  expect(arrow("Previous").getAttribute("aria-disabled")).toBe("true");
  expect(arrow("Next").getAttribute("aria-label")).toBe(`Next: ${LONGEST} (Alt+N)`);

  await click(arrow("Next"));
  await arrived(LONGEST);
  expect(at()).toBe(`/problems/longest-substring?from=review&queue=${queue}`);
  expect(count()).toBe("2 of 3");
  await altKey("n");
  await arrived(MERGE);
  expect(count()).toBe("3 of 3");
  expect(arrow("Next").getAttribute("aria-disabled")).toBe("true");
  await altKey("p");
  await arrived(LONGEST);
  expect(count()).toBe("2 of 3");
  // Still a way back to Today.
  await click(back());
  expect(at()).toBe("/today");
});

test("a review's queue skips a problem the packs no longer have, and has no arrows when the problem is not in it", async () => {
  start(
    "/problems/two-sum?from=review&queue=gone%2Ctwo-sum%2Clongest-substring",
    due("two-sum", "longest-substring", "merge-k-sorted-lists"),
  );
  await arrived(TWO);
  expect(count()).toBe("1 of 2");
  expect(arrow("Next").getAttribute("aria-label")).toBe(`Next: ${LONGEST} (Alt+N)`);

  document.body.innerHTML = "";
  start(
    "/problems/merge-k-sorted-lists?from=review&queue=two-sum%2Clongest-substring",
    due("two-sum", "longest-substring", "merge-k-sorted-lists"),
  );
  await arrived(MERGE);
  expect(rowText()).toContain("· review");
  expect(row()?.querySelector(".mc-ws-set-steps")).toBeNull();
});

test("a review's queue that cannot be read still leads back to Today, without arrows", async () => {
  const mock = createMockApi();
  mock.on("GET /api/reviews", () => refuse(500, "internal_error", "no"));
  start("/problems/two-sum?from=review&queue=two-sum%2Clongest-substring", mock);
  await arrived(TWO);
  expect(rowText()).toContain("Today");
  expect(row()?.querySelector(".mc-ws-set-steps")).toBeNull();
});

test("a set wins over an origin, and an origin that is not one gives no row", async () => {
  start("/problems/two-sum?set=blind-75&from=progress");
  await arrived(TWO);
  expect(rowText()).toContain("Blind 75");
  expect(rowText()).not.toContain("Today");
  expect(row()?.querySelector(".mc-ws-set-origin")).toBeNull();
  expect(count()).toBe("1 of 3");
});

for (const bad of ["from=somewhere", "from=wiki", "from=roadmap&roadmap=neetcode", "from="]) {
  test(`${bad} is no origin`, async () => {
    start(`/problems/two-sum?${bad}`);
    await arrived(TWO, false);
    expect(row()).toBeNull();
  });
}

test("the way back to a roadmap does not need the default roadmap", async () => {
  const mock = stacked();
  mock.on("GET /api/roadmaps", () => json([]));
  start(`/problems/two-sum?${FROM_STACK}`, mock);
  await arrived(TWO);
  expect(back().getAttribute("href")).toBe("/problems?topic=Stack");
});
