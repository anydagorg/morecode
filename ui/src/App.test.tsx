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
    .slice(0, 4);
  // A row per subject, and no place of one: those are the tabs of its page (C9).
  expect(places).toEqual(["MoreCode", "Today", "Review", "Algorithms"]);
  expect(within(nav).getByRole("button", { name: "Search" })).toBeTruthy();
  // Settings is a link to the page, last in the sidebar; the panel is the problem's bar's.
  expect(within(nav).getAllByRole("link").at(-1)?.textContent).toBe("Settings");
  expect(within(nav).queryByRole("button", { name: "Settings" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Progress" })).toBeNull();
  for (const [name, path, title] of [
    ["Review", "/review", "Review"],
    ["Algorithms", "/learn", "Algorithms"],
    ["Today", "/today", "Today"],
    ["Settings", "/settings", "Settings"],
  ] as const) {
    fireEvent.click(within(nav).getByRole("link", { name }));
    expect(router.state.location.pathname).toBe(path);
    expect(heading()).toBe(title);
    expect(within(nav).getByRole("link", { current: "page" }).textContent).toBe(name);
  }
});

test("Search opens the jump box, and stays on the screen behind it", async () => {
  const { router } = open("/review");
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  const dialog = await screen.findByRole("dialog", { name: "Search" });
  const input = within(dialog).getByRole("combobox", { name: "Search" });
  await waitFor(() => expect(document.activeElement).toBe(input));
  expect(router.state.location.pathname).toBe("/review");
});

test.each([
  ["a card session", "/study/system-design/caching?all=1", "Flashcards"],
  ["a quiz", "/quiz/choosing-a-cache", "Quiz: Choosing a cache"],
])("%s has the mark alone and the Settings icon in its bar", async (_, path, name) => {
  open(path, createMockApi({ subjects: ["algorithms", "system-design"] }));
  const bar = screen.getByRole("banner");
  expect(await within(bar).findByText(name)).toBeTruthy();
  expect(within(bar).getByRole("link", { name: "MoreCode" }).textContent).toBe("");
  const settings = within(bar).getByRole("button", { name: "Settings" });
  expect(settings.textContent).toBe("");
  expect(settings.title).toBe("Settings");
  expect(within(bar).queryByRole("button", { name: "Reset" })).toBeNull();
});

test("a problem has its own bar, which leads back to the problems", async () => {
  const { router } = open("/problems/two-sum");
  expect(await screen.findByRole("heading", { level: 1, name: "Two Sum" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Review" })).toBeNull();
  const bar = screen.getByRole("banner");
  // The mark, Reset and Settings are drawings with a name and a tooltip; no word is written (C10).
  const brand = within(bar).getByRole("link", { name: "MoreCode" });
  expect(brand.querySelector("svg.mc-mark")).not.toBeNull();
  expect(brand.title).toBe("MoreCode: Today");
  const reset = await within(bar).findByRole("button", { name: "Reset" });
  const settings = within(bar).getByRole("button", { name: "Settings" });
  for (const [icon, name] of [[reset, "Reset"] as const, [settings, "Settings"] as const]) {
    expect(icon.title).toBe(name);
    expect(icon.querySelector("svg")).not.toBeNull();
  }
  for (const icon of [brand, reset, settings]) expect(icon.textContent).toBe("");
  for (const word of ["Run", "Submit"]) {
    expect(within(bar).getByRole("button", { name: word }).textContent).toBe(word);
  }
  fireEvent.click(within(bar).getByRole("link", { name: "Problems" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/problems"));
  await act(() => router.navigate("/nowhere"));
  expect(heading()).toBe("No such screen");
});

/* Every address of 0.4.0 lands on its new place, with its filters or problem, in place of itself. */
test.each([
  ["/progress", "/today", ""],
  ["/workspace/two-sum", "/problems/two-sum", ""],
  ["/workspace/two-sum?set=blind-75", "/problems/two-sum", "?set=blind-75"],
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

/* The nightlies' `#/home` and `#/practice` were never in a release: they are no screen now. */
test.each(["/home", "/practice", "/practice/two-sum"])("%s is no screen", (from) => {
  const { router } = open(from);
  expect(router.state.location.pathname).toBe(from);
  expect(heading()).toBe("No such screen");
});

test("a wiki page's section is kept on the way to its lesson, and its subject is lit there", async () => {
  const { router } = open("/wiki/two-pointers#traps");
  expect(await screen.findByRole("heading", { level: 1, name: "Two Pointers" })).toBeTruthy();
  expect(router.state.location.pathname).toBe("/learn/two-pointers");
  expect(router.state.location.hash).toBe("#traps");
  // The lesson's breadcrumb says Algorithms too, so the sidebar's link is the one in the main navigation.
  const side = within(screen.getByRole("navigation", { name: "Main" }));
  expect(side.getByRole("link", { name: "Algorithms" }).getAttribute("aria-current")).toBe("page");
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
