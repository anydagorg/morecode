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

test("opens on Home, under the top bar", () => {
  const { router } = open();
  expect(screen.getByText("MoreCode")).toBeTruthy();
  expect(heading()).toBe("Home");
  expect(router.state.location.pathname).toBe("/home");
  const current = screen.getByRole("link", { current: "page" });
  expect(current.textContent).toBe("Home");
});

test("navigates between the screens, and has no Workspace tab", () => {
  const { router } = open();
  const nav = screen.getByRole("navigation", { name: "Main" });
  expect(
    within(nav)
      .getAllByRole("link")
      .map((link) => link.textContent),
  ).toEqual(["Home", "Problems", "Roadmap", "Progress", "Wiki"]);
  expect(screen.queryByRole("link", { name: "Workspace" })).toBeNull();
  for (const name of ["Roadmap", "Progress", "Wiki", "Problems", "Home"]) {
    fireEvent.click(screen.getByRole("link", { name }));
    expect(router.state.location.pathname).toBe(`/${name.toLowerCase()}`);
    expect(heading()).toBe(name);
  }
});

test("a problem opens under Problems, and says so for an unknown screen", async () => {
  const { router } = open("/problems/two-sum");
  expect(await screen.findByRole("heading", { level: 1, name: "Two Sum" })).toBeTruthy();
  const current = screen.getByRole("link", { current: "page" });
  expect(current.textContent).toBe("Problems");
  await act(() => router.navigate("/nowhere"));
  expect(heading()).toBe("No such screen");
});

test("an old workspace address opens the problem", async () => {
  const { router } = open("/workspace/two-sum");
  expect(await screen.findByRole("heading", { level: 1, name: "Two Sum" })).toBeTruthy();
  expect(router.state.location.pathname).toBe("/problems/two-sum");
  expect(router.state.historyAction).toBe("REPLACE");
});

test("the old workspace address without a problem opens the list", async () => {
  const { router } = open("/workspace");
  await screen.findByRole("table");
  expect(router.state.location.pathname).toBe("/problems");
  expect(router.state.historyAction).toBe("REPLACE");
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
  expect(heading()).toBe("Home");
});

test("a screen that throws leaves the top bar, and navigating away recovers", () => {
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  const [shell, ...rest] = routes;
  if (!shell) throw new Error("no shell route");
  const table = [
    { ...shell, children: [{ path: "broken", element: <Broken /> }, ...(shell.children ?? [])] },
    ...rest,
  ] as RouteObject[];
  open("/broken", createMockApi(), table);
  expect(screen.getByRole("alert").textContent).toContain("the screen broke");
  fireEvent.click(screen.getByRole("link", { name: "Roadmap" }));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(heading()).toBe("Roadmap");
  quiet.mockRestore();
});
