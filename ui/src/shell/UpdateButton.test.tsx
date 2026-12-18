import { act, fireEvent, render, screen } from "@testing-library/react";
import fc from "fast-check";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
import { routes } from "../routes";
import type { DesktopBridge, RestartResult, UpdateState } from "./desktop";
import { NOTE_MS, shownPercent, UpdateButton } from "./UpdateButton";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const VERSION = "0.2.1";
const ready: UpdateState = { kind: "ready", version: VERSION };

/** The shell's side of the bridge: it holds a state and tells whoever listens. */
function fakeBridge(first: UpdateState) {
  const listeners = new Set<(state: UpdateState) => void>();
  const updates = {
    state: vi.fn(() => Promise.resolve(first)),
    onState: vi.fn((listener: (state: UpdateState) => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    }),
    check: vi.fn(),
    retry: vi.fn(() => Promise.resolve()),
    restart: vi.fn((): Promise<RestartResult> => Promise.resolve({ ok: true })),
    settings: vi.fn(),
    setSettings: vi.fn(),
  };
  const bridge: DesktopBridge = {
    version: 3,
    appVersion: "0.2.0",
    data: { saveBackup: vi.fn(async () => ({ ok: false as const, reason: "cancelled" as const })) },
    updates,
  };
  vi.stubGlobal("morecodeDesktop", bridge);
  const tell = (state: UpdateState) =>
    act(() => {
      for (const listener of listeners) listener(state);
    });
  return { updates, listeners, tell };
}

/** Renders the button and lets the shell's first answer arrive. */
async function show(first: UpdateState) {
  const shell = fakeBridge(first);
  const view = render(<UpdateButton />);
  await act(async () => {});
  return { ...shell, ...view };
}

const click = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });

const note = () => screen.getByRole("status").textContent;

/** The foot of the sidebar, or a problem's bar, of the app at `path`. */
function barAt(path: string, selector: string) {
  const api = createApi({ baseUrl: "http://mock", fetch: createMockApi().fetch });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const { container } = render(<App api={api} router={router} />);
  const bar = container.querySelector(selector);
  if (!bar) throw new Error(`no ${selector}`);
  return bar;
}

test("is at the foot of the sidebar, above Settings", async () => {
  fakeBridge(ready);
  const foot = barAt("/today", ".mc-side-foot");
  await act(async () => {});
  const button = screen.getByRole("button", { name: "Restart to update" });
  expect(foot.firstElementChild?.contains(button)).toBe(true);
  expect(foot.lastElementChild?.getAttribute("title")).toBe("Settings");
});

test("is the last item of a problem's bar", async () => {
  fakeBridge(ready);
  const bar = barAt("/problems/two-sum", ".mc-app-bar-end");
  await act(async () => {});
  const button = screen.getByRole("button", { name: "Restart to update" });
  expect(bar.lastElementChild?.contains(button)).toBe(true);
});

test("without a bridge there is no button", async () => {
  const foot = barAt("/today", ".mc-side-foot");
  await act(async () => {});
  expect(foot.querySelector(".mc-update")).toBeNull();
});

test("a bridge of another version is not used", async () => {
  const { updates } = fakeBridge(ready);
  vi.stubGlobal("morecodeDesktop", { version: 1, appVersion: "9.0.0", updates });
  const { container } = render(<UpdateButton />);
  await act(async () => {});
  expect(container.innerHTML).toBe("");
  expect(updates.onState).not.toHaveBeenCalled();
  expect(updates.state).not.toHaveBeenCalled();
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

test("available: a dot on the icon, and the version in the name and the tooltip", async () => {
  const { container, updates } = await show({ kind: "available", version: VERSION });
  const button = screen.getByRole("button", { name: "MoreCode 0.2.1 is downloading" });
  expect(button.title).toBe("MoreCode 0.2.1 is downloading");
  expect(container.querySelector(".mc-update-dot")).not.toBeNull();
  // The download starts by itself: a click asks the shell for nothing.
  expect(button.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(button);
  expect(updates.restart).not.toHaveBeenCalled();
  expect(updates.retry).not.toHaveBeenCalled();
  expect(updates.check).not.toHaveBeenCalled();
});

test("downloading: a ring filled to the percentage, which follows the shell", async () => {
  const downloading = (percent: number): UpdateState => ({
    kind: "downloading",
    version: VERSION,
    percent,
  });
  const { container, tell } = await show(downloading(12.7));
  const offset = () =>
    container.querySelector(".mc-update-ring-fill")?.getAttribute("stroke-dashoffset");
  const button = screen.getByRole("button", { name: "MoreCode 0.2.1 is downloading: 12%" });
  expect(button.title).toBe("MoreCode 0.2.1 is downloading: 12%");
  expect(offset()).toBe("88");
  expect(container.querySelector(".mc-update-dot")).toBeNull();

  tell(downloading(80));
  screen.getByRole("button", { name: "MoreCode 0.2.1 is downloading: 80%" });
  expect(offset()).toBe("20");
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

test("ready: Restart to update asks the shell to restart", async () => {
  const { updates } = await show(ready);
  expect(screen.getByRole("button").title).toBe("Restart to update to MoreCode 0.2.1");
  await click("Restart to update");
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
  await click("Restart to update");
  expect(note()).toBe(said);
  act(() => vi.advanceTimersByTime(NOTE_MS - 1));
  expect(note()).toBe(said);
  act(() => vi.advanceTimersByTime(1));
  expect(note()).toBe("");
  // The button stays, and can be pressed again.
  await click("Restart to update");
  expect(updates.restart).toHaveBeenCalledTimes(2);
  expect(note()).toBe(said);
});

test("the answer survives the trip through installing, in either order", async () => {
  const { updates, tell } = await show(ready);
  let answer: (result: RestartResult) => void = () => {};
  updates.restart.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
  const cancelled: RestartResult = { ok: false, reason: "cancelled", message: "dismissed" };

  await click("Restart to update");
  tell({ kind: "installing", version: VERSION });
  tell(ready);
  await act(async () => answer(cancelled));
  expect(note()).toBe("Update cancelled");

  await click("Restart to update");
  tell({ kind: "installing", version: VERSION });
  await act(async () => answer(cancelled));
  expect(note()).toBe("");
  tell(ready);
  expect(note()).toBe("Update cancelled");
});

test("a double click asks for one restart", async () => {
  const { updates } = await show(ready);
  updates.restart.mockImplementation(() => new Promise(() => {}));
  await click("Restart to update");
  await click("Restart to update");
  expect(updates.restart).toHaveBeenCalledTimes(1);
});

test("a restart the bridge cannot answer is said, and can be tried again", async () => {
  const { updates } = await show(ready);
  updates.restart.mockRejectedValueOnce(new Error("no handler"));
  await click("Restart to update");
  expect(note()).toBe("Could not restart to update");
  await click("Restart to update");
  expect(updates.restart).toHaveBeenCalledTimes(2);
});

test("installing: disabled", async () => {
  const { updates } = await show({ kind: "installing", version: VERSION });
  const button = screen.getByRole<HTMLButtonElement>("button", { name: "Installing…" });
  expect(button.disabled).toBe(true);
  expect(button.title).toBe("Installing MoreCode 0.2.1…");
  fireEvent.click(button);
  expect(updates.restart).not.toHaveBeenCalled();
});

test.each(["download", "install"] as const)(
  "a failed %s: the message, its full text in the tooltip, and Retry",
  async (stage) => {
    const message = "Could not get permission to install";
    const { updates, tell, container } = await show({
      kind: "error",
      version: VERSION,
      stage,
      message,
    });
    const full = `MoreCode 0.2.1 did not ${stage}: ${message}`;
    expect(note()).toBe(message);
    expect(screen.getByRole("status").title).toBe(full);
    expect(container.querySelector(".mc-update-note .lucide-triangle-alert")).not.toBeNull();
    expect(screen.getByRole("button").title).toBe(`${full}. Retry`);
    expect(screen.queryByRole("link", { name: "Release page" })).toBeNull();

    await click("Retry");
    expect(updates.retry).toHaveBeenCalledTimes(1);
    tell(ready);
    expect(note()).toBe("");
    screen.getByRole("button", { name: "Restart to update" });
  },
);

test("an install error with a release page offers it as a link outside the app", async () => {
  const page = "https://github.com/anydagorg/morecode/releases/tag/v0.2.1";
  const { updates, tell, container } = await show({
    kind: "error",
    version: VERSION,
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
    version: VERSION,
    stage: "download",
    message: "The checksum does not match",
  });
  updates.retry.mockRejectedValueOnce(new Error("no handler"));
  await click("Retry");
  await click("Retry");
  expect(updates.retry).toHaveBeenCalledTimes(2);
  expect(note()).toBe("The checksum does not match");
});

test("a change that arrives before the first answer is not overwritten by it", async () => {
  const shell = fakeBridge({ kind: "idle", checkedAt: null });
  render(<UpdateButton />);
  shell.tell(ready);
  await act(async () => {});
  screen.getByRole("button", { name: "Restart to update" });
});

test("a shell that cannot say its state shows nothing until it tells a change", async () => {
  const shell = fakeBridge(ready);
  shell.updates.state.mockRejectedValue(new Error("no handler"));
  const { container } = render(<UpdateButton />);
  await act(async () => {});
  expect(container.innerHTML).toBe("");
  shell.tell(ready);
  screen.getByRole("button", { name: "Restart to update" });
});

test("stops listening when it leaves the page", async () => {
  const { listeners, unmount } = await show(ready);
  expect(listeners.size).toBe(1);
  unmount();
  expect(listeners.size).toBe(0);
});
