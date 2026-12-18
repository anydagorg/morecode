import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, type RouteObject } from "react-router";
import { expect, test, vi } from "vitest";
import { App } from "./App";
import { createApi } from "./api/client";
import { createMockApi, refuse } from "./api/mock";
import { routes } from "./routes";

function Broken(): never {
  throw new Error("the screen broke");
}

function open(path = "/", mock = createMockApi(), table: RouteObject[] = routes) {
  const router = createMemoryRouter(table, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  return { mock, router };
}

const heading = () => screen.getByRole("heading", { level: 1 }).textContent;
const theme = () => document.documentElement.dataset.theme;

test("opens on Today, beside the sidebar", () => {
  const { router } = open();
  expect(screen.getByRole("link", { name: "MoreCode" })).toBeTruthy();
  expect(heading()).toBe("Today");
  expect(router.state.location.pathname).toBe("/today");
  const current = screen.getByRole("link", { current: "page" });
  expect(current.textContent).toBe("Today");
});

test("the sidebar leads to every screen, and Settings is at its foot", () => {
  const { router } = open();
  const nav = screen.getByRole("navigation", { name: "Main" });
  const places = within(nav)
    .getAllByRole("link")
    .map((link) => link.textContent)
    .slice(0, 5);
  expect(places).toEqual(["MoreCode", "Today", "Review", "Problems", "Learn"]);
  expect(within(nav).getByRole("button", { name: "Search problems" })).toBeTruthy();
  // Settings is a link to the page, last in the sidebar; the panel is the problem's bar's.
  expect(within(nav).getAllByRole("link").at(-1)?.textContent).toBe("Settings");
  expect(within(nav).queryByRole("button", { name: "Settings" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Progress" })).toBeNull();
  for (const [name, path, title] of [
    ["Review", "/review", "Review"],
    ["Learn", "/learn", "Learning path"],
    ["Problems", "/problems", "Problems"],
    ["Today", "/today", "Today"],
    ["Settings", "/settings", "Settings"],
  ] as const) {
    fireEvent.click(within(nav).getByRole("link", { name }));
    expect(router.state.location.pathname).toBe(path);
    expect(heading()).toBe(title);
    expect(within(nav).getByRole("link", { current: "page" }).textContent).toBe(name);
  }
});

test("Search problems opens the jump box, and stays on the screen behind it", async () => {
  const { router } = open("/review");
  fireEvent.click(screen.getByRole("button", { name: "Search problems" }));
  const dialog = await screen.findByRole("dialog", { name: "Search problems" });
  const input = within(dialog).getByRole("combobox", { name: "Search problems" });
  await waitFor(() => expect(document.activeElement).toBe(input));
  expect(router.state.location.pathname).toBe("/review");
});

test("a problem has its own bar, which leads back to the problems", async () => {
  const { router } = open("/problems/two-sum");
  expect(await screen.findByRole("heading", { level: 1, name: "Two Sum" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Review" })).toBeNull();
  const bar = screen.getByRole("banner");
  expect(within(bar).getByRole("link", { name: "MoreCode" })).toBeTruthy();
  expect(within(bar).getByRole("button", { name: "Settings" })).toBeTruthy();
  fireEvent.click(within(bar).getByRole("link", { name: "Problems" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/problems"));
  await act(() => router.navigate("/nowhere"));
  expect(heading()).toBe("No such screen");
});

/* Every old address lands on its new place, with its filters or problem, in place of itself. */
test.each([
  ["/home", "/today", ""],
  ["/home?x=1", "/today", ""],
  ["/progress", "/today", ""],
  ["/practice", "/problems", ""],
  [
    "/practice?set=blind-75&view=roadmap&roadmap=neetcode&difficulty=hard&topic=Stack",
    "/problems",
    "?set=blind-75&difficulty=hard&topic=Stack",
  ],
  ["/practice?text=sum&starred=true", "/problems", "?text=sum&starred=true"],
  ["/practice/two-sum?set=blind-75", "/problems/two-sum", "?set=blind-75"],
  ["/workspace/two-sum", "/problems/two-sum", ""],
  ["/workspace", "/problems", ""],
  ["/roadmap", "/learn", ""],
  // The Roadmap's panel of a topic is now its lesson.
  ["/roadmap/neetcode?topic=Stack", "/learn/stack", ""],
  ["/roadmap/neetcode?topic=Nothing", "/learn", ""],
  // A wiki page is shown in its lesson: the overview at the lesson's own address, a part at its own.
  ["/wiki", "/learn", ""],
  ["/wiki/sliding-window", "/learn/sliding-window", ""],
  ["/wiki/fixed-window", "/learn/sliding-window/fixed-window", ""],
])("%s goes to %s%s", async (from, pathname, search) => {
  const { router } = open(from);
  await waitFor(() => expect(router.state.location.pathname).toBe(pathname));
  expect(router.state.location.search).toBe(search);
  expect(router.state.historyAction).toBe("REPLACE");
});

test("a wiki page's section is kept on the way to its lesson, and Learn is lit there", async () => {
  const { router } = open("/wiki/two-pointers#traps");
  expect(await screen.findByRole("heading", { level: 1, name: "Two Pointers" })).toBeTruthy();
  expect(router.state.location.pathname).toBe("/learn/two-pointers");
  expect(router.state.location.hash).toBe("#traps");
  expect(screen.getByRole("link", { name: "Learn" }).getAttribute("aria-current")).toBe("page");
});

test("shows the theme saved in the mock server's settings", async () => {
  const mock = createMockApi();
  mock.data.settings.theme = "paper-dark";
  open("/", mock);
  await waitFor(() => expect(theme()).toBe("paper-dark"));
  expect(mock.requests).toContain("GET /api/settings");
});

test("keeps working when the server refuses", async () => {
  const mock = createMockApi();
  const answer = vi.fn(() => refuse(500, "broken", "no"));
  mock.on("GET /api/settings", answer);
  open("/", mock);
  await waitFor(() => expect(answer).toHaveBeenCalled());
  expect(theme()).toBe("paper");
  expect(heading()).toBe("Today");
});

test("a screen that throws leaves the sidebar, and navigating away recovers", () => {
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  const [shell, ...rest] = routes;
  if (!shell) throw new Error("no shell route");
  const table = [
    { ...shell, children: [{ path: "broken", element: <Broken /> }, ...(shell.children ?? [])] },
    ...rest,
  ] as RouteObject[];
  open("/broken", createMockApi(), table);
  expect(screen.getByRole("alert").textContent).toContain("the screen broke");
  fireEvent.click(screen.getByRole("link", { name: "Review" }));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(heading()).toBe("Review");
  quiet.mockRestore();
});
