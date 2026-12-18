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

const jumpButton = () => screen.getByRole("button", { name: "Search problems" });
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

test("Search problems in the sidebar opens the dialog, a combobox and a listbox, and Escape gives focus back", async () => {
  const { router } = open("/review");
  await screen.findByRole("heading", { level: 1, name: "Review" });
  const button = jumpButton();
  const hint = button.querySelector(".mc-side-kbd");
  expect(hint?.textContent).toBe("Ctrl K");
  expect(hint?.getAttribute("aria-hidden")).toBe("true");
  expect(button.getAttribute("aria-keyshortcuts")).toBe("Control+K");
  button.focus();
  fireEvent.click(button);

  const dialog = await screen.findByRole("dialog", { name: "Search problems" });
  const input = within(dialog).getByRole("combobox", { name: "Search problems" });
  expect(document.activeElement).toBe(input);
  expect(input.getAttribute("aria-expanded")).toBe("true");
  expect(input.getAttribute("aria-haspopup")).toBe("listbox");
  expect(input.getAttribute("aria-autocomplete")).toBe("list");
  const list = within(dialog).getByRole("listbox", { name: "Problems" });
  expect(input.getAttribute("aria-controls")).toBe(list.id);
  const options = await within(list).findAllByRole("option");
  expect(options).toHaveLength(3);
  expect(input.getAttribute("aria-activedescendant")).toBe(options[0]?.id);
  expect(options[0]?.getAttribute("aria-selected")).toBe("true");
  expect(router.state.location.pathname).toBe("/review");

  await press("Escape", {}, input);
  expect(screen.queryByRole("dialog", { name: "Search problems" })).toBeNull();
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

  const dialog = await screen.findByRole("dialog", { name: "Search problems" });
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
  expect(screen.queryByRole("dialog", { name: "Search problems" })).toBeNull();
});

test("Enter opens the first match when nothing was moved", async () => {
  const { router } = open("/today");
  await screen.findByRole("heading", { level: 1, name: "Today" });
  fireEvent.click(jumpButton());
  const dialog = await screen.findByRole("dialog", { name: "Search problems" });
  const input = within(dialog).getByRole("combobox");
  await within(dialog).findAllByRole("option");
  fireEvent.change(input, { target: { value: "two" } });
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
  const dialog = await screen.findByRole("dialog", { name: "Search problems" });
  const input = within(dialog).getByRole("combobox");
  expect(document.activeElement).toBe(input);
  expect(view.state.doc.toString()).toBe(before);
  await within(dialog).findAllByRole("option");

  await press("Escape", {}, input);
  expect(screen.queryByRole("dialog", { name: "Search problems" })).toBeNull();
  expect(view.dom.contains(document.activeElement)).toBe(true);
  expect(router.state.location.pathname).toBe("/problems/longest-substring");

  await act(async () => void fireEvent.keyDown(document.body, { key: "K", metaKey: true }));
  expect(await screen.findByRole("dialog", { name: "Search problems" })).toBeTruthy();
});

test("a press outside closes it and gives focus back; one that began inside does not", async () => {
  open("/review");
  await screen.findByRole("heading", { level: 1, name: "Review" });
  const button = jumpButton();
  button.focus();
  fireEvent.click(button);
  const dialog = await screen.findByRole("dialog", { name: "Search problems" });
  await within(dialog).findAllByRole("option");
  await act(async () => {
    fireEvent.pointerDown(dialog);
    fireEvent.pointerUp(dialog);
    fireEvent.click(dialog);
  });
  expect(screen.queryByRole("dialog", { name: "Search problems" })).toBeNull();
  expect(document.activeElement).toBe(button);

  fireEvent.click(button);
  const again = await screen.findByRole("dialog", { name: "Search problems" });
  await within(again).findAllByRole("option");
  const option = within(again).getAllByRole("option")[0] as HTMLElement;
  await act(async () => {
    fireEvent.pointerDown(option);
    fireEvent.pointerUp(again);
    fireEvent.click(again);
  });
  expect(screen.getByRole("dialog", { name: "Search problems" })).toBeTruthy();
});

test("a hidden topic is not shown on a row", async () => {
  const mock = createMockApi();
  mock.data.settings.blind = true;
  open("/today", mock);
  await screen.findByRole("heading", { level: 1, name: "Today" });
  fireEvent.click(jumpButton());
  const dialog = await screen.findByRole("dialog", { name: "Search problems" });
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
  expect(screen.queryByRole("dialog", { name: "Search problems" })).toBeNull();
});

test("Ctrl K in the open box keeps it, selects what was typed, and the browser does not get it", async () => {
  open("/review");
  await screen.findByRole("heading", { level: 1, name: "Review" });
  await press("k", { ctrlKey: true }, document.body);
  const dialog = await screen.findByRole("dialog", { name: "Search problems" });
  const input = within(dialog).getByRole("combobox") as HTMLInputElement;
  fireEvent.change(input, { target: { value: "two" } });
  let passed = true;
  await act(async () => {
    passed = fireEvent.keyDown(input, { key: "k", ctrlKey: true });
  });
  expect(passed).toBe(false);
  expect(screen.getByRole("dialog", { name: "Search problems" })).toBe(dialog);
  expect(document.activeElement).toBe(input);
  expect([input.selectionStart, input.selectionEnd]).toEqual([0, 3]);
});

test("with nothing matching, the combobox is collapsed and the box says so", async () => {
  open("/review");
  await screen.findByRole("heading", { level: 1, name: "Review" });
  fireEvent.click(jumpButton());
  const dialog = await screen.findByRole("dialog", { name: "Search problems" });
  const input = within(dialog).getByRole("combobox");
  await within(dialog).findAllByRole("option");
  expect(within(dialog).getByRole("status").textContent).toBe("3 problems");

  fireEvent.change(input, { target: { value: "no such problem" } });
  expect(input.getAttribute("aria-expanded")).toBe("false");
  expect(input.getAttribute("aria-activedescendant")).toBeNull();
  expect(within(dialog).queryByRole("listbox")).toBeNull();
  expect(within(dialog).getByRole("status").textContent).toBe("No problems match.");
  // Enter with nothing to open does nothing.
  await press("Enter", {}, input);
  expect(screen.getByRole("dialog", { name: "Search problems" })).toBe(dialog);

  fireEvent.change(input, { target: { value: "two" } });
  expect(input.getAttribute("aria-expanded")).toBe("true");
  expect(within(dialog).getByRole("status").textContent).toBe("1 problem");
});

test("the problem left half done comes first, until it is solved", async () => {
  const mock = createMockApi();
  const { router } = open("/today", mock);
  await screen.findByRole("heading", { level: 1, name: "Today" });
  const names = async () => {
    fireEvent.click(jumpButton());
    const dialog = await screen.findByRole("dialog", { name: "Search problems" });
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
