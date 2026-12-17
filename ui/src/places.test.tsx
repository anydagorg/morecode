/*
 * The Practice tab remembers where you were, a problem is as you left it, and its timer waits
 * (docs/architecture/ui.md, "Practice", "A problem", "The timer").
 */
import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "./App";
import { createApi } from "./api/client";
import { createMockApi, refuse } from "./api/mock";
import { routes } from "./routes";

const LONGEST = "Longest Substring Without Repeating Characters";
const PROBLEM = "/practice/longest-substring";

afterEach(() => vi.useRealTimers());

function open(path: string, mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  const go = (to: string) => act(async () => void (await router.navigate(to)));
  return { mock, router, go };
}

function view() {
  const editor = document.querySelector<HTMLElement>(".cm-editor");
  const found = editor && EditorView.findFromDOM(editor);
  if (!found) throw new Error("There is no editor");
  return found;
}

async function onProblem(title = LONGEST) {
  // The title is on the Question tab, which may not be the one that is open.
  await screen.findByRole("heading", { level: 1, name: title, hidden: true });
  await waitFor(() => view());
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const nav = () => within(screen.getByRole("navigation", { name: "Main" }));
const practiceTab = () => nav().getByRole<HTMLAnchorElement>("link", { name: "Practice" });
const toPractice = () => click(practiceTab());
const tab = (name: string) => screen.getByRole("tab", { name });
const panel = () => screen.getByRole("tabpanel");
const scroll = (element: Element, top: number) =>
  act(async () => {
    element.scrollTop = top;
    fireEvent.scroll(element);
  });
const at = (router: ReturnType<typeof open>["router"]) =>
  router.state.location.pathname + router.state.location.search;

test.each(["/progress", "/wiki", "/home"])(
  "from %s, Practice leads back to the open problem, as it was left",
  async (away) => {
    const { router, go } = open(`${PROBLEM}?set=blind-75`);
    await onProblem();
    await act(async () => view().dispatch({ selection: { anchor: 10 } }));
    await click(tab("Hints"));
    await click(screen.getByText("Hint 2"));
    await scroll(panel(), 120);
    await scroll(document.querySelector(".mc-main") as Element, 40);

    await go(away);
    expect(practiceTab().getAttribute("title")).toBe(`Back to ${LONGEST}`);
    await toPractice();
    await onProblem(LONGEST);

    expect(at(router)).toBe(`${PROBLEM}?set=blind-75`);
    expect(tab("Hints").getAttribute("aria-selected")).toBe("true");
    expect(panel().scrollTop).toBe(120);
    expect(screen.getByText("Hint 2").closest("details")?.open).toBe(true);
    expect(screen.getByText("Hint 1").closest("details")?.open).toBe(false);
    expect((document.querySelector(".mc-main") as Element).scrollTop).toBe(40);
    expect(view().state.selection.main.head).toBe(10);
    expect(screen.getByText("Line 1, column 11")).toBeTruthy();
    // On the problem itself the tab goes up, to its topic, and says so.
    expect(practiceTab().getAttribute("title")).toBe("Up to Sliding Window");
  },
);

test("the Question tab and its scroll position come back too", async () => {
  const { go } = open(PROBLEM);
  await onProblem();
  await scroll(panel(), 75);
  await click(tab("Solution"));
  await scroll(panel(), 30);
  await click(tab("Question"));
  await go("/progress");
  await toPractice();
  await onProblem();
  expect(tab("Question").getAttribute("aria-selected")).toBe("true");
  expect(panel().scrollTop).toBe(75);
  await click(tab("Solution"));
  expect(panel().scrollTop).toBe(30);
});

test("another problem starts afresh, and so does this one after it", async () => {
  const { go } = open(PROBLEM);
  await onProblem();
  await act(async () => view().dispatch({ selection: { anchor: 10 } }));
  await click(tab("Solution"));
  await go("/practice/two-sum");
  await onProblem("Two Sum");
  expect(tab("Question").getAttribute("aria-selected")).toBe("true");
  expect(view().state.selection.main.head).toBe(0);
  await go(PROBLEM);
  await onProblem();
  expect(tab("Question").getAttribute("aria-selected")).toBe("true");
  expect(view().state.selection.main.head).toBe(0);
});

test("a cursor past the end of code that got shorter is put at its end", async () => {
  const { mock, go } = open(PROBLEM);
  await onProblem();
  const length = view().state.doc.length;
  await act(async () => view().dispatch({ selection: { anchor: length } }));
  await go("/progress");
  // Changed meanwhile, by the command line.
  mock.data.drafts.set("longest-substring", {
    code: "x = 1\n",
    saved_at: Date.now() + 60_000,
  });
  await toPractice();
  await onProblem();
  expect(view().state.doc.toString()).toBe("x = 1\n");
  expect(view().state.selection.main.head).toBe(6);
});

test("a problem opened from the Roadmap is then the one remembered", async () => {
  const { router, go } = open("/practice?view=roadmap");
  await screen.findByRole("heading", { level: 1 });
  await go("/practice/two-sum");
  await onProblem("Two Sum");
  await go("/wiki");
  await toPractice();
  expect(at(router)).toBe("/practice/two-sum");
});

test("from the list with a set and filters, Practice leads back to it at the same place", async () => {
  const list = "/practice?set=blind-75&difficulty=medium";
  const { router, go } = open(list);
  await screen.findByRole("link", { name: LONGEST });
  const table = () => document.querySelector(".mc-table-view") as Element;
  await scroll(table(), 36);
  await go("/progress");
  expect(practiceTab().getAttribute("title")).toBeNull();
  await toPractice();
  await screen.findByRole("link", { name: LONGEST });
  expect(at(router)).toBe(list);
  expect(table().scrollTop).toBe(36);
});

/** The row of a problem's set, once it has been read: "2 of 3". */
async function inSet(position: string) {
  await waitFor(() =>
    expect(document.querySelector(".mc-ws-set-count")?.textContent).toBe(position),
  );
}
const arrow = (which: "Next" | "Previous") =>
  screen.getByRole("button", { name: new RegExp(`^${which}: `) });

test("a problem reached by a set's arrows is led back to with its set, arrows and all", async () => {
  const { router, go } = open("/practice/two-sum?set=blind-75");
  await onProblem("Two Sum");
  await inSet("1 of 3");
  await click(arrow("Next"));
  await onProblem("Merge k Sorted Lists");
  await inSet("2 of 3");
  await go("/progress");
  expect(practiceTab().getAttribute("title")).toBe("Back to Merge k Sorted Lists");
  await toPractice();
  await onProblem("Merge k Sorted Lists");
  await inSet("2 of 3");
  expect(at(router)).toBe("/practice/merge-k-sorted-lists?set=blind-75");
  await click(arrow("Next"));
  await onProblem();
  expect(at(router)).toBe(`${PROBLEM}?set=blind-75`);
});

test("an arrow starts the next problem afresh, and resets the timer", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  open("/practice/two-sum?set=blind-75");
  await onProblem("Two Sum");
  await inSet("1 of 3");
  const starts = async (title: string) => {
    await onProblem(title);
    expect(tab("Question").getAttribute("aria-selected")).toBe("true");
    expect(view().state.selection.main.head).toBe(0);
    expect(screen.getByRole("timer").textContent).toBe("00:00");
    expect(screen.getByRole("button", { name: "Start the timer" })).toBeTruthy();
  };
  const leave = async (which: "Next" | "Previous") => {
    await act(async () => view().dispatch({ selection: { anchor: 10 } }));
    await click(tab("Hints"));
    await click(screen.getByRole("button", { name: "Start the timer" }));
    await act(async () => void (await vi.advanceTimersByTimeAsync(5_000)));
    await click(arrow(which));
  };
  await leave("Next");
  await starts("Merge k Sorted Lists");
  await inSet("2 of 3");
  // Back the other way is another problem too: nothing was kept of the first.
  await leave("Previous");
  await starts("Two Sum");
});

test("from a problem, Practice leads to the list as it was left, and from the list clears it", async () => {
  const list = "/practice?difficulty=medium";
  const { router, go } = open(list);
  await screen.findByRole("link", { name: LONGEST });
  await click(screen.getByRole("link", { name: LONGEST }));
  await onProblem();
  await toPractice();
  expect(at(router)).toBe(list);
  await screen.findByRole("table");
  // Gone up from the problem, the place is where Practice leads from elsewhere, not the problem.
  await go("/progress");
  expect(practiceTab().getAttribute("title")).toBeNull();
  await toPractice();
  expect(at(router)).toBe(list);
  await screen.findByRole("table");
  // The problem is still the open one, though: the list marks it.
  expect(screen.getByText("Open")).toBeTruthy();
  // Opened again, it is where the tab leads back to from elsewhere.
  await click(screen.getByRole("link", { name: LONGEST }));
  await onProblem();
  const opened = at(router);
  expect(opened).toContain(PROBLEM);
  await go("/progress");
  expect(practiceTab().getAttribute("title")).toBe(`Back to ${LONGEST}`);
  await toPractice();
  await onProblem();
  expect(at(router)).toBe(opened);
  // And from the problem to the list as it was left; the list with filters is cleared first.
  await toPractice();
  expect(at(router)).toBe(list);
  await screen.findByRole("table");
  await toPractice();
  expect(at(router)).toBe("/practice");
  await screen.findByRole("table");
  // With none to clear, the tab stays on the list.
  await toPractice();
  expect(at(router)).toBe("/practice");
  // Another problem replaces it.
  await go("/practice/two-sum");
  await onProblem("Two Sum");
  await go("/progress");
  expect(practiceTab().getAttribute("title")).toBe("Back to Two Sum");
  // Leave the list as the next test finds it.
  await go("/practice");
  await screen.findByRole("table");
});

test("a problem that cannot be opened any more shows its error, then Practice leads to the list", async () => {
  const { mock, router, go } = open(PROBLEM);
  await onProblem();
  await go("/progress");
  mock.on("GET /api/problems/{slug}", () => refuse(404, "unknown_problem", "no such problem"));
  await toPractice();
  expect(at(router)).toBe(PROBLEM);
  expect(await screen.findByText("Could not open the problem")).toBeTruthy();
  await go("/progress");
  expect(practiceTab().getAttribute("title")).toBeNull();
  await toPractice();
  expect(at(router)).toBe("/practice");
});

test.each(["/practice?view=roadmap", "/wiki", "/nowhere"])(
  "leaving a problem for %s pauses the timer, and coming back finds it paused",
  async (away) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { go } = open(PROBLEM);
    await onProblem();
    await click(screen.getByRole("button", { name: "Start the timer" }));
    await act(async () => void (await vi.advanceTimersByTimeAsync(90_000)));
    await go(away);
    await act(async () => void (await vi.advanceTimersByTimeAsync(60_000)));
    // The line about it stays on the Wiki alone.
    expect(screen.queryByText(/Timer paused at/) !== null).toBe(away === "/wiki");
    // The roadmap is a view of Practice itself, so the tab does not lead back from it.
    if (away.startsWith("/practice")) await go(PROBLEM);
    else await toPractice();
    await onProblem();
    // The time it was left at, not the minute spent away, and it stands still until started.
    const shown = () => screen.getByRole("timer").textContent ?? "";
    const left = shown();
    expect(left).toMatch(/^01:[34]\d$/);
    await act(async () => void (await vi.advanceTimersByTimeAsync(10_000)));
    expect(shown()).toBe(left);
    expect(screen.getByRole("button", { name: "Start the timer" })).toBeTruthy();
  },
);

test.each([
  ["the list", "/practice"],
  ["another problem", "/practice/two-sum"],
])("%s resets the timer", async (_name, next) => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const { go } = open(PROBLEM);
  await onProblem();
  await click(screen.getByRole("button", { name: "Start the timer" }));
  await act(async () => void (await vi.advanceTimersByTimeAsync(5_000)));
  await go("/progress");
  await go(next);
  await go(PROBLEM);
  await onProblem();
  expect(screen.getByRole("timer").textContent).toBe("00:00");
});
