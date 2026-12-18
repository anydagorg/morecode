import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, type MockProblem } from "../api/mock";
import { routes } from "../routes";

type Mock = ReturnType<typeof createMockApi>;

afterEach(() => localStorage.clear());

function open(path = "/today", mock: Mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  return { mock, router };
}

const jumpButton = () => screen.getByRole("button", { name: "Search" });
const press = (
  key: string,
  more: KeyboardEventInit = {},
  on: Element | null = document.activeElement,
) => act(async () => void fireEvent.keyDown(on ?? document.body, { key, ...more }));

function extra(mock: Mock, problem: Partial<MockProblem> & Pick<MockProblem, "slug" | "title">) {
  mock.data.problems.push({
    pack: "starter",
    difficulty: "medium",
    topics: ["Arrays & Hashing"],
    status: "todo",
    starred: false,
    best_runtime_ns: null,
    ...problem,
  });
}

function editor() {
  const box = document.querySelector<HTMLElement>(".cm-editor");
  const found = box && EditorView.findFromDOM(box);
  if (!found) throw new Error("There is no editor");
  return found;
}

test("Search in the sidebar opens the dialog, a combobox and a listbox, and Escape gives focus back", async () => {
  const { router } = open("/review");
  await screen.findByRole("heading", { level: 1, name: "Review" });
  const button = jumpButton();
  const hint = button.querySelector(".mc-side-kbd");
  expect(hint?.textContent).toBe("Ctrl K");
  expect(hint?.getAttribute("aria-hidden")).toBe("true");
  expect(button.getAttribute("aria-keyshortcuts")).toBe("Control+K");
  button.focus();
  fireEvent.click(button);

  const dialog = await screen.findByRole("dialog", { name: "Search" });
  const input = within(dialog).getByRole("combobox", { name: "Search" });
  expect(document.activeElement).toBe(input);
  expect(input.getAttribute("aria-expanded")).toBe("true");
  expect(input.getAttribute("aria-haspopup")).toBe("listbox");
  expect(input.getAttribute("aria-autocomplete")).toBe("list");
  const list = within(dialog).getByRole("listbox", { name: "Lessons and problems" });
  expect(input.getAttribute("aria-controls")).toBe(list.id);
  const options = await within(list).findAllByRole("option");
  expect(options).toHaveLength(3);
  expect(input.getAttribute("aria-activedescendant")).toBe(options[0]?.id);
  expect(options[0]?.getAttribute("aria-selected")).toBe("true");
  expect(router.state.location.pathname).toBe("/review");

  await press("Escape", {}, input);
  expect(screen.queryByRole("dialog", { name: "Search" })).toBeNull();
  expect(document.activeElement).toBe(button);
});

test("typing finds names with word starts first; the arrows move and Enter opens the problem", async () => {
  const mock = createMockApi();
  extra(mock, { slug: "3sum", title: "3Sum", topics: ["Two Pointers"] });
  extra(mock, {
    slug: "subarray-sum-equals-k",
    title: "Subarray Sum Equals K",
    topics: ["Prefix Sum"],
    status: "solved",
  });
  const { router } = open("/today", mock);
  await screen.findByRole("heading", { level: 1, name: "Today" });
  fireEvent.click(jumpButton());

  const dialog = await screen.findByRole("dialog", { name: "Search" });
  const input = within(dialog).getByRole("combobox");
  await within(dialog).findAllByRole("option");
  fireEvent.change(input, { target: { value: "sum" } });
  const options = within(dialog).getAllByRole("option");
  expect(options.map((one) => one.querySelector(".mc-jump-name")?.textContent)).toEqual([
    "Two Sum",
    "Subarray Sum Equals K",
    "3Sum",
  ]);
  // Each row: its solved dot, its name, and its Difficulty and Topic pills.
  const first = options[0] as HTMLElement;
  expect(within(first).getByRole("img", { name: "Done" })).toBeTruthy();
  expect(within(first).getByText("Easy")).toBeTruthy();
  expect(within(first).getByText("Arrays & Hashing")).toBeTruthy();
  const second = options[1] as HTMLElement;
  expect(within(second).getByRole("img", { name: "Done" })).toBeTruthy();
  expect(within(second).getByText("Medium")).toBeTruthy();
  expect(within(second).getByText("Prefix Sum")).toBeTruthy();
  const third = options[2] as HTMLElement;
  expect(within(third).getByRole("img", { name: "Not started" })).toBeTruthy();
  expect(within(third).getByText("Two Pointers")).toBeTruthy();

  expect(input.getAttribute("aria-activedescendant")).toBe(first.id);
  await press("ArrowDown", {}, input);
  expect(input.getAttribute("aria-activedescendant")).toBe(second.id);
  expect(second.getAttribute("aria-selected")).toBe("true");
  expect(first.getAttribute("aria-selected")).toBe("false");
  await press("ArrowUp", {}, input);
  expect(input.getAttribute("aria-activedescendant")).toBe(first.id);
  await press("ArrowUp", {}, input);
  expect(input.getAttribute("aria-activedescendant")).toBe(third.id);
  await press("ArrowDown", {}, input);
  expect(input.getAttribute("aria-activedescendant")).toBe(first.id);
  await press("ArrowDown", {}, input);
  await press("Enter", {}, input);
  await waitFor(() =>
    expect(router.state.location.pathname).toBe("/problems/subarray-sum-equals-k"),
  );
  expect(screen.queryByRole("dialog", { name: "Search" })).toBeNull();
});

test("Enter opens the first match when nothing was moved", async () => {
  const { router } = open("/today");
  await screen.findByRole("heading", { level: 1, name: "Today" });
  fireEvent.click(jumpButton());
  const dialog = await screen.findByRole("dialog", { name: "Search" });
  const input = within(dialog).getByRole("combobox");
  await within(dialog).findAllByRole("option");
  fireEvent.change(input, { target: { value: "two sum" } });
  await press("Enter", {}, input);
  await waitFor(() => expect(router.state.location.pathname).toBe("/problems/two-sum"));
});

test("Ctrl K opens it from anywhere, in the editor too, and the editor is left as it was", async () => {
  const { router } = open("/problems/longest-substring");
  await screen.findByRole("tablist", { name: "Problem" });
  await waitFor(() => editor());
  const view = editor();
  view.focus();
  const before = view.state.doc.toString();
  let passed = true;
  await act(async () => {
    passed = fireEvent.keyDown(view.contentDOM, { key: "k", code: "KeyK", ctrlKey: true });
  });
  expect(passed).toBe(false);
  const dialog = await screen.findByRole("dialog", { name: "Search" });
  const input = within(dialog).getByRole("combobox");
  expect(document.activeElement).toBe(input);
  expect(view.state.doc.toString()).toBe(before);
  await within(dialog).findAllByRole("option");

  await press("Escape", {}, input);
  expect(screen.queryByRole("dialog", { name: "Search" })).toBeNull();
  expect(view.dom.contains(document.activeElement)).toBe(true);
  expect(router.state.location.pathname).toBe("/problems/longest-substring");

  await act(async () => void fireEvent.keyDown(document.body, { key: "K", metaKey: true }));
  expect(await screen.findByRole("dialog", { name: "Search" })).toBeTruthy();
});

test("a press outside closes it and gives focus back; one that began inside does not", async () => {
  open("/review");
  await screen.findByRole("heading", { level: 1, name: "Review" });
  const button = jumpButton();
  button.focus();
  fireEvent.click(button);
  const dialog = await screen.findByRole("dialog", { name: "Search" });
  await within(dialog).findAllByRole("option");
  await act(async () => {
    fireEvent.pointerDown(dialog);
    fireEvent.pointerUp(dialog);
    fireEvent.click(dialog);
  });
  expect(screen.queryByRole("dialog", { name: "Search" })).toBeNull();
  expect(document.activeElement).toBe(button);

  fireEvent.click(button);
  const again = await screen.findByRole("dialog", { name: "Search" });
  await within(again).findAllByRole("option");
  const option = within(again).getAllByRole("option")[0] as HTMLElement;
  await act(async () => {
    fireEvent.pointerDown(option);
    fireEvent.pointerUp(again);
    fireEvent.click(again);
  });
  expect(screen.getByRole("dialog", { name: "Search" })).toBeTruthy();
});

test("a hidden topic is not shown on a row", async () => {
  const mock = createMockApi();
  mock.data.settings.blind = true;
  open("/today", mock);
  await screen.findByRole("heading", { level: 1, name: "Today" });
  fireEvent.click(jumpButton());
  const dialog = await screen.findByRole("dialog", { name: "Search" });
  const input = within(dialog).getByRole("combobox");
  await within(dialog).findAllByRole("option");
  fireEvent.change(input, { target: { value: "longest" } });
  const option = within(dialog).getAllByRole("option")[0] as HTMLElement;
  expect(within(option).getByText("Medium")).toBeTruthy();
  expect(within(option).queryByText("Sliding Window")).toBeNull();
});

test("Ctrl K stays quiet while a question of Settings is open", async () => {
  open("/settings");
  await screen.findByRole("heading", { level: 2, name: "About" });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Reset progress" })));
  await screen.findByRole("dialog", { name: "Reset all progress?" });
  await act(async () => void fireEvent.keyDown(document.body, { key: "k", ctrlKey: true }));
  expect(screen.queryByRole("dialog", { name: "Search" })).toBeNull();
});

test("Ctrl K in the open box keeps it, selects what was typed, and the browser does not get it", async () => {
  open("/review");
  await screen.findByRole("heading", { level: 1, name: "Review" });
  await press("k", { ctrlKey: true }, document.body);
  const dialog = await screen.findByRole("dialog", { name: "Search" });
  const input = within(dialog).getByRole("combobox") as HTMLInputElement;
  fireEvent.change(input, { target: { value: "two" } });
  let passed = true;
  await act(async () => {
    passed = fireEvent.keyDown(input, { key: "k", ctrlKey: true });
  });
  expect(passed).toBe(false);
  expect(screen.getByRole("dialog", { name: "Search" })).toBe(dialog);
  expect(document.activeElement).toBe(input);
  expect([input.selectionStart, input.selectionEnd]).toEqual([0, 3]);
});

test("with nothing matching, the combobox is collapsed and the box says so", async () => {
  open("/review");
  await screen.findByRole("heading", { level: 1, name: "Review" });
  fireEvent.click(jumpButton());
  const dialog = await screen.findByRole("dialog", { name: "Search" });
  const input = within(dialog).getByRole("combobox");
  await within(dialog).findAllByRole("option");
  expect(within(dialog).getByRole("status").textContent).toBe("3 results");

  fireEvent.change(input, { target: { value: "no such problem" } });
  expect(input.getAttribute("aria-expanded")).toBe("false");
  expect(input.getAttribute("aria-activedescendant")).toBeNull();
  expect(within(dialog).queryByRole("listbox")).toBeNull();
  expect(within(dialog).getByRole("status").textContent).toBe("Nothing matches.");
  // Enter with nothing to open does nothing.
  await press("Enter", {}, input);
  expect(screen.getByRole("dialog", { name: "Search" })).toBe(dialog);

  fireEvent.change(input, { target: { value: "two sum" } });
  expect(input.getAttribute("aria-expanded")).toBe("true");
  expect(within(dialog).getByRole("status").textContent).toBe("1 result");
});

/** The names on the rows, with what each says beside it, in order. */
const rowsOf = (dialog: HTMLElement) =>
  within(dialog)
    .getAllByRole("option")
    .map((row) => row.querySelector(".mc-jump-name")?.textContent);

const asideOf = (row: HTMLElement) => row.querySelector(".mc-jump-aside")?.textContent;

/** The mock's Sliding Window lesson, with the page that the real pack has beside the others. */
function withDeque(mock: Mock) {
  mock.data.wiki.push({
    slug: "window-with-a-deque",
    pack: "starter",
    subject: "algorithms",
    title: "Window with a deque",
    topics: ["Sliding Window"],
    overview: null,
    problems: [],
    markdown: "Keep the values that can still win.",
    images: {},
  });
  extra(mock, { slug: "sliding-window-maximum", title: "Sliding Window Maximum" });
}

async function typed(text: string, mock: Mock = createMockApi()) {
  const opened = open("/today", mock);
  await screen.findByRole("heading", { level: 1, name: "Today" });
  fireEvent.click(jumpButton());
  const dialog = await screen.findByRole("dialog", { name: "Search" });
  const input = within(dialog).getByRole("combobox");
  await within(dialog).findAllByRole("option");
  fireEvent.change(input, { target: { value: text } });
  return { ...opened, dialog, input };
}

test("typing finds lessons and their parts under Lessons, above the problems under Problems", async () => {
  const mock = createMockApi();
  withDeque(mock);
  const { dialog } = await typed("window", mock);

  const groups = within(dialog).getAllByRole("group");
  expect(groups.map((group) => group.getAttribute("aria-labelledby"))).toHaveLength(2);
  expect(groups.map((group) => group.firstElementChild?.textContent)).toEqual([
    "Lessons",
    "Problems",
  ]);
  expect(within(groups[0] as HTMLElement).getByText("Lessons").className).toBe("mc-jump-heading");
  expect(rowsOf(groups[0] as HTMLElement)).toEqual([
    "Sliding Window",
    "Variable window",
    "Fixed window",
    "Window with a deque",
  ]);
  expect(rowsOf(groups[1] as HTMLElement)).toEqual(["Sliding Window Maximum"]);

  const lessons = within(groups[0] as HTMLElement).getAllByRole("option");
  // The lesson says its read time, a part says whose it is.
  expect(asideOf(lessons[0] as HTMLElement)).toMatch(/^Lesson · \d+ min$/);
  expect(asideOf(lessons[1] as HTMLElement)).toBe("Sliding Window · part");
  expect(asideOf(lessons[3] as HTMLElement)).toBe("Sliding Window · part");
  // A lesson row has a dot for the topic's state; a part's says whether it is read.
  expect(within(lessons[0] as HTMLElement).getByRole("img", { name: "In progress" })).toBeTruthy();
  expect(within(lessons[1] as HTMLElement).getByRole("img", { name: "Not started" })).toBeTruthy();
  // No pill on a lesson's row: a problem's are Difficulty and Topic.
  expect(lessons[0]?.querySelector(".mc-jump-pill")).toBeNull();
  expect(within(dialog).getByRole("status").textContent).toBe("5 results");
});

test("Enter on a lesson opens it, and on a part opens the lesson at that part", async () => {
  const mock = createMockApi();
  withDeque(mock);
  const { router, dialog, input } = await typed("window", mock);
  await press("Enter", {}, input);
  await waitFor(() => expect(router.state.location.pathname).toBe("/learn/sliding-window"));
  expect(screen.queryByRole("dialog", { name: "Search" })).toBeNull();

  fireEvent.click(jumpButton());
  const again = await screen.findByRole("dialog", { name: "Search" });
  const field = within(again).getByRole("combobox");
  await within(again).findAllByRole("option");
  fireEvent.change(field, { target: { value: "deque" } });
  expect(rowsOf(again)).toEqual(["Window with a deque"]);
  await press("Enter", {}, field);
  await waitFor(() =>
    expect(router.state.location.pathname).toBe("/learn/sliding-window/window-with-a-deque"),
  );
  expect(dialog.isConnected).toBe(false);
});

test("a click on a part opens the lesson at that part", async () => {
  const { router, dialog } = await typed("fixed");
  const row = within(dialog).getByRole("option", { name: /Fixed window/ });
  fireEvent.click(row);
  await waitFor(() =>
    expect(router.state.location.pathname).toBe("/learn/sliding-window/fixed-window"),
  );
});

test("the arrows move through lessons and problems as one list, and wrap", async () => {
  const mock = createMockApi();
  withDeque(mock);
  const { dialog, input } = await typed("window", mock);
  const options = within(dialog).getAllByRole("option");
  expect(options).toHaveLength(5);
  expect(input.getAttribute("aria-activedescendant")).toBe(options[0]?.id);
  for (const next of [1, 2, 3, 4, 0]) {
    await press("ArrowDown", {}, input);
    expect(input.getAttribute("aria-activedescendant")).toBe(options[next]?.id);
  }
  await press("ArrowUp", {}, input);
  expect(input.getAttribute("aria-activedescendant")).toBe(options[4]?.id);
});

test("Enter on the first problem, after the last lesson, opens the problem", async () => {
  const mock = createMockApi();
  withDeque(mock);
  const { dialog, input, router } = await typed("window", mock);
  for (let step = 0; step < 4; step++) await press("ArrowDown", {}, input);
  expect(within(dialog).getAllByRole("option")[4]?.getAttribute("aria-selected")).toBe("true");
  await press("Enter", {}, input);
  await waitFor(() =>
    expect(router.state.location.pathname).toBe("/problems/sliding-window-maximum"),
  );
});

test("with nothing typed there are problems only, so the first row is still a problem", async () => {
  const { dialog } = await typed("");
  expect(within(dialog).queryByText("Lessons")).toBeNull();
  expect(within(dialog).getAllByRole("group")).toHaveLength(1);
  expect(within(dialog).getByText("Problems")).toBeTruthy();
});

test("a lesson with no page is not offered", async () => {
  const { dialog } = await typed("heap");
  expect(within(dialog).queryByText("Lessons")).toBeNull();
});

test("when the path cannot be read the problems are still there, with no Lessons heading", async () => {
  const mock = createMockApi();
  const fetch: typeof mock.fetch = (request) =>
    new URL(request.url).pathname === "/api/path"
      ? Promise.resolve(new Response("{}", { status: 500 }))
      : mock.fetch(request);
  const router = createMemoryRouter(routes, { initialEntries: ["/review"] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch })} router={router} />);
  await screen.findByRole("heading", { level: 1, name: "Review" });
  fireEvent.click(jumpButton());
  const dialog = await screen.findByRole("dialog", { name: "Search" });
  await within(dialog).findAllByRole("option");
  fireEvent.change(within(dialog).getByRole("combobox"), { target: { value: "two" } });
  expect(within(dialog).queryByText("Lessons")).toBeNull();
  expect(rowsOf(dialog)).toEqual(["Two Sum"]);
});

test("the problem left half done comes first, until it is solved", async () => {
  const mock = createMockApi();
  const { router } = open("/today", mock);
  await screen.findByRole("heading", { level: 1, name: "Today" });
  const names = async () => {
    fireEvent.click(jumpButton());
    const dialog = await screen.findByRole("dialog", { name: "Search" });
    await within(dialog).findAllByRole("option");
    // The fresh list from the server, not only the one read before.
    await waitFor(() => expect(mock.requests.at(-1)).toBe("GET /api/problems"));
    const shown = within(dialog)
      .getAllByRole("option")
      .map((one) => one.querySelector(".mc-jump-name")?.textContent);
    await press("Escape", {}, within(dialog).getByRole("combobox"));
    return shown;
  };
  expect(await names()).toEqual([
    "Two Sum",
    "Longest Substring Without Repeating Characters",
    "Merge k Sorted Lists",
  ]);
  await act(() => router.navigate("/problems/merge-k-sorted-lists"));
  await screen.findByRole("heading", { level: 1, name: "Merge k Sorted Lists", hidden: true });
  await act(() => router.navigate("/review"));
  await screen.findByRole("heading", { level: 1, name: "Review" });
  expect((await names())[0]).toBe("Merge k Sorted Lists");

  const merge = mock.data.problems.find((one) => one.slug === "merge-k-sorted-lists");
  if (merge) merge.status = "solved";
  expect((await names())[0]).toBe("Two Sum");
});

test("the problem left half done comes first under Problems, below the Lessons", async () => {
  const mock = createMockApi();
  extra(mock, { slug: "sliding-window-maximum", title: "Sliding Window Maximum" });
  extra(mock, { slug: "minimum-window-substring", title: "Minimum Window Substring" });
  const { router } = open("/today", mock);
  await screen.findByRole("heading", { level: 1, name: "Today" });
  await act(() => router.navigate("/problems/minimum-window-substring"));
  await screen.findByRole("heading", { level: 1, name: "Minimum Window Substring", hidden: true });
  await act(() => router.navigate("/review"));
  await screen.findByRole("heading", { level: 1, name: "Review" });

  fireEvent.click(jumpButton());
  const dialog = await screen.findByRole("dialog", { name: "Search" });
  const input = within(dialog).getByRole("combobox");
  await waitFor(() => expect(mock.requests.at(-1)).toBe("GET /api/problems"));
  fireEvent.change(input, { target: { value: "window" } });
  const groups = within(dialog).getAllByRole("group");
  expect(groups.map((group) => group.firstElementChild?.textContent)).toEqual([
    "Lessons",
    "Problems",
  ]);
  expect(rowsOf(groups[0] as HTMLElement)).toContain("Sliding Window");
  // The server lists Sliding Window Maximum first; the one left half done goes before it.
  expect(rowsOf(groups[1] as HTMLElement)).toEqual([
    "Minimum Window Substring",
    "Sliding Window Maximum",
  ]);
  // The lessons are still first for the keys: Enter opens the first lesson, not the problem.
  const options = within(dialog).getAllByRole("option");
  expect(input.getAttribute("aria-activedescendant")).toBe(options[0]?.id);
});
