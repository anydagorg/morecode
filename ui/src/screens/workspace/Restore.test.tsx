import { EditorView } from "@codemirror/view";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../../App";
import { createApi, type Schemas } from "../../api/client";
import { createMockApi } from "../../api/mock";
import { routes } from "../../routes";
import { formatRestored } from "./format";

const SLUG = "longest-substring";
const STARTER = "class Solution:\n    def longestSubstring(self, s: str) -> int:\n        pass\n";
const DRAFT = "class Solution:\n    def longestSubstring(self, s: str) -> int:\n        return 1\n";

afterEach(() => {
  Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const at = (month: number, day: number, year = new Date().getFullYear(), hour = 9) =>
  new Date(year, month, day, hour, 30).getTime();

function submission(
  id: number,
  values: Partial<Schemas["SubmissionDetail"]> = {},
): Schemas["SubmissionDetail"] {
  return {
    id,
    slug: SLUG,
    language: "python",
    mode: "submit",
    code: "",
    verdict: "accepted",
    passed: 3,
    total: 3,
    runtime_ns: 1_200_000,
    memory_kb: 12_800,
    ref_ratio: 1.25,
    error: null,
    solve_time_seconds: null,
    created_at: at(11, 7),
    cases: [],
    ...values,
  };
}

async function open(mock = createMockApi(), path = `/problems/${SLUG}`) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  await screen.findByRole("tablist", { name: "Problem" });
  await waitFor(() => expect(document.querySelector(".cm-editor")).not.toBeNull());
  return { mock, router };
}

const view = () => {
  const editor = document.querySelector<HTMLElement>(".cm-editor");
  const found = editor && EditorView.findFromDOM(editor);
  if (!found) throw new Error("There is no editor");
  return found;
};
const code = () => view().state.doc.toString();
const saved = (mock: ReturnType<typeof createMockApi>) => mock.data.drafts.get(SLUG)?.code;
const panel = () => screen.getByRole("tabpanel", { name: "Submissions" });
const bar = () => document.querySelector<HTMLElement>(".mc-restore");
const click = (element: Element) => act(async () => fireEvent.click(element));

const type = (text: string) =>
  act(async () =>
    view().dispatch({
      changes: { from: 0, to: view().state.doc.length, insert: text },
      userEvent: "input.type",
    }),
  );

const pressCtrlZ = () =>
  act(
    async () =>
      void fireEvent.keyDown(view().contentDOM, {
        key: "z",
        code: "KeyZ",
        keyCode: 90,
        ctrlKey: true,
      }),
  );

async function openSubmission(id: number, label: string) {
  await click(screen.getByRole("tab", { name: "Submissions" }));
  const name = new RegExp(`^Open ${label} ${id}:`);
  await waitFor(() => expect(within(panel()).getByRole("button", { name })).toBeTruthy());
  await click(within(panel()).getByRole("button", { name }));
}

const put = () =>
  act(async () =>
    fireEvent.click(within(panel()).getByRole("button", { name: "Put this code in the editor" })),
  );

test("puts an old submission's code in the editor and the saved draft, also after reopening", async () => {
  const mock = createMockApi();
  const old = "class Solution:\n    def longestSubstring(self, s: str) -> int:\n        return 2\n";
  mock.data.drafts.set(SLUG, { code: DRAFT, saved_at: 1 });
  // Of another year, so that no day of the year makes it today.
  const year = new Date().getFullYear() - 1;
  mock.data.submissions.unshift(
    submission(5, { code: old, verdict: "wrong_answer", created_at: at(11, 7, year) }),
  );
  await open(mock);
  expect(code()).toBe(DRAFT);

  await openSubmission(5, "Submit");
  const button = within(panel()).getByRole("button", { name: "Put this code in the editor" });
  expect((button as HTMLButtonElement).disabled).toBe(false);
  await put();
  expect(code()).toBe(old);
  await waitFor(() => expect(saved(mock)).toBe(old));
  const sentence = `Your code from 7 December ${year} is back.`;
  expect(bar()?.textContent).toContain(sentence);
  expect(bar()?.getAttribute("role")).toBe("status");
  // The keyboard lands on Undo, which reads the sentence out too.
  const undo = screen.getByRole("button", { name: "Undo", description: sentence });
  expect(document.activeElement).toBe(undo);

  cleanup();
  localStorage.clear();
  await open(mock);
  expect(code()).toBe(old);
});

test.each([
  ["a failed Submit", "Submit", { mode: "submit" as const, verdict: "wrong_answer" as const }],
  ["a Run", "Run", { mode: "run" as const, verdict: "time_limit" as const }],
  [
    "code with a syntax error",
    "Submit",
    { mode: "submit" as const, verdict: "syntax_error" as const, error: "invalid syntax" },
  ],
])("puts back %s", async (_name, label, values) => {
  const mock = createMockApi();
  const old = "class Solution:\n    def longestSubstring(self, s: str) -> int:\n        return 9\n";
  mock.data.drafts.set(SLUG, { code: DRAFT, saved_at: 1 });
  mock.data.submissions.unshift(submission(7, { code: old, ...values }));
  await open(mock);
  await openSubmission(7, label);
  await put();
  expect(code()).toBe(old);
  await waitFor(() => expect(saved(mock)).toBe(old));
});

test("puts back code with Windows line endings as the editor writes it", async () => {
  const mock = createMockApi();
  mock.data.drafts.set(SLUG, { code: "a = 1\nb = 9\nc = 3\n", saved_at: 1 });
  mock.data.submissions.unshift(submission(5, { code: "a = 1\r\nb = 2\r\nc = 3\r\n" }));
  await open(mock);
  await openSubmission(5, "Submit");
  expect(panel().querySelectorAll("ins")).toHaveLength(1);
  await put();
  expect(code()).toBe("a = 1\nb = 2\nc = 3\n");
  expect(panel().textContent).toContain("It is the same as your draft.");
});

test("shows what goes in red and what comes back in green, and turns the button off when they match", async () => {
  const mock = createMockApi();
  const old = "class Solution:\n    def longestSubstring(self, s: str) -> int:\n        return 2\n";
  mock.data.drafts.set(SLUG, { code: DRAFT, saved_at: 1 });
  mock.data.submissions.unshift(submission(5, { code: old, verdict: "wrong_answer" }));
  await open(mock);
  await openSubmission(5, "Submit");

  const diff = within(panel()).getByRole("figure", {
    name: "Your draft against this submission's code",
  });
  expect(panel().textContent).toContain("− is in your editor now, + comes back with this code.");
  expect(diff.querySelector("del")?.textContent).toContain("return 1");
  expect(diff.querySelector("ins")?.textContent).toContain("return 2");

  // Same as the draft already: the button is off and the sentence stays.
  mock.data.drafts.set(SLUG, { code: old, saved_at: 2 });
  cleanup();
  await open(mock);
  await openSubmission(5, "Submit");
  const button = () =>
    within(panel()).getByRole<HTMLButtonElement>("button", {
      name: "Put this code in the editor",
    });
  expect(button().disabled).toBe(true);
  expect(panel().textContent).toContain("It is the same as your draft.");

  // As soon as the editor differs, it is on.
  await type(DRAFT);
  expect(button().disabled).toBe(false);
  expect(panel().textContent).not.toContain("It is the same as your draft.");
  expect(panel().textContent).toContain("− is in your editor now, + comes back with this code.");
});

test("Undo puts back the exact code from before, even a draft never run and after typing", async () => {
  const mock = createMockApi();
  const old = "class Solution:\n    def longestSubstring(self, s: str) -> int:\n        return 2\n";
  mock.data.drafts.set(SLUG, { code: DRAFT, saved_at: 1 });
  mock.data.submissions.unshift(submission(5, { code: old }));
  await open(mock);
  await openSubmission(5, "Submit");
  await put();
  expect(code()).toBe(old);

  const typed = "typed afterward = 1\n";
  await type(typed);
  await click(screen.getByRole("button", { name: "Undo" }));
  expect(code()).toBe(DRAFT);
  expect(bar()).toBeNull();
  await waitFor(() => expect(saved(mock)).toBe(DRAFT));

  // What Undo took away comes back with Ctrl+Z.
  await pressCtrlZ();
  expect(code()).toBe(typed);
});

test("Ctrl+Z undoes a restore as one step, and the bar stays until it is closed", async () => {
  const mock = createMockApi();
  const old = "class Solution:\n    def longestSubstring(self, s: str) -> int:\n        return 2\n";
  const typed = "typed before = 1\n";
  mock.data.drafts.set(SLUG, { code: DRAFT, saved_at: 1 });
  mock.data.submissions.unshift(submission(5, { code: old }));
  await open(mock);
  await type(typed);
  await openSubmission(5, "Submit");
  await put();
  expect(code()).toBe(old);

  await pressCtrlZ();
  expect(code()).toBe(typed);
  expect(bar()).toBeTruthy();
  await click(screen.getByRole("button", { name: "Close" }));
  expect(bar()).toBeNull();
  expect(code()).toBe(typed);
});

test("a second restore replaces the bar, and its Undo goes back to just before the second", async () => {
  const mock = createMockApi();
  const first =
    "class Solution:\n    def longestSubstring(self, s: str) -> int:\n        return 2\n";
  const second =
    "class Solution:\n    def longestSubstring(self, s: str) -> int:\n        return 3\n";
  const middle = "middle = 1\n";
  mock.data.drafts.set(SLUG, { code: DRAFT, saved_at: 1 });
  mock.data.submissions.unshift(
    submission(6, { code: second, created_at: at(10, 2) }),
    submission(5, { code: first, created_at: at(11, 7) }),
  );
  await open(mock);
  await openSubmission(5, "Submit");
  await put();
  expect(bar()?.textContent).toContain("7 December");
  await type(middle);
  await click(within(panel()).getByRole("button", { name: "All submissions" }));
  await waitFor(() =>
    expect(within(panel()).getByRole("button", { name: "Open Submit 6: Accepted" })).toBeTruthy(),
  );
  await click(within(panel()).getByRole("button", { name: "Open Submit 6: Accepted" }));
  await put();
  expect(code()).toBe(second);
  expect(document.querySelectorAll(".mc-restore")).toHaveLength(1);
  expect(bar()?.textContent).toContain("2 November");

  await click(screen.getByRole("button", { name: "Undo" }));
  expect(code()).toBe(middle);
  expect(bar()).toBeNull();
});

test("the bar has the date, and the time when the code is from today", async () => {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 5).getTime();
  const mock = createMockApi();
  const old = "return_to_me = 1\n";
  mock.data.drafts.set(SLUG, { code: DRAFT, saved_at: 1 });
  mock.data.submissions.unshift(submission(5, { code: old, created_at: today }));
  await open(mock);
  await openSubmission(5, "Submit");
  await put();
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" }).format(
    new Date(today),
  );
  expect(bar()?.textContent).toContain(`Your code from ${day}, 09:05 is back.`);
});

test("restoring changes neither the history, nor the status, nor the timer", async () => {
  const mock = createMockApi();
  const old = "return_to_me = 1\n";
  mock.data.drafts.set(SLUG, { code: DRAFT, saved_at: 1 });
  mock.data.submissions.unshift(submission(5, { code: old }));
  await open(mock);
  const status = mock.data.problems.find((one) => one.slug === SLUG)?.status;
  await click(screen.getByRole("button", { name: "Start the timer" }));
  expect(screen.getByRole("button", { name: "Pause the timer" })).toBeTruthy();
  // Two minutes go by: a timer that the restore starts again would not have them.
  const now = performance.now.bind(performance);
  vi.spyOn(performance, "now").mockImplementation(() => now() + 120_000);

  await openSubmission(5, "Submit");
  await put();
  expect(bar()).toBeTruthy();
  expect(mock.data.submissions).toHaveLength(1);
  expect(mock.data.problems.find((one) => one.slug === SLUG)?.status).toBe(status);
  expect(screen.getByRole("button", { name: "Pause the timer" })).toBeTruthy();
  await waitFor(() =>
    expect(screen.getByRole("timer", { name: "Solve timer" }).textContent).toMatch(/^02:/),
  );
  expect(mock.requests.filter((one) => /^POST \/api\/(runs|submissions)$/.test(one))).toEqual([]);
});

test("putting code back, and Undo, do not start a timer that has not been started", async () => {
  const mock = createMockApi();
  mock.data.drafts.set(SLUG, { code: DRAFT, saved_at: 1 });
  mock.data.submissions.unshift(submission(5, { code: "return_to_me = 1\n" }));
  await open(mock);
  await openSubmission(5, "Submit");
  await put();
  expect(code()).toBe("return_to_me = 1\n");
  expect(screen.getByRole("button", { name: "Start the timer" })).toBeTruthy();
  await click(within(bar() as HTMLElement).getByRole("button", { name: /Undo/ }));
  expect(code()).toBe(DRAFT);
  expect(screen.getByRole("button", { name: "Start the timer" })).toBeTruthy();
  // What the reader types is a change: it starts the timer.
  await type("x = 1\n");
  expect(screen.getByRole("button", { name: "Pause the timer" })).toBeTruthy();
});

test("leaving the problem drops the bar and Undo, and keeps the restored draft", async () => {
  const mock = createMockApi();
  const old = "return_to_me = 1\n";
  mock.data.drafts.set(SLUG, { code: DRAFT, saved_at: 1 });
  mock.data.submissions.unshift(submission(5, { code: old }));
  const { router } = await open(mock);
  await openSubmission(5, "Submit");
  await put();
  expect(bar()).toBeTruthy();

  await act(async () => void router.navigate("/problems"));
  await screen.findByRole("table");
  await waitFor(() => expect(saved(mock)).toBe(old));
  await act(async () => void router.navigate(`/problems/${SLUG}`));
  await screen.findByRole("tablist", { name: "Problem" });
  await waitFor(() => expect(document.querySelector(".cm-editor")).not.toBeNull());
  expect(code()).toBe(old);
  expect(bar()).toBeNull();
  expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
});

test("under 760 px the bar is brought into view", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(max-width: 759px)",
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  const scrolled = vi.fn();
  Element.prototype.scrollIntoView = scrolled;
  const mock = createMockApi();
  mock.data.drafts.set(SLUG, { code: STARTER, saved_at: null });
  mock.data.submissions.unshift(submission(5, { code: "return_to_me = 1\n" }));
  await open(mock);
  await openSubmission(5, "Submit");
  await put();
  expect(scrolled).toHaveBeenCalled();
});

test("formatRestored keeps the year only when it is another one", () => {
  const now = new Date(2026, 11, 14, 12, 0);
  expect(formatRestored(new Date(2026, 11, 7, 9, 30).getTime(), now)).toBe("7 December");
  expect(formatRestored(new Date(2025, 11, 7, 9, 30).getTime(), now)).toBe("7 December 2025");
  expect(formatRestored(new Date(2026, 11, 14, 9, 30).getTime(), now)).toBe("14 December, 09:30");
});
