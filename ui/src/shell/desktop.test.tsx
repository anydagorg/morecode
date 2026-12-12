import { render, screen } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
import { routes } from "../routes";
import { type DesktopBridge, useDesktop } from "./desktop";

afterEach(() => vi.unstubAllGlobals());

test("there is no bridge in a browser or with the mock API, and the app renders", () => {
  const api = createApi({ baseUrl: "http://mock", fetch: createMockApi().fetch });
  render(<App api={api} router={createMemoryRouter(routes)} />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Problems");
  expect(window.morecodeDesktop).toBeUndefined();
  expect(useDesktop()).toBeNull();
});

test("gives the shell's bridge only in the version this UI knows", () => {
  const bridge = { version: 1, appVersion: "9.8.7" } as DesktopBridge;
  vi.stubGlobal("morecodeDesktop", bridge);
  expect(useDesktop()).toBe(bridge);
  vi.stubGlobal("morecodeDesktop", { ...bridge, version: 2 });
  expect(useDesktop()).toBeNull();
});
