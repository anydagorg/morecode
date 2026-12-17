import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { createApi, type Schemas } from "../api/client";
import { createMockApi } from "../api/mock";
import { routes } from "../routes";

const LONGEST = "Longest Substring Without Repeating Characters";
const PROBLEM = "/practice/longest-substring";

afterEach(() => vi.useRealTimers());

function open(path = PROBLEM, mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  return { mock, router };
}

async function problem(mock = createMockApi(), path = PROBLEM) {
  const opened = open(path, mock);
  await screen.findByRole("tablist");
  await waitFor(() => view());
  return opened;
}

function view() {
  const editor = document.querySelector<HTMLElement>(".cm-editor");
  const found = editor && EditorView.findFromDOM(editor);
  if (!found) throw new Error("There is no editor");
  return found;
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const press = (key: string, more: KeyboardEventInit = {}, on: Element | null = null) =>
  act(
    async () =>
      void fireEvent.keyDown(on ?? document.activeElement ?? document.body, { key, ...more }),
  );
const button = (name: string) => screen.getByRole("button", { name });
const dialog = () => screen.queryByRole("dialog", { name: "Settings" });
const inDialog = () => within(screen.getByRole("dialog", { name: "Settings" }));
/**
 * The button in the top bar, which keeps the keyboard's focus as a press would give it, then "All
 * settings" in the quick panel it opens; `at` is a section of the menu to go on to.
 */
async function openSettings(at?: string) {
  const settings = button("Settings");
  settings.focus();
  await click(settings);
  await click(screen.getByRole("button", { name: "All settings" }));
  await inDialog().findByRole("heading", { level: 2, name: "Theme" });
  if (at) {
    const menu = within(inDialog().getByRole("navigation", { name: "Settings sections" }));
    await click(menu.getByRole("button", { name: new RegExp(`^${at}`) }));
  }
  return settings;
}
const closeSettings = () => click(button("Close settings"));
const sent = (mock: ReturnType<typeof createMockApi>, request: string) =>
  mock.requests.filter((one) => one === request).length;

/** A run that the server takes and never answers for. */
function endless(mock: ReturnType<typeof createMockApi>) {
  const queued: Schemas["RunEvent"] = { event: "queued", position: 0 };
  mock.on("GET /api/runs/{id}/events", () => {
    const body = new ReadableStream<Uint8Array>({
      start: (controller) => {
        const text = `event: queued\ndata: ${JSON.stringify(queued)}\n\n`;
        controller.enqueue(new TextEncoder().encode(text));
      },
    });
    return new Response(body, { headers: { "content-type": "text/event-stream" } });
  });
}

test("opening it, changing the theme and the size, and closing it leave the screen as it was", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const mock = createMockApi();
  endless(mock);
  const { router } = await problem(mock);
  await act(async () =>
    view().dispatch({
      changes: { from: 0, to: view().state.doc.length, insert: "first\nsecond\n" },
      selection: { anchor: 8 },
      userEvent: "input.type",
    }),
  );
  await click(screen.getByRole("tab", { name: "Hints" }));
  await click(screen.getByText("Hint 1"));
  await click(button("Start the timer"));
  await press("Enter", { ctrlKey: true }, view().contentDOM);
  await screen.findByRole("button", { name: "Cancel run" });
  const editor = view().dom;
  const loads = sent(mock, "GET /api/problems/{slug}");
  const history = router.state.location.key;

  await openSettings();
  await click(inDialog().getByRole("radio", { name: /^Paper dark/ }));
  await click(inDialog().getByRole("button", { name: "125%" }));
  // A second more than is asserted below: what is shown is up to a tick behind the clock.
  await act(async () => void (await vi.advanceTimersByTimeAsync(6_000)));
  // The theme and the size show behind the dialog at once.
  expect(document.documentElement.dataset.theme).toBe("paper-dark");
  expect(document.documentElement.style.getPropertyValue("--mc-text-scale")).toBe("1.25");
  await closeSettings();
  expect(dialog()).toBeNull();

  expect(view().dom).toBe(editor);
  expect(view().state.doc.toString()).toBe("first\nsecond\n");
  expect(view().state.selection.main.head).toBe(8);
  expect(screen.getByRole("tab", { name: "Hints" }).getAttribute("aria-selected")).toBe("true");
  expect(screen.getByText("Hint 1").closest("details")?.open).toBe(true);
  expect(button("Cancel run")).toBeTruthy();
  expect(sent(mock, "GET /api/problems/{slug}")).toBe(loads);
  expect(router.state.location.key).toBe(history);
  // The timer counted on.
  expect(screen.getByRole("timer").textContent).not.toBe("00:00");
  expect(Number(screen.getByRole("timer").textContent?.split(":")[1])).toBeGreaterThanOrEqual(5);
  expect(button("Pause the timer")).toBeTruthy();
});

test("it is modal, takes the focus, and gives it back however it closes", async () => {
  const shown = vi.spyOn(HTMLDialogElement.prototype, "showModal");
  await problem();
  const ways: (() => Promise<unknown>)[] = [
    closeSettings,
    () => press("Escape"),
    async () => {
      const box = screen.getByRole("dialog", { name: "Settings" });
      await act(async () => {
        fireEvent.pointerDown(box);
        fireEvent.pointerUp(box);
        fireEvent.click(box);
      });
    },
  ];
  for (const close of ways) {
    const settings = await openSettings();
    expect(dialog()?.contains(document.activeElement)).toBe(true);
    await close();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(settings);
  }
  expect(shown).toHaveBeenCalledTimes(3);
  shown.mockRestore();
});

test("Escape closes it even when the focus has gone to the page", async () => {
  await problem();
  await openSettings();
  (document.activeElement as HTMLElement).blur();
  await press("Escape", {}, document.body);
  expect(dialog()).toBeNull();
});

test("Tab goes round inside it", async () => {
  await problem();
  await openSettings("This machine");
  const close = button("Close settings");
  const report = inDialog().getByText("Full report");
  report.focus();
  await press("Tab");
  expect(document.activeElement).toBe(close);
  await press("Tab", { shiftKey: true });
  expect(document.activeElement).toBe(report);
});

test("a press that began inside does not close it, nor one that only ends outside", async () => {
  await problem();
  await openSettings();
  const box = screen.getByRole("dialog", { name: "Settings" });
  const slider = inDialog().getByRole("slider", { name: "Code" });
  // The click of a drag out of it lands on what both ends share, the dialog.
  await act(async () => {
    fireEvent.pointerDown(slider);
    fireEvent.pointerUp(box);
    fireEvent.click(box);
  });
  expect(dialog()).not.toBeNull();
  await act(async () => {
    fireEvent.pointerDown(box);
    fireEvent.pointerUp(slider);
    fireEvent.click(box);
  });
  expect(dialog()).not.toBeNull();
});

test.each([
  ["Ctrl+Enter", { key: "Enter", ctrlKey: true }, "POST /api/runs"],
  ["Ctrl+Shift+Enter", { key: "Enter", ctrlKey: true, shiftKey: true }, "POST /api/submissions"],
  ["Ctrl+S", { key: "s", ctrlKey: true }, "POST /api/format"],
] as const)("%s does nothing behind it", async (_name, keys, request) => {
  const { mock } = await problem();
  await openSettings();
  for (const on of [button("Close settings"), window.document.body]) {
    let prevented = false;
    await act(async () => {
      prevented = !fireEvent.keyDown(on, keys);
    });
    // Nor does the browser save the page.
    if (keys.key === "s") expect(prevented).toBe(true);
  }
  expect(sent(mock, request)).toBe(0);
  await closeSettings();
  await act(async () => void fireEvent.keyDown(window, keys));
  await waitFor(() => expect(sent(mock, request)).toBe(1));
});

test("Alt+W does not open the wiki behind it, and Escape leaves an open wiki be", async () => {
  await problem();
  const panel = () => document.querySelector<HTMLElement>(".mc-ws-wiki");
  await openSettings();
  await press("w", { altKey: true, code: "KeyW" });
  expect(panel()?.hidden).toBe(true);
  await closeSettings();
  await press("w", { altKey: true, code: "KeyW" }, document.body);
  expect(panel()?.hidden).toBe(false);
  await openSettings();
  await press("Escape");
  expect(dialog()).toBeNull();
  expect(panel()?.hidden).toBe(false);
});

test.each([
  ["Alt+N", "n", "/practice/longest-substring"],
  ["Alt+P", "p", "/practice/two-sum"],
])("%s does not move through the set behind it", async (_name, key, to) => {
  const keys = { key, code: `Key${key.toUpperCase()}`, altKey: true };
  // The middle of the set, with a problem on each side.
  const start = "/practice/merge-k-sorted-lists";
  const { router } = await problem(createMockApi(), `${start}?set=blind-75`);
  await screen.findByRole("button", { name: /^Next: / });
  await openSettings();
  for (const on of [button("Close settings"), view().contentDOM, window.document.body]) {
    await act(async () => void fireEvent.keyDown(on, keys));
  }
  expect(router.state.location.pathname).toBe(start);
  await closeSettings();
  await act(async () => void fireEvent.keyDown(window, keys));
  await waitFor(() => expect(router.state.location.pathname).toBe(to));
});

test.each([
  ["the problem list", "/practice", "Search problems"],
  ["the Wiki", "/wiki", "Search the wiki"],
])("/ does not go to the search of %s behind it", async (_name, path, label) => {
  open(path);
  const search = await screen.findByRole("searchbox", { name: label });
  await openSettings();
  await press("/");
  expect(document.activeElement).not.toBe(search);
  await press("ArrowDown");
  expect(dialog()?.contains(document.activeElement)).toBe(true);
  await closeSettings();
  await press("/", {}, document.body);
  expect(document.activeElement).toBe(search);
});

test("browser Back moves the screen behind it, and it stays open and modal", async () => {
  const { mock, router } = open("/practice");
  await screen.findByRole("table");
  await act(() => router.navigate(PROBLEM));
  await waitFor(() => view());
  await openSettings();

  await act(() => router.navigate(-1));
  expect(router.state.location.pathname).toBe("/practice");
  await screen.findByRole("table");
  expect(dialog()?.contains(document.activeElement)).toBe(true);

  await act(() => router.navigate(1));
  await waitFor(() => view());
  expect(dialog()?.contains(document.activeElement)).toBe(true);
  await press("Enter", { ctrlKey: true });
  expect(sent(mock, "POST /api/runs")).toBe(0);

  await closeSettings();
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(button("Settings"));
});

test("the text size keys still work, and say the size over the dialog", async () => {
  await problem();
  await openSettings();
  await press("+", { ctrlKey: true });
  expect(document.documentElement.style.getPropertyValue("--mc-text-scale")).toBe("1.1");
  const note = screen.getByText("App text 110%");
  expect(dialog()?.contains(note)).toBe(true);
  await press("0", { ctrlKey: true });
  expect(document.documentElement.style.getPropertyValue("--mc-text-scale")).toBe("1");
});

test("what it shows about the machine is read each time it opens", async () => {
  const { mock } = await problem();
  await openSettings();
  const first = sent(mock, "GET /api/machine");
  await closeSettings();
  await openSettings();
  expect(sent(mock, "GET /api/machine")).toBe(first + 1);
});

test("#/settings opens it over the list at a first start", async () => {
  const { router } = open("/settings");
  await screen.findByRole("dialog", { name: "Settings" });
  await waitFor(() => expect(router.state.location.pathname).toBe("/practice"));
  expect(await screen.findByRole("table")).toBeTruthy();
  await closeSettings();
  expect(document.activeElement).toBe(button("Settings"));
});

test("#/settings opens it over where you last were, and adds nothing to go back to", async () => {
  const { router } = await problem();
  await act(() => router.navigate("/progress"));
  await act(() => router.navigate("/settings"));
  await screen.findByRole("dialog", { name: "Settings" });
  await waitFor(() => expect(router.state.location.pathname).toBe("/progress"));
  await closeSettings();
  await act(() => router.navigate(-1));
  expect(router.state.location.pathname).toBe("/progress");
});

test("#/settings keeps a timer that is running on the problem", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const { router } = await problem();
  await click(button("Start the timer"));
  await act(() => router.navigate("/settings"));
  await screen.findByRole("dialog", { name: "Settings" });
  await waitFor(() => expect(router.state.location.pathname).toBe(PROBLEM));
  await closeSettings();
  await screen.findByRole("heading", { level: 1, name: LONGEST });
  expect(await screen.findByRole("button", { name: "Pause the timer" })).toBeTruthy();
});
