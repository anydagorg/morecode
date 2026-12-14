/*
 * The window never scrolls, only the boxes inside it do (docs/architecture/ui.md, "What may
 * scroll"). jsdom has no layout, so this is checked here: each screen is opened in a small window
 * and walked through sizes and the jumps between them, at three text sizes, with everything in it
 * scrolled to its end at each one.
 *
 * It runs in Chrome, or the browser that `MORECODE_E2E_BROWSER` names, on a `morecode serve` of its
 * own, then in the Electron shell. `MORECODE_BIN` is the binary, with `packs/` beside it or a debug
 * one; `MORECODE_E2E_DISPLAY` is as in wave1.mjs. `scripts/e2e.sh` runs it on every change.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { _electron, chromium } from "playwright-core";
import { serve, step } from "./support.mjs";

const executablePath = process.env.MORECODE_E2E_BROWSER || undefined;

/** Where a screen is opened: the document must not be scrolled even before anything is resized. */
const FIRST = [1280, 600];
/** Small to large and back, over the 760 px where a screen goes to one column. */
const SIZES = [
  [2560, 1400],
  [1280, 700],
  [640, 700],
  [2560, 700],
  [759, 900],
  [760, 900],
  [400, 400],
  [1280, 1400],
  [800, 560],
];
const TEXT = [100, 90, 150];

const article = (page) => page.locator(".mc-wiki-page h1").waitFor();
const SCREENS = [
  ["the problems", "/problems", (page) => page.locator(".mc-row").first().waitFor()],
  ["the roadmap", "/roadmap", (page) => page.locator(".mc-topic h2").waitFor()],
  [
    "the progress",
    "/progress",
    (page) => page.getByText("Nothing solved yet. Your progress will show here.").waitFor(),
  ],
  [
    "the wiki, with every topic open",
    "/wiki",
    async (page) => {
      await page.getByRole("searchbox", { name: "Search the wiki" }).fill("a");
      await page.locator(".mc-wiki-index li").nth(40).waitFor();
    },
  ],
  ["a wiki page", "/wiki/trees", article],
  ["a wiki page with visuals", "/wiki/from-both-ends", article],
  ["a section of a wiki page", "/wiki/topological-order#when-the-order-is-hidden", article],
  ["a problem", "/problems/longest-substring", (page) => page.locator(".mc-ws-title").waitFor()],
  [
    "a problem with the wiki and the console open",
    "/problems/3sum",
    async (page) => {
      await page.locator(".mc-ws-title").waitFor();
      await page.keyboard.press("Alt+w");
      await page.locator(".mc-ws-wiki-body h1").waitFor();
      await page.getByRole("button", { name: "Test cases" }).click();
    },
  ],
  // Its Updates section is the desktop app's: it is the lowest on the screen.
  ["the settings", "/settings", (page) => page.getByRole("heading", { name: "Updates" }).waitFor()],
];

/** The part of the shell's bridge that the Settings screen asks, for a browser. */
function bridge() {
  const settings = { enabled: true, channel: "stable", forcedOff: false };
  window.morecodeDesktop = {
    version: 2,
    appVersion: "0.0.0",
    updates: {
      state: async () => ({ kind: "idle", checkedAt: null }),
      onState: () => () => {},
      settings: async () => settings,
    },
  };
}

/** Scrolls each box to its end, as a reader can, then the document, and says what is wrong. */
function faults() {
  const root = document.documentElement;
  const main = document.querySelector(".mc-main");
  const found = [];
  const expect = (what, is, should) => {
    if (Math.abs(is - should) > 1) found.push(`${what} is ${is}, not ${should}`);
  };
  expect("as it was left, the document's scroll", root.scrollTop, 0);
  for (const box of document.querySelectorAll(".mc-main, .mc-main *")) {
    if (/auto|scroll/.test(getComputedStyle(box).overflowY)) box.scrollTop = box.scrollHeight;
  }
  root.scrollTop = root.scrollHeight;
  expect("the document's scroll", root.scrollTop, 0);
  expect("the document's height", root.scrollHeight, innerHeight);
  expect("the document's width", root.scrollWidth, innerWidth);
  expect("the top bar's top", document.querySelector(".mc-topbar").getBoundingClientRect().top, 0);
  expect("the screen's bottom", main.getBoundingClientRect().bottom, innerHeight);
  // From 760 px, in a window the desktop app can have, every screen but Settings has boxes of its own.
  if (innerWidth > 760 && innerHeight >= 560 && !document.querySelector(".mc-settings")) {
    expect("the height of what .mc-main scrolls", main.scrollHeight, main.clientHeight);
  }
  root.scrollTop = 0;
  return found;
}

/** Walks every screen of `page` through the sizes. `resize` gives the window's inside a size. */
async function walk(page, origin, resize) {
  const wrong = [];
  for (const text of TEXT) {
    await page.evaluate(async (app_text_percent) => {
      const saved = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ app_text_percent }),
      });
      if (!saved.ok) throw new Error(await saved.text());
    }, text);
    for (const [name, path, opened] of SCREENS) {
      await resize(...FIRST);
      await page.goto(`${origin}/#${path}`);
      // The same document otherwise, with the last screen's state.
      await page.reload();
      await page.waitForFunction(
        (scale) => document.documentElement.style.getPropertyValue("--mc-text-scale") === scale,
        String(text / 100),
      );
      await opened(page);
      for (const [width, height] of [FIRST, ...SIZES]) {
        await resize(width, height);
        await page.waitForFunction(
          ([w, h]) => innerWidth === w && innerHeight === h,
          [width, height],
        );
        for (const fault of await page.evaluate(faults)) {
          wrong.push(`${name}, text at ${text}%, ${width} × ${height}: ${fault}`);
        }
      }
    }
  }
  assert.equal(wrong.length, 0, `${wrong.length} faults:\n${wrong.join("\n")}`);
}

await step("The window never scrolls, in a browser", async () => {
  const { address, stop } = await serve();
  let browser = null;
  try {
    browser = await chromium.launch({
      ...(executablePath ? { executablePath } : { channel: "chrome" }),
    });
    const page = await browser.newPage();
    await page.addInitScript(bridge);
    await page.goto(address);
    await page.locator(".mc-row").first().waitFor();
    await walk(page, new URL(address).origin, (width, height) =>
      page.setViewportSize({ width, height }),
    );
  } finally {
    await browser?.close();
    await stop();
  }
});

await step("The window never scrolls, in the desktop app", async () => {
  const home = mkdtempSync(join(tmpdir(), "morecode-e2e-layout-"));
  const windowed = ["x11", "xvfb"].includes(process.env.MORECODE_E2E_DISPLAY ?? "");
  let app = null;
  try {
    app = await _electron.launch({
      executablePath: createRequire(import.meta.url)("electron"),
      args: [
        resolve(import.meta.dirname, ".."),
        `--user-data-dir=${join(home, "profile")}`,
        windowed ? "--ozone-platform=x11" : "--ozone-platform=headless",
      ],
      env: { ...process.env, MORECODE_HOME: join(home, "data"), MORECODE_UPDATES: "off" },
    });
    const page = await app.firstWindow();
    await page.locator(".mc-row").first().waitFor();
    // A tiling window manager does not ask for the window's minimum size.
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setMinimumSize(1, 1),
    );
    await walk(page, "morecode://app", (width, height) =>
      app.evaluate(
        ({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h),
        [width, height],
      ),
    );
  } finally {
    const closed = app?.waitForEvent("close");
    await app?.evaluate(({ app: shell }) => shell.quit()).catch(() => {});
    await closed;
    rmSync(home, { recursive: true, force: true, maxRetries: 10 });
  }
});
console.log("\nThe layout passed.");
