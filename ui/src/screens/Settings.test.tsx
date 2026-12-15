import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, json, refuse } from "../api/mock";
import { routes } from "../routes";
import { formatMb } from "./Settings";

function open(mock = createMockApi()) {
  // The machine is answered late, as on a busy machine, so every test waits for the screen's data.
  mock.on("GET /api/machine", async () => {
    await new Promise((done) => setTimeout(done, 30));
    return json(mock.data.machine);
  });
  const router = createMemoryRouter(routes, { initialEntries: ["/settings"] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  return mock;
}

/**
 * Waits for the loaded screen. The title is on the loading screen too, so it proves nothing: the
 * heading of a section that only exists once the machine has answered does.
 */
const loaded = () => screen.findByRole("heading", { level: 2, name: "This machine" });

const slider = (name: string) => screen.getByRole<HTMLInputElement>("slider", { name });
const theme = () => document.documentElement.dataset.theme;

test("picking a theme applies it and saves it", async () => {
  const mock = open();
  await loaded();
  fireEvent.click(screen.getByRole("radio", { name: /^Paper dark/ }));
  await waitFor(() => expect(mock.data.settings.theme).toBe("paper-dark"));
  expect(theme()).toBe("paper-dark");
});

test("the text sizes apply at once, are saved, and go back to the defaults", async () => {
  const mock = open();
  await loaded();
  const size = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
  const back = size("Back to the default sizes");
  expect(back.disabled).toBe(true);
  expect(size("100%").getAttribute("aria-pressed")).toBe("true");

  fireEvent.click(size("125%"));
  expect(size("125%").getAttribute("aria-pressed")).toBe("true");
  expect(document.documentElement.style.getPropertyValue("--mc-text-scale")).toBe("1.25");
  fireEvent.change(slider("Code"), { target: { value: "20" } });
  await waitFor(() => expect(mock.data.settings.code_size_px).toBe(20));
  expect(mock.data.settings.app_text_percent).toBe(125);

  fireEvent.click(back);
  expect(slider("Code").value).toBe("13");
  await waitFor(() => expect(mock.data.settings.app_text_percent).toBe(100));
  expect(mock.data.settings.code_size_px).toBe(13);
});

test("a text size the server does not take says so", async () => {
  const mock = open();
  mock.on("PATCH /api/settings", () => refuse(422, "invalid_code_size_px", "Not that size."));
  await loaded();
  fireEvent.click(screen.getByRole("button", { name: /^Larger code/ }));
  expect((await screen.findByRole("alert")).textContent).toContain("Not that size.");
  expect(slider("Code").value).toBe("14");
});

test("a theme the server refuses goes back to the one before", async () => {
  const mock = open();
  mock.on("PATCH /api/settings", () => refuse(422, "invalid_theme", "No such theme."));
  await loaded();
  const before = theme();
  fireEvent.click(screen.getByRole("radio", { name: /^Paper dark/ }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  await waitFor(() => expect(theme()).toBe(before));
  expect(mock.data.settings.theme).toBe("system");
});

test("the machine's sandbox and load are shown", async () => {
  open();
  await loaded();
  expect(screen.getByText("Full: every layer is on.")).toBeTruthy();
  expect(screen.getByText("bubblewrap")).toBeTruthy();
  expect(screen.getByText("0 running, 0 waiting, 0 MB reserved")).toBeTruthy();
});

test("there are no run limits to set, and no speed to measure", async () => {
  open();
  await loaded();
  expect(screen.queryByRole("heading", { name: "Limits" })).toBeNull();
  expect(screen.queryByRole("slider", { name: /workers|memory/i })).toBeNull();
  expect(screen.queryByText("Speed")).toBeNull();
  expect(screen.getByText("16.0 GB")).toBeTruthy();
});

test("formats memory", () => {
  expect(formatMb(512)).toBe("512 MB");
  expect(formatMb(2048)).toBe("2.0 GB");
});
