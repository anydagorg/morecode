/** The update at the foot of the sidebar: the line, the card in each state, the rail, the notes. */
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
import { RAIL, UpdateCard } from "./UpdateCard";
import { LEAVE_MS } from "./UpdateNotes";
import { LATEST_MS, NOTE_MS, progressOf, releasedOn } from "./updates";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const V = "0.8.0";
const found = release(V);
const available: UpdateState = { kind: "available", ...found };
const downloading = (transferred: number, total = 91_000_000): UpdateState => ({
  kind: "downloading",
  ...found,
  percent: total > 0 ? (transferred / total) * 100 : 0,
  transferred,
  total,
});
const ready: UpdateState = { kind: "ready", ...found };
const installing: UpdateState = { kind: "installing", ...found };
const idle: UpdateState = { kind: "idle", checkedAt: "2026-12-19T10:00:00Z" };

/** The window is narrow, and the sidebar a rail, or not: jsdom has no `matchMedia` of its own. */
const railIs = (rail: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: rail && query === RAIL,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

/** Renders the sidebar's update and lets the shell's first answer arrive. */
async function show(first: UpdateState) {
  const shell = fakeBridge(first);
  const view = render(<UpdateCard />);
  await act(async () => {});
  return { ...shell, ...view };
}

const click = (name: string | RegExp) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });

const notes = () => screen.queryByRole("region", { name: `What's new in ${V}` });

describe("where it is", () => {
  function sidebarAt(path: string) {
    const api = createApi({ baseUrl: "http://mock", fetch: createMockApi().fetch });
    const router = createMemoryRouter(routes, { initialEntries: [path] });
    const { container } = render(<App api={api} router={router} />);
    const foot = container.querySelector(".mc-side-foot");
    if (!foot) throw new Error("no foot");
    return foot;
  }

  test("at the foot of the sidebar, over Settings", async () => {
    fakeBridge(available);
    const foot = sidebarAt("/today");
    await act(async () => {});
    const button = screen.getByRole("button", { name: "Download" });
    expect(foot.firstElementChild?.contains(button)).toBe(true);
    expect(foot.lastElementChild?.getAttribute("title")).toBe("Settings");
  });

  test("not without a bridge, as in a browser, Docker and the mock API", async () => {
    const foot = sidebarAt("/today");
    await act(async () => {});
    expect(foot.children).toHaveLength(1);
    expect(foot.textContent).toBe("Settings");
  });

  test("not with a bridge of another version", async () => {
    const { updates } = fakeBridge(available);
    vi.stubGlobal("morecodeDesktop", { version: 3, appVersion: "0.7.0", updates });
    const { container } = render(<UpdateCard />);
    await act(async () => {});
    expect(container.innerHTML).toBe("");
    expect(updates.state).not.toHaveBeenCalled();
  });
});

describe("the line, while there is nothing to download", () => {
  test.each<UpdateState>([
    { kind: "unsupported", reason: "pkexec is not installed" },
    { kind: "disabled" },
  ])("is not there when $kind", async (state) => {
    const { container } = await show(state);
    expect(container.innerHTML).toBe("");
  });

  test("idle: Up to date · Check, which checks at once", async () => {
    const { updates, container } = await show(idle);
    expect(container.textContent).toBe("Up to date · Check");
    await click("Check");
    expect(updates.check).toHaveBeenCalledTimes(1);
  });

  test("idle, never checked: it says so", async () => {
    const { container } = await show({ kind: "idle", checkedAt: null });
    expect(container.textContent).toBe("Not checked yet · Check");
  });

  test("checking: a spinner, which reduced motion stills (shell.css), and the words", async () => {
    const { container } = await show({ kind: "checking" });
    expect(screen.getByRole("status").textContent).toBe("Checking for updates…");
    expect(container.querySelector(".lucide-loader-circle.mc-spin")).not.toBeNull();
  });

  test("a check from the card that found nothing: the latest, for 3 s, then idle", async () => {
    const { updates, tell } = await show(idle);
    updates.check.mockImplementation(async () => {
      tell({ kind: "checking" });
      tell(idle);
      return { ok: true, state: idle };
    });
    vi.useFakeTimers();
    await click("Check");
    expect(screen.getByRole("status").textContent).toBe("MoreCode 0.7.0 is the latest");
    act(() => vi.advanceTimersByTime(LATEST_MS - 1));
    expect(screen.getByRole("status").textContent).toBe("MoreCode 0.7.0 is the latest");
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByRole("status").textContent).toBe("Up to date · Check");
  });

  test("a check from the card that failed: why, for 5 s, then idle", async () => {
    const { updates } = await show(idle);
    updates.check.mockResolvedValue({ ok: false, message: "No network" });
    vi.useFakeTimers();
    await click("Check");
    expect(screen.getByRole("status").textContent).toBe("Could not check: No network");
    act(() => vi.advanceTimersByTime(NOTE_MS - 1));
    expect(screen.getByRole("status").textContent).toBe("Could not check: No network");
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByRole("status").textContent).toBe("Up to date · Check");
  });

  test("a check from the timer says nothing, whatever it finds", async () => {
    const { tell } = await show(idle);
    tell({ kind: "checking" });
    tell(idle);
    expect(screen.getByRole("status").textContent).toBe("Up to date · Check");
  });

  test("a check that finds an update shows the card", async () => {
    const { updates, tell } = await show(idle);
    updates.check.mockImplementation(async () => {
      tell(available);
      return { ok: true, state: available };
    });
    await click("Check");
    screen.getByRole("button", { name: "Download" });
    expect(screen.queryByText(/is the latest/)).toBeNull();
  });
});

describe("the card", () => {
  test("available: the version, its size, What's new, and Download, which downloads it", async () => {
    const { updates, container } = await show(available);
    expect(container.querySelector(".mc-update-card-title")?.textContent).toBe("MoreCode 0.8.0");
    expect(container.querySelector(".mc-update-card-line")?.textContent).toBe("91 MB · What's new");
    // Nothing downloads until Download is pressed.
    expect(updates.download).not.toHaveBeenCalled();
    await click("Download");
    expect(updates.download).toHaveBeenCalledTimes(1);
  });

  test("available with no size in the manifest: What's new alone", async () => {
    const { container } = await show({ kind: "available", ...found, size: null });
    expect(container.querySelector(".mc-update-card-line")?.textContent).toBe("What's new");
  });

  test("downloading: the bar and N of M MB, rising with the shell", async () => {
    const { tell } = await show(downloading(0));
    const bar = () => screen.getByRole("progressbar", { name: "Downloading MoreCode 0.8.0" });
    expect(bar().getAttribute("aria-valuenow")).toBe("0");
    screen.getByText("Downloading · 0 of 91 MB");
    tell(downloading(37_400_000));
    expect(bar().getAttribute("aria-valuenow")).toBe("41");
    screen.getByText("Downloading · 37 of 91 MB");
    tell(downloading(91_000_000));
    screen.getByText("Downloading · 91 of 91 MB");
    expect(screen.queryByRole("button")).toBeNull();
  });

  test("ready: the words and Restart to update, which restarts", async () => {
    const { updates } = await show(ready);
    screen.getByText("Downloaded. It takes a few seconds.");
    await click("Restart to update");
    expect(updates.restart).toHaveBeenCalledTimes(1);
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
    expect(screen.getByRole("status").textContent).toBe(said);
    act(() => vi.advanceTimersByTime(NOTE_MS));
    expect(screen.getByRole("status").textContent).toBe("");
    // The button stays, and can be pressed again.
    await click("Restart to update");
    expect(updates.restart).toHaveBeenCalledTimes(2);
  });

  test("a double click asks for one restart", async () => {
    const { updates } = await show(ready);
    updates.restart.mockImplementation(() => new Promise<RestartResult>(() => {}));
    await click("Restart to update");
    await click("Restart to update");
    expect(updates.restart).toHaveBeenCalledTimes(1);
  });

  test("installing: Installing…, disabled", async () => {
    const { updates } = await show(installing);
    const button = screen.getByRole<HTMLButtonElement>("button", { name: "Installing…" });
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(updates.restart).not.toHaveBeenCalled();
  });

  test("error: the message in the danger colour, and Retry", async () => {
    const message = "The download stopped: no network.";
    const { updates, container } = await show({
      kind: "error",
      ...found,
      stage: "download",
      message,
    });
    const said = container.querySelector(".mc-update-card-error");
    expect(said?.textContent).toBe(message);
    expect(screen.queryByRole("link", { name: "Release page" })).toBeNull();
    await click("Retry");
    expect(updates.retry).toHaveBeenCalledTimes(1);
  });

  test("an install error with a release page links it, outside the app", async () => {
    const page = "https://github.com/anydagorg/morecode/releases/tag/v0.8.0";
    await show({
      kind: "error",
      ...found,
      stage: "install",
      message: "Could not get permission to install",
      releasePage: page,
    });
    const link = screen.getByRole<HTMLAnchorElement>("link", { name: "Release page" });
    expect(link.href).toBe(page);
    expect(link.target).toBe("_blank");
  });

  test("a change that arrives before the first answer is not overwritten by it", async () => {
    const shell = fakeBridge(idle);
    render(<UpdateCard />);
    shell.tell(ready);
    await act(async () => {});
    screen.getByRole("button", { name: "Restart to update" });
  });

  test("stops listening when it leaves the page", async () => {
    const { listeners, unmount } = await show(ready);
    expect(listeners.size).toBe(1);
    unmount();
    expect(listeners.size).toBe(0);
  });
});

describe("the notes", () => {
  test("hovering the card shows them, and leaving closes them", async () => {
    const { container } = await show(available);
    const card = container.querySelector(".mc-update-card") as HTMLElement;
    expect(notes()).toBeNull();
    vi.useFakeTimers();
    fireEvent.mouseEnter(card);
    const region = notes();
    expect(region).not.toBeNull();
    const shown = within(region as HTMLElement);
    shown.getByRole("heading", { name: "What's new in 0.8.0" });
    shown.getByText("Released 19 December · 91 MB");
    shown.getByText("Features");
    shown.getByText("an update card in the sidebar", { exact: false });
    const page = shown.getByRole<HTMLAnchorElement>("link", {
      name: "All the notes on the release page",
    });
    expect(page.href).toBe(found.page);
    expect(page.target).toBe("_blank");
    fireEvent.mouseLeave(card);
    // A moment to cross the gap to the popover.
    act(() => vi.advanceTimersByTime(LEAVE_MS - 1));
    expect(notes()).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(notes()).toBeNull();
  });

  test("going from the card to the popover keeps them", async () => {
    const { container } = await show(available);
    const card = container.querySelector(".mc-update-card") as HTMLElement;
    vi.useFakeTimers();
    fireEvent.mouseEnter(card);
    fireEvent.mouseLeave(card);
    fireEvent.mouseEnter(card);
    act(() => vi.advanceTimersByTime(LEAVE_MS * 2));
    expect(notes()).not.toBeNull();
  });

  test("focus shows them; the card's buttons, then the popover's link, are in the tab order", async () => {
    const { container } = await show(available);
    const whatsNew = screen.getByRole("button", { name: "What's new" });
    act(() => whatsNew.focus());
    expect(notes()).not.toBeNull();
    expect(whatsNew.getAttribute("aria-expanded")).toBe("true");
    expect(whatsNew.getAttribute("aria-controls")).toBe(notes()?.id);
    const order = [...container.querySelectorAll<HTMLElement>("button, a[href]")].map(
      (each) => each.textContent,
    );
    expect(order).toEqual(["What's new", "Download", "All the notes on the release page"]);
    const download = screen.getByRole("button", { name: "Download" });
    act(() => download.focus());
    expect(notes()).not.toBeNull();
    const link = screen.getByRole("link", { name: "All the notes on the release page" });
    act(() => link.focus());
    expect(notes()).not.toBeNull();
    act(() => link.blur());
    expect(notes()).toBeNull();
  });

  test("Escape closes them, and gives the focus back to the card", async () => {
    await show(available);
    const download = screen.getByRole("button", { name: "Download" });
    act(() => download.focus());
    const link = screen.getByRole("link", { name: "All the notes on the release page" });
    act(() => link.focus());
    fireEvent.keyDown(link, { key: "Escape" });
    expect(notes()).toBeNull();
    expect(document.activeElement).toBe(download);
    // What's new shows them again.
    await click("What's new");
    expect(notes()).not.toBeNull();
  });

  test("a click on What's new shows them, as on a touch screen", async () => {
    await show(available);
    await click("What's new");
    expect(notes()).not.toBeNull();
  });

  test.each<[string, UpdateState]>([
    ["downloading", downloading(1_000_000)],
    ["ready", ready],
    ["installing", installing],
    ["error", { kind: "error", ...found, stage: "download", message: "no network" }],
  ])("are there for %s too", async (_kind, state) => {
    const { container } = await show(state);
    fireEvent.mouseEnter(container.querySelector(".mc-update-card") as HTMLElement);
    expect(notes()).not.toBeNull();
  });

  test("of a nightly: its commits under their heading, with no Install block", async () => {
    const nightly = release("0.9.0-nightly.20261219", {
      notes: "### Changes since the last nightly\n\n- fix: late (#4)\n- chore: tidy (#3)",
      size: null,
    });
    const { container } = await show({ kind: "available", ...nightly });
    fireEvent.mouseEnter(container.querySelector(".mc-update-card") as HTMLElement);
    const region = screen.getByRole("region", { name: "What's new in 0.9.0-nightly.20261219" });
    within(region).getByRole("heading", { name: "Changes since the last nightly" });
    expect(
      within(region)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["fix: late (#4)", "chore: tidy (#3)"]);
    within(region).getByText("Released 19 December");
    expect(region.textContent).not.toContain("Install");
  });

  test("render no raw HTML", async () => {
    const { container } = await show({
      kind: "available",
      ...release(V, { notes: '- one <img src=x onerror="alert(1)"> <b>two</b>' }),
    });
    fireEvent.mouseEnter(container.querySelector(".mc-update-card") as HTMLElement);
    expect(notes()?.querySelector("img, b")).toBeNull();
  });

  test("of a release with none say so", async () => {
    const { container } = await show({ kind: "available", ...release(V, { notes: "" }) });
    fireEvent.mouseEnter(container.querySelector(".mc-update-card") as HTMLElement);
    within(notes() as HTMLElement).getByText("This release has no notes.");
  });
});

describe("the rail", () => {
  test.each<[UpdateState, string, string]>([
    [available, "MoreCode 0.8.0 is available: Download", ".mc-update-dot"],
    [downloading(45_500_000), "Downloading MoreCode 0.8.0: 50%", ".mc-update-ring"],
    [ready, "Restart to update to MoreCode 0.8.0", ".lucide-rotate-ccw"],
    [installing, "Installing MoreCode 0.8.0…", ".lucide-loader-circle"],
  ])("one icon button, whose name and title say the state: %#", async (state, name, mark) => {
    railIs(true);
    const { container } = await show(state);
    const button = screen.getByRole("button", { name });
    expect(button.title).toBe(name);
    expect(button.querySelector(mark)).not.toBeNull();
    expect(screen.queryByText("Downloaded. It takes a few seconds.")).toBeNull();
    expect(container.querySelector(".mc-update-card")).toBeNull();
  });

  test("its button downloads, restarts and retries, and does nothing while it downloads", async () => {
    railIs(true);
    const { updates, tell } = await show(available);
    await click("MoreCode 0.8.0 is available: Download");
    expect(updates.download).toHaveBeenCalledTimes(1);
    tell(downloading(10_000_000));
    const busy = screen.getByRole("button", { name: /^Downloading/ });
    expect(busy.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(busy);
    tell(ready);
    await click("Restart to update to MoreCode 0.8.0");
    expect(updates.restart).toHaveBeenCalledTimes(1);
    tell({ kind: "error", ...found, stage: "download", message: "no network" });
    await click("MoreCode 0.8.0 did not download: no network. Retry");
    expect(updates.retry).toHaveBeenCalledTimes(1);
  });

  test("its notes are the same, on hover and on focus", async () => {
    railIs(true);
    await show(available);
    const button = screen.getByRole("button", { name: /is available/ });
    act(() => button.focus());
    expect(notes()?.dataset.placement).toBe("beside");
    act(() => button.blur());
    expect(notes()).toBeNull();
    fireEvent.mouseEnter(button);
    expect(notes()).not.toBeNull();
  });

  test("shows nothing while there is nothing to download", async () => {
    railIs(true);
    const { container } = await show(idle);
    expect(container.innerHTML).toBe("");
  });
});

describe("the words", () => {
  test("N of M MB never says more than the whole, nor the whole before it is", () => {
    fc.assert(
      fc.property(fc.nat({ max: 2_000_000_000 }), fc.nat({ max: 2_000_000_000 }), (a, b) => {
        const total = Math.max(a, b);
        const transferred = Math.min(a, b);
        const said = progressOf({
          kind: "downloading",
          ...found,
          percent: 0,
          transferred,
          total,
        });
        if (total === 0) return expect(said).toBe("0%");
        const [done, all] = said.replace(" MB", "").split(" of ").map(Number);
        expect(done).toBeLessThanOrEqual(all as number);
        if (transferred < total && done === all) {
          // Only rounding of the whole can meet the floor of what is done.
          expect(all).toBeGreaterThan(total / 1_000_000 - 1);
        }
      }),
    );
  });

  test("the release date is the day and the month, with the year when it is another", () => {
    const now = new Date("2026-12-20T12:00:00Z");
    expect(releasedOn("2026-12-19T03:43:00Z", now)).toBe("19 December");
    expect(releasedOn("2025-01-02T12:00:00Z", now)).toBe("2 January 2025");
    expect(releasedOn(null, now)).toBeNull();
    expect(releasedOn("soon", now)).toBeNull();
  });
});
