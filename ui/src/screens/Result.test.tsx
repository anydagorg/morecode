import { EditorView } from "@codemirror/view";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
import { mockReview } from "../api/mockReviews";
import { routes } from "../routes";

const RIGHT = "class Solution:\n    def longestSubstring(self, s):\n        return len(s)\n";
const WRONG = "class Solution:\n    def longestSubstring(self, s):\n        return 99\n";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

async function open(path = "/problems/longest-substring", mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await screen.findByRole("tablist", { name: "Problem" });
  await waitFor(() => view());
  return { mock, router };
}

const view = () => {
  const editor = document.querySelector<HTMLElement>(".cm-editor");
  const found = editor && EditorView.findFromDOM(editor);
  if (!found) throw new Error("There is no editor");
  return found;
};
const click = (element: Element) => act(async () => fireEvent.click(element));
const consoleBox = () => screen.getByRole("region", { name: "Console" });
const write = (text: string) =>
  act(async () =>
    view().dispatch({
      changes: { from: 0, to: view().state.doc.length, insert: text },
      userEvent: "input.type",
    }),
  );
async function submit(code: string) {
  await write(code);
  await click(within(screen.getByRole("banner")).getByRole("button", { name: "Submit" }));
}

test("the bar has the problem, its pills and star, and the timer, Reset, Run and Submit", async () => {
  await open();
  const bar = within(screen.getByRole("banner"));
  expect(bar.getByRole("link", { name: "Problems" })).toBeTruthy();
  expect(bar.getByText("Longest Substring Without Repeating Characters")).toBeTruthy();
  expect(bar.getByText("Medium")).toBeTruthy();
  expect(bar.getByText("Sliding Window")).toBeTruthy();
  expect(bar.getByRole("button", { name: /^Star / })).toBeTruthy();
  for (const name of ["Reset", "Run", "Submit"]) {
    expect(bar.getByRole("button", { name })).toBeTruthy();
  }
  expect(bar.getByRole("timer")).toBeTruthy();
  // The design's tabs, and the status line under the editor.
  const left = within(screen.getByRole("region", { name: "Problem" }));
  expect(left.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
    "Question",
    "Hints",
    "Lesson",
    "Submissions",
  ]);
  expect(document.querySelector(".mc-ws-status")?.textContent).toMatch(
    /^Python 3Line 1, column 1Spaces: 4Saved/,
  );
});

test("Stuck? Reread opens the Lesson tab at the part it names, and the problem stays", async () => {
  const { router } = await open();
  const stuck = screen.getByRole("button", { name: /^Stuck\? Reread/ });
  expect(stuck.textContent).toContain("Sliding window");
  await click(stuck);
  expect(screen.getByRole("tab", { name: "Lesson" }).getAttribute("aria-selected")).toBe("true");
  const lesson = within(screen.getByRole("tabpanel", { name: "Lesson" }));
  expect(await lesson.findByRole("heading", { level: 2, name: "Sliding Window" })).toBeTruthy();
  // The overview is the part Stuck names here, and the code is still beside it.
  expect(lesson.getByRole("button", { name: "Overview" }).getAttribute("aria-pressed")).toBe(
    "true",
  );
  expect(router.state.location.pathname).toBe("/problems/longest-substring");
  expect(view()).toBeTruthy();
  // The Question tab has no list of related reading any more.
  expect(screen.queryByRole("navigation", { name: "Related reading" })).toBeNull();
  await act(async () => void router.navigate("/problems/merge-k-sorted-lists"));
  await waitFor(() => expect(screen.queryByRole("button", { name: /^Stuck\?/ })).toBeNull());
});

test("Stuck? Reread shows the part it names, also when another was open, and again when asked again", async () => {
  const mock = createMockApi();
  // The page that comes first for the problem is a part after the overview.
  const at = mock.data.wiki.findIndex((page) => page.slug === "fixed-window");
  mock.data.wiki.unshift(...mock.data.wiki.splice(at, 1));
  await open("/problems/longest-substring", mock);
  const stuck = screen.getByRole("button", { name: /^Stuck\? Reread/ });
  expect(stuck.textContent).toContain("Fixed window");
  await click(stuck);
  const lesson = within(screen.getByRole("tabpanel", { name: "Lesson" }));
  await waitFor(() =>
    expect(lesson.getByRole("button", { name: "Fixed window" }).getAttribute("aria-pressed")).toBe(
      "true",
    ),
  );
  // The reader moves to another part, and goes back to Question: Stuck brings the named one back.
  await click(lesson.getByRole("button", { name: "Overview" }));
  expect(lesson.getByRole("button", { name: "Overview" }).getAttribute("aria-pressed")).toBe(
    "true",
  );
  await click(screen.getByRole("tab", { name: "Question" }));
  await click(screen.getByRole("button", { name: /^Stuck\? Reread/ }));
  await waitFor(() =>
    expect(lesson.getByRole("button", { name: "Fixed window" }).getAttribute("aria-pressed")).toBe(
      "true",
    ),
  );
});

test("Accepted says the topic's count, the streak and what comes next, with Back to Problems", async () => {
  await open();
  await submit(RIGHT);
  const box = within(consoleBox());
  await waitFor(() => expect(consoleBox().textContent).toContain("Accepted"));
  expect(consoleBox().textContent).toContain("3 of 3 cases passed");
  // Longest Substring is the only unsolved problem of its topic until now.
  await waitFor(() => expect(consoleBox().textContent).toMatch(/Sliding Window 1 of 1 solved/));
  await waitFor(() => expect(consoleBox().textContent).toMatch(/Streak \d+ days?/));
  expect(box.getByRole("combobox", { name: "When it comes back" })).toBeTruthy();
  // The second button is the bar's back, named after where the problem was opened from.
  const back = box.getByRole("link", { name: "Back to Problems" });
  expect(back.getAttribute("href")).toBe("/problems");
  // Nothing of the topic is left to solve.
  expect(box.queryByRole("button", { name: /^Next:/ })).toBeNull();
});

test.each([
  ["a lesson part", "/problems/longest-substring?from=wiki&page=fixed-window", "Fixed window"],
  ["a set", "/problems/longest-substring?set=blind-75", "Problems"],
  ["all problems", "/problems/longest-substring?set=", "Problems"],
  ["nowhere", "/problems/longest-substring", "Problems"],
])(
  "opened from %s, the second button after Accepted is the bar's back, with the same address",
  async (_, path, name) => {
    await open(path);
    const bar = document.querySelector<HTMLAnchorElement>(".mc-app-bar-up");
    await waitFor(() => expect(bar?.textContent).toContain(name));
    await submit(RIGHT);
    await waitFor(() => expect(consoleBox().textContent).toContain("Accepted"));
    const back = await within(consoleBox()).findByRole("link", { name: `Back to ${name}` });
    expect(back.getAttribute("href")).toBe(bar?.getAttribute("href"));
    expect(within(consoleBox()).queryByRole("link", { name: "Back to Today" })).toBeNull();
  },
);

test("opened as a review, the second button after Accepted goes back to Review", async () => {
  const mock = createMockApi();
  mock.data.reviews.clear();
  const problem = mock.data.problems.find((one) => one.slug === "longest-substring");
  if (problem) problem.status = "solved";
  mock.data.reviews.set("longest-substring", mockReview(0));
  await open("/problems/longest-substring?from=review", mock);
  await waitFor(() => expect(document.querySelector(".mc-app-bar-up")?.textContent).toBe("Review"));
  await submit(RIGHT);
  await waitFor(() => expect(consoleBox().textContent).toContain("Accepted"));
  const back = await within(consoleBox()).findByRole("link", { name: "Back to Review" });
  expect(back.getAttribute("href")).toBe("/review");
});

test("Next is the next unsolved problem of the topic", async () => {
  const mock = createMockApi();
  mock.data.problems.push({
    slug: "minimum-window",
    pack: "starter",
    title: "Minimum Window",
    difficulty: "hard",
    topics: ["Sliding Window"],
    status: "todo",
    starred: false,
    best_runtime_ns: null,
    topics_hidden: false,
  } as (typeof mock.data.problems)[number]);
  const { router } = await open("/problems/longest-substring", mock);
  await submit(RIGHT);
  const next = await within(consoleBox()).findByRole("button", {
    name: "Next: Minimum Window",
  });
  await click(next);
  await waitFor(() => expect(router.state.location.pathname).toBe("/problems/minimum-window"));
});

test("a Submit that is not accepted has no review row, no count and no Next", async () => {
  await open();
  await submit(WRONG);
  await waitFor(() => expect(consoleBox().textContent).not.toContain("Running"));
  await waitFor(() => expect(consoleBox().textContent).toContain("Wrong answer"));
  const box = within(consoleBox());
  expect(box.queryByRole("combobox", { name: "When it comes back" })).toBeNull();
  expect(box.queryByRole("link", { name: /^Back to/ })).toBeNull();
  expect(consoleBox().textContent).not.toMatch(/Streak/);
});
