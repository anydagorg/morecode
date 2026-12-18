import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, refuse } from "../api/mock";
import { mockReview } from "../api/mockReviews";
import { routes } from "../routes";

type Mock = ReturnType<typeof createMockApi>;

const TWO = "Two Sum";
const LONGEST = "Longest Substring Without Repeating Characters";
const MERGE = "Merge k Sorted Lists";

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
/** The row under the bar: only the arrows and "n of m" of an order. */
const row = () => document.querySelector<HTMLElement>(".mc-ws-set");
const count = () => row()?.querySelector(".mc-ws-set-count")?.textContent;
/** The one back, in the bar. */
const bar = () => document.querySelector<HTMLAnchorElement>(".mc-app-bar-up");
const backText = () => bar()?.textContent;
/** What the Accepted result's second button says; read from the same back. */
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

test("a problem opened from a lesson part has one back, named after it, and no row", async () => {
  const { at } = start("/learn/arrays-and-hashing");
  await screen.findByRole("heading", { level: 1, name: "Arrays & Hashing" });
  const problems = screen.getByRole("region", { name: "Practice this topic" });
  await click(within(problems).getByRole("link", { name: new RegExp(TWO) }));
  await arrived(TWO, false);
  expect(at()).toBe("/problems/two-sum?from=wiki&page=hash-map-lookup");
  await waitFor(() => expect(backText()).toBe("Hash map lookup· lesson"));
  expect(document.querySelectorAll(".mc-app-bar-up")).toHaveLength(1);
  // The lesson's own address, not the wiki's.
  expect(bar()?.getAttribute("href")).toBe("/learn/arrays-and-hashing");
  // No order of its own: no row, and the keys do nothing.
  expect(row()).toBeNull();
  await altKey("n");
  expect(at()).toBe("/problems/two-sum?from=wiki&page=hash-map-lookup");

  await click(bar() as Element);
  await screen.findByRole("heading", { level: 1, name: "Arrays & Hashing" });
  await waitFor(() => expect(at()).toBe("/learn/arrays-and-hashing"));
});

test("a problem opened from a part after the first leads back to that part", async () => {
  const { at } = start("/problems/two-sum?from=wiki&page=fixed-window");
  await arrived(TWO, false);
  await waitFor(() => expect(backText()).toBe("Fixed window· lesson"));
  expect(bar()?.getAttribute("href")).toBe("/learn/sliding-window/fixed-window");
  await click(bar() as Element);
  await waitFor(() => expect(at()).toBe("/learn/sliding-window/fixed-window"));
});

test("a wiki page that no lesson shows still leads back, under its address", async () => {
  start("/problems/two-sum?from=wiki&page=interview-day");
  await arrived(TWO, false);
  await waitFor(() => expect(backText()).toContain("· lesson"));
  expect(bar()?.getAttribute("href")).toBe("/wiki/interview-day");
});

test("a wiki page that cannot be read still leads back, under its address", async () => {
  const mock = createMockApi();
  mock.on("GET /api/wiki/{slug}", () => refuse(500, "internal", "no"));
  mock.on("GET /api/path", () => refuse(500, "internal", "no"));
  start("/problems/two-sum?from=wiki&page=two-pointers", mock);
  await arrived(TWO, false);
  await waitFor(() => expect(backText()).toContain("two-pointers"));
  expect(bar()?.getAttribute("href")).toBe("/wiki/two-pointers");
});

test("a problem opened from Progress, a screen of an older version, is one from elsewhere", async () => {
  const { at } = start("/problems/two-sum?from=progress");
  await arrived(TWO, false);
  expect(backText()).toBe("Problems");
  expect(row()).toBeNull();
  await click(bar() as Element);
  await waitFor(() => expect(at()).toBe("/problems"));
});

test("a problem opened as a review goes along the due problems and leads back to Review", async () => {
  const mock = createMockApi();
  mock.data.reviews.clear();
  for (const [slug, days] of [
    ["two-sum", -1],
    ["longest-substring", 0],
    ["merge-k-sorted-lists", 0],
  ] as const) {
    const problem = mock.data.problems.find((one) => one.slug === slug);
    if (problem) problem.status = "solved";
    mock.data.reviews.set(slug, mockReview(days));
  }
  const { at } = start("/problems/longest-substring?from=review", mock);
  await arrived(LONGEST);
  await waitFor(() => expect(count()).toBe("2 of 3"));
  // The row says the order and nothing else: the back is in the bar.
  expect(row()?.textContent).toBe("2 of 3");
  expect(backText()).toBe("Review");
  await click(arrow("Next"));
  await arrived(MERGE);
  expect(at()).toBe("/problems/merge-k-sorted-lists?from=review");
  expect(count()).toBe("3 of 3");
  await click(arrow("Previous"));
  await arrived(LONGEST);
  await click(bar() as Element);
  expect(at()).toBe("/review");
});

test("a review whose queue cannot be read, or that is not in it, has the way back only", async () => {
  const mock = createMockApi();
  mock.data.reviews.clear();
  mock.on("GET /api/reviews", () => refuse(500, "internal_error", "no"));
  const { at } = start("/problems/two-sum?from=review", mock);
  await arrived(TWO, false);
  await waitFor(() => expect(backText()).toBe("Review"));
  expect(row()).toBeNull();
  await click(bar() as Element);
  expect(at()).toBe("/review");
});

test("a set wins over an origin; its back says Problems and goes to its list", async () => {
  const { at } = start("/problems/two-sum?set=blind-75&from=review");
  await arrived(TWO);
  expect(backText()).toBe("Problems");
  expect(count()).toBe("1 of 3");
  await click(bar() as Element);
  await waitFor(() => expect(at()).toBe("/problems?set=blind-75"));
});

test("with no origin the back says Problems, and the result's second button says so too", async () => {
  const { at } = start("/problems/two-sum");
  await arrived(TWO, false);
  expect(backText()).toBe("Problems");
  expect(row()).toBeNull();
  await click(bar() as Element);
  await waitFor(() => expect(at()).toBe("/problems"));
});

// An older version's Roadmap topic (#390 removed the view) is no origin either.
for (const bad of [
  "from=somewhere",
  "from=wiki",
  "from=",
  "from=roadmap&roadmap=neetcode&topic=Stack",
]) {
  test(`${bad} is no origin`, async () => {
    start(`/problems/two-sum?${bad}`);
    await arrived(TWO, false);
    expect(row()).toBeNull();
    expect(backText()).toBe("Problems");
  });
}
