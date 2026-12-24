import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, describe, expect, test, vi } from "vitest";
import { App } from "../../App";
import { createApi } from "../../api/client";
import { createMockApi } from "../../api/mock";
import { routes } from "../../routes";
import type {
  CheckResult,
  DesktopBridge,
  RestartResult,
  UpdateSettings,
  UpdateState,
} from "../../shell/desktop";
import { release } from "../../test/updates";
import { Updates } from "./Updates";

const CHECKED = "2026-12-11T10:00:00.000Z";

/**
 * A fake of the shell's bridge. `push` plays a state change the shell makes by itself, as a timer
 * or a download does; `updates` holds the spies the tests read.
 */
function fakeBridge(options: { settings?: Partial<UpdateSettings>; state?: UpdateState } = {}) {
  let settings: UpdateSettings = {
    enabled: true,
    channel: "stable",
    forcedOff: false,
    ...options.settings,
  };
  let state: UpdateState = options.state ?? { kind: "idle", checkedAt: CHECKED };
  const listeners = new Set<(next: UpdateState) => void>();
  const stopped = vi.fn();
  const updates = {
    state: vi.fn(async () => state),
    onState: vi.fn((listener: (next: UpdateState) => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        stopped();
      };
    }),
    check: vi.fn(async (): Promise<CheckResult> => ({ ok: true, state })),
    download: vi.fn(async () => {}),
    retry: vi.fn(async () => {}),
    restart: vi.fn(async (): Promise<RestartResult> => ({ ok: true })),
    settings: vi.fn(async () => settings),
    setSettings: vi.fn(async (change: Partial<UpdateSettings>) => {
      settings = { ...settings, ...change };
      return settings;
    }),
  };
  const bridge: DesktopBridge = {
    version: 4,
    appVersion: "0.2.0",
    data: { saveBackup: vi.fn(async () => ({ ok: false as const, reason: "cancelled" as const })) },
    updates,
  };
  return {
    bridge,
    updates,
    stopped,
    push(next: UpdateState) {
      state = next;
      for (const listener of listeners) listener(next);
    },
  };
}

const toggle = () => screen.getByRole<HTMLInputElement>("switch", { name: "Look for updates" });
const channel = (name: "Stable" | "Nightly") =>
  screen.getByRole<HTMLInputElement>("radio", { name: new RegExp(`^${name}`) });
const checkNow = () => screen.getByRole<HTMLButtonElement>("button", { name: "Check now" });

/** The Settings screen, through the app, as a user reaches it. */
function openSettings() {
  const router = createMemoryRouter(routes, { initialEntries: ["/settings"] });
  const api = createApi({ baseUrl: "http://mock", fetch: createMockApi().fetch });
  render(<App api={api} router={router} />);
  return screen.findByText("MoreCode 0.5.0");
}

afterEach(() => vi.unstubAllGlobals());

describe("each state has its line", () => {
  const cases: [string, UpdateState, string][] = [
    [
      "unsupported",
      { kind: "unsupported", reason: "pkexec is not installed" },
      "Updates are not available for this install (pkexec is not installed).",
    ],
    ["disabled", { kind: "disabled" }, "Updates are off. MoreCode does not go online for them."],
    ["idle, checked", { kind: "idle", checkedAt: CHECKED }, "Up to date."],
    ["idle, never checked", { kind: "idle", checkedAt: null }, "Not checked yet."],
    ["checking", { kind: "checking" }, "Checking for a newer version…"],
    ["available", { kind: "available", ...release("0.3.0") }, "MoreCode 0.3.0 is available."],
    [
      "downloading",
      {
        kind: "downloading",
        ...release("0.3.0"),
        percent: 40.4,
        transferred: 36_000_000,
        total: 91_000_000,
      },
      "Downloading MoreCode 0.3.0: 40%.",
    ],
    ["ready", { kind: "ready", ...release("0.3.0") }, "MoreCode 0.3.0 is downloaded."],
    ["installing", { kind: "installing", ...release("0.3.0") }, "Installing MoreCode 0.3.0…"],
    [
      "error, download",
      { kind: "error", ...release("0.3.0"), stage: "download", message: "network down" },
      "The update to 0.3.0 could not be downloaded: network down",
    ],
    [
      "error, install",
      { kind: "error", ...release("0.3.0"), stage: "install", message: "apt-get failed" },
      "The update to 0.3.0 could not be installed: apt-get failed",
    ],
  ];

  test.each(cases)("%s", async (_name, state, text) => {
    const { bridge } = fakeBridge({ state });
    render(<Updates bridge={bridge} />);
    expect(await screen.findByText(text)).toBeTruthy();
  });
});

test("an install error with a release page links to it, and a download error does not", async () => {
  const page = "https://github.com/timscave/morecode/releases/tag/v0.2.1";
  const install = fakeBridge({
    state: {
      kind: "error",
      ...release("0.3.0"),
      stage: "install",
      message: "Could not get permission to install",
      releasePage: page,
    },
  });
  const first = render(<Updates bridge={install.bridge} />);
  const link = await screen.findByRole<HTMLAnchorElement>("link", { name: "Release page" });
  expect(link.href).toBe(page);
  expect(link.target).toBe("_blank");
  expect(link.rel).toBe("noreferrer");
  expect(screen.getByRole("status").textContent).toContain(
    "The update to 0.3.0 could not be installed: Could not get permission to install",
  );
  first.unmount();

  const download = fakeBridge({
    state: { kind: "error", ...release("0.3.0"), stage: "download", message: "network down" },
  });
  render(<Updates bridge={download.bridge} />);
  await screen.findByText("The update to 0.3.0 could not be downloaded: network down");
  expect(screen.queryByRole("link", { name: "Release page" })).toBeNull();
});

test("shows the version running, and when it last checked", async () => {
  const { bridge } = fakeBridge();
  render(<Updates bridge={bridge} />);
  await screen.findByText("Up to date.");
  expect(screen.getByText(/^Version 0\.2\.0\. Last checked /)).toBeTruthy();
  expect(screen.queryByText(/not yet/)).toBeNull();
});

test("the switch saves the change, and Check now is off once updates are off", async () => {
  const { bridge, updates } = fakeBridge();
  render(<Updates bridge={bridge} />);
  await screen.findByText("Up to date.");
  expect(toggle().checked).toBe(true);
  fireEvent.click(toggle());
  await waitFor(() => expect(toggle().checked).toBe(false));
  expect(updates.setSettings).toHaveBeenCalledWith({ enabled: false });
  // Off, there is nothing to check and no channel to choose.
  expect(screen.queryByRole("button", { name: "Check now" })).toBeNull();
  expect(screen.queryByRole("radiogroup", { name: "Channel" })).toBeNull();
});

test("the channel is saved as the radio is chosen", async () => {
  const { bridge, updates } = fakeBridge();
  render(<Updates bridge={bridge} />);
  await screen.findByText("Up to date.");
  expect(channel("Stable").checked).toBe(true);
  fireEvent.click(channel("Nightly"));
  await waitFor(() => expect(channel("Nightly").checked).toBe(true));
  expect(updates.setSettings).toHaveBeenCalledWith({ channel: "nightly" });
  expect(
    screen.getByText(
      "A build of develop each night; it can break. Going back to Stable keeps this version until a stable one is newer.",
    ),
  ).toBeTruthy();
});

test("with MORECODE_UPDATES=off the switch reads off, cannot change, and says why", async () => {
  const { bridge, updates } = fakeBridge({
    settings: { enabled: true, forcedOff: true },
    state: { kind: "disabled" },
  });
  render(<Updates bridge={bridge} />);
  await screen.findByText("Updates are off. MoreCode does not go online for them.");
  expect(toggle().checked).toBe(false);
  expect(toggle().disabled).toBe(true);
  expect(screen.getByText(/MORECODE_UPDATES=off is set/)).toBeTruthy();
  fireEvent.click(toggle());
  expect(updates.setSettings).not.toHaveBeenCalled();
});

describe("Check now", () => {
  test("up to date", async () => {
    const { bridge, updates } = fakeBridge();
    render(<Updates bridge={bridge} />);
    await screen.findByText("Up to date.");
    fireEvent.click(checkNow());
    await waitFor(() => expect(updates.check).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Up to date.")).toBeTruthy();
  });

  test("a version is found, and its download is shown", async () => {
    const { bridge, updates } = fakeBridge();
    updates.check.mockResolvedValueOnce({
      ok: true,
      state: { kind: "available", ...release("0.3.0") },
    });
    render(<Updates bridge={bridge} />);
    await screen.findByText("Up to date.");
    fireEvent.click(checkNow());
    expect(await screen.findByText("MoreCode 0.3.0 is available.")).toBeTruthy();
  });

  test("a failed check says why, and keeps the last state", async () => {
    const { bridge, updates } = fakeBridge();
    updates.check.mockResolvedValueOnce({ ok: false, message: "no network" });
    render(<Updates bridge={bridge} />);
    await screen.findByText("Up to date.");
    fireEvent.click(checkNow());
    expect(await screen.findByText("The check failed: no network")).toBeTruthy();
    await waitFor(() => expect(checkNow().disabled).toBe(false));
  });

  test("is off while updates are off, forced off or unsupported", async () => {
    const off = fakeBridge({ settings: { enabled: false }, state: { kind: "disabled" } });
    const { unmount } = render(<Updates bridge={off.bridge} />);
    await screen.findByText("Updates are off. MoreCode does not go online for them.");
    expect(screen.queryByRole("button", { name: "Check now" })).toBeNull();
    unmount();

    const unsupported = fakeBridge({ state: { kind: "unsupported", reason: "no pkexec" } });
    render(<Updates bridge={unsupported.bridge} />);
    await screen.findByText("Updates are not available for this install (no pkexec).");
    expect(checkNow().disabled).toBe(true);
  });
});

describe("the button does the next thing", () => {
  const one = release("0.3.0");
  test.each<[string, UpdateState, "download" | "restart" | "retry"]>([
    ["Download", { kind: "available", ...one }, "download"],
    ["Restart to update", { kind: "ready", ...one }, "restart"],
    ["Retry", { kind: "error", ...one, stage: "download", message: "no network" }, "retry"],
  ])("%s", async (name, state, asked) => {
    const { bridge, updates } = fakeBridge({ state });
    render(<Updates bridge={bridge} />);
    fireEvent.click(await screen.findByRole("button", { name }));
    await waitFor(() => expect(updates[asked]).toHaveBeenCalledTimes(1));
    expect(updates.check).not.toHaveBeenCalled();
  });

  test.each<[string, UpdateState]>([
    ["Checking…", { kind: "checking" }],
    ["Downloading 40%", { kind: "downloading", ...one, percent: 40.4, transferred: 4, total: 10 }],
    ["Installing…", { kind: "installing", ...one }],
  ])("%s: disabled", async (name, state) => {
    const { bridge } = fakeBridge({ state });
    render(<Updates bridge={bridge} />);
    const button = await screen.findByRole<HTMLButtonElement>("button", { name });
    expect(button.disabled).toBe(true);
  });

  test("a refused restart says why", async () => {
    const { bridge, updates } = fakeBridge({ state: { kind: "ready", ...one } });
    updates.restart.mockResolvedValue({ ok: false, reason: "busy", message: "" });
    render(<Updates bridge={bridge} />);
    fireEvent.click(await screen.findByRole("button", { name: "Restart to update" }));
    // When it was last checked is not known here, which is not "not yet".
    expect(screen.queryByText(/Last checked/)).toBeNull();
    expect(await screen.findByText("A run is going: restart when it ends")).toBeTruthy();
  });
});

test("a change the shell makes by itself shows at once", async () => {
  const { bridge, push } = fakeBridge();
  render(<Updates bridge={bridge} />);
  await screen.findByText("Up to date.");
  push({ kind: "downloading", ...release("0.3.0"), percent: 75, transferred: 0, total: 0 });
  expect(await screen.findByText("Downloading MoreCode 0.3.0: 75%.")).toBeTruthy();
});

test("a refused change is shown, and the switch keeps its value", async () => {
  const { bridge, updates } = fakeBridge();
  updates.setSettings.mockRejectedValueOnce(new Error("disk full"));
  render(<Updates bridge={bridge} />);
  await screen.findByText("Up to date.");
  fireEvent.click(toggle());
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toContain("MoreCode did not save that: disk full");
  expect(toggle().checked).toBe(true);
});

test("when the shell cannot be read, the section says so and does not crash", async () => {
  const { bridge, updates } = fakeBridge();
  updates.settings.mockRejectedValueOnce(new Error("bridge gone"));
  render(<Updates bridge={bridge} />);
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toBe("Updates could not be read: bridge gone");
});

test("leaving the screen stops listening to the shell", async () => {
  const { bridge, stopped } = fakeBridge();
  const { unmount } = render(<Updates bridge={bridge} />);
  await screen.findByText("Up to date.");
  unmount();
  expect(stopped).toHaveBeenCalledTimes(1);
});

test("the Settings screen shows the section when there is a bridge", async () => {
  vi.stubGlobal("morecodeDesktop", fakeBridge().bridge);
  await openSettings();
  expect(await screen.findByRole("switch", { name: "Look for updates" })).toBeTruthy();
  expect(screen.getByRole("heading", { level: 2, name: "Updates" })).toBeTruthy();
  expect(
    screen.getByText("Asks GitHub for a newer version. Off, MoreCode never goes online."),
  ).toBeTruthy();
});

test("with no bridge the Settings screen has no Updates section", async () => {
  await openSettings();
  expect(screen.queryByRole("heading", { level: 2, name: "Updates" })).toBeNull();
  expect(screen.queryByRole("switch", { name: "Look for updates" })).toBeNull();
  expect(screen.getByRole("heading", { level: 2, name: "Appearance" })).toBeTruthy();
});
