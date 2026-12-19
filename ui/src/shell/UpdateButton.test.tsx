/** The update's compact button at the right end of a problem's bar, and its notes popover. */
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import fc from "fast-check";
import { createMemoryRouter } from "react-router";
import { afterEach, describe, expect, test, vi } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
import { routes } from "../routes";
import { fakeBridge, release } from "../test/updates";
import type { RestartResult, UpdateState } from "./desktop";
import { NOTE_MS, shownPercent, UpdateButton } from "./UpdateButton";
import { LEAVE_MS } from "./UpdateNotes";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const V = "0.8.0";
const found = release(V);
const available: UpdateState = { kind: "available", ...found };
const downloading = (percent: number): UpdateState => ({
  kind: "downloading",
  ...found,
  percent,
  transferred: 0,
  total: 0,
});
const ready: UpdateState = { kind: "ready", ...found };
const installing: UpdateState = { kind: "installing", ...found };

/** Renders the button and lets the shell's first answer arrive. */
async function show(first: UpdateState) {
  const shell = fakeBridge(first);
  const view = render(<UpdateButton />);
  await act(async () => {});
  return { ...shell, ...view };
}

const click = (name: string | RegExp) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });

const note = () => screen.getByRole("status").textContent;
const notes = () => screen.queryByRole("region", { name: `What's new in ${V}` });

/** A problem's bar, whose last item the button is. */
function barAt(path: string) {
  const api = createApi({ baseUrl: "http://mock", fetch: createMockApi().fetch });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const { container } = render(<App api={api} router={router} />);
  const bar = container.querySelector(".mc-app-bar-end");
  if (!bar) throw new Error("no bar end");
  return bar;
}

describe("where it is", () => {
  test("the last item of a problem's bar", async () => {
    fakeBridge(ready);
    const bar = barAt("/problems/two-sum");
    await act(async () => {});
    const button = screen.getByRole("button", { name: "Restart" });
    expect(bar.lastElementChild?.contains(button)).toBe(true);
  });

  test("not without a bridge, as in a browser, Docker and the mock API", async () => {
    const bar = barAt("/problems/two-sum");
    await act(async () => {});
    expect(bar.querySelector(".mc-update")).toBeNull();
  });

  test("not with a bridge of another version", async () => {
    const { updates } = fakeBridge(ready);
    vi.stubGlobal("morecodeDesktop", { version: 3, appVersion: "0.7.0", updates });
    const { container } = render(<UpdateButton />);
    await act(async () => {});
    expect(container.innerHTML).toBe("");
    expect(updates.state).not.toHaveBeenCalled();
  });
});

test.each<UpdateState>([
  { kind: "unsupported", reason: "pkexec is not installed" },
  { kind: "disabled" },
  { kind: "idle", checkedAt: null },
  { kind: "checking" },
])("renders nothing when $kind", async (state) => {
  const { container } = await show(state);
  expect(container.innerHTML).toBe("");
});

test("available: Update X with a dot, and a click downloads", async () => {
  const { updates, container } = await show(available);
  const button = screen.getByRole("button", { name: "Update 0.8.0" });
  expect(button.title).toBe("Download MoreCode 0.8.0");
  expect(container.querySelector(".mc-update-dot")).not.toBeNull();
  // Nothing downloads until the button is pressed.
  expect(updates.download).not.toHaveBeenCalled();
  await click("Update 0.8.0");
  expect(updates.download).toHaveBeenCalledTimes(1);
});

test("downloading: the percentage over a filling background, following the shell", async () => {
  const { tell } = await show(downloading(12.7));
  const ring = () => screen.getByRole("button", { name: /^Downloading/ });
  expect(ring().getAttribute("aria-label")).toBe("Downloading MoreCode 0.8.0: 12%");
  expect(ring().title).toBe("Downloading MoreCode 0.8.0: 12%");
  expect(ring().getAttribute("aria-disabled")).toBe("true");
  expect(ring().querySelector<HTMLElement>(".mc-update-fill")?.style.width).toBe("12%");
  expect(ring().querySelector(".mc-update-ring")).not.toBeNull();
  expect(ring().textContent).toBe("12%");
  // There is nothing to press while it downloads.
  fireEvent.click(ring());
  tell(downloading(80));
  expect(screen.getByRole("button", { name: /^Downloading/ }).textContent).toBe("80%");
});

test("the shown percentage is a whole number from 0 to 100, and 100 only when it is", () => {
  fc.assert(
    fc.property(fc.double(), (percent) => {
      const shown = shownPercent(percent);
      expect(Number.isInteger(shown) && shown >= 0 && shown <= 100).toBe(true);
      if (shown === 100) expect(percent).toBeGreaterThanOrEqual(100);
    }),
  );
});

test("ready: Restart asks the shell to restart", async () => {
  const { updates } = await show(ready);
  const button = screen.getByRole("button", { name: "Restart" });
  expect(button.title).toBe("Restart to update to MoreCode 0.8.0");
  await click("Restart");
  expect(updates.restart).toHaveBeenCalledTimes(1);
  expect(note()).toBe("");
});

test.each([
  ["busy", "2 runs are queued", "A run is going: restart when it ends"],
  ["cancelled", "dismissed", "Update cancelled"],
  ["failed", "The new file is gone", "The new file is gone"],
] as const)("ready: a %s restart says why for a few seconds", async (reason, message, said) => {
  const { updates } = await show(ready);
  updates.restart.mockResolvedValue({ ok: false, reason, message });
  vi.useFakeTimers();
  await click("Restart");
  expect(note()).toBe(said);
  act(() => vi.advanceTimersByTime(NOTE_MS - 1));
  expect(note()).toBe(said);
  act(() => vi.advanceTimersByTime(1));
  expect(note()).toBe("");
  // The button stays, and can be pressed again.
  await click("Restart");
  expect(updates.restart).toHaveBeenCalledTimes(2);
  expect(note()).toBe(said);
});

test("the answer survives the trip through installing, in either order", async () => {
  const { updates, tell } = await show(ready);
  let answer: (result: RestartResult) => void = () => {};
  updates.restart.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
  const cancelled: RestartResult = { ok: false, reason: "cancelled", message: "dismissed" };

  await click("Restart");
  tell(installing);
  tell(ready);
  await act(async () => answer(cancelled));
  expect(note()).toBe("Update cancelled");

  await click("Restart");
  tell(installing);
  await act(async () => answer(cancelled));
  expect(note()).toBe("");
  tell(ready);
  expect(note()).toBe("Update cancelled");
});

test("a double click asks for one restart", async () => {
  const { updates } = await show(ready);
  updates.restart.mockImplementation(() => new Promise(() => {}));
  await click("Restart");
  await click("Restart");
  expect(updates.restart).toHaveBeenCalledTimes(1);
});

test("a restart the bridge cannot answer is said, and can be tried again", async () => {
  const { updates } = await show(ready);
  updates.restart.mockRejectedValueOnce(new Error("no handler"));
  await click("Restart");
  expect(note()).toBe("Could not restart to update");
  await click("Restart");
  expect(updates.restart).toHaveBeenCalledTimes(2);
});

test("installing: Installing…, disabled", async () => {
  const { updates } = await show(installing);
  const button = screen.getByRole<HTMLButtonElement>("button", { name: "Installing…" });
  expect(button.disabled).toBe(true);
  expect(button.title).toBe("Installing MoreCode 0.8.0…");
  fireEvent.click(button);
  expect(updates.restart).not.toHaveBeenCalled();
});

test.each(["download", "install"] as const)(
  "a failed %s: the message, its full text in the tooltip, and Retry",
  async (stage) => {
    const message = "Could not get permission to install";
    const { updates, tell, container } = await show({
      kind: "error",
      ...found,
      stage,
      message,
    });
    expect(note()).toBe(message);
    expect(container.querySelector(".mc-update-note .lucide-triangle-alert")).not.toBeNull();
    expect(screen.getByRole("button").title).toBe(
      `MoreCode 0.8.0 did not ${stage}: ${message}. Retry`,
    );
    expect(screen.queryByRole("link", { name: "Release page" })).toBeNull();

    await click("Retry");
    expect(updates.retry).toHaveBeenCalledTimes(1);
    tell(ready);
    expect(note()).toBe("");
    screen.getByRole("button", { name: "Restart" });
  },
);

test("an install error with a release page offers it as a link outside the app", async () => {
  const page = "https://github.com/anydagorg/morecode/releases/tag/v0.8.0";
  const { updates, tell, container } = await show({
    kind: "error",
    ...found,
    stage: "install",
    message: "Could not get permission to install",
    releasePage: page,
  });
  const link = screen.getByRole<HTMLAnchorElement>("link", { name: "Release page" });
  expect(link.href).toBe(page);
  expect(link.target).toBe("_blank");
  expect(link.rel).toBe("noreferrer");
  // The message is what the note cuts; the link sits outside it and stays in reach.
  expect(container.querySelector(".mc-update-note")?.contains(link)).toBe(false);
  link.focus();
  expect(document.activeElement).toBe(link);

  await click("Retry");
  expect(updates.retry).toHaveBeenCalledTimes(1);
  tell(ready);
  expect(screen.queryByRole("link", { name: "Release page" })).toBeNull();
});

test("a refused retry leaves the error, to be tried again", async () => {
  const { updates } = await show({
    kind: "error",
    ...found,
    stage: "download",
    message: "The checksum does not match",
  });
  updates.retry.mockRejectedValueOnce(new Error("no handler"));
  await click("Retry");
  await click("Retry");
  expect(updates.retry).toHaveBeenCalledTimes(2);
  expect(note()).toBe("The checksum does not match");
});

describe("the notes", () => {
  test("hovering the button shows them, below, and leaving closes them", async () => {
    const { container } = await show(available);
    const holder = container.querySelector(".mc-update") as HTMLElement;
    expect(notes()).toBeNull();
    vi.useFakeTimers();
    fireEvent.mouseEnter(holder);
    const region = notes();
    expect(region).not.toBeNull();
    expect(region?.dataset.placement).toBe("below");
    const shown = within(region as HTMLElement);
    shown.getByRole("heading", { name: "What's new in 0.8.0" });
    shown.getByText("Released 19 December · 91 MB");
    shown.getByText("Features");
    fireEvent.mouseLeave(holder);
    act(() => vi.advanceTimersByTime(LEAVE_MS - 1));
    expect(notes()).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(notes()).toBeNull();
  });

  test("focus shows them, and the popover's link is in the tab order", async () => {
    const { container } = await show(available);
    const button = screen.getByRole("button", { name: "Update 0.8.0" });
    act(() => button.focus());
    expect(notes()).not.toBeNull();
    const order = [...container.querySelectorAll<HTMLElement>("button, a[href]")].map(
      (each) => each.textContent,
    );
    expect(order).toEqual(["Update 0.8.0", "All the notes on the release page"]);
    const link = screen.getByRole("link", { name: "All the notes on the release page" });
    act(() => link.focus());
    expect(notes()).not.toBeNull();
    act(() => link.blur());
    expect(notes()).toBeNull();
  });

  test("Escape closes them, and gives the focus back to the button", async () => {
    await show(available);
    const button = screen.getByRole("button", { name: "Update 0.8.0" });
    act(() => button.focus());
    const link = screen.getByRole("link", { name: "All the notes on the release page" });
    act(() => link.focus());
    fireEvent.keyDown(link, { key: "Escape" });
    expect(notes()).toBeNull();
    expect(document.activeElement).toBe(button);
  });
});

test("a change that arrives before the first answer is not overwritten by it", async () => {
  const shell = fakeBridge({ kind: "idle", checkedAt: null });
  render(<UpdateButton />);
  shell.tell(ready);
  await act(async () => {});
  screen.getByRole("button", { name: "Restart" });
});

test("a shell that cannot say its state shows nothing until it tells a change", async () => {
  const shell = fakeBridge(ready);
  shell.updates.state.mockRejectedValue(new Error("no handler"));
  const { container } = render(<UpdateButton />);
  await act(async () => {});
  expect(container.innerHTML).toBe("");
  shell.tell(ready);
  screen.getByRole("button", { name: "Restart" });
});

test("stops listening when it leaves the page", async () => {
  const { listeners, unmount } = await show(ready);
  expect(listeners.size).toBe(1);
  unmount();
  expect(listeners.size).toBe(0);
});
