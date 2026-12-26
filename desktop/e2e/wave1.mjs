/*
 * Wave 1 is done when this passes: steps 1 to 9 of the script in docs/plan.md, on the built app,
 * with no network. Between them it goes round the loop of the MVP redesign (0.5.0): learn a topic
 * (Learn, a lesson marked Read), solve its problem (the date it comes back), review it (Review, on
 * the day after, which the data is moved to), with Today, Starred only and Settings' reset and
 * import on the way. `scripts/e2e.sh` builds it and runs this in a network namespace that has only
 * loopback; run alone, it needs a machine that is offline, and one of:
 *
 * - `MORECODE_BIN`, a release binary with `runtime/` and `packs/` beside it, as a package has them:
 *   the shell of this checkout runs on it.
 * - `MORECODE_APP`, the `AppRun` of an extracted AppImage: the packaged app runs on its own server,
 *   and steps 7 and 8 run the same `AppRun` by the name `morecode` (`scripts/e2e.sh --appimage`).
 *
 * - Electron is headless unless `MORECODE_E2E_DISPLAY` is `x11` (it draws on `$DISPLAY`) or `xvfb`
 *   (`scripts/e2e.sh` starts one, as CI does).
 * - Budgets are the plan's times the factor in `support.mjs`; each measurement is printed.
 * - `MORECODE_E2E_ARTIFACTS` names a folder for a screenshot and the server's log on failure.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  globSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { _electron } from "playwright-core";
import { budget, Mcp, measured, median, online, step, until } from "./support.mjs";

const desktop = resolve(import.meta.dirname, "..");
const repo = resolve(desktop, "..");
const packaged = process.env.MORECODE_APP;
const electron = packaged || createRequire(import.meta.url)("electron");
const binary = packaged ? join(dirname(packaged), "resources/morecode") : process.env.MORECODE_BIN;
assert(binary, "set MORECODE_BIN or MORECODE_APP, or run scripts/e2e.sh");

const root = mkdtempSync(join(tmpdir(), "morecode-e2e-"));
const home = join(root, "data");
const profile = join(root, "profile");
// The throwaway first launch of step 1.
const spare = { home: join(root, "spare", "data"), profile: join(root, "spare", "profile") };
const artifacts = process.env.MORECODE_E2E_ARTIFACTS || join(root, "artifacts");
const env = { ...process.env, MORECODE_HOME: home };
// The packaged app has to find its server by itself.
if (packaged) delete env.MORECODE_BIN;
else env.MORECODE_BIN = binary;
/*
 * An AppImage is the app, or the `morecode` of steps 7 and 8, by the name it was run by, which its
 * runtime leaves in `ARGV0`. Extracted, there is no runtime, so the test says the name.
 */
if (packaged) env.ARGV0 = "MoreCode.AppImage";
const command = packaged || binary;
const commandEnv = packaged ? { ...env, ARGV0: "morecode" } : env;
const windowed = ["x11", "xvfb"].includes(process.env.MORECODE_E2E_DISPLAY ?? "");
const display = windowed ? "--ozone-platform=x11" : "--ozone-platform=headless";
const argsFor = (userData) => [
  ...(packaged ? [] : [desktop]),
  `--user-data-dir=${userData}`,
  display,
];
const args = argsFor(profile);

const SLUG = "longest-substring";
const TITLE = "Longest Substring Without Repeating Characters";
// Every pack ships, and no two share a slug (morecode-core's catalog tests): each problem's folder.
const PROBLEMS = new Map(
  readdirSync(join(repo, "packs"), { withFileTypes: true })
    .filter((pack) => pack.isDirectory())
    .flatMap((pack) => {
      const dir = join(repo, "packs", pack.name, "problems");
      if (!existsSync(dir)) return [];
      return readdirSync(dir).map((slug) => [slug, join(dir, slug)]);
    }),
);
const PACK_CASES = readdirSync(join(PROBLEMS.get(SLUG), "tests")).length;
const meta = (dir) => readFileSync(join(dir, "meta.toml"), "utf8");
const mediumDirs = [...PROBLEMS.values()].filter((dir) =>
  /^difficulty\s*=\s*"medium"/im.test(meta(dir)),
);
const MEDIUM = mediumDirs.length;
const MEDIUM_WINDOWS = mediumDirs.filter((dir) =>
  /^topics\s*=.*"Sliding Window"/m.test(meta(dir)),
).length;

// Step 3: wrong, and with an import ruff flags as unused. It fails the third example, 4 against 3.
const BUGGY = `import os


class Solution:
    def lengthOfLongestSubstring(self, s: str) -> int:
        return len(set(s))
`;
// Passes every example, but moves the window's start back on "abba": 3 where 2 is expected.
const WINDOW_GOES_BACK = `class Solution:
    def lengthOfLongestSubstring(self, s: str) -> int:
        seen = {}
        start = best = 0
        for i, c in enumerate(s):
            if c in seen:
                start = seen[c] + 1
            seen[c] = i
            best = max(best, i - start + 1)
        return best
`;
const FIXED = `class Solution:
    def lengthOfLongestSubstring(self, s: str) -> int:
        seen = {}
        start = best = 0
        for i, c in enumerate(s):
            if seen.get(c, -1) >= start:
                start = seen[c] + 1
            seen[c] = i
            best = max(best, i - start + 1)
        return best
`;
const TWO_SUM = readFileSync(join(PROBLEMS.get("two-sum"), "reference.py"), "utf8");
// Runs alone, as every Submit does, so it holds the machine until its time limit, or until it is cancelled.
const ASLEEP = `import time


class Solution:
    def twoSum(self, nums, target):
        time.sleep(60)
`;

/** Requests the page made to anything but the app itself. */
const offsite = [];
/* The running app, its window and its data directory, each set as soon as it is there. */
let app = null;
let page = null;
let data = home;

/** Starts the app and says how long it took to show Home, which it opens on. */
async function launch(on = { args, env }) {
  const started = performance.now();
  data = on.env.MORECODE_HOME;
  app = await _electron.launch({ executablePath: electron, ...on });
  // Before anything is waited for, so that a failure from here on is on the screenshot.
  page = await app.firstWindow();
  page.on("request", (request) => {
    if (!/^(morecode|data|blob):/.test(request.url())) offsite.push(request.url());
  });
  await homeShown(page);
  return performance.now() - started;
}

/** Today has its due table, and nothing is loading. */
async function homeShown(on) {
  await on.getByRole("heading", { name: "Due for review" }).waitFor();
  await on.locator(".mc-spin").first().waitFor({ state: "detached" });
}

/** Problems has its rows, and nothing is loading. */
async function problemsShown(on) {
  await on.getByRole("tab", { name: /^Problems/, selected: true }).waitFor();
  await on.locator(".mc-row").first().waitFor();
  await on.locator(".mc-spin").first().waitFor({ state: "detached" });
}

const serverInfo = () => {
  try {
    return JSON.parse(readFileSync(join(data, "server.json"), "utf8"));
  } catch {
    return null;
  }
};

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** Closes the window, which quits the app and stops the server it started. */
async function quit() {
  const server = serverInfo();
  const closed = app.waitForEvent("close");
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
  await closed;
  app = null;
  page = null;
  if (server) await until("the app's server to stop", () => !alive(server.pid));
}

/** A route's JSON, through the app's own `morecode://` door. */
const api = (path, method = "GET", body = undefined) =>
  page.evaluate(
    async ({ path, method, body }) => {
      const response = await fetch(path, {
        method,
        headers: body === undefined ? {} : { "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await response.text();
      return { status: response.status, body: text ? JSON.parse(text) : null };
    },
    { path, method, body },
  );

const editor = () => page.getByRole("textbox", { name: "Code" });

/** Replaces the editor's code as a paste would, so nothing is indented again. */
async function write(code) {
  await editor().click();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText(code);
  await until("the editor to hold the code", async () => (await editorCode()) === code.trim());
}

/** The editor's text, line by line as CodeMirror draws it (all of it, for code this short). */
const editorCode = () =>
  editor().evaluate((content) =>
    [...content.querySelectorAll(".cm-line")]
      .map((line) => line.textContent)
      .join("\n")
      .trim(),
  );

/** The colour of the pixel at a point of the window, as it is painted. */
async function pixel({ x, y }) {
  const png = await page.screenshot({ clip: { x, y, width: 1, height: 1 } });
  return page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const canvas = new OffscreenCanvas(image.width, image.height).getContext("2d");
    canvas.drawImage(image, 0, 0);
    return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3);
  }, png.toString("base64"));
}

const luminance = (colour) =>
  colour
    .map((value) => value / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, at) => sum + value * [0.2126, 0.7152, 0.0722][at], 0);
const contrast = (a, b) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

/**
 * The selection's first rectangle stands out from the same line where nothing is selected, above
 * the letters of both, on the active line or off it.
 */
async function highlighted(how) {
  // CodeMirror draws the selection on a frame after it is made.
  await page.locator(".cm-selectionBackground").first().waitFor({ state: "attached" });
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 50))),
  );
  const spots = await page.evaluate(() => {
    const [box] = document.querySelectorAll(".cm-selectionBackground");
    if (!box) return null;
    const selection = box.getBoundingClientRect();
    // What can be seen of the editor: it may be scrolled sideways.
    const view = document.querySelector(".cm-scroller").getBoundingClientRect();
    return {
      inside: { x: Math.min(selection.right, view.right) - 2, y: selection.top + 1 },
      outside: { x: view.right - 20, y: selection.top + 1 },
      // A selection that reaches the line's end is compared with the space under the code.
      below: { x: view.right - 20, y: view.bottom - 30 },
      wide: selection.right > view.right - 24,
    };
  });
  assert(spots, `${how}: nothing is painted as selected`);
  const found = contrast(
    await pixel(spots.inside),
    await pixel(spots.wide ? spots.below : spots.outside),
  );
  assert(found >= 1.4, `${how}: the selection has a contrast of ${found.toFixed(2)}`);
}

const selection = () => page.evaluate(() => getSelection().toString());

const consoleRegion = () => page.getByRole("region", { name: "Console" });
const caseTab = (name) => page.getByRole("tab", { name });
/** The sentence that says when the problem comes back for review, in the console's result. */
const reviewDate = (pattern) =>
  consoleRegion().getByRole("status").filter({ hasText: pattern }).waitFor();

/** A tab of the Test cases tab: an example, a case of one's own, or the one that adds a case. */
const tryTab = (name) =>
  page.getByRole("tablist", { name: "Cases to try" }).getByRole("tab", { name });
/** The value under a heading (`Input`, `Your output`, `Expected`) of the case shown. */
const caseValue = async (label) =>
  (
    await page
      .locator("#mc-case-panel dt", { hasText: new RegExp(`^${label}$`) })
      .locator("xpath=following-sibling::dd[1]")
      .textContent()
  ).trim();

/** Opens a tab of the console, unless it is the one shown: pressing that one folds the console. */
async function showConsole(name) {
  const tab = consoleRegion().getByRole("tab", { name, exact: true });
  if ((await tab.getAttribute("aria-selected")) !== "true") await tab.click();
}
const showResult = () => showConsole("Result");

/** The summary of a finished run: kind, cases, runtime, memory and the rest. */
async function finished(verdict) {
  const shown = consoleRegion().locator("strong", { hasText: new RegExp(`^${verdict}$`) });
  await shown.waitFor({ timeout: 60_000 });
  await until(
    "the run to end",
    async () => (await consoleRegion().getAttribute("aria-busy")) === "false",
  );
  const summary = await shown.locator("xpath=following-sibling::span[1]").textContent();
  // A Run says "Run · 2 of 5 cases correct · …"; an accepted Submit "5 of 5 cases passed · solved in …".
  assert.match(summary, / of \d+ cases? (correct|passed)/);
  return summary.includes(" passed") ? ["Submit", ...summary.split(" · ")] : summary.split(" · ");
}

/** A link of the sidebar: Today, Review, a subject, Settings. */
const sidebar = (name) =>
  page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: new RegExp(`^${name}(\\s|$)`) })
    .first();

/** A subject's place: its row in the sidebar, then its tab, unless that is the one left open (C9). */
async function openPlace(subject, name) {
  await sidebar(subject).click();
  const tab = page
    .getByRole("tablist", { name: subject })
    .getByRole("tab", { name: new RegExp(`^${name}`) });
  if ((await tab.getAttribute("aria-selected")) !== "true") await tab.click();
}

/** The list with no search, filter or set, through Problems: a problem's bar has it, or its tab. */
async function openList() {
  const hash = () => page.evaluate(() => location.hash);
  const onAProblem = /^#\/problems\/./.test(await hash());
  /*
   * Problems always opens the list as it was left (B1), also after a restart (#364): from Home,
   * another screen and a problem's bar alike, never the problem and never a level up. What was left
   * on it, a search or a filter, is then cleared on the list itself.
   */
  if (onAProblem) await sidebar("Problems").click();
  else await openPlace("Algorithms", "Problems");
  await until("the list", async () => /^#\/problems(\?|$)/.test(await hash()));
  await problemsShown(page);
  const filters = page.locator(".mc-filters");
  const search = page.getByRole("searchbox", { name: "Search problems" });
  if ((await search.inputValue()) !== "") await search.fill("");
  for (const select of await filters.locator("select").all()) {
    if ((await select.inputValue()) !== "") await select.selectOption("");
  }
  const starred = filters.getByRole("button", { name: "Starred only" });
  if ((await starred.getAttribute("aria-pressed")) === "true") await starred.click();
  await until("the list's address to have no filters", async () => (await hash()) === "#/problems");
  // The address changes a moment before the screen does: a search typed in between would be
  // written with the filters it is leaving.
  await until("the list to show no filters", async () =>
    filters.evaluate(
      (bar) =>
        !bar.querySelector("[aria-pressed=true]") &&
        [...bar.querySelectorAll("select")].every((one) => one.value === ""),
    ),
  );
  await problemsShown(page);
}

async function openProblem(title) {
  await openList();
  await page.getByRole("searchbox", { name: "Search problems" }).fill(title);
  const row = page.locator(".mc-row", {
    has: page.getByRole("link", { name: title, exact: true }),
  });
  await row.waitFor();
  return row;
}

let failed = true;
try {
  assert(!(await online()), "this machine reaches the network: run it through scripts/e2e.sh");

  await step("1. Open the app: no sign-in, no network", async () => {
    /*
     * The cold start is the app's own: no server, a new data directory and profile. A first launch
     * elsewhere reads Electron and the binary into the page cache, so that a runner's disk is not
     * what is measured.
     */
    await launch({ args: argsFor(spare.profile), env: { ...env, MORECODE_HOME: spare.home } });
    await quit();
    budget("cold start to Home", await launch(), 1500);
    // A first start: no streak and nothing due, and Start here with the path's first topic.
    const main = page.getByRole("main");
    await main.getByText("Start a streak today.").waitFor();
    assert.equal(
      await main.getByRole("list", { name: "Your numbers" }).getByRole("listitem").count(),
      4,
    );
    await main.getByText("Nothing to review today.").waitFor();
    await main.getByRole("heading", { name: "Start here" }).waitFor();
    await main.getByText(/^.+ · \d+ min read$/).waitFor();
    await main.getByRole("link", { name: /^Read / }).waitFor();
    if (packaged) {
      const server = readlinkSync(`/proc/${serverInfo().pid}/exe`);
      assert.equal(server, realpathSync(binary), "the server is not the package's own");
    }
    assert.equal(await page.evaluate(() => location.origin), "morecode://app");
    assert.equal(await page.getByText(/sign in|log in|account/i).count(), 0);
    const reached = await app.evaluate(async () => {
      try {
        await fetch("http://1.1.1.1/", { signal: AbortSignal.timeout(3000) });
        return true;
      } catch {
        return false;
      }
    });
    assert(!reached, "the app reached the network");
  });

  await step("Learn: the path, and Sliding Window's lesson read to its end", async () => {
    // Algorithms opens at Learn the first time.
    await sidebar("Algorithms").click();
    const main = page.getByRole("main");
    await main.getByRole("heading", { level: 1, name: "Algorithms" }).waitFor();
    await main.getByRole("tab", { name: "Learn", selected: true }).waitFor();
    const path = (await api("/api/path")).body;
    assert(path.total > 0, "the bundled packs have no learning path");
    await until(
      "every topic of the path",
      async () => (await main.locator(".mc-learn-list").getByRole("link").count()) === path.total,
    );
    const topic = path.topics.find((one) => one.name === "Sliding Window");
    assert(topic && topic.lesson.parts.length > 0, "Sliding Window has no lesson");
    // The row is the topic's name, with no number (B13).
    await main
      .locator(".mc-learn-row")
      .filter({ has: page.locator(".mc-learn-name", { hasText: /^Sliding Window$/ }) })
      .click();
    await main.getByRole("heading", { level: 1, name: "Sliding Window" }).waitFor();
    assert.equal(await page.evaluate(() => location.hash), `#/learn/${topic.slug}`);
    // Each part ends with the next (B5); Read waits at the end of the last one.
    const end = main.getByRole("navigation", { name: "Lesson" });
    assert.equal(
      await end.getByRole("button", { name: "Read" }).count(),
      topic.lesson.parts.length > 1 ? 0 : 1,
    );
    for (const part of topic.lesson.parts.slice(1)) {
      await end.getByRole("link", { name: /^Next: / }).click();
      await until("the next part", async () =>
        (await page.evaluate(() => location.hash)).endsWith(`/${part.slug}`),
      );
    }
    await until(
      "the last part, which has no Next",
      async () => (await end.getByRole("link", { name: /^Next: / }).count()) === 0,
    );
    const read = end.getByRole("button", { name: "Read" });
    await read.click();
    await until(
      "the lesson to be read",
      async () => (await read.getAttribute("aria-pressed")) === "true",
    );
    const after = (await api("/api/path")).body.topics.find((one) => one.slug === topic.slug);
    assert.equal(after.lesson.read, true);
    assert.equal(after.state, "in_progress");

    // Today picks up where the path is: the topic whose lesson was read.
    await sidebar("Today").click();
    await homeShown(page);
    await page
      .getByRole("main")
      .getByText(/^lesson read · 0 of \d+ problems solved$/)
      .waitFor();
  });

  await step("2. Filter Medium and Sliding Window, open Longest Substring, star it", async () => {
    // From Today the list is its subject's row and its tab away.
    await openPlace("Algorithms", "Problems");
    await problemsShown(page);
    // A keystroke in the search, over the whole list: typing and erasing.
    const search = page.getByRole("searchbox", { name: "Search problems" });
    const times = await search.evaluate(async (box) => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      const count = document.querySelector(".mc-problems-count");
      const type = (value) => {
        set.call(box, value);
        box.dispatchEvent(new Event("input", { bubbles: true }));
      };
      /** Until the count says `expected`: the list was filtered and drawn, however it was scheduled. */
      const shown = (expected) =>
        new Promise((done) => {
          if (count.textContent === expected) return done();
          const watch = new MutationObserver(() => {
            if (count.textContent !== expected) return;
            watch.disconnect();
            done();
          });
          watch.observe(count, { childList: true, characterData: true, subtree: true });
        });
      const words = ["subs", "tree", "merge", "valid", "two"];
      const typed = words.flatMap((word) => {
        const prefixes = [...word].map((_, i) => word.slice(0, i + 1));
        return [...prefixes, ...prefixes.reverse().slice(1), ""];
      });
      // What each value shows, untimed; a keystroke that changes nothing is left out.
      const keys = [];
      const atStart = count.textContent;
      for (const value of typed) {
        type(value);
        await new Promise((done) => setTimeout(done, 30));
        if (count.textContent !== (keys.at(-1)?.expected ?? atStart))
          keys.push({ value, expected: count.textContent });
      }
      const taken = [];
      // The first round only warms the code up.
      for (const round of [0, 1, 2]) {
        for (const { value, expected } of keys) {
          const before = performance.now();
          type(value);
          await shown(expected);
          void document.body.offsetHeight; // and the layout it causes
          if (round > 0) taken.push(performance.now() - before);
        }
      }
      return taken;
    });
    assert(times.length >= 20, `only ${times.length} keystrokes changed the list`);
    budget("search keystroke (median)", median(times), 16);

    await search.fill("");
    const difficulty = page.getByRole("combobox", { name: "Difficulty" });
    await difficulty.selectOption("medium");
    // Checked before the topic: the topic alone can give the same rows with the difficulty ignored,
    // as the starter pack's only Sliding Window problem is Medium.
    assert(MEDIUM > 0 && MEDIUM < PROBLEMS.size, `${MEDIUM} of the packs' problems are Medium`);
    const mediums = `${MEDIUM} of ${PROBLEMS.size} problems · 0 solved`;
    await until(
      `the count to say "${mediums}"`,
      async () => (await page.locator(".mc-problems-count").textContent()) === mediums,
    );
    await page.getByRole("combobox", { name: "Topic" }).selectOption("Sliding Window");
    assert.equal(await difficulty.inputValue(), "medium");
    const hash = decodeURIComponent(await page.evaluate(() => location.hash));
    assert.match(hash, /difficulty=medium/);
    assert.match(hash, /topic=Sliding[ +]Window/);
    await until(
      `${MEDIUM_WINDOWS} rows`,
      async () => (await page.locator(".mc-row").count()) === MEDIUM_WINDOWS,
    );
    await page.getByRole("link", { name: TITLE, exact: true }).click();
    await until("the problem", async () =>
      (await page.evaluate(() => location.hash)).startsWith(`#/problems/${SLUG}`),
    );

    const star = page.getByRole("button", { name: `Star ${TITLE}` });
    await star.click();
    await until("the star", async () => (await star.getAttribute("aria-pressed")) === "true");
    await until(
      "the server to have the star",
      async () => (await api(`/api/problems/${SLUG}`)).body.starred,
    );
  });

  await step("3. Write a buggy version: ruff flags the unused import", async () => {
    await write(BUGGY);
    await page.locator(".cm-lintRange-warning").first().waitFor({ timeout: 15_000 });
    await editor().press("Control+Shift+M");
    const panel = page.locator(".cm-panel-lint");
    await panel.waitFor();
    const found = await panel.textContent();
    assert.match(found, /F401/);
    assert.match(found, /`os` imported but unused/);
    await page.keyboard.press("Escape"); // closes the panel
  });

  await step("The editor selects by word, and every selection can be seen", async () => {
    for (const scheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme: scheme });
      await editor().click();
      await page.keyboard.press("Control+Home");
      await page.keyboard.press("Control+ArrowRight");
      await page.keyboard.press("Control+Shift+ArrowRight");
      assert.equal(await selection(), " os");
      await highlighted(`${scheme}, keys, on the active line`);
      await editor().evaluate((content) => content.blur());
      await highlighted(`${scheme}, without the focus`);

      // On the first word, with the mouse: an element of the line would be scrolled to, which can
      // leave it under the gutter.
      const word = await page.locator(".cm-scroller").evaluate((scroller) => {
        scroller.scrollTo(0, 0);
        const line = scroller.querySelector(".cm-line").getBoundingClientRect();
        return { x: line.left + 12, y: line.top + line.height / 2 };
      });
      await page.mouse.dblclick(word.x, word.y);
      assert.equal(await selection(), "import");
      await highlighted(`${scheme}, a double click`);

      await page.keyboard.press("Control+A");
      await highlighted(`${scheme}, everything, off the active line`);
      await page.keyboard.press("Control+Home");
    }
    await page.emulateMedia({ colorScheme: null });
  });

  await step("4. Run: a case fails, 3 against 2; keep a failing case as a test case", async () => {
    await page.getByRole("button", { name: "Run", exact: true }).click();
    // A Run is the examples, then the user's cases; there are none yet.
    const examples = Number((await finished("Wrong answer"))[1].match(/of (\d+) cases/)[1]);
    // len(set("pwwkew")) is 4: the third example.
    await caseTab("Case 3: Wrong answer").waitFor();
    assert.equal(await caseTab("Case 3: Wrong answer").getAttribute("aria-selected"), "true");
    assert.equal(await caseValue("Input"), 's = "pwwkew"');
    assert.equal(await caseValue("Your output"), "4");
    assert.equal(await caseValue("Expected"), "3");
    await page.getByRole("button", { name: "Keep as test case" }).click();
    await page.getByText("Kept in your test cases. Run includes it.").waitFor();
    await showConsole("Test cases");
    await tryTab(`Case ${examples + 1} (yours)`).waitFor();

    // A case of one's own, for the bug the examples miss.
    await tryTab("Add case").click();
    await page.locator('textarea[name="s"]').fill('"abba"');
    await page.locator('textarea[name="expected"]').fill("2");
    await page.getByRole("button", { name: "Add case" }).click();
    await tryTab(`Case ${examples + 2} (yours)`).waitFor();

    await write(WINDOW_GOES_BACK);
    await editor().press("Control+Enter");
    await showResult();
    const summary = await finished("Wrong answer");
    assert.equal(summary[1], `${examples + 1} of ${examples + 2} cases correct`);
    // The kept case is in this Run, and passes.
    const kept = caseTab(`Case ${examples + 1} (yours): Accepted`);
    await kept.click();
    assert.equal(await caseValue("Input"), 's = "pwwkew"');
    // The one added by hand fails: output 3 and expected 2.
    await caseTab(`Case ${examples + 2} (yours): Wrong answer`).click();
    assert.equal(await caseValue("Input"), 's = "abba"');
    assert.equal(await caseValue("Your output"), "3");
    assert.equal(await caseValue("Expected"), "2");
  });

  await step("5. Fix it and Submit: Accepted, every case, with runtime and memory", async () => {
    await write(FIXED);
    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await showResult();
    const summary = await finished("Accepted");
    console.log(`  ${summary.join(" · ")}`);
    const [kind, cases] = summary;
    assert.equal(kind, "Submit");
    assert.equal(cases, `${PACK_CASES} of ${PACK_CASES} cases passed`);
    // The card under the verdict has both, next to the reference solution's.
    const card = consoleRegion().getByRole("figure", {
      name: "Your solution against the reference solution",
    });
    const compared = await card.textContent();
    console.log(`  ${compared}`);
    assert.match(compared, /^CPU time[\d.]+× the referenceYours\d+(\.\d+)? (µs|ms|s)Reference/);
    assert.match(compared, /Memory.*Yours(< 0\.1|\d+(\.\d+)?) MBReference/);
    // Solved for the first time: it comes back the next day, the first step of four.
    await reviewDate(/^Comes back for review tomorrow, .*\. Then on day 3, 7 and 30\.$/);
    // The draft reaches the server before the app is closed.
    await page
      .getByRole("status")
      .filter({ hasText: /^Saved$/ })
      .waitFor();
    await until("the server to have the draft", async () => {
      const draft = (await api(`/api/drafts/${SLUG}`)).body;
      return draft?.code?.trim() === FIXED.trim();
    });
  });

  let history = [];
  await step(
    "6. Quit and reopen: the draft, the star, the history and the solved status",
    async () => {
      await quit();
      const took = await launch();
      console.log(`  warm start to Home: ${took.toFixed(0)} ms`);
      // Today is where the app opens; Algorithms leads to the tab that was left, the list as it was.
      assert.equal(await page.evaluate(() => location.hash), "#/today");
      await page.getByRole("link", { name: /^Today$/ }).waitFor();
      await until("Algorithms to lead to the list", async () =>
        /^#\/problems(\?|$)/.test(await sidebar("Algorithms").getAttribute("href")),
      );

      const row = await openProblem(TITLE);
      assert.equal(await row.getByRole("img", { name: "Done" }).count(), 1);
      assert.equal(
        await row.getByRole("button", { name: `Star ${TITLE}` }).getAttribute("aria-pressed"),
        "true",
      );
      await row.getByRole("link", { name: TITLE, exact: true }).click();
      await editor().waitFor();
      assert.equal(await editorCode(), FIXED.trim());
      assert.equal(
        await page.getByRole("button", { name: `Star ${TITLE}` }).getAttribute("aria-pressed"),
        "true",
      );
      // The case kept from step 4's failing example, and the one added by hand.
      await showConsole("Test cases");
      const mine = tryTab(/\(yours\)$/);
      await until("both test cases", async () => (await mine.count()) === 2);
      const shown = async () => [
        await page.locator('textarea[name="s"]').inputValue(),
        await page.locator('textarea[name="expected"]').inputValue(),
      ];
      await mine.nth(0).click();
      assert.deepEqual(await shown(), ['"pwwkew"', "3"]);
      await mine.nth(1).click();
      assert.deepEqual(await shown(), ['"abba"', "2"]);
      await page.getByRole("tab", { name: "Submissions" }).click();
      const panel = page.getByRole("tabpanel", { name: "Submissions" });
      const opens = panel.getByRole("button", { name: /^Open (Run|Submit) \d+: / });
      await until("the history", async () => (await opens.count()) === 3);
      history = (await opens.evaluateAll((all) => all.map((one) => one.getAttribute("aria-label"))))
        .map((label) => label.match(/^Open (Run|Submit) (\d+): (.+)$/))
        .map(([, mode, id, verdict]) => ({ mode, id: Number(id), verdict }));
      assert.deepEqual(history.map(({ mode, verdict }) => `${mode}: ${verdict}`).sort(), [
        "Run: Wrong answer",
        "Run: Wrong answer",
        "Submit: Accepted",
      ]);
    },
  );

  await step("Problems: Starred only lists the starred problem, and only it", async () => {
    await openList();
    const main = page.getByRole("main");
    const rows = main.locator(".mc-row");
    // The list draws its rows as GET /api/problems answers: wait for the whole of it.
    await until("the whole list", async () => (await rows.count()) > 1);
    const all = await rows.count();
    const starred = main.getByRole("button", { name: "Starred only" });
    await starred.click();
    assert.equal(await starred.getAttribute("aria-pressed"), "true");
    assert.match(await page.evaluate(() => location.hash), /starred/);
    await until("one row", async () => (await rows.count()) === 1);
    await rows.getByRole("link", { name: TITLE, exact: true }).waitFor();
    await starred.click();
    await until("every row again", async () => (await rows.count()) === all);
    // The list reads the problems when it opens: left open, it would not see what the CLI and
    // MCP steps change on the server.
    await sidebar("Today").click();
    await until("Today", async () => (await page.evaluate(() => location.hash)) === "#/today");
  });

  await step("Budget: a Two Sum run", async () => {
    const times = await page.evaluate(async (code) => {
      const taken = [];
      for (let i = 0; i < 6; i++) {
        const before = performance.now();
        const queued = await fetch("/api/runs", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ slug: "two-sum", code }),
        });
        const { id } = await queued.json();
        const events = await (await fetch(`/api/runs/${id}/events`)).text();
        if (!events.includes('"verdict":"accepted"')) throw new Error(events);
        // The first warms the server and Python's files up.
        if (i > 0) taken.push(performance.now() - before);
      }
      return taken;
    }, TWO_SUM);
    budget("a Two Sum run, queued to verdict (median of 5)", median(times), 300);
  });

  await step("7. `morecode history longest-substring` shows the same submissions", async () => {
    const cli = (...rest) => {
      // The timeout is for an app that opens instead of the command, and never ends.
      const done = spawnSync(command, rest, { env: commandEnv, encoding: "utf8", timeout: 60_000 });
      assert.ifError(done.error);
      assert.equal(done.status, 0, `morecode ${rest.join(" ")}: ${done.stderr}`);
      return done.stdout;
    };
    const server = serverInfo();
    const listed = JSON.parse(cli("--json", "history", SLUG));
    const modes = { run: "Run", submit: "Submit" };
    assert.deepEqual(
      listed.map(({ id, mode }) => `${modes[mode]} ${id}`).sort(),
      history.map(({ id, mode }) => `${mode} ${id}`).sort(),
    );
    const shown = cli("history", SLUG);
    console.log(shown.replace(/^/gm, "  ").trimEnd());
    for (const { id, verdict } of history) {
      const line = shown.split("\n").find((one) => one.includes(`#${id} `));
      assert(line, `#${id} is not in:\n${shown}`);
      assert(line.toLowerCase().includes(verdict.toLowerCase()), line);
    }
    // It asked the app's server rather than starting one of its own.
    assert.equal(serverInfo()?.pid, server.pid);
  });

  await step("A release build teaches the shipped subjects, without the sample pack", async () => {
    const done = spawnSync(command, ["--json", "subjects"], {
      env: commandEnv,
      encoding: "utf8",
      timeout: 60_000,
    });
    assert.ifError(done.error);
    assert.equal(done.status, 0, `morecode subjects: ${done.stderr}`);
    const subjects = JSON.parse(done.stdout);
    // The subjects of the shipped packs of lessons, `packs/<subject>-core/`, in the order of the
    // subjects: System design, then those that came after it.
    const order = ["system-design", "data-engineering", "machine-learning"];
    const lessons = readdirSync(join(repo, "packs"))
      .map((name) => readFileSync(join(repo, "packs", name, "pack.toml"), "utf8"))
      .map((manifest) => manifest.match(/^subject = "(.+)"$/m)[1])
      .filter((id) => id !== "algorithms")
      .sort((a, b) => order.indexOf(a) - order.indexOf(b));
    assert(!lessons.some((id) => !order.includes(id)), `a shipped subject not in ${order}`);
    assert.deepEqual(
      subjects.map(({ id }) => id),
      ["algorithms", ...lessons],
      "a shipped subject is not in a release build",
    );
    // Each has the topics and pages of its pack.
    for (const id of lessons) {
      const pack = join(repo, `packs/${id}-core`);
      const path = readFileSync(join(pack, `roadmaps/${id}.toml`), "utf8");
      const subject = subjects.find((one) => one.id === id);
      assert.deepEqual(subject.packs, [`${id}-core`]);
      assert.equal(subject.topics, path.match(/^\[\[topics\]\]$/gm).length, id);
      const pages = readdirSync(join(pack, "wiki")).filter((f) => f.endsWith(".md"));
      assert.equal(subject.pages, pages.length, id);
    }
    for (const id of lessons) {
      // The first page listed is the overview of the first topic of its path.
      const path = readFileSync(join(repo, `packs/${id}-core/roadmaps/${id}.toml`), "utf8");
      const topic = path.match(/^name = "(.+)"$/m)[1];
      const first = readdirSync(join(repo, `packs/${id}-core/wiki`))
        .filter((f) => f.endsWith(".md"))
        .map((f) => [f.slice(0, -3), readFileSync(join(repo, `packs/${id}-core/wiki`, f), "utf8")])
        .find(
          ([, page]) => page.includes(`topics = ["${topic}"]`) && /^overview = /m.test(page),
        )[0];
      const written = (folder, end) =>
        readdirSync(join(repo, `packs/${id}-core`, folder)).filter((f) => f.endsWith(end));
      const wiki = spawnSync(command, ["--json", "wiki", "--subject", id], {
        env: commandEnv,
        encoding: "utf8",
        timeout: 60_000,
      });
      assert.equal(wiki.status, 0, `morecode wiki --subject ${id}: ${wiki.stderr}`);
      const pages = JSON.parse(wiki.stdout);
      assert.equal(pages.length, written("wiki", ".md").length);
      assert.equal(pages[0].slug, first);
      assert(
        !pages.some(({ slug }) => slug === "requirements"),
        "the sample pack is in a release build",
      );

      // The shipped quizzes, and not the sample pack's.
      const quizzes = spawnSync(command, ["--json", "quizzes", "--subject", id], {
        env: commandEnv,
        encoding: "utf8",
        timeout: 60_000,
      });
      assert.equal(quizzes.status, 0, `morecode quizzes --subject ${id}: ${quizzes.stderr}`);
      const listed = JSON.parse(quizzes.stdout);
      assert.deepEqual(
        listed.map(({ slug }) => `${slug}.toml`).sort(),
        written("quizzes", ".toml").sort(),
      );
    }
  });

  await step(
    "8. An agent, through MCP, lists the unsolved Medium problems and submits one",
    async () => {
      const server = serverInfo();
      const mcp = new Mcp(command, commandEnv);
      try {
        await mcp.start();
        const unsolved = { difficulty: ["medium"], status: ["todo", "attempted"] };
        const before = await mcp.call("list_problems", unsolved);
        assert(before.length > 0);
        assert(before.every((one) => one.difficulty === "medium" && one.status !== "solved"));
        assert(!before.some((one) => one.slug === SLUG), "the solved problem is listed");
        const chosen = before[0];
        const problem = await mcp.call("get_problem", { slug: chosen.slug });
        assert.equal(problem.hints, undefined);
        // The agent's answer: the pack's reference solution.
        const code = readFileSync(join(PROBLEMS.get(chosen.slug), "reference.py"), "utf8");
        const judged = await mcp.call("submit_solution", { slug: chosen.slug, code });
        assert.equal(judged.finished.verdict, "accepted", JSON.stringify(judged.finished));
        const after = await mcp.call("list_problems", unsolved);
        assert.deepEqual(
          after.map((one) => one.slug),
          before.map((one) => one.slug).filter((slug) => slug !== chosen.slug),
        );
        console.log(`  submitted ${chosen.slug}: accepted`);
        // The same server as the app's, so the app shows it solved.
        assert.equal(serverInfo()?.pid, server.pid);
        const row = await openProblem(chosen.title);
        await row.getByRole("img", { name: "Done" }).waitFor();
      } finally {
        await mcp.close();
      }
    },
  );

  await step("9. A Submit runs alone: a second one waits in the queue", async () => {
    // The problem is opened first: the sleeper ends at its time limit, a few seconds after it
    // starts, so only the click on Submit comes between its start and the queued job.
    const row = await openProblem(TITLE);
    await row.getByRole("link", { name: TITLE, exact: true }).click();
    await until("the draft", async () => (await editorCode()) === FIXED.trim());

    // The first job, from another problem: Run and Submit are off while this problem's runs.
    await page.evaluate(async (code) => {
      const queued = await fetch("/api/submissions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug: "two-sum", code }),
      });
      const { id } = await queued.json();
      window.e2eFirst = { id, events: "" };
      window.e2eFirst.done = (async () => {
        const reader = (await fetch(`/api/runs/${id}/events`)).body.getReader();
        const text = new TextDecoder();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) return;
          window.e2eFirst.events += text.decode(value, { stream: true });
        }
      })();
    }, ASLEEP);
    await until("the first job to start", () =>
      page.evaluate(() => window.e2eFirst.events.includes("event: started")),
    );

    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await showResult();
    await consoleRegion().getByText("Waiting in the queue, position 1").waitFor();
    assert.equal(await consoleRegion().getAttribute("aria-busy"), "true");

    const first = await page.evaluate(() => window.e2eFirst.id);
    const cancelled = await api(`/api/runs/${first}`, "DELETE");
    // 409 if its time limit ended it first.
    assert([204, 409].includes(cancelled.status), JSON.stringify(cancelled));
    const [kind, cases] = await finished("Accepted");
    assert.equal(`${kind} · ${cases}`, `Submit · ${PACK_CASES} of ${PACK_CASES} cases passed`);
  });

  await step(
    "Review: the solved problem comes back the next day, and passes its review",
    async () => {
      // Out of the workspace first: its bar has only "‹ Problems".
      await openList();
      await sidebar("Review").click();
      let main = page.getByRole("main");
      await main.getByRole("heading", { level: 1, name: "Review" }).waitFor();
      await main.getByText(/^Nothing to review today\./).waitFor();
      await main.getByRole("tab", { name: /^Upcoming/ }).click();
      const coming = main.getByRole("tabpanel").getByRole("row", { name: new RegExp(TITLE) });
      await coming.getByText("Tomorrow").waitFor();

      // No clock can be moved here, so the day moves: with the app closed, this problem's past goes
      // back a day, and its first solve was yesterday. The data is this run's own (`home`, in a
      // folder of its own under the system's temporary one), never the user's.
      await quit();
      assert(home.startsWith(root), `${home} is not this run's data`);
      const db = new DatabaseSync(join(home, "morecode.db"));
      const DAY = 86_400_000;
      try {
        for (const sql of [
          "UPDATE submissions SET created_at = created_at - ? WHERE slug = ?",
          "UPDATE attempt_events SET at = at - ?1, made_at = made_at - ?1 WHERE slug = ?2",
          "UPDATE review_dates SET set_at = set_at - ? WHERE slug = ?",
          "UPDATE progress SET solved_at = solved_at - ? WHERE slug = ?",
        ]) {
          db.prepare(sql).run(DAY, SLUG);
        }
      } finally {
        db.close();
      }
      await launch();

      // Today has it due, and starts the review. The window is a new one, and so is its main.
      main = page.getByRole("main");
      const start = main.getByRole("link", { name: "Start review · 1", exact: true });
      await start.waitFor();
      await main.getByRole("link", { name: `${TITLE}, review` }).waitFor();
      await start.click();
      await page.getByRole("heading", { level: 1, name: TITLE }).waitFor();
      assert.match(await page.evaluate(() => location.hash), /from=review/);
      // A review starts on an empty editor: the old code stays hidden until the Submit.
      await until("the editor to be emptied", async () => (await editorCode()) !== FIXED.trim());
      await write(FIXED);
      await page.getByRole("button", { name: "Submit", exact: true }).click();
      await showResult();
      await finished("Accepted");
      // Passed cleanly: the next step, three days on.
      await reviewDate(/^Comes back for review in 3 days, .*\. Then on day 7 and 30\.$/);

      // Back the way it came, to a queue with nothing left in it, then Home says the same.
      await page.getByRole("link", { name: "Review", exact: true }).click();
      await main.getByRole("heading", { level: 1, name: "Review" }).waitFor();
      await main.getByText(/^Nothing to review today\./).waitFor();
      await sidebar("Today").click();
      await homeShown(page);
      await main.getByText("Nothing to review today.").waitFor();
    },
  );

  // System design end to end, with the shipped pack: Learn, a lesson, cards, a quiz and Review
  // with a deck whose card is due.
  await step("System design: Learn, a lesson, cards, a quiz, and Review with a deck", async () => {
    const path = (await api("/api/path?subject=system-design")).body;
    assert.deepEqual(
      path.topics.map((one) => one.name),
      ["Foundations", "Case studies"],
    );
    const [foundations] = path.topics;
    // The numbers of the whole subject count the case studies too, however many there are by now.
    const allCards = path.topics.reduce((sum, topic) => sum + topic.cards, 0);
    const allQuizzes = (await api("/api/quizzes?subject=system-design")).body.length;
    assert.equal(foundations.lesson.parts.length, 11);
    assert.equal(foundations.cards, 50);

    // Learn: Foundations, one guide part, then the last part with its Practice section.
    await sidebar("System design").click();
    const main = page.getByRole("main");
    await main.getByRole("heading", { level: 1, name: "System design" }).waitFor();
    await main.getByRole("tab", { name: "Learn", selected: true }).waitFor();
    await main
      .locator(".mc-learn-row")
      .filter({ has: page.locator(".mc-learn-name", { hasText: /^Foundations$/ }) })
      .click();
    await main.getByRole("heading", { level: 1, name: "Foundations" }).waitFor();
    assert.equal(await page.evaluate(() => location.hash), "#/sd/learn/foundations");

    const folded = main.getByRole("button", { name: /^In this lesson/ });
    const parts = main.getByRole("navigation", { name: "Parts" });
    // In a wide window the list is beside the text; narrower, it is folded over it.
    const openParts = async () => {
      if (await folded.count()) await folded.click();
    };
    await openParts();
    await parts.getByRole("link", { name: /^Caching$/ }).click();
    await until("the Caching part", async () =>
      (await page.evaluate(() => location.hash)).endsWith("/caching-basics"),
    );
    // The page is titled with the part, and its facts are the part's own (C5).
    await main.getByRole("heading", { level: 1, name: "Caching", exact: true }).waitFor();
    await main
      .locator(".mc-lesson-facts")
      .filter({ hasText: /^Part 6 of 11 · \d+ min read · 0 of 5 cards known$/ })
      .waitFor();
    await main
      .locator(".mc-lesson-body")
      .getByRole("heading", { name: "Cache architectures" })
      .waitFor();
    await openParts();
    await parts.getByRole("link", { name: /^The interview guide$/ }).click();
    await until("the last part", async () =>
      (await page.evaluate(() => location.hash)).endsWith("/interview-guide"),
    );
    // It ends with its own cards and quiz, then the whole topic in two rows, which open Cards &
    // quizzes at Foundations (C11). No quiz is listed twice.
    const whole = main.getByRole("region", { name: "The whole topic" });
    const quizzes = whole.getByRole("link", { name: /^Quizzes, 0 of 10 passed, / });
    await quizzes.waitFor();
    await main
      .getByRole("region", { name: "Practice this part" })
      .getByRole("link", { name: /^Quiz: / })
      .waitFor();
    assert.equal(await main.getByRole("link", { name: /^Quiz: / }).count(), 1);
    const flashcards = whole.getByRole("link", {
      name: /^Flashcards, Foundations, 50 cards, /,
    });
    for (const row of [quizzes, flashcards]) {
      await row.click();
      await main.getByRole("tab", { name: /^Cards & quizzes/, selected: true }).waitFor();
      const fold = main.getByRole("button", { name: "Hide the parts of Foundations" });
      await fold.waitFor();
      await until("Foundations to be in view", () =>
        fold.evaluate((button) => {
          const { top, bottom } = button.getBoundingClientRect();
          return top >= 0 && bottom <= innerHeight;
        }),
      );
      // Folded again, so that each row is seen to open it.
      await fold.click();
      await main.getByRole("button", { name: "Show the parts of Foundations" }).waitFor();
      await page.goBack();
      await whole.waitFor();
    }

    // Read marks every part. Study cards starts the deck; one card right, one wrong.
    const lessonEnd = main.getByRole("navigation", { name: "Lesson" });
    const read = lessonEnd.getByRole("button", { name: "Read" });
    await read.click();
    await until(
      "the lesson to be read",
      async () => (await read.getAttribute("aria-pressed")) === "true",
    );
    await lessonEnd.getByRole("link", { name: "Study cards" }).click();
    // The progress line says how far along it is, and the bar the score, from the first answer (C7).
    const position = page.locator(".mc-session-position");
    const score = page.locator(".mc-bar-count");
    await position.filter({ hasText: /^1 of 50$/ }).waitFor();
    assert.equal(await score.textContent(), "");
    await page.keyboard.press("Space");
    await page.getByRole("button", { name: /I got it right/ }).waitFor();
    await page.keyboard.press("2");
    await position.filter({ hasText: /^2 of 50$/ }).waitFor();
    await score.filter({ hasText: /^1 right so far$/ }).waitFor();
    await page.keyboard.press("Space");
    await page.getByRole("button", { name: /I got it wrong/ }).waitFor();
    await page.keyboard.press("1");
    await page.getByRole("button", { name: /Show answer/ }).waitFor();
    await page.locator(".mc-app-bar-up").click();
    await whole.waitFor();

    // Cards & quizzes: one known, one due; take the Caching quiz and pass it.
    await openPlace("System design", "Cards & quizzes");
    await main.getByRole("tab", { name: "Cards & quizzes 1 due", selected: true }).waitFor();
    await main.locator(".mc-list-table").waitFor();
    const line = await main.locator(".mc-cards-line").textContent();
    assert.equal(line, `1 of ${allCards} cards known · 0 of ${allQuizzes} quizzes passed`);
    await main.getByRole("link", { name: "Study the 1 due" }).waitFor();
    // One list: Foundations folds open into its parts, each with its quiz on its row (C4).
    await main.getByRole("link", { name: "Foundations, flashcards, 1 due, study" }).waitFor();
    await main.getByRole("button", { name: "Show the parts of Foundations" }).click();
    await main.getByRole("link", { name: "Quiz: Caching, not taken" }).waitFor();
    const inParts = main.locator(".mc-cards-part").getByRole("link", { name: /^Quiz: / });
    assert.equal(await inParts.count(), 10);
    await main.getByRole("link", { name: "Quiz: Caching, not taken" }).click();
    for (const [at, letter] of ["a", "c", "b", "d", "a"].entries()) {
      await position.filter({ hasText: `${at + 1} of 5` }).waitFor();
      await page.getByRole("radiogroup", { name: "Choices" }).waitFor();
      await page.keyboard.press(letter);
      await page.keyboard.press("Enter");
      await page.getByText(/^Right\.$/).waitFor();
      await score.filter({ hasText: `${at + 1} right so far` }).waitFor();
      await page.keyboard.press("Enter");
    }
    await page.getByRole("heading", { level: 1, name: "Passed" }).waitFor();
    await page.locator(".mc-app-bar-up").click();
    await main.getByRole("tab", { name: /^Cards & quizzes/, selected: true }).waitFor();
    // The topic is still open, and the passed quiz is a tick and its score.
    const quiz = main.getByRole("link", { name: "Quiz: Caching, best 5 of 5" });
    await quiz.waitFor();
    assert.equal(await quiz.getByRole("img", { name: "Passed" }).count(), 1);
    assert.equal(
      await main.locator(".mc-cards-line").textContent(),
      `1 of ${allCards} cards known · 1 of ${allQuizzes} quizzes passed`,
    );

    // Review has the Foundations deck as one due row, under its subject; answer its card right.
    await sidebar("Review").click();
    await main.getByRole("heading", { level: 1, name: "Review" }).waitFor();
    await main.getByRole("heading", { name: "System design · 1 deck" }).waitFor();
    await main.getByRole("link", { name: "Foundations, flashcards, 1 due, review" }).click();
    await position.filter({ hasText: /^1 of 1$/ }).waitFor();
    await page.keyboard.press("Space");
    await page.getByRole("button", { name: /I got it right/ }).waitFor();
    await page.keyboard.press("2");
    await page.getByRole("heading", { level: 1, name: "Session complete" }).waitFor();
    await page.locator(".mc-app-bar-up").click();
    await main.getByRole("heading", { level: 1, name: "Review" }).waitFor();
    await main.getByText(/^Nothing to review today\./).waitFor();

    // Today has every subject: the numbers count the cards of all the shipped packs, however many
    // there are by now, and Pick up has the Foundations card.
    const shippedCards = globSync("packs/*/cards/*.toml", { cwd: repo })
      .map((file) => readFileSync(join(repo, file), "utf8").match(/^\[\[cards\]\]$/gm).length)
      .reduce((sum, cards) => sum + cards, 0);
    await sidebar("Today").click();
    await homeShown(page);
    const numbers = main.getByRole("list", { name: "Your numbers" });
    await numbers.filter({ hasText: `of ${shippedCards} cards known` }).waitFor();
    await main.getByText("Continue Foundations", { exact: true }).waitFor();
  });

  // Issues #352 and #401: the data leaves the app, goes, and comes back, without a reload.
  await step("Export through the save dialog, Reset, then Import brings it all back", async () => {
    // Nobody can press the save dialog here: it names a file in the run's folder.
    const saved = join(root, "exported.db");
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath });
    }, saved);
    await page.evaluate(() => {
      location.hash = "#/settings";
    });
    await page.getByRole("heading", { level: 1, name: "Settings" }).waitFor();
    const main = page.getByRole("main");
    const said = (text) => main.getByRole("status").filter({ hasText: text }).waitFor();
    await main.getByRole("button", { name: "Export…" }).click();
    await said(`Saved the backup to ${saved}.`);
    assert.equal(readFileSync(saved).subarray(0, 15).toString(), "SQLite format 3");

    await main.getByRole("button", { name: "Reset progress" }).click();
    const reset = page.getByRole("dialog", { name: "Reset all progress?" });
    await reset.getByLabel("Type RESET to confirm").fill("RESET");
    await reset.getByRole("button", { name: "Reset progress" }).click();
    await said("All progress is cleared");
    assert.equal((await api(`/api/problems/${SLUG}`)).body.starred, false);
    assert.notEqual((await api(`/api/drafts/${SLUG}`)).body.code.trim(), FIXED.trim());

    await main.getByLabel("Backup file to import").setInputFiles(saved);
    const replace = page.getByRole("dialog", { name: "Replace your progress with this file?" });
    await replace.getByRole("button", { name: "Replace my progress" }).click();
    await said("Imported exported.db");

    // The screens show what came back: the star, the solved mark and the draft.
    const row = await openProblem(TITLE);
    assert.equal(await row.getByRole("img", { name: "Done" }).count(), 1);
    assert.equal(
      await row.getByRole("button", { name: `Star ${TITLE}` }).getAttribute("aria-pressed"),
      "true",
    );
    await row.getByRole("link", { name: TITLE, exact: true }).click();
    await until("the draft to come back", async () => (await editorCode()) === FIXED.trim());
  });

  await step("Nothing left the machine, and closing the app stops its server", async () => {
    assert.deepEqual(offsite, []);
    await quit();
    assert(!existsSync(join(home, "server.json")), "server.json is still there");
  });

  console.log(`\nWave 1 script passed (steps 1 to 9).\n${measured.join("\n")}`);
  failed = false;
} finally {
  if (failed) {
    mkdirSync(artifacts, { recursive: true });
    const shot = join(artifacts, "failure.png");
    const written = await page?.screenshot({ path: shot }).then(
      () => true,
      () => false,
    );
    for (const run of [spare, { home, profile }]) {
      for (const log of [join(run.profile, "serve.log"), join(run.home, "server.log")]) {
        if (!existsSync(log)) continue;
        console.error(`\n--- ${log}\n${readFileSync(log, "utf8").slice(-4000)}`);
      }
    }
    console.error(written ? `\nThe screenshot is ${shot}.` : "\nNo screenshot could be taken.");
  }
  if (app) await app.close().catch(() => {});
  const left = serverInfo();
  if (left && alive(left.pid)) process.kill(left.pid, "SIGTERM");
  if (failed) console.error(`The data and the Electron profile are in ${root}.`);
  else rmSync(root, { recursive: true, force: true });
}
