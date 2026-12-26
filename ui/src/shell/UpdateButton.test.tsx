/** The update's round button, in the sidebar and in a problem's bar, and its popover. */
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
import { UpdateButton } from "./UpdateButton";
import { LEAVE_MS, OPEN_MS } from "./UpdateNotes";
import { NOTE_MS, progressOf, releasedOn, shownPercent } from "./updates";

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
const failed = (stage: "download" | "install", message = "no network"): UpdateState => ({
  kind: "error",
  ...found,
  stage,
  message,
});

/** Renders the button and lets the shell's first answer arrive. */
async function show(first: UpdateState, placement: "over" | "below" = "over") {
  const shell = fakeBridge(first);
  const view = render(<UpdateButton placement={placement} />);
  await act(async () => {});
  return { ...shell, ...view };
}

const button = () => screen.getByRole("button");
const press = () =>
  act(async () => {
    fireEvent.click(button());
  });
const note = () => screen.getByRole("status").textContent;
const notes = () => screen.queryByRole("region", { name: `What's new in ${V}` });
const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));

/** The pointer comes to the button and rests there. Needs the fake timers. */
function hover() {
  fireEvent.mouseEnter(button().parentElement as HTMLElement);
  pass(OPEN_MS);
}
function leave() {
  fireEvent.mouseLeave(button().parentElement as HTMLElement);
  pass(LEAVE_MS);
}

describe("where it is", () => {
  function at(path: string, selector: string) {
    const api = createApi({ baseUrl: "http://mock", fetch: createMockApi().fetch });
    const router = createMemoryRouter(routes, { initialEntries: [path] });
    const { container } = render(<App api={api} router={router} />);
    const found = container.querySelector(selector);
    if (!found) throw new Error(`no ${selector}`);
    return found;
  }

  test("beside Settings, at the foot of the sidebar", async () => {
    fakeBridge(available);
    const foot = at("/today", ".mc-side-foot");
    await act(async () => {});
    expect(foot.firstElementChild?.getAttribute("title")).toBe("Settings");
    const update = screen.getByRole("button", { name: "Download MoreCode 0.8.0" });
    expect(foot.lastElementChild?.contains(update)).toBe(true);
  });

  test("the last item of a problem's bar", async () => {
    fakeBridge(ready);
    const bar = at("/problems/two-sum", ".mc-app-bar-end");
    await act(async () => {});
    const update = screen.getByRole("button", { name: "Restart to update to MoreCode 0.8.0" });
    expect(bar.lastElementChild?.contains(update)).toBe(true);
  });

  test("not without a bridge, as in a browser, Docker and the mock API", async () => {
    const foot = at("/today", ".mc-side-foot");
    await act(async () => {});
    expect(foot.textContent).toBe("Settings");
    expect(foot.children).toHaveLength(1);
  });

  test("not with a bridge of another version", async () => {
    const { updates } = fakeBridge(ready);
    vi.stubGlobal("morecodeDesktop", { version: 3, appVersion: "0.7.0", updates });
    const { container } = render(<UpdateButton placement="over" />);
    await act(async () => {});
    expect(container.innerHTML).toBe("");
    expect(updates.state).not.toHaveBeenCalled();
  });
});

describe("the button", () => {
  test.each<UpdateState>([
    { kind: "unsupported", reason: "pkexec is not installed" },
    { kind: "disabled" },
    { kind: "idle", checkedAt: null },
    { kind: "checking" },
  ])("is not there when $kind", async (state) => {
    const { container } = await show(state);
    expect(container.innerHTML).toBe("");
  });

  test.each<[string, UpdateState, string, boolean]>([
    ["Download MoreCode 0.8.0", available, ".lucide-circle-arrow-up", true],
    ["Downloading MoreCode 0.8.0: 50%", downloading(45_500_000), ".mc-update-ring", false],
    ["Restart to update to MoreCode 0.8.0", ready, ".mc-update-badge", true],
    ["Installing MoreCode 0.8.0…", installing, ".mc-spin", false],
    [
      "MoreCode 0.8.0 did not download: no network. Retry",
      failed("download"),
      ".lucide-triangle-alert",
      true,
    ],
  ])("%s", async (name, state, mark, acts) => {
    await show(state);
    expect(button().getAttribute("aria-label")).toBe(name);
    expect(button().querySelector(mark)).not.toBeNull();
    expect(button().getAttribute("aria-disabled")).toBe(acts ? null : "true");
  });

  test("downloads, restarts and retries, and does nothing while it downloads or installs", async () => {
    const { updates, tell } = await show(available);
    // Nothing downloads until it is pressed.
    expect(updates.download).not.toHaveBeenCalled();
    await press();
    expect(updates.download).toHaveBeenCalledTimes(1);
    tell(downloading(10));
    await press();
    tell(ready);
    await press();
    tell(installing);
    await press();
    tell(failed("install"));
    await press();
    expect(updates.download).toHaveBeenCalledTimes(1);
    expect(updates.restart).toHaveBeenCalledTimes(1);
    expect(updates.retry).toHaveBeenCalledTimes(1);
  });

  test("is one element from the update found to the restart, Retry's check included", async () => {
    const { tell } = await show(available);
    const first = button();
    for (const state of [
      downloading(1),
      failed("download"),
      { kind: "checking" },
      available,
      downloading(2),
      ready,
      installing,
    ] as UpdateState[]) {
      tell(state);
      expect(button()).toBe(first);
    }
  });

  test("a Retry whose check finds nothing leaves nothing", async () => {
    const { tell, container } = await show(failed("download"));
    tell({ kind: "checking" });
    expect(button().getAttribute("aria-label")).toBe("Looking for MoreCode 0.8.0 again…");
    tell({ kind: "idle", checkedAt: null });
    expect(container.innerHTML).toBe("");
  });

  test("a double click asks for one restart", async () => {
    const { updates } = await show(ready);
    updates.restart.mockImplementation(() => new Promise<RestartResult>(() => {}));
    await press();
    await press();
    expect(updates.restart).toHaveBeenCalledTimes(1);
  });

  test("a refused retry leaves the error, to be tried again", async () => {
    const { updates } = await show(failed("download"));
    updates.retry.mockRejectedValueOnce(new Error("no handler"));
    await press();
    await press();
    expect(updates.retry).toHaveBeenCalledTimes(2);
    expect(note()).toBe("no network");
  });

  test("a change that arrives before the first answer is not overwritten by it", async () => {
    const shell = fakeBridge({ kind: "idle", checkedAt: null });
    render(<UpdateButton placement="over" />);
    shell.tell(ready);
    await act(async () => {});
    expect(button().getAttribute("aria-label")).toMatch(/^Restart/);
  });

  test("a shell that cannot say its state shows nothing until it tells a change", async () => {
    const shell = fakeBridge(ready);
    shell.updates.state.mockRejectedValue(new Error("no handler"));
    const { container } = render(<UpdateButton placement="over" />);
    await act(async () => {});
    expect(container.innerHTML).toBe("");
    shell.tell(ready);
    button();
  });

  test("stops listening when it leaves the page", async () => {
    const { listeners, unmount } = await show(ready);
    expect(listeners.size).toBe(1);
    unmount();
    expect(listeners.size).toBe(0);
  });
});

describe("why a restart was refused", () => {
  test.each([
    ["busy", "2 runs are queued", "A run is going: restart when it ends"],
    ["cancelled", "dismissed", "Update cancelled"],
    ["failed", "The new file is gone", "The new file is gone"],
  ] as const)("%s: said for a few seconds, in the popover too", async (reason, message, said) => {
    const { updates } = await show(ready);
    updates.restart.mockResolvedValue({ ok: false, reason, message });
    vi.useFakeTimers();
    await press();
    expect(note()).toBe(said);
    within(notes() as HTMLElement).getByText(said);
    pass(NOTE_MS);
    expect(note()).toBe("");
    expect(notes()).toBeNull();
    // It can be pressed again.
    await press();
    expect(updates.restart).toHaveBeenCalledTimes(2);
  });

  test("it survives the trip through installing, in either order", async () => {
    const { updates, tell } = await show(ready);
    let answer: (result: RestartResult) => void = () => {};
    updates.restart.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const cancelled: RestartResult = { ok: false, reason: "cancelled", message: "dismissed" };

    await press();
    tell(installing);
    tell(ready);
    await act(async () => answer(cancelled));
    expect(note()).toBe("Update cancelled");

    await press();
    tell(installing);
    await act(async () => answer(cancelled));
    expect(note()).toBe("");
    tell(ready);
    expect(note()).toBe("Update cancelled");
  });

  test("a restart the bridge cannot answer is said", async () => {
    const { updates } = await show(ready);
    updates.restart.mockRejectedValueOnce(new Error("no handler"));
    await press();
    expect(note()).toBe("Could not restart to update");
  });
});

describe("the popover", () => {
  test("opens once the pointer rests on the button, and closes when it leaves", async () => {
    await show(available);
    vi.useFakeTimers();
    const holder = button().parentElement as HTMLElement;
    // Passing over it, on the way to Settings, opens nothing.
    fireEvent.mouseEnter(holder);
    pass(OPEN_MS - 1);
    fireEvent.mouseLeave(holder);
    pass(OPEN_MS * 2);
    expect(notes()).toBeNull();

    hover();
    const shown = within(notes() as HTMLElement);
    shown.getByText("Update available. Click to download.");
    shown.getByText("0.8.0 · 19 December · 91 MB");
    shown.getByText("an update card in the sidebar", { exact: false });
    const page = shown.getByRole<HTMLAnchorElement>("link", { name: "See the release on GitHub" });
    expect(page.href).toBe(found.page);
    expect(page.target).toBe("_blank");

    // A moment to cross the gap between the two.
    fireEvent.mouseLeave(holder);
    pass(LEAVE_MS - 1);
    fireEvent.mouseEnter(holder);
    pass(OPEN_MS);
    expect(notes()).not.toBeNull();
    leave();
    expect(notes()).toBeNull();
  });

  test("a click and all that follows it do not hold it open once the pointer leaves", async () => {
    const { tell } = await show(available);
    vi.useFakeTimers();
    // What a mouse leaves behind: the focus, not the keyboard's.
    const update = button();
    const matches = update.matches.bind(update);
    update.matches = ((selector: string) =>
      selector !== ":focus-visible" && matches(selector)) as typeof update.matches;
    hover();
    act(() => button().focus());
    await press();
    tell(downloading(37_400_000));
    within(notes() as HTMLElement).getByText("0.8.0 · 37 of 91 MB");
    leave();
    expect(notes()).toBeNull();
    tell(ready);
    expect(notes()).toBeNull();
    hover();
    within(notes() as HTMLElement).getByText("Update downloaded. Click to restart.");
    leave();
    expect(notes()).toBeNull();
  });

  test("a click on the restart closes it", async () => {
    await show(ready);
    vi.useFakeTimers();
    hover();
    await press();
    expect(notes()).toBeNull();
  });

  test("closes when another window takes over, which sends no leave", async () => {
    await show(ready);
    vi.useFakeTimers();
    hover();
    fireEvent.blur(window);
    expect(notes()).toBeNull();
  });

  test("the keyboard's focus shows it, and its link is next in the tab order", async () => {
    const { container } = await show(available);
    act(() => button().focus());
    expect(notes()).not.toBeNull();
    const order = [...container.querySelectorAll("button, a[href]")];
    const link = screen.getByRole("link");
    expect(order).toEqual([button(), link]);
    act(() => link.focus());
    expect(notes()).not.toBeNull();
    act(() => link.blur());
    expect(notes()).toBeNull();
  });

  test("Escape closes it, from the pointer too, and gives the focus back to the button", async () => {
    await show(available);
    act(() => button().focus());
    act(() => screen.getByRole("link").focus());
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
    expect(notes()).toBeNull();
    expect(document.activeElement).toBe(button());
    act(() => button().blur());

    vi.useFakeTimers();
    hover();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(notes()).toBeNull();
    // A new visit shows it again.
    leave();
    hover();
    expect(notes()).not.toBeNull();
  });

  test("a failure that has just come opens it for a few seconds, one that was there does not", async () => {
    const { tell, unmount } = await show(downloading(5));
    vi.useFakeTimers();
    tell(failed("download", "The download failed: No network"));
    const shown = within(notes() as HTMLElement);
    shown.getByText("The update did not download. Click to retry.");
    shown.getByText("The download failed: No network");
    // In short: nobody asked for the release's notes, which would cover the page.
    expect((notes() as HTMLElement).querySelector(".mc-update-notes-body")).toBeNull();
    hover();
    expect((notes() as HTMLElement).querySelector(".mc-update-notes-body")).not.toBeNull();
    leave();
    pass(NOTE_MS);
    expect(notes()).toBeNull();
    expect(note()).toBe("The download failed: No network");
    unmount();
    vi.useRealTimers();
    await show(failed("download"));
    expect(notes()).toBeNull();
  });

  test("an install that could not get permission leads to the file, outside the app", async () => {
    const page = "https://github.com/timscave/morecode/releases/tag/v0.8.0";
    await show({ ...failed("install"), releasePage: page } as UpdateState);
    act(() => button().focus());
    const link = screen.getByRole<HTMLAnchorElement>("link", {
      name: "Install it by hand from GitHub",
    });
    expect(link.href).toBe(page);
    expect(link.target).toBe("_blank");
  });

  test("of a nightly: its commits under their heading, and no raw HTML", async () => {
    const nightly = release("0.9.0-nightly.20261219", {
      notes: "### Changes since the last nightly\n\n- fix: late (#4)\n- <img src=x> <b>two</b>",
      size: null,
    });
    await show({ kind: "available", ...nightly });
    act(() => button().focus());
    const region = screen.getByRole("region", { name: "What's new in 0.9.0-nightly.20261219" });
    within(region).getByRole("heading", { name: "Changes since the last nightly" });
    expect(within(region).getAllByRole("listitem")[0]?.textContent).toBe("fix: late (#4)");
    within(region).getByText("0.9.0-nightly.20261219 · 19 December");
    expect(region.querySelector("img, b")).toBeNull();
  });

  test("of a release with no notes says so", async () => {
    await show({ kind: "available", ...release(V, { notes: "" }) });
    act(() => button().focus());
    within(notes() as HTMLElement).getByText("This release has no notes.");
  });

  test("goes where it is asked to", async () => {
    await show(available, "below");
    act(() => button().focus());
    expect(notes()?.dataset.placement).toBe("below");
  });
});

describe("the words", () => {
  test("the shown percentage is a whole number from 0 to 100, and 100 only when it is", () => {
    fc.assert(
      fc.property(fc.double(), (percent) => {
        const shown = shownPercent(percent);
        expect(Number.isInteger(shown) && shown >= 0 && shown <= 100).toBe(true);
        if (shown === 100) expect(percent).toBeGreaterThanOrEqual(100);
      }),
    );
  });

  test("N of M MB never says more than the whole, nor the whole before it is", () => {
    fc.assert(
      fc.property(fc.nat({ max: 2_000_000_000 }), fc.nat({ max: 2_000_000_000 }), (a, b) => {
        const total = Math.max(a, b);
        const transferred = Math.min(a, b);
        const said = progressOf({ kind: "downloading", ...found, percent: 0, transferred, total });
        if (total === 0) {
          expect(said).toBe("0%");
          return;
        }
        const [done, all] = said.replace(" MB", "").split(" of ").map(Number);
        expect(done).toBeLessThanOrEqual(all as number);
        if (transferred < total && done === all) {
          // Only rounding of the whole can meet the floor of what is done.
          expect(all).toBeGreaterThan(total / 1_000_000 - 1);
        }
      }),
      { examples: [[0, 0]] },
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
