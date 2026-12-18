import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, refuse } from "../api/mock";
import { routes } from "../routes";

beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

async function open(mock = createMockApi(), path = "/problems") {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  await screen.findByRole(
    path === "/problems" ? "table" : "tablist",
    path === "/problems" ? {} : { name: "Problem" },
  );
  // The settings have been taken: one that answers now changes nothing.
  await waitFor(() => expect(mock.requests).toContain("GET /api/settings"));
  await act(async () => {});
  return { mock, router };
}

const click = (element: Element) => act(async () => void fireEvent.click(element));
const settingsButton = () => screen.getByRole("button", { name: "Settings" });
const panel = () => screen.queryByRole("dialog", { name: "Quick settings" });
const inPanel = () => within(screen.getByRole("dialog", { name: "Quick settings" }));

async function openPanel() {
  const button = settingsButton();
  button.focus();
  await click(button);
  expect(button.getAttribute("aria-expanded")).toBe("true");
  return inPanel();
}

/** Presses Larger app text to 150%, where it is disabled and the focus falls to the body. */
async function largerUntilDisabled(quick: ReturnType<typeof inPanel>) {
  const larger = quick.getByRole<HTMLButtonElement>("button", { name: "Larger app text" });
  larger.focus();
  expect(document.activeElement).toBe(larger);
  while (!larger.disabled) await click(larger);
  expect(larger.disabled).toBe(true);
  expect(document.activeElement).toBe(document.body);
}

test("the Settings button opens the panel, with the focus on the theme in use", async () => {
  await open();
  expect(panel()).toBeNull();
  expect(settingsButton().getAttribute("aria-expanded")).toBe("false");
  const quick = await openPanel();
  expect(document.activeElement).toBe(quick.getByRole("radio", { name: "System" }));
  expect(quick.getAllByRole("radio").map((radio) => radio.getAttribute("value"))).toEqual([
    "system",
    "paper",
    "paper-dark",
  ]);
  // It is not the modal dialog: that one opens from "All settings".
  expect(screen.queryByRole("dialog", { name: "Settings" })).toBeNull();
});

test("a theme picked in it applies at once and is saved", async () => {
  const { mock } = await open();
  const quick = await openPanel();
  await click(quick.getByRole("radio", { name: "Paper dark" }));
  expect(document.documentElement.dataset.theme).toBe("paper-dark");
  await waitFor(() => expect(mock.data.settings.theme).toBe("paper-dark"));
});

test("a theme the server refuses goes back, and the panel says why", async () => {
  const mock = createMockApi();
  mock.on("PATCH /api/settings", () => refuse(422, "invalid_theme", "No such theme."));
  await open(mock);
  const before = document.documentElement.dataset.theme;
  const quick = await openPanel();
  await click(quick.getByRole("radio", { name: "Paper dark" }));
  expect((await quick.findByRole("alert")).textContent).toContain("No such theme.");
  await waitFor(() => expect(document.documentElement.dataset.theme).toBe(before));
});

test("the two sizes step in it, apply at once and are saved", async () => {
  const { mock } = await open();
  const quick = await openPanel();
  await click(quick.getByRole("button", { name: "Larger app text" }));
  expect(document.documentElement.style.getPropertyValue("--mc-text-scale")).toBe("1.1");
  expect(quick.getByText("110%")).toBeTruthy();
  await click(quick.getByRole("button", { name: "Larger code" }));
  await waitFor(() => expect(mock.data.settings.app_text_percent).toBe(110));
  await waitFor(() => expect(mock.data.settings.code_size_px).toBe(14));

  await click(quick.getByRole("button", { name: "Smaller app text" }));
  await click(quick.getByRole("button", { name: "Smaller app text" }));
  expect(quick.getByText("90%")).toBeTruthy();
  // 90% is the smallest.
  expect(quick.getByRole<HTMLButtonElement>("button", { name: "Smaller app text" }).disabled).toBe(
    true,
  );
});

test("Hide topics is read, and a change in it saves it", async () => {
  const mock = createMockApi();
  mock.data.settings.blind = true;
  await open(mock);
  const quick = await openPanel();
  const control = await waitFor(() => {
    const found = quick.getByRole<HTMLInputElement>("switch", { name: "Hide topics until solved" });
    expect(found.disabled).toBe(false);
    return found;
  });
  expect(control.checked).toBe(true);
  await click(control);
  expect(control.checked).toBe(false);
  await waitFor(() => expect(mock.data.settings.blind).toBe(false));
});

test("All settings closes it and opens the Settings page", async () => {
  await open();
  const quick = await openPanel();
  await click(quick.getByRole("button", { name: "All settings" }));
  expect(panel()).toBeNull();
  expect(await screen.findByRole("heading", { level: 1, name: "Settings" })).toBeTruthy();
  expect(screen.queryByRole("dialog", { name: "Settings" })).toBeNull();
  // The button says where it leads: it is lit on the page.
  expect(settingsButton().getAttribute("aria-current")).toBe("page");
});

test("Escape, the button again, and a press elsewhere close it", async () => {
  await open();
  await openPanel();
  await act(
    async () => void fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" }),
  );
  expect(panel()).toBeNull();
  expect(document.activeElement).toBe(settingsButton());
  expect(settingsButton().getAttribute("aria-expanded")).toBe("false");

  await openPanel();
  await click(settingsButton());
  expect(panel()).toBeNull();

  await openPanel();
  await act(async () => void fireEvent.pointerDown(screen.getByRole("table")));
  expect(panel()).toBeNull();
});

test("Tab past its last control closes it", async () => {
  await open();
  const quick = await openPanel();
  const all = quick.getByRole("button", { name: "All settings" });
  all.focus();
  await act(async () => void fireEvent.keyDown(all, { key: "Tab" }));
  expect(panel()).toBeNull();
  expect(document.activeElement).toBe(settingsButton());
});

test("Escape closes it after the focused button is disabled and focus falls to the body", async () => {
  await open();
  const quick = await openPanel();
  await largerUntilDisabled(quick);
  let passed = true;
  await act(async () => {
    passed = fireEvent.keyDown(document.body, { key: "Escape" });
  });
  expect(passed).toBe(false);
  expect(panel()).toBeNull();
  expect(document.activeElement).toBe(settingsButton());
});

test("Escape with it open over a problem leaves the problem's panes be", async () => {
  await open(createMockApi(), "/problems/two-sum");
  await act(
    async () => void fireEvent.keyDown(document.body, { key: "w", code: "KeyW", altKey: true }),
  );
  const wiki = () => document.querySelector<HTMLElement>(".mc-ws-wiki");
  await waitFor(() => expect(wiki()?.hidden).toBe(false));
  const quick = await openPanel();
  await act(
    async () =>
      void fireEvent.keyDown(quick.getByRole("radio", { name: "System" }), { key: "Escape" }),
  );
  expect(panel()).toBeNull();
  expect(wiki()?.hidden).toBe(false);

  const again = await openPanel();
  await largerUntilDisabled(again);
  let passed = true;
  await act(async () => {
    passed = fireEvent.keyDown(document.body, { key: "Escape" });
  });
  expect(passed).toBe(false);
  expect(panel()).toBeNull();
  expect(wiki()?.hidden).toBe(false);
});
