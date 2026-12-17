import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
import { routes } from "../routes";

const SOLUTION =
  "class Solution:\n    def longestSubstring(self, s: str) -> int:\n        return 3\n";

// jsdom has none; the test of a section puts one in.
afterEach(() => {
  Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  vi.restoreAllMocks();
});

async function open(path = "/practice/longest-substring", mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  await screen.findByRole("tablist");
  await waitFor(() => view());
  const at = () => `${router.state.location.pathname}${router.state.location.hash}`;
  return { mock, api, router, at };
}

const view = () => {
  const editor = document.querySelector<HTMLElement>(".cm-editor");
  const found = editor && EditorView.findFromDOM(editor);
  if (!found) throw new Error("There is no editor");
  return found;
};
const code = () => view().state.doc.toString();
const write = (text: string) =>
  act(async () =>
    view().dispatch({
      changes: { from: 0, to: view().state.doc.length, insert: text },
      userEvent: "input.type",
    }),
  );
const click = (element: Element) => act(async () => fireEvent.click(element));
const key = (name: string, init: KeyboardEventInit = {}) =>
  act(
    async () =>
      void fireEvent.keyDown(document.activeElement ?? document.body, { key: name, ...init }),
  );
const altW = () => key("w", { altKey: true, code: "KeyW" });
const panel = () => screen.getByRole("region", { name: "Wiki" });
const pageTitle = (name: string) => within(panel()).findByRole("heading", { level: 1, name });

test("opens under the problem, and keeps the editor, the console, the tabs and the timer", async () => {
  const { at } = await open();
  await write(SOLUTION);
  await click(screen.getByRole("button", { name: "Run" }));
  await waitFor(() =>
    expect(screen.getByRole("region", { name: "Console" }).textContent).toContain("Wrong answer"),
  );

  view().focus();
  const editor = document.querySelector(".cm-editor");
  const timer = screen.getByRole("timer");
  const consoleBox = screen.getByRole("region", { name: "Console" });
  const consoleText = consoleBox.textContent;
  await click(screen.getByRole("tab", { name: "Solution" }));
  const solution = screen.getByRole("tab", { name: "Solution" });
  expect(solution.getAttribute("aria-selected")).toBe("true");
  view().focus();
  const focus = document.activeElement;

  await altW();
  await pageTitle("Sliding window");
  // The panel is in the problem's column, under the problem, and the code column is beside it.
  const column = document.querySelector(".mc-ws-column");
  expect(column?.querySelector(".mc-ws-left")).toBeTruthy();
  expect(column?.lastElementChild?.classList.contains("mc-ws-wiki")).toBe(true);
  expect(document.querySelector(".mc-ws > .mc-ws-right")).toBeTruthy();

  await click(within(panel()).getByRole("link", { name: "two pointers" }));
  await pageTitle("Two pointers");
  expect(at()).toBe("/practice/longest-substring");
  const body = document.querySelector<HTMLElement>(".mc-ws-wiki-body");
  if (body) body.scrollTop = 123;

  // Resizing moves nothing else either.
  const separator = screen.getByRole("separator", { name: "Resize the wiki" });
  await act(async () => fireEvent.keyDown(separator, { key: "ArrowUp" }));
  expect(separator.getAttribute("aria-valuenow")).toBe("60");

  await key("Escape");
  expect(screen.queryByRole("region", { name: "Wiki" })).toBeNull();

  // The page and its place are kept while the problem is open.
  await altW();
  expect(await pageTitle("Two pointers")).toBeTruthy();
  expect(document.querySelector<HTMLElement>(".mc-ws-wiki-body")?.scrollTop).toBe(123);
  await key("Escape");

  expect(document.querySelector(".cm-editor")).toBe(editor);
  expect(code()).toBe(SOLUTION);
  expect(screen.getByRole("timer")).toBe(timer);
  expect(screen.getByRole("region", { name: "Console" })).toBe(consoleBox);
  expect(consoleBox.textContent).toBe(consoleText);
  expect(screen.getByRole("tab", { name: "Solution" })).toBe(solution);
  expect(solution.getAttribute("aria-selected")).toBe("true");
  expect(document.activeElement).toBe(focus);
  expect(at()).toBe("/practice/longest-substring");
});

test("Alt+W and Escape work from the editor and the panel, and give the focus back", async () => {
  await open();
  view().focus();
  const editor = document.activeElement;

  await altW();
  expect(document.activeElement).toBe(screen.getByRole("heading", { level: 2, name: "Wiki" }));
  await altW();
  expect(screen.queryByRole("region", { name: "Wiki" })).toBeNull();
  expect(document.activeElement).toBe(editor);

  await altW();
  screen.getByRole("button", { name: "Close the wiki" }).focus();
  await key("Escape");
  expect(screen.queryByRole("region", { name: "Wiki" })).toBeNull();
  expect(document.activeElement).toBe(editor);

  // Escape from the editor closes it too.
  await altW();
  view().focus();
  await key("Escape");
  expect(screen.queryByRole("region", { name: "Wiki" })).toBeNull();
  expect(document.activeElement).toBe(editor);
});

test("opens related reading, follows a wiki link at its section, and leaves modified clicks", async () => {
  const { at } = await open("/practice/two-sum");
  const reading = within(await screen.findByRole("navigation", { name: "Related reading" }));
  await click(reading.getByRole("link", { name: "Two pointers" }));
  await pageTitle("Two pointers");
  expect(at()).toBe("/practice/two-sum");

  await click(within(panel()).getByRole("link", { name: "hash map" }));
  await pageTitle("Hash map lookup");
  expect(at()).toBe("/practice/two-sum");

  const box = (top: number) =>
    ({
      top,
      bottom: top + 10,
      left: 0,
      right: 0,
      width: 100,
      height: 10,
      x: 0,
      y: top,
      toJSON: () => ({}),
    }) as DOMRect;
  const rect = Element.prototype.getBoundingClientRect;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    if (this.classList.contains("mc-ws-wiki-body")) return box(100);
    if (this.tagName === "H2" && this.textContent === "Traps") return box(300);
    return rect.call(this);
  });

  const link = within(panel()).getByRole("link", { name: "two pointers" });
  expect(link.getAttribute("href")).toBe("#/wiki/two-pointers#traps");
  // A modified click is the browser's: it opens the full page, and the panel stays as it was.
  await act(async () =>
    fireEvent.click(link, { ctrlKey: true, button: 0, metaKey: false, shiftKey: false }),
  );
  expect(await pageTitle("Hash map lookup")).toBeTruthy();
  expect(at()).toBe("/practice/two-sum");

  await click(link);
  await pageTitle("Two pointers");
  const heading = within(panel()).getByRole("heading", { name: "Traps" });
  expect(document.activeElement).toBe(heading);
  expect(document.querySelector<HTMLElement>(".mc-ws-wiki-body")?.scrollTop).toBe(200);
  expect(at()).toBe("/practice/two-sum");

  await click(within(panel()).getByRole("link", { name: "Two Sum" }));
  expect(at()).toBe("/practice/two-sum");
  expect(await screen.findByRole("heading", { level: 1, name: "Two Sum" })).toBeTruthy();
});

test("Alt+W opens the problem's first page, then the last one read beside it, and no other problem's", async () => {
  const { router } = await open();
  const go = async (path: string) => {
    await act(async () => void router.navigate(path));
    await screen.findByRole("tablist");
    await waitFor(() => view());
  };
  await altW();
  await pageTitle("Sliding window");
  await click(within(panel()).getByRole("link", { name: "two pointers" }));
  await pageTitle("Two pointers");
  await key("Escape");

  // This one has no page, so it opens no panel.
  await go("/practice/merge-k-sorted-lists");
  await altW();
  expect(screen.queryByRole("region", { name: "Wiki" })).toBeNull();

  await go("/practice/two-sum");
  await altW();
  await pageTitle("Hash map lookup");

  await go("/practice/longest-substring");
  await altW();
  await pageTitle("Two pointers");
});

test("a page in the panel ends with Mark as read, and the mark is the page's own", async () => {
  const { mock } = await open();
  await altW();
  await pageTitle("Sliding window");
  await click(within(panel()).getByRole("button", { name: "Mark as read" }));
  await within(panel()).findByRole("button", { name: /^Read on \d{1,2} \w+$/ });
  expect(mock.requests).toContain("PUT /api/wiki/sliding-window/read");

  // Another page of the panel is not read.
  await click(within(panel()).getByRole("link", { name: "Variable window" }));
  await pageTitle("Variable window");
  expect(within(panel()).getByRole("button", { name: "Mark as read" })).toBeTruthy();
});

test("the topic's previous and next pages stay in the panel", async () => {
  const { at } = await open();
  await altW();
  await pageTitle("Sliding window");
  const beside = within(panel()).getByRole("navigation", { name: "More in Sliding Window" });
  await click(within(beside).getByRole("link", { name: "Variable window" }));
  await pageTitle("Variable window");
  expect(at()).toBe("/practice/longest-substring");

  await click(within(panel()).getByRole("link", { name: "Overview" }));
  await pageTitle("Sliding window");
  expect(at()).toBe("/practice/longest-substring");
});

test("an open popover takes Escape before the panel", async () => {
  await open();
  await altW();
  await pageTitle("Sliding window");

  await click(screen.getByRole("button", { name: "Save to a problem set" }));
  const dialog = await screen.findByRole("dialog", { name: "Save to a problem set" });
  expect(dialog).toBeTruthy();
  await act(async () => void fireEvent.keyDown(dialog, { key: "Escape" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(panel()).toBeTruthy();

  await key("Escape");
  expect(screen.queryByRole("region", { name: "Wiki" })).toBeNull();
});

test("a wiki link with a section scrolls and focuses the heading inside the panel, not the window", async () => {
  const mock = createMockApi();
  const detail = await (await mock.fetch(new Request("http://mock/api/problems/two-sum"))).json();
  mock.on("GET /api/problems/{slug}", () =>
    Response.json({
      ...detail,
      wiki: [],
      statement: "Read about the [traps](wiki:two-pointers#traps).",
    }),
  );
  const { at } = await open("/practice/two-sum", mock);
  const scrolled = vi.fn();
  Element.prototype.scrollIntoView = scrolled;

  const panelLink = within(await screen.findByRole("tabpanel")).getByRole("link", {
    name: "traps",
  });
  await click(panelLink);
  const heading = within(await screen.findByRole("region", { name: "Wiki" })).getByRole("heading", {
    name: "Traps",
  });
  expect(document.activeElement).toBe(heading);
  expect(scrolled).not.toHaveBeenCalled();
  expect(at()).toBe("/practice/two-sum");
});
