/*
 * Alt+Left, Alt+Right and the mouse's back and forward buttons move through the history
 * (docs/architecture/ui.md, "Back and Forward").
 */
import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
import { routes } from "../routes";
import type { DesktopBridge } from "./desktop";
import { keyStep, MOUSE_BACK, MOUSE_FORWARD, mouseStep } from "./historyNavigation";

afterEach(() => vi.unstubAllGlobals());

const PROBLEM = "/problems/longest-substring";

function desktop() {
  const bridge: DesktopBridge = {
    version: 4,
    appVersion: "0.4.1",
    data: { saveBackup: vi.fn(async () => ({ ok: false as const, reason: "cancelled" as const })) },
    updates: {
      state: () => Promise.resolve({ kind: "disabled" }),
      onState: () => () => {},
      check: vi.fn(),
      download: vi.fn(),
      retry: vi.fn(),
      restart: vi.fn(),
      settings: vi.fn(),
      setSettings: vi.fn(),
    },
  };
  vi.stubGlobal("morecodeDesktop", bridge);
}

/** The app on Review, with a problem opened from it: two entries, the problem current. */
async function openedFromReview() {
  const router = createMemoryRouter(routes, {
    initialEntries: ["/review", PROBLEM],
    initialIndex: 1,
  });
  const api = createApi({ baseUrl: "http://mock", fetch: createMockApi().fetch });
  render(<App api={api} router={router} />);
  await screen.findByRole("heading", { level: 1, name: /Longest Substring/, hidden: true });
  const editor = await waitFor(() => {
    const found = document.querySelector<HTMLElement>(".cm-editor");
    if (!found) throw new Error("There is no editor");
    return found;
  });
  return { router, editor };
}

const path = (router: ReturnType<typeof createMemoryRouter>) => router.state.location.pathname;
const press = (target: Element | Window, init: KeyboardEventInit) =>
  act(async () => void fireEvent.keyDown(target, { bubbles: true, cancelable: true, ...init }));
const release = (button: number) =>
  act(async () => void fireEvent.mouseUp(document.body, { button, cancelable: true }));

test("Alt+Left goes back to the screen before and Alt+Right forward again", async () => {
  desktop();
  const { router } = await openedFromReview();
  await press(document.body, { key: "ArrowLeft", altKey: true });
  await waitFor(() => expect(path(router)).toBe("/review"));
  await press(document.body, { key: "ArrowRight", altKey: true });
  await waitFor(() => expect(path(router)).toBe(PROBLEM));
});

test("Alt+Left and Alt+Right are the editor's own while it has the focus", async () => {
  desktop();
  const { router, editor } = await openedFromReview();
  const content = editor.querySelector<HTMLElement>(".cm-content");
  const view = EditorView.findFromDOM(editor);
  if (!content || !view) throw new Error("There is no editor");
  content.focus();
  const end = view.state.doc.length;
  await act(async () => view.dispatch({ selection: { anchor: end } }));
  const key = (name: string) => {
    const event = new KeyboardEvent("keydown", {
      key: name,
      altKey: true,
      bubbles: true,
      cancelable: true,
    });
    return act(async () => void content.dispatchEvent(event));
  };
  await key("ArrowLeft");
  // CodeMirror moved the cursor, and the page stayed where it was.
  expect(view.state.selection.main.head).toBeLessThan(end);
  expect(path(router)).toBe(PROBLEM);
  await key("ArrowRight");
  expect(path(router)).toBe(PROBLEM);
  expect(router.state.historyAction).toBe("POP");
  // Nothing moved in the history: Forward would have found no entry, and Back one too many.
  await press(document.body, { key: "ArrowLeft", altKey: true });
  await waitFor(() => expect(path(router)).toBe("/review"));
});

test("a key goes one step in the history and takes the browser's own step away", async () => {
  desktop();
  const { router } = await openedFromReview();
  const event = new KeyboardEvent("keydown", {
    key: "ArrowLeft",
    altKey: true,
    bubbles: true,
    cancelable: true,
  });
  await act(async () => void document.body.dispatchEvent(event));
  expect(event.defaultPrevented).toBe(true);
  await waitFor(() => expect(path(router)).toBe("/review"));
});

test.each([
  ["Ctrl+Left", { ctrlKey: true }],
  ["Shift+Alt+Left", { shiftKey: true }],
  ["Cmd+Alt+Left", { metaKey: true }],
])("%s does not go back", async (_name, modifiers) => {
  desktop();
  const { router } = await openedFromReview();
  await press(document.body, { key: "ArrowLeft", altKey: true, ...modifiers });
  expect(path(router)).toBe(PROBLEM);
});

test("with a modal dialog open the keys do nothing, as every shortcut", async () => {
  desktop();
  const { router } = await openedFromReview();
  const dialog = document.createElement("dialog");
  dialog.setAttribute("open", "");
  document.body.append(dialog);
  await press(document.body, { key: "ArrowLeft", altKey: true });
  dialog.remove();
  expect(path(router)).toBe(PROBLEM);
});

test("without the desktop bridge the keys are left to the browser", async () => {
  const { router } = await openedFromReview();
  const event = new KeyboardEvent("keydown", {
    key: "ArrowLeft",
    altKey: true,
    bubbles: true,
    cancelable: true,
  });
  await act(async () => void document.body.dispatchEvent(event));
  // A browser goes back by itself: the app neither cancels its step nor takes one of its own.
  expect(event.defaultPrevented).toBe(false);
  expect(path(router)).toBe(PROBLEM);
});

test("the mouse's back and forward buttons do nothing without the desktop bridge", async () => {
  const { router } = await openedFromReview();
  await release(MOUSE_BACK);
  expect(path(router)).toBe(PROBLEM);
});

test("in the desktop app the mouse's buttons go back and forward, one step each", async () => {
  desktop();
  const { router } = await openedFromReview();
  await release(MOUSE_BACK);
  await waitFor(() => expect(path(router)).toBe("/review"));
  // A press alone, and a click, are not a step.
  await act(async () => void fireEvent.mouseDown(document.body, { button: MOUSE_FORWARD }));
  await act(
    async () =>
      void fireEvent(
        document.body,
        new MouseEvent("auxclick", { button: MOUSE_FORWARD, bubbles: true }),
      ),
  );
  expect(path(router)).toBe("/review");
  await release(MOUSE_FORWARD);
  await waitFor(() => expect(path(router)).toBe(PROBLEM));
  // Not the left, middle or right button.
  for (const button of [0, 1, 2]) await release(button);
  expect(path(router)).toBe(PROBLEM);
});

test("the mouse's buttons work with the focus in the editor", async () => {
  desktop();
  const { router, editor } = await openedFromReview();
  editor.querySelector<HTMLElement>(".cm-content")?.focus();
  await release(MOUSE_BACK);
  await waitFor(() => expect(path(router)).toBe("/review"));
});

test("keyStep and mouseStep", () => {
  const key = (init: KeyboardEventInit, target?: Element) => {
    const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
    if (target) Object.defineProperty(event, "target", { value: target });
    return event;
  };
  expect(keyStep(key({ key: "ArrowLeft", altKey: true }))).toBe(-1);
  expect(keyStep(key({ key: "ArrowRight", altKey: true }))).toBe(1);
  expect(keyStep(key({ key: "ArrowLeft" }))).toBe(0);
  expect(keyStep(key({ key: "ArrowUp", altKey: true }))).toBe(0);
  expect(keyStep(key({ key: "ArrowLeft", altKey: true, repeat: true }))).toBe(0);
  const inside = document.createElement("div");
  inside.className = "cm-editor";
  const content = document.createElement("div");
  inside.append(content);
  expect(keyStep(key({ key: "ArrowLeft", altKey: true }, content))).toBe(0);
  expect(keyStep(key({ key: "ArrowRight", altKey: true }, content))).toBe(0);
  expect(mouseStep(new MouseEvent("mouseup", { button: 3 }))).toBe(-1);
  expect(mouseStep(new MouseEvent("mouseup", { button: 4 }))).toBe(1);
  expect(mouseStep(new MouseEvent("mouseup", { button: 0 }))).toBe(0);
});
