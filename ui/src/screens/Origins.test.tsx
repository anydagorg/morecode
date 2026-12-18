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

test("a problem opened from a lesson leads back to its part, with no arrows", async () => {
  const { at } = start("/learn/arrays-and-hashing");
  await screen.findByRole("heading", { level: 1, name: "Arrays & Hashing" });
  const problems = screen.getByRole("region", { name: "Practice this topic" });
  await click(within(problems).getByRole("link", { name: new RegExp(TWO) }));
  await arrived(TWO);
  expect(at()).toBe("/problems/two-sum?from=wiki&page=hash-map-lookup");
  expect(rowText()).toContain("Hash map lookup");
  expect(rowText()).toContain("· lesson");
  expect(row()?.querySelector(".mc-ws-set-steps")).toBeNull();
  // No order of its own: the keys do nothing.
  await altKey("n");
  expect(at()).toBe("/problems/two-sum?from=wiki&page=hash-map-lookup");

  await click(back());
  await screen.findByRole("heading", { level: 1, name: "Arrays & Hashing" });
  await waitFor(() => expect(at()).toBe("/learn/arrays-and-hashing"));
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
  expect(rowText()).toContain("Review");
  expect(rowText()).not.toContain("· review");
  await click(arrow("Next"));
  await arrived(MERGE);
  expect(at()).toBe("/problems/merge-k-sorted-lists?from=review");
  expect(count()).toBe("3 of 3");
  await click(arrow("Previous"));
  await arrived(LONGEST);
  await click(back());
  expect(at()).toBe("/review");
});

test("a review whose queue cannot be read, or that is not in it, has the way back only", async () => {
  const mock = createMockApi();
  mock.data.reviews.clear();
  mock.on("GET /api/reviews", () => refuse(500, "internal_error", "no"));
  const { at } = start("/problems/two-sum?from=review", mock);
  await arrived(TWO);
  expect(rowText()).toContain("Review");
  expect(row()?.querySelector(".mc-ws-set-steps")).toBeNull();
  await click(back());
  expect(at()).toBe("/review");
});

test("a set wins over an origin, and an origin that is not one gives no row", async () => {
  start("/problems/two-sum?set=blind-75&from=progress");
  await arrived(TWO);
  expect(rowText()).toContain("Blind 75");
  expect(rowText()).not.toContain("Today");
  expect(row()?.querySelector(".mc-ws-set-origin")).toBeNull();
  expect(count()).toBe("1 of 3");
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
  });
}
