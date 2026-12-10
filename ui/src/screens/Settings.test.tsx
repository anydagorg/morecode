import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import fc from "fast-check";
import { createMemoryRouter } from "react-router";
import { describe, expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, refuse } from "../api/mock";
import { routes } from "../routes";
import { formatMb, perRun } from "./Settings";

function open(mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: ["/settings"] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  return mock;
}

const slider = (name: string) => screen.getByRole<HTMLInputElement>("slider", { name });
const save = () => screen.getByRole<HTMLButtonElement>("button", { name: "Save limits" });
const theme = () => document.documentElement.dataset.theme;

test("the sliders stop at the machine's limits", async () => {
  open();
  await screen.findByRole("heading", { level: 1, name: "Settings" });
  expect(slider("Workers").max).toBe("8");
  expect(slider("Workers").min).toBe("1");
  expect(slider("Memory budget").min).toBe("256");
  expect(slider("Memory budget").max).toBe("12288");
  expect(screen.getByText("Up to 4 runs at once, 512 MB each.")).toBeTruthy();
});

test("the sentence follows the sliders, and save stays off until something changed", async () => {
  open();
  await screen.findByRole("heading", { level: 1, name: "Settings" });
  expect(save().disabled).toBe(true);
  fireEvent.change(slider("Workers"), { target: { value: "2" } });
  expect(screen.getByText("Up to 2 runs at once, 1.0 GB each.")).toBeTruthy();
  expect(save().disabled).toBe(false);
});

test("saves only the limits that changed, and shows the server's answer", async () => {
  const mock = open();
  await screen.findByRole("heading", { level: 1, name: "Settings" });
  fireEvent.change(slider("Workers"), { target: { value: "6" } });
  fireEvent.click(save());
  await waitFor(() => expect(mock.data.settings.workers).toBe(6));
  expect(mock.data.settings.memory_budget_mb).toBe(2048);
  await waitFor(() => expect(save().disabled).toBe(true));
});

test("a refusal from the API is shown inline, and nothing is saved", async () => {
  const mock = open();
  mock.on("PATCH /api/settings", () =>
    refuse(422, "invalid_workers", "Workers must be from 1 to the 8 cores here."),
  );
  await screen.findByRole("heading", { level: 1, name: "Settings" });
  fireEvent.change(slider("Workers"), { target: { value: "8" } });
  fireEvent.click(save());
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toContain("Workers must be from 1 to the 8 cores");
  expect(mock.data.settings.workers).toBe(4);
});

test("picking a theme applies it and saves it", async () => {
  const mock = open();
  await screen.findByRole("heading", { level: 1, name: "Settings" });
  fireEvent.click(screen.getByRole("radio", { name: /^Paper dark/ }));
  await waitFor(() => expect(mock.data.settings.theme).toBe("paper-dark"));
  expect(theme()).toBe("paper-dark");
});

test("a theme the server refuses goes back to the one before", async () => {
  const mock = open();
  mock.on("PATCH /api/settings", () => refuse(422, "invalid_theme", "No such theme."));
  await screen.findByRole("heading", { level: 1, name: "Settings" });
  const before = theme();
  fireEvent.click(screen.getByRole("radio", { name: /^Paper dark/ }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  await waitFor(() => expect(theme()).toBe(before));
  expect(mock.data.settings.theme).toBe("system");
});

test("the machine's sandbox and load are shown, and recalibration waits for the server", async () => {
  open();
  await screen.findByRole("heading", { level: 1, name: "Settings" });
  expect(screen.getByText("Full: every layer is on.")).toBeTruthy();
  expect(screen.getByText("bubblewrap")).toBeTruthy();
  expect(screen.getByText("0 running, 0 waiting, 0 MB reserved")).toBeTruthy();
  const recalibrate = screen.getByRole<HTMLButtonElement>("button", { name: "Recalibrate" });
  expect(recalibrate.disabled).toBe(true);
});

test("formats memory, and a budget of no workers shares out nothing", () => {
  expect(formatMb(512)).toBe("512 MB");
  expect(formatMb(2048)).toBe("2.0 GB");
  expect(perRun(2048, 0)).toBe(0);
});

describe("the limits sentence", () => {
  test("no run takes more than the budget shares out", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1 << 20 }),
        fc.integer({ min: 1, max: 64 }),
        (budget, workers) => {
          expect(perRun(budget, workers) * workers).toBeLessThanOrEqual(budget);
        },
      ),
    );
  });
});
