import { EditorView } from "@codemirror/view";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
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

test("Stuck? Reread leads to the topic's lesson, and the Lesson tab shows it", async () => {
  const { router } = await open();
  const stuck = screen.getByRole("link", { name: /^Stuck\? Reread/ });
  expect(stuck.textContent).toContain("Sliding window");
  expect(stuck.getAttribute("href")).toBe("/wiki/sliding-window");
  await click(screen.getByRole("tab", { name: "Lesson" }));
  const lesson = within(screen.getByRole("tabpanel", { name: "Lesson" }));
  expect(await lesson.findByRole("heading", { level: 2, name: "Sliding Window" })).toBeTruthy();
  await act(async () => void router.navigate("/problems/merge-k-sorted-lists"));
  await waitFor(() => expect(screen.queryByRole("link", { name: /^Stuck\?/ })).toBeNull());
});

test("Accepted says the topic's count, the streak and what comes next, with Back to Today", async () => {
  await open();
  await submit(RIGHT);
  const box = within(consoleBox());
  await waitFor(() => expect(consoleBox().textContent).toContain("Accepted"));
  expect(consoleBox().textContent).toContain("3 of 3 cases passed");
  // Longest Substring is the only unsolved problem of its topic until now.
  await waitFor(() => expect(consoleBox().textContent).toMatch(/Sliding Window 1 of 1 solved/));
  await waitFor(() => expect(consoleBox().textContent).toMatch(/Streak \d+ days?/));
  expect(box.getByRole("combobox", { name: "When it comes back" })).toBeTruthy();
  const back = box.getByRole("link", { name: "Back to Today" });
  expect(back.getAttribute("href")).toBe("/today");
  // Nothing of the topic is left to solve.
  expect(box.queryByRole("button", { name: /^Next:/ })).toBeNull();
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
  expect(box.queryByRole("link", { name: "Back to Today" })).toBeNull();
  expect(consoleBox().textContent).not.toMatch(/Streak/);
});
