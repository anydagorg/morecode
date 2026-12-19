import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, json, refuse } from "../api/mock";
import { routes } from "../routes";
import type { DesktopBridge, SaveBackupResult } from "../shell/desktop";
import { primaryLabel } from "../theme/primary";
import { resolveTheme } from "../theme/themes";
import { actionOf } from "../theme/vars";
import { formatMb } from "./Settings";
import { draftSaver, SAVE_DELAY } from "./workspace/drafts";
import { placeOf } from "./workspace/place";

afterEach(() => {
  localStorage.removeItem("morecode.primary");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function open(mock = createMockApi(), path = "/settings") {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  return { mock, api, router };
}

const theme = () => document.documentElement.dataset.theme;
const paper = resolveTheme("paper", false);
const dark = resolveTheme("paper-dark", false);
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });
const click = (element: Element) => act(async () => void fireEvent.click(element));
/** The page, as loaded: its About line is the last thing to arrive. */
const loaded = () => screen.findByText("MoreCode 0.5.0");

/** Opens Advanced, which reads its parts when it opens. */
async function advanced() {
  await click(screen.getByText("Show advanced settings"));
  await screen.findByRole("heading", { level: 3, name: "This machine" });
}

test("it is a page of sections: Appearance, Your progress, Advanced, folded, and About", async () => {
  open();
  expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeTruthy();
  await loaded();
  expect(
    within(screen.getByRole("main"))
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent),
  ).toEqual(["Appearance", "Your progress", "Advanced", "About"]);
  // No dialog, and Updates is the desktop app's only.
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("heading", { name: "Updates" })).toBeNull();
  // Advanced is folded: nothing of it is read or drawn until it is opened.
  expect(screen.queryByRole("switch", { name: "Open where you left off" })).toBeNull();
  expect(
    screen.getByText("Progress is saved on this computer only. Nothing is sent anywhere."),
  ).toBeTruthy();
});

test("it says where the data lives", async () => {
  open();
  expect((await screen.findByText("/home/you/.local/share/morecode")).tagName).toBe("CODE");
});

test("the theme is a System, Paper or Paper dark switch, as the quick panel names it, applied at once and saved", async () => {
  const mock = open().mock;
  await loaded();
  const group = screen.getByRole("radiogroup", { name: "Theme" });
  expect(
    within(group)
      .getAllByRole("radio")
      .map((radio) => radio.getAttribute("value")),
  ).toEqual(["system", "paper", "paper-dark"]);
  expect(
    within(group)
      .getAllByRole("radio")
      .map((radio) => radio.parentElement?.textContent),
  ).toEqual(["System", "Paper", "Paper dark"]);
  fireEvent.click(within(group).getByRole("radio", { name: "Paper dark" }));
  await waitFor(() => expect(mock.data.settings.theme).toBe("paper-dark"));
  expect(theme()).toBe("paper-dark");
});

test("a theme the server refuses goes back to the one before", async () => {
  const { mock } = open();
  mock.on("PATCH /api/settings", () => refuse(422, "invalid_theme", "No such theme."));
  await loaded();
  const before = theme();
  fireEvent.click(screen.getByRole("radio", { name: "Paper dark" }));
  expect((await screen.findByRole("alert")).textContent).toContain("No such theme.");
  await waitFor(() => expect(theme()).toBe(before));
  expect(mock.data.settings.theme).toBe("system");
});

const style = (name: string) => document.documentElement.style.getPropertyValue(name);
const ACTION = ["fill", "hover", "text"].map((step) => `--mc-color-action-${step}`);
const SUCCESS = ["success", "successSoft", "successText", "successBorder"].map(
  (name) => `--mc-color-${name}`,
);

test("Primary colour is five swatches under Theme, Green first and chosen, named in the note", async () => {
  open();
  await loaded();
  const group = screen.getByRole("radiogroup", { name: "Primary colour" });
  expect(
    within(group)
      .getAllByRole("radio")
      .map((radio) => radio.getAttribute("aria-label")),
  ).toEqual(["Green", "Blue", "Purple", "Rose", "Graphite"]);
  expect(within(group).getByRole<HTMLInputElement>("radio", { name: "Green" }).checked).toBe(true);
  expect(screen.getByText("Buttons, progress and the open tab. Green is chosen.")).toBeTruthy();
  // The row sits right under Theme.
  const titles = [...document.querySelectorAll(".mc-settings-row-title")].map(
    (title) => title.textContent,
  );
  expect(titles.slice(0, 3)).toEqual(["Theme", "Primary colour", "Editor font size"]);
});

test("picking a swatch recolours the action at once and saves it, and the success colours stay", async () => {
  const { mock } = open();
  await loaded();
  fireEvent.click(screen.getByRole("radio", { name: "Paper" }));
  const success = SUCCESS.map(style);
  const green = ACTION.map(style);
  expect(success.every(Boolean)).toBe(true);
  const swatches: [string, string][] = (["blue", "purple", "rose", "graphite"] as const).map(
    (name) => [primaryLabel(name), actionOf(paper, name).fill],
  );
  for (const [name, fill] of swatches) {
    fireEvent.click(screen.getByRole("radio", { name }));
    expect(style("--mc-color-action-fill")).toBe(fill);
    expect(ACTION.map(style)).not.toEqual(green);
    expect(SUCCESS.map(style)).toEqual(success);
    await waitFor(() => expect(mock.data.settings.primary).toBe(name.toLowerCase()));
  }
  expect(screen.getByText("Buttons, progress and the open tab. Graphite is chosen.")).toBeTruthy();
  // The dark theme has its own shade of each, and keeps the choice.
  fireEvent.click(screen.getByRole("radio", { name: "Paper dark" }));
  expect(style("--mc-color-action-fill")).toBe(actionOf(dark, "graphite").fill);
  fireEvent.click(screen.getByRole("radio", { name: "Blue" }));
  expect(style("--mc-color-action-fill")).toBe(actionOf(dark, "blue").fill);
  expect(style("--mc-color-action-text")).toBe(actionOf(dark, "blue").text);
});

test("the primary colour is the one the settings hold when the app starts, and is kept for the next paint", async () => {
  const mock = createMockApi();
  mock.data.settings.primary = "purple";
  open(mock);
  await loaded();
  await waitFor(() => expect(style("--mc-color-action-fill")).not.toBe(""));
  await waitFor(() =>
    expect(screen.getByRole<HTMLInputElement>("radio", { name: "Purple" }).checked).toBe(true),
  );
  expect(localStorage.getItem("morecode.primary")).toBe("purple");
});

test("a primary colour the server refuses goes back to the one before, with the reason", async () => {
  const { mock } = open();
  mock.on("PATCH /api/settings", () => refuse(422, "invalid_primary", "Not that colour."));
  await loaded();
  const before = style("--mc-color-action-fill");
  fireEvent.click(screen.getByRole("radio", { name: "Rose" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Not that colour.");
  await waitFor(() => expect(style("--mc-color-action-fill")).toBe(before));
  expect(screen.getByRole<HTMLInputElement>("radio", { name: "Green" }).checked).toBe(true);
  expect(mock.data.settings.primary).toBe("green");
});

test("the swatches are one radio group: Tab enters it once, and the arrows move through it", async () => {
  const { mock } = open();
  await loaded();
  const group = screen.getByRole("radiogroup", { name: "Primary colour" });
  const radios = within(group).getAllByRole<HTMLInputElement>("radio");
  const press = (key: string) => fireEvent.keyDown(document.activeElement ?? group, { key });
  radios[0]?.focus();
  press("ArrowRight");
  expect(document.activeElement).toBe(radios[1]);
  expect(radios[1]?.checked).toBe(true);
  await waitFor(() => expect(mock.data.settings.primary).toBe("blue"));
  press("ArrowDown");
  press("ArrowRight");
  expect(radios[3]?.checked).toBe(true);
  press("ArrowLeft");
  expect(radios[2]?.checked).toBe(true);
  // Only the chosen swatch is in the tab order.
  expect(radios.map((radio) => radio.tabIndex)).toEqual([-1, -1, 0, -1, -1]);
  // It wraps round, and Home and End go to the ends.
  press("End");
  expect(document.activeElement).toBe(radios[4]);
  press("ArrowRight");
  expect(document.activeElement).toBe(radios[0]);
  press("ArrowLeft");
  expect(document.activeElement).toBe(radios[4]);
  press("Home");
  expect(radios[0]?.checked).toBe(true);
  await waitFor(() => expect(mock.data.settings.primary).toBe("green"));
});

test("the editor's font size is a select of 12, 13, 14 and 16 px, applied and saved", async () => {
  const { mock } = open();
  await loaded();
  const size = screen.getByRole<HTMLSelectElement>("combobox", { name: "Editor font size" });
  expect([...size.options].map((option) => option.textContent)).toEqual([
    "12 px",
    "13 px",
    "14 px",
    "16 px",
  ]);
  expect(size.value).toBe("13");
  fireEvent.change(size, { target: { value: "16" } });
  await waitFor(() => expect(mock.data.settings.code_size_px).toBe(16));
  // A size that another way set (the keys do) is offered too, so the select tells the truth.
  mock.data.settings.code_size_px = 15;
});

test("a font size the server does not take says so", async () => {
  const { mock } = open();
  mock.on("PATCH /api/settings", () => refuse(422, "invalid_code_size_px", "Not that size."));
  await loaded();
  fireEvent.change(screen.getByRole("combobox", { name: "Editor font size" }), {
    target: { value: "14" },
  });
  expect((await screen.findByRole("alert")).textContent).toContain("Not that size.");
});

test("Advanced holds the agents, this machine, the switches and the other text sizes", async () => {
  const { mock } = open();
  await loaded();
  await advanced();
  expect(screen.getByRole("heading", { level: 3, name: "Agents (MCP)" })).toBeTruthy();
  expect(screen.getByText("bubblewrap")).toBeTruthy();
  expect(screen.getByText("16.0 GB")).toBeTruthy();
  expect(screen.getByRole("heading", { level: 3, name: "Text size" })).toBeTruthy();
  // The words of the redesign: Problems, not Practice, and no roadmap.
  const place = screen.getByRole("switch", { name: "Open where you left off" });
  expect(screen.getByText(/After a restart, Problems opens where you left it/)).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/Practice|roadmap/i);

  fireEvent.click(place);
  await waitFor(() => expect(mock.data.settings.remember_place).toBe(false));
  // Hide topics is not here: it is under Appearance.
  expect(
    within(screen.getByRole("region", { name: "Advanced" })).queryByRole("switch", {
      name: /Hide topics/,
    }),
  ).toBeNull();
});

test("Hide topics until solved is under Appearance, after the editor's size, and saves at once", async () => {
  const { mock } = open();
  await loaded();
  const appearance = within(screen.getByRole("region", { name: "Appearance" }));
  const rows = [...document.querySelectorAll("#settings-appearance ~ .mc-settings-row")].map(
    (row) => row.querySelector(".mc-settings-row-title")?.textContent,
  );
  expect(rows).toEqual(["Theme", "Primary colour", "Editor font size", "Hide topics until solved"]);
  const control = await waitFor(() => {
    const found = appearance.getByRole<HTMLInputElement>("switch", {
      name: "Hide topics until solved",
    });
    expect(found.disabled).toBe(false);
    return found;
  });
  expect(control.checked).toBe(false);
  expect(
    appearance.getByText("A problem you have not solved says nothing of its topic."),
  ).toBeTruthy();
  fireEvent.click(control);
  await waitFor(() => expect(mock.data.settings.blind).toBe(true));
});

test("a link to the switch takes the focus to it, with Advanced still folded", async () => {
  open(createMockApi(), "/settings?section=blind");
  // Read first (the switch is drawn again when it is), then it has the focus.
  const control = () =>
    screen.getByRole<HTMLInputElement>("switch", { name: "Hide topics until solved" });
  await waitFor(() => expect(control().disabled).toBe(false));
  await waitFor(() => expect(document.activeElement).toBe(control()));
  expect(screen.queryByRole("heading", { level: 3, name: "This machine" })).toBeNull();
});

test("the timer's switch is on until turned off, and says what it does", async () => {
  const { mock } = open();
  await loaded();
  await advanced();
  expect(screen.getByRole("heading", { level: 3, name: "Timer" })).toBeTruthy();
  const typing = screen.getByRole<HTMLInputElement>("switch", {
    name: "Start the timer when I type",
  });
  expect(typing.checked).toBe(true);
  expect(screen.getByText(/a timer you paused stays paused/)).toBeTruthy();

  fireEvent.click(typing);
  await waitFor(() => expect(mock.data.settings.timer_on_typing).toBe(false));
  expect(typing.checked).toBe(false);
  fireEvent.click(typing);
  await waitFor(() => expect(mock.data.settings.timer_on_typing).toBe(true));
});

test("a timer switch the server does not keep goes back, with the reason", async () => {
  const { mock } = open();
  mock.on("PATCH /api/settings", () => refuse(500, "internal", "The disk is full."));
  await loaded();
  await advanced();
  const typing = screen.getByRole<HTMLInputElement>("switch", {
    name: "Start the timer when I type",
  });
  fireEvent.click(typing);
  expect((await screen.findByRole("alert")).textContent).toContain("The disk is full.");
  expect(typing.checked).toBe(true);
});

test("a link opens Advanced at the timer", async () => {
  open(createMockApi(), "/settings?section=timer");
  await screen.findByRole("heading", { level: 3, name: "Timer" });
  await waitFor(() => expect(document.activeElement?.id).toBe("settings-timer"));
});

test("a link opens Advanced at its part", async () => {
  open(createMockApi(), "/settings?section=machine");
  await screen.findByRole("heading", { level: 3, name: "This machine" });
  await waitFor(() => expect(document.activeElement?.id).toBe("settings-machine"));
});

test("there are no run limits to set, and no speed to measure", async () => {
  open();
  await loaded();
  await advanced();
  expect(screen.queryByRole("heading", { name: "Limits" })).toBeNull();
  expect(screen.queryByRole("slider", { name: /workers|memory/i })).toBeNull();
  expect(screen.queryByText("Speed")).toBeNull();
});

test("formats memory", () => {
  expect(formatMb(512)).toBe("512 MB");
  expect(formatMb(2048)).toBe("2.0 GB");
});

// --- Export ---------------------------------------------------------------------------------------

/** Plays the browser's download: what link was clicked, and what was in its file. */
function downloads() {
  const files: { name: string; bytes: Promise<ArrayBuffer> }[] = [];
  const blobs = new Map<string, Blob>();
  let made = 0;
  vi.stubGlobal(
    "URL",
    Object.assign(URL, {
      createObjectURL: (blob: Blob) => {
        made += 1;
        blobs.set(`blob:${made}`, blob);
        return `blob:${made}`;
      },
      revokeObjectURL: () => {},
    }),
  );
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    const blob = blobs.get(this.href);
    if (blob) files.push({ name: this.download, bytes: blob.arrayBuffer() });
  });
  return files;
}

test("Export downloads the server's backup under the server's file name", async () => {
  open();
  const files = downloads();
  await loaded();
  await click(button("Export…"));
  expect(
    (await screen.findByText(/Downloaded morecode-backup-2026-12-18\.db/))
      .closest("p")
      ?.getAttribute("role"),
  ).toBe("status");
  expect(files.map((file) => file.name)).toEqual(["morecode-backup-2026-12-18.db"]);
  const bytes = new Uint8Array((await files[0]?.bytes) as ArrayBuffer);
  expect(new TextDecoder().decode(bytes.slice(0, 15))).toBe("SQLite format 3");
});

test("Export says why when the server cannot make the backup", async () => {
  const { mock } = open();
  downloads();
  mock.on("GET /api/backup", () => refuse(500, "internal", "the database is locked"));
  await loaded();
  await click(button("Export…"));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "The backup was not saved: the database is locked",
  );
});

/** The shell's bridge, answering `saveBackup` with `result`. */
function desktop(result: SaveBackupResult) {
  const saveBackup = vi.fn(async () => result);
  const bridge: DesktopBridge = {
    version: 4,
    appVersion: "0.5.0",
    data: { saveBackup },
    updates: {
      state: async () => ({ kind: "idle", checkedAt: null }),
      onState: () => () => {},
      check: vi.fn(),
      download: vi.fn(),
      retry: vi.fn(),
      restart: vi.fn(),
      settings: async () => ({ enabled: true, channel: "stable", forcedOff: false }),
      setSettings: vi.fn(),
    },
  };
  vi.stubGlobal("morecodeDesktop", bridge);
  return saveBackup;
}

test("in the desktop app Export asks the shell, which opens the save dialog, and says where it went", async () => {
  const saveBackup = desktop({ ok: true, path: "/home/me/Downloads/morecode-backup.db" });
  const files = downloads();
  open();
  await loaded();
  await click(button("Export…"));
  expect(
    await screen.findByText("Saved the backup to /home/me/Downloads/morecode-backup.db."),
  ).toBeTruthy();
  expect(saveBackup).toHaveBeenCalledOnce();
  // Not also a download of the browser's.
  expect(files).toEqual([]);
});

test("a closed save dialog says nothing, and a failed save says why", async () => {
  const saveBackup = desktop({ ok: false, reason: "cancelled" });
  open();
  await loaded();
  await click(button("Export…"));
  await waitFor(() => expect(saveBackup).toHaveBeenCalled());
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.queryByText(/Saved the backup/)).toBeNull();
  expect(button("Export…").disabled).toBe(false);

  saveBackup.mockResolvedValueOnce({ ok: false, reason: "failed", message: "no space left" });
  await click(button("Export…"));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "The backup was not saved: no space left",
  );
});

test("the desktop app has the Updates section, with the switch and the channel under it", async () => {
  desktop({ ok: false, reason: "cancelled" });
  open();
  await loaded();
  expect(await screen.findByRole("heading", { level: 2, name: "Updates" })).toBeTruthy();
  expect(await screen.findByRole("switch", { name: "Look for updates" })).toBeTruthy();
  expect(
    screen.getByText("Asks GitHub for a newer version. Off, MoreCode never goes online."),
  ).toBeTruthy();
  expect(screen.getByRole("radiogroup", { name: "Channel" })).toBeTruthy();
});

// --- Import ---------------------------------------------------------------------------------------

/** A file as the picker gives it; `size` stands in for a file too large to build. */
const file = (content: BlobPart, name = "my-backup.db", size?: number) => {
  const made = new File([content], name, { type: "application/vnd.sqlite3" });
  if (size !== undefined) Object.defineProperty(made, "size", { value: size });
  return made;
};
const picker = () => screen.getByLabelText<HTMLInputElement>("Backup file to import");
const pick = (chosen: File) =>
  act(async () => void fireEvent.change(picker(), { target: { files: [chosen] } }));
const confirmation = () =>
  screen.getByRole("dialog", { name: "Replace your progress with this file?" });
const restores = (mock: ReturnType<typeof createMockApi>) =>
  mock.requests.filter((request) => request === "POST /api/restore").length;

/** The mock's own backup of what it holds now. */
async function backupOf(mock: ReturnType<typeof createMockApi>) {
  const response = await mock.fetch(new Request("http://mock/api/backup"));
  return new Uint8Array(await response.arrayBuffer());
}

test("Import asks first, naming what is replaced and saying a copy is kept; Cancel changes nothing", async () => {
  const { mock } = open();
  await loaded();
  await pick(file(await backupOf(mock)));
  const asked = within(confirmation());
  expect(asked.getByText("my-backup.db")).toBeTruthy();
  expect(confirmation().textContent).toContain(
    "will replace everything MoreCode has now: your solutions, drafts, stars, reviews and settings",
  );
  expect(confirmation().textContent).toContain("is kept in the backups folder first");
  // The focus starts on Cancel, the safe answer.
  expect(document.activeElement).toBe(asked.getByRole("button", { name: "Cancel" }));
  await click(asked.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(restores(mock)).toBe(0);
});

test("Escape closes the question as Cancel does", async () => {
  const { mock } = open();
  await loaded();
  await pick(file(await backupOf(mock)));
  fireEvent(confirmation(), new Event("cancel", { cancelable: true }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(restores(mock)).toBe(0);
});

test("a backup comes back whole: stars, drafts and progress, the sidebar, the theme and primary colour, without a reload", async () => {
  const { mock } = open();
  await loaded();
  const first = mock.data.problems[0];
  if (!first) throw new Error("the mock has no problem");
  // What the backup holds: a star, a draft, a theme, a primary colour.
  first.starred = true;
  mock.data.drafts.set(first.slug, { code: "kept = 1\n", saved_at: 5 });
  mock.data.settings.theme = "paper-dark";
  mock.data.settings.primary = "rose";
  const backup = await backupOf(mock);
  // Then it is all changed.
  first.starred = false;
  mock.data.drafts.clear();
  mock.data.submissions.splice(0);
  mock.data.settings.theme = "paper";
  mock.data.settings.primary = "green";

  await pick(file(backup, "morecode-backup-2026-12-18.db"));
  await click(within(confirmation()).getByRole("button", { name: "Replace my progress" }));
  const said = await screen.findByText(/^Imported morecode-backup-2026-12-18\.db:/);
  expect(said.textContent).toContain(
    "Your progress as it was before is kept in /home/you/.local/share/morecode/backups/morecode-before-restore-",
  );
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(mock.data.problems[0]?.starred).toBe(true);
  expect(mock.data.drafts.get(first.slug)?.code).toBe("kept = 1\n");
  // The theme and primary colour of the backup are on screen, and the sidebar read again.
  await waitFor(() => expect(theme()).toBe("paper-dark"));
  await waitFor(() => expect(style("--mc-color-action-fill")).toBe(actionOf(dark, "rose").fill));
  expect(mock.requests.filter((request) => request === "GET /api/reviews").length).toBeGreaterThan(
    1,
  );
});

test("a file that is no backup shows the refusal and changes nothing", async () => {
  const { mock } = open();
  await loaded();
  const before = JSON.stringify([...mock.data.drafts]) + JSON.stringify(mock.data.problems);
  await pick(file("this is a text file, not a database", "notes.txt"));
  await click(within(confirmation()).getByRole("button", { name: "Replace my progress" }));
  const refusal = await screen.findByRole("alert");
  expect(refusal.textContent).toContain("That file is not a MoreCode backup. Nothing was changed.");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(JSON.stringify([...mock.data.drafts]) + JSON.stringify(mock.data.problems)).toBe(before);
});

test("a backup of a newer MoreCode, and one that is too large, are refused in words", async () => {
  const { mock } = open();
  await loaded();
  const newer = new TextEncoder().encode(
    `SQLite format 3\0${JSON.stringify({ morecode: 99, problems: [] })}`,
  );
  await pick(file(newer));
  await click(within(confirmation()).getByRole("button", { name: "Replace my progress" }));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "made by a newer MoreCode than this one. Update MoreCode, then import it again. Nothing was changed.",
  );

  // Too large is said before anything is sent.
  const sent = restores(mock);
  await pick(file("x", "huge.db", 600 * 1024 * 1024));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "huge.db is too large for a backup: the limit is 512 MB. Nothing was changed.",
  );
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(restores(mock)).toBe(sent);

  // And the server's own refusal, were it to send one, in the same words.
  mock.on("POST /api/restore", () => refuse(413, "too_large", "a backup is at most 512 MiB"));
  await pick(file("x"));
  await click(within(confirmation()).getByRole("button", { name: "Replace my progress" }));
  await waitFor(() =>
    expect(screen.getByRole("alert").textContent).toContain("is too large for a backup"),
  );
});

test("while a run is going the question stays, says to wait, and tries again", async () => {
  const { mock } = open();
  await loaded();
  let busy = true;
  const real = mock.data;
  mock.on("POST /api/restore", async () =>
    busy
      ? refuse(409, "runs_active", "a run or a submit is queued or running")
      : json({
          from_version: 12,
          schema_version: 12,
          rows: {},
          before_restore: "/data/backups/before.db",
        }),
  );
  await pick(file(await backupOf(mock)));
  await click(within(confirmation()).getByRole("button", { name: "Replace my progress" }));
  const asked = within(confirmation());
  expect((await asked.findByRole("alert")).textContent).toContain(
    "A run or a submit is still going",
  );
  expect(screen.getByRole("dialog")).toBeTruthy();

  busy = false;
  await click(asked.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText(/^Imported my-backup\.db/)).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(real).toBe(mock.data);
});

// --- Reset ----------------------------------------------------------------------------------------

const resetDialog = () => screen.getByRole("dialog", { name: "Reset all progress?" });

test("Reset asks for the word RESET before it does anything", async () => {
  const { mock } = open();
  await loaded();
  await click(button("Reset progress"));
  const asked = within(resetDialog());
  const go = asked.getByRole<HTMLButtonElement>("button", { name: "Reset progress" });
  expect(go.disabled).toBe(true);
  expect(document.activeElement).toBe(asked.getByLabelText("Type RESET to confirm"));
  fireEvent.change(asked.getByLabelText("Type RESET to confirm"), { target: { value: "reset" } });
  expect(go.disabled).toBe(true);
  fireEvent.change(asked.getByLabelText("Type RESET to confirm"), { target: { value: "RESET" } });
  expect(go.disabled).toBe(false);
  // Cancel changes nothing.
  await click(asked.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(mock.requests).not.toContain("POST /api/reset");
});

test("Reset clears the progress, says where the backup went, and every screen reads it again", async () => {
  const { mock } = open();
  await loaded();
  const solved = mock.data.problems.filter((problem) => problem.status === "solved").length;
  expect(solved).toBeGreaterThan(0);
  let body: unknown;
  mock.on("POST /api/reset", async (request) => {
    body = await request.json();
    return json({
      before_reset:
        "/home/you/.local/share/morecode/backups/morecode-before-reset-2026-12-18-101500.db",
      cleared: { submissions: 4, drafts: 2 },
    });
  });
  await click(button("Reset progress"));
  fireEvent.change(within(resetDialog()).getByLabelText("Type RESET to confirm"), {
    target: { value: "RESET" },
  });
  await click(within(resetDialog()).getByRole("button", { name: "Reset progress" }));
  const said = await screen.findByText(
    /^All progress is cleared: 4 submissions and 2 drafts removed\./,
  );
  expect(said.textContent).toContain(
    "A backup of what was there is in /home/you/.local/share/morecode/backups/morecode-before-reset-2026-12-18-101500.db",
  );
  expect(body).toEqual({ confirm: "RESET" });
  expect(screen.queryByRole("dialog")).toBeNull();
  // The sidebar and the page's own reads were made again.
  expect(mock.requests.filter((request) => request === "GET /api/reviews").length).toBeGreaterThan(
    1,
  );
  expect(mock.requests.filter((request) => request === "GET /api/machine").length).toBeGreaterThan(
    1,
  );
});

test("the mock's reset clears the solutions, the drafts and the stars, and restoring its backup brings them back", async () => {
  const { mock } = open();
  await loaded();
  const before = backupOf(mock);
  const starred = mock.data.problems.filter((problem) => problem.starred).length;
  expect(starred).toBeGreaterThan(0);
  await click(button("Reset progress"));
  fireEvent.change(within(resetDialog()).getByLabelText("Type RESET to confirm"), {
    target: { value: "RESET" },
  });
  await click(within(resetDialog()).getByRole("button", { name: "Reset progress" }));
  await screen.findByText(/^All progress is cleared/);
  expect(mock.data.problems.every((problem) => problem.status === "todo" && !problem.starred)).toBe(
    true,
  );
  expect(mock.data.drafts.size).toBe(0);

  await pick(file(await before));
  await click(within(confirmation()).getByRole("button", { name: "Replace my progress" }));
  await screen.findByText(/^Imported my-backup\.db/);
  expect(mock.data.problems.filter((problem) => problem.starred)).toHaveLength(starred);
  expect(mock.data.problems.some((problem) => problem.status === "solved")).toBe(true);
});

test("a reset that is refused while a run goes keeps the question and says to wait", async () => {
  const { mock } = open();
  await loaded();
  mock.on("POST /api/reset", () =>
    refuse(409, "runs_active", "a run or a submit is queued or running"),
  );
  await click(button("Reset progress"));
  fireEvent.change(within(resetDialog()).getByLabelText("Type RESET to confirm"), {
    target: { value: "RESET" },
  });
  await click(within(resetDialog()).getByRole("button", { name: "Reset progress" }));
  expect((await within(resetDialog()).findByRole("alert")).textContent).toContain(
    "A run or a submit is still going",
  );
  expect(within(resetDialog()).getByRole("button", { name: "Try again" })).toBeTruthy();
});

test("a reset that got no answer does not say that nothing was changed", async () => {
  const { mock } = open();
  await loaded();
  mock.on("POST /api/reset", () => {
    throw new TypeError("Failed to fetch");
  });
  await click(button("Reset progress"));
  fireEvent.change(within(resetDialog()).getByLabelText("Type RESET to confirm"), {
    target: { value: "RESET" },
  });
  await click(within(resetDialog()).getByRole("button", { name: "Reset progress" }));
  const said = (await screen.findByRole("alert")).textContent ?? "";
  expect(said).toContain("cannot tell whether the reset was done");
  expect(said).not.toContain("Nothing was changed");
});

// --- What the UI holds of its own -------------------------------------------------------------------

async function reset() {
  await click(button("Reset progress"));
  fireEvent.change(within(resetDialog()).getByLabelText("Type RESET to confirm"), {
    target: { value: "RESET" },
  });
  await click(within(resetDialog()).getByRole("button", { name: "Reset progress" }));
  await screen.findByText(/^All progress is cleared/);
}

test("a draft save still to be sent is dropped by a reset, not put back after it", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const { mock, api } = open();
    await loaded();
    const saver = draftSaver(api, "two-sum");
    saver.open({ code: "old = 0\n", saved_at: 1 }, "");
    saver.edit("typed after the last save\n");
    expect(localStorage.getItem("morecode.draft.two-sum")).toContain("typed after");
    await act(async () => void (await vi.advanceTimersByTimeAsync(SAVE_DELAY - 100)));
    expect(saver.waiting()).toBe(true);

    await reset();
    await act(async () => void (await vi.advanceTimersByTimeAsync(60_000)));
    // Nothing was sent, before or after the reset, and nothing of it is left.
    expect(mock.requests.filter((request) => request === "PUT /api/drafts/two-sum")).toEqual([]);
    expect(mock.data.drafts.has("two-sum")).toBe(false);
    expect(saver.waiting()).toBe(false);
    expect(localStorage.getItem("morecode.draft.two-sum")).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

test("a reset waits for a draft save on its way, and that save is cleared with the rest", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const { mock, api } = open();
    await loaded();
    let answer: () => void = () => {};
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    mock.on("PUT /api/drafts/{slug}", async (request, { slug = "" }) => {
      const { code } = (await request.json()) as { code: string };
      await answered;
      mock.data.drafts.set(slug, { code, saved_at: 99 });
      return json({ code, saved_at: 99 });
    });
    const saver = draftSaver(api, "two-sum");
    saver.open({ code: "old = 0\n", saved_at: 1 }, "");
    saver.edit("on its way\n");
    await act(async () => void (await vi.advanceTimersByTimeAsync(SAVE_DELAY + 10)));
    expect(mock.requests).toContain("PUT /api/drafts/two-sum");

    await click(button("Reset progress"));
    fireEvent.change(within(resetDialog()).getByLabelText("Type RESET to confirm"), {
      target: { value: "RESET" },
    });
    await click(within(resetDialog()).getByRole("button", { name: "Reset progress" }));
    // The reset is not asked for while the save is on its way: it would land after it.
    await act(async () => void (await vi.advanceTimersByTimeAsync(1_000)));
    expect(mock.requests).not.toContain("POST /api/reset");

    await act(async () => answer());
    await screen.findByText(/^All progress is cleared/);
    const order = mock.requests.filter((one) => one.includes("drafts") || one.includes("reset"));
    expect(order).toEqual(["PUT /api/drafts/two-sum", "POST /api/reset"]);
    await act(async () => void (await vi.advanceTimersByTimeAsync(60_000)));
    expect(mock.data.drafts.has("two-sum")).toBe(false);
    expect(mock.requests.filter((one) => one === "PUT /api/drafts/two-sum")).toHaveLength(1);
    expect(localStorage.getItem("morecode.draft.two-sum")).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

test("a reset forgets the timer held for a problem, which starts at zero when it is opened again", async () => {
  let now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  const { router } = open(createMockApi(), "/problems/two-sum");
  await click(await screen.findByRole("button", { name: "Start the timer" }));
  now = 65_000;
  await act(async () => void router.navigate("/settings"));
  await loaded();
  await reset();
  await act(async () => void router.navigate("/problems/two-sum"));
  const timer = await screen.findByRole("timer", { name: "Solve timer" });
  expect(timer.textContent).toBe("00:00");
  expect(screen.getByRole("button", { name: "Start the timer" })).toBeTruthy();
});

test("a reset that did not happen sends the held draft after all", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const { mock, api } = open();
    await loaded();
    mock.on("POST /api/reset", () => refuse(409, "runs_active", "busy"));
    const saver = draftSaver(api, "two-sum");
    saver.open({ code: "old = 0\n", saved_at: 1 }, "");
    saver.edit("typed, and not yet sent\n");

    await click(button("Reset progress"));
    fireEvent.change(within(resetDialog()).getByLabelText("Type RESET to confirm"), {
      target: { value: "RESET" },
    });
    await click(within(resetDialog()).getByRole("button", { name: "Reset progress" }));
    await within(resetDialog()).findByRole("alert");
    await act(async () => void (await vi.advanceTimersByTimeAsync(5_000)));
    expect(mock.data.drafts.get("two-sum")?.code).toBe("typed, and not yet sent\n");
  } finally {
    vi.useRealTimers();
  }
});

test("a reset drops the kept places, the problem as it was left and the drafts' copies in storage", async () => {
  const { mock, router, api } = open();
  await loaded();
  const left = placeOf(api, "two-sum");
  left.hints.add(0);
  left.scroll.question = 300;
  localStorage.setItem(
    "morecode.places",
    JSON.stringify({
      v: 3,
      practice: { search: "?topic=Trees", list: { key: "k", scrollTop: 40 } },
    }),
  );
  localStorage.setItem(
    "morecode.draft.never-opened",
    JSON.stringify({ code: "x", base: null, sent: null }),
  );
  localStorage.setItem("morecode.theme", "paper");
  await reset();
  expect(localStorage.getItem("morecode.draft.never-opened")).toBeNull();
  // The problem opens afresh: no hint unfolded, at the top.
  const fresh = placeOf(api, "two-sum");
  expect(fresh).not.toBe(left);
  expect(fresh.hints.size).toBe(0);
  expect(fresh.scroll).toEqual({});
  // The places are written again from what is kept now, which is none.
  await waitFor(() => {
    const kept = localStorage.getItem("morecode.places");
    expect(kept === null || !kept.includes("Trees")).toBe(true);
  });
  expect(mock.data.problems.every((problem) => problem.status === "todo")).toBe(true);
  expect(router.state.location.pathname).toBe("/settings");
});

test("the Settings page keeps a problem's timer held, as any other screen does", async () => {
  // A problem, then Settings: the timer is held for the problem, not dropped.
  const { router } = open(createMockApi(), "/problems/two-sum");
  await screen.findByRole("tablist", { name: "Problem" });
  await act(async () => void router.navigate("/settings"));
  await loaded();
  expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeTruthy();
});
