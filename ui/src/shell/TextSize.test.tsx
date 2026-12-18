import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, refuse } from "../api/mock";
import { routes } from "../routes";

beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

async function open(mock = createMockApi(), path = "/problems/two-sum") {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  const view = render(<App api={api} router={router} />);
  await waitFor(() => element(".cm-editor"));
  // The settings have been taken: one that answers now changes nothing.
  await waitFor(() => expect(mock.requests).toContain("GET /api/settings"));
  await act(async () => {});
  return { mock, router, ...view };
}

function element(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`There is no ${selector}`);
  return found;
}

const codeSize = () => element(".mc-ws-editor").style.getPropertyValue("--ws-code");
const scale = () => document.documentElement.style.getPropertyValue("--mc-text-scale");
const onCode = () => fireEvent.pointerOver(element(".cm-content"));
const onStatement = () => fireEvent.pointerOver(element(".mc-ws-panel"));
const press = (key: string, more = {}) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key, ctrlKey: true, ...more });
const patches = (mock: ReturnType<typeof createMockApi>) =>
  mock.requests.filter((request) => request === "PATCH /api/settings").length;

test("the shortcuts change what the pointer is over, wherever the focus is", async () => {
  const { mock } = await open();
  expect([codeSize(), scale()]).toEqual(["13px", "1"]);

  onCode();
  press("+");
  press("=");
  expect([codeSize(), scale()]).toEqual(["15px", "1"]);
  expect(element(".mc-zoom-note").textContent).toBe("Code 15 px");

  element(".cm-content").focus();
  onStatement();
  press("+");
  expect([codeSize(), scale()]).toEqual(["15px", "1.1"]);
  expect(element(".mc-zoom-note").textContent).toBe("App text 110%");

  press("0");
  onCode();
  press("-");
  expect([codeSize(), scale()]).toEqual(["14px", "1"]);
  // A keyboard that writes 0 with Shift alone.
  press("à", { code: "Digit0" });
  expect(codeSize()).toBe("13px");

  onCode();
  press("+");
  await waitFor(() => expect(mock.data.settings.code_size_px).toBe(14));
  expect(mock.data.settings.app_text_percent).toBe(100);
});

test("with the pointer out of the window, the focus says what is meant", async () => {
  await open();
  onStatement();
  fireEvent.pointerOut(element(".mc-ws-panel"), { relatedTarget: null });
  act(() => element(".cm-content").focus());
  press("+");
  expect([codeSize(), scale()]).toEqual(["14px", "1"]);
  act(() => element(".cm-content").blur());
  press("+");
  expect([codeSize(), scale()]).toEqual(["14px", "1.1"]);
});

test("keeps the keys from the browser's zoom, and leaves the others alone", async () => {
  await open();
  onCode();
  // `fireEvent` answers false for an event whose default was prevented.
  expect(press("+")).toBe(false);
  expect(press("-")).toBe(false);
  // Ctrl K is the jump box's, not the text size's.
  expect(press("u")).toBe(true);
  expect(press("8", { code: "Digit8" })).toBe(true);
  fireEvent.keyDown(document.body, { key: "+" });
  press("+", { altKey: true });
  expect(codeSize()).toBe("13px");
});

test("Ctrl and the wheel change it too: a notch is a step, and so is enough of a pinch", async () => {
  await open();
  const code = element(".cm-content");
  expect(fireEvent.wheel(code, { deltaY: -120, ctrlKey: true })).toBe(false);
  expect(codeSize()).toBe("14px");
  for (let i = 0; i < 4; i += 1) fireEvent.wheel(code, { deltaY: 10, ctrlKey: true });
  expect(codeSize()).toBe("14px");
  fireEvent.wheel(code, { deltaY: 10, ctrlKey: true });
  expect(codeSize()).toBe("13px");
  // Alone, the wheel scrolls.
  expect(fireEvent.wheel(code, { deltaY: -120 })).toBe(true);
  expect(codeSize()).toBe("13px");
  fireEvent.wheel(element(".mc-app-bar"), { deltaY: -120, ctrlKey: true });
  expect([codeSize(), scale()]).toEqual(["13px", "1.1"]);
});

test("a wheel through many sizes is saved once, at the one it stops at", async () => {
  const { mock } = await open();
  for (let i = 0; i < 40; i += 1) {
    fireEvent.wheel(element(".cm-content"), { deltaY: -120, ctrlKey: true });
  }
  expect(codeSize()).toBe("28px");
  await waitFor(() => expect(mock.data.settings.code_size_px).toBe(28));
  expect(patches(mock)).toBe(1);
});

test("the status line has the cursor's place, and buttons for the code's size", async () => {
  const { mock } = await open();
  const line = element(".mc-ws-status");
  expect(line.textContent).toContain("Line 1, column 1");
  expect(line.textContent).toContain("Spaces: 4");
  const button = (name: RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });

  fireEvent.click(button(/^Larger code/));
  fireEvent.click(button(/^Larger code/));
  expect([codeSize(), scale()]).toEqual(["15px", "1"]);
  // The size is beside the button: no note over the code.
  expect(document.querySelector(".mc-zoom-note")).toBeNull();
  fireEvent.click(button(/^Code size 15 px/));
  expect(codeSize()).toBe("13px");
  for (let i = 0; i < 3; i += 1) fireEvent.click(button(/^Smaller code/));
  expect(codeSize()).toBe("10px");
  expect(button(/^Smaller code/).disabled).toBe(true);
  await waitFor(() => expect(mock.data.settings.code_size_px).toBe(10));
});

test("the sizes of the settings are shown at the start, and the next one from the first paint", async () => {
  const mock = createMockApi();
  mock.data.settings.code_size_px = 20;
  mock.data.settings.app_text_percent = 125;
  const { unmount } = await open(mock);
  await waitFor(() => expect([codeSize(), scale()]).toEqual(["20px", "1.25"]));
  unmount();
  const silent = createMockApi();
  silent.on("GET /api/settings", () => refuse(500, "broken", "no"));
  await open(silent);
  expect([codeSize(), scale()]).toEqual(["20px", "1.25"]);
});

test("a size not saved stays on screen, and goes with the next change", async () => {
  const mock = createMockApi();
  let down = true;
  const answer = mock.fetch;
  const fetch = (request: Request) =>
    down && request.method === "PATCH"
      ? Promise.resolve(refuse(503, "server_unreachable", "no server"))
      : answer(request);
  await open({ ...mock, fetch });
  onCode();
  press("+");
  await new Promise((done) => setTimeout(done, 400));
  expect(codeSize()).toBe("14px");
  expect(mock.data.settings.code_size_px).toBe(13);

  down = false;
  onStatement();
  press("+");
  await waitFor(() => expect(mock.data.settings.app_text_percent).toBe(110));
  expect(mock.data.settings.code_size_px).toBe(14);
});
