import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
 * menu, which only exists once the machine has answered, does.
 */
const loaded = () => screen.findByRole("navigation", { name: "Settings sections" });
/** Shows a section of the menu. */
async function show(name: string) {
  const menu = await loaded();
  fireEvent.click(within(menu).getByRole("button", { name: new RegExp(`^${name}`) }));
  return screen.getByRole("heading", { level: 2, name });
}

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
  await show("This machine");
  expect(screen.getByText("Full")).toBeTruthy();
  expect(screen.getByText("Every layer is on.")).toBeTruthy();
  expect(screen.getByText("bubblewrap")).toBeTruthy();
  expect(screen.getByText("0 running, 0 waiting, 0 MB reserved")).toBeTruthy();
});

test("there are no run limits to set, and no speed to measure", async () => {
  open();
  await show("This machine");
  expect(screen.queryByRole("heading", { name: "Limits" })).toBeNull();
  expect(screen.queryByRole("slider", { name: /workers|memory/i })).toBeNull();
  expect(screen.queryByText("Speed")).toBeNull();
  expect(screen.getByText("16.0 GB")).toBeTruthy();
});

test("the menu shows one section at a time, and opens at Appearance", async () => {
  open();
  const menu = await loaded();
  const items = within(menu).getAllByRole("button");
  // Updates is the desktop app's: there is no bridge here.
  expect(items.map((item) => item.querySelector("span")?.textContent)).toEqual([
    "Appearance",
    "Practice",
    "Agents",
    "This machine",
  ]);
  expect(items[0]?.getAttribute("aria-current")).toBe("true");
  expect(screen.getByRole("heading", { level: 2, name: "Theme" })).toBeTruthy();
  expect(screen.getByRole("heading", { level: 2, name: "Text size" })).toBeTruthy();
  expect(screen.queryByRole("heading", { level: 2, name: "This machine" })).toBeNull();

  await show("Practice");
  expect(
    within(menu)
      .getByRole("button", { name: /^Practice/ })
      .getAttribute("aria-current"),
  ).toBe("true");
  expect(items[0]?.getAttribute("aria-current")).toBeNull();
  expect(screen.queryByRole("heading", { level: 2, name: "Theme" })).toBeNull();
  expect(
    screen.getByRole("switch", { name: "Hide topics until a problem is solved" }),
  ).toBeTruthy();
});

test("each theme shows a picture of itself in its own colours", async () => {
  open();
  await loaded();
  const card = (value: string) =>
    screen
      .getAllByRole("radio")
      .find((radio) => radio.getAttribute("value") === value)
      ?.closest("label");
  const half = (value: string) =>
    [...(card(value)?.querySelectorAll<HTMLElement>(".mc-look-half") ?? [])].map((one) =>
      one.style.getPropertyValue("--look-ground"),
    );
  const paper = half("paper");
  const dark = half("paper-dark");
  expect(paper).toHaveLength(1);
  expect(dark).toHaveLength(1);
  expect(paper[0]).not.toBe(dark[0]);
  // Following the system shows both.
  expect(half("system")).toEqual([paper[0], dark[0]]);
});

test("formats memory", () => {
  expect(formatMb(512)).toBe("512 MB");
  expect(formatMb(2048)).toBe("2.0 GB");
});
