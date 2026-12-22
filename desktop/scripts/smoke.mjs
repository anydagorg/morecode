/*
 * `npm run smoke`: drives the built app, without a screen, against the real server. It is not part of
 * scripts/checks.sh: it needs the Electron binary.
 *
 * With MORECODE_APP it drives a package instead, on the display there is (scripts/package-smoke.sh
 * gives it one): an installed or unpacked executable gets the whole test, an AppImage file only the
 * first part, as what it unpacks is gone once it closes. MORECODE_APP_ARGS adds arguments.
 */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { _electron } from "playwright-core";

const desktop = resolve(import.meta.dirname, "..");
const { version } = JSON.parse(readFileSync(join(desktop, "package.json"), "utf8"));
const packaged = process.env.MORECODE_APP;
const appImage = packaged?.endsWith(".AppImage") ?? false;
const electron = packaged ?? createRequire(import.meta.url)("electron");
// The binary a restart goes to. A package brings its own, which nothing is told about at first.
const real = packaged ? join(dirname(packaged), "resources/morecode") : process.env.MORECODE_BIN;
assert(real, "set MORECODE_BIN, or run `npm run smoke`");

const root = mkdtempSync(join(tmpdir(), "morecode-smoke-"));
const home = join(root, "data");
// A stand-in for the binary, so that a restart can be made slow or made to fail.
const binary = join(root, "morecode");
const slow = join(root, "slow");
const broken = join(root, "broken");
writeFileSync(
  binary,
  `#!/bin/sh
[ -e '${broken}' ] && { echo 'broken on purpose' >&2; exit 1; }
[ -e '${slow}' ] && sleep 2
exec '${real}' "$@"
`,
  { mode: 0o755 },
);
// Updates are off: nothing here may go online.
const env = { ...process.env, MORECODE_HOME: home, MORECODE_BIN: binary, MORECODE_UPDATES: "off" };
const profile = `--user-data-dir=${join(root, "profile")}`;
const args = packaged
  ? [profile, ...(process.env.MORECODE_APP_ARGS?.split(" ").filter(Boolean) ?? [])]
  : [desktop, profile, "--ozone-platform=headless"];

const serverInfo = () => {
  try {
    return JSON.parse(readFileSync(join(home, "server.json"), "utf8"));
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

async function until(what, check, timeout = 20_000) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const value = await check();
    if (value) return value;
    assert(Date.now() < deadline, `gave up waiting for ${what}`);
    await sleep(50);
  }
}

async function launch(environment = env) {
  const started = performance.now();
  const app = await _electron.launch({ executablePath: electron, args, env: environment });
  const page = await app.firstWindow();
  await page.getByRole("heading", { name: "Today" }).first().waitFor();
  // Not just its heading: whatever it was loading has arrived.
  await page.locator(".mc-spin").first().waitFor({ state: "detached" });
  return { app, page, took: Math.round(performance.now() - started) };
}

/** The page has the shell's bridge and no Node. */
async function bridged(page) {
  const seen = await page.evaluate(async () => {
    const { version, appVersion, updates } = window.morecodeDesktop;
    const stop = updates.onState(() => {});
    stop();
    return {
      node: [typeof require, typeof process],
      version,
      appVersion,
      stop: typeof stop,
      state: await updates.state(),
      settings: await updates.settings(),
      malformed: await updates.setSettings("nightly").then(
        () => "answered",
        () => "refused",
      ),
    };
  });
  assert.deepEqual(seen.node, ["undefined", "undefined"]);
  assert.equal(seen.version, 4);
  assert.equal(seen.appVersion, version);
  assert.equal(seen.stop, "function");
  assert.equal(seen.malformed, "refused");
  assert.deepEqual(seen.settings, { enabled: false, channel: "stable", forcedOff: true });
  // A checkout has nothing to update. A package may.
  if (packaged) assert.equal(typeof seen.state.kind, "string");
  else assert.equal(seen.state.kind, "unsupported");
}

/** The text of the page laid over the app (the window's only child view), or null. */
const covering = (app) =>
  app.evaluate(async ({ BrowserWindow }) => {
    const view = BrowserWindow.getAllWindows()[0]?.contentView.children[0];
    return view ? view.webContents.executeJavaScript("document.body.innerText") : null;
  });

const health = (page) =>
  page.evaluate(() => fetch("/api/health").then((response) => response.status));

async function quit(app) {
  const closed = app.waitForEvent("close");
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  await closed;
}

/** A package as it is installed: its window opens on Home, and its own server judges. */
async function installed() {
  const own = { ...process.env, MORECODE_HOME: home };
  delete own.MORECODE_BIN;
  const { app, page } = await launch(own);
  await until("the window", () =>
    app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()),
  );
  // It opens on Today; the list is a tab of Algorithms. The list is virtual and holds every bundled
  // problem, so Two Sum is found by searching.
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Algorithms" })
    .click();
  await page.getByRole("tab", { name: /^Problems/ }).click();
  await page.getByRole("searchbox", { name: "Search problems" }).fill("Two Sum");
  await page.getByRole("link", { name: "Two Sum", exact: true }).waitFor();
  const server = serverInfo();
  const exe = readlinkSync(`/proc/${server.pid}/exe`);
  assert.match(exe, /\/resources\/morecode$/, "the server is not the package's own");
  const verdict = await page.evaluate(async () => {
    const code = [
      "class Solution:",
      "    def twoSum(self, nums, target):",
      "        seen = {}",
      "        for i, x in enumerate(nums):",
      "            if target - x in seen:",
      "                return [seen[target - x], i]",
      "            seen[x] = i",
    ].join("\n");
    const queued = await fetch("/api/submissions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slug: "two-sum", code }),
    });
    const { id } = await queued.json();
    const events = await (await fetch(`/api/runs/${id}/events`)).text();
    const last = events
      .split("\n")
      .filter((line) => line.startsWith("data: "))
      .pop();
    return JSON.parse(last.slice("data: ".length)).verdict;
  });
  assert.equal(verdict, "accepted");
  await quit(app);
  await until("the server to stop", () => !alive(server.pid));
  console.log("the package opens its window on the problems, and its server accepts Two Sum");
}

async function lifecycle() {
  // Warm the caches, then measure.
  await quit((await launch()).app);
  const { app, page, took } = await launch();
  console.log(`warm start to Home: ${took} ms`);
  // A package's test runs in a container on a virtual display: its time says nothing.
  assert(packaged || took < 1500, `the warm start took ${took} ms`);
  const first = serverInfo();

  assert.equal(await health(page), 200);
  assert.equal(await page.evaluate(() => location.origin), "morecode://app");
  assert.equal(await page.evaluate(() => document.cookie), "");

  await bridged(page);
  await page.reload();
  await page.getByRole("heading", { name: "Today" }).first().waitFor();
  await bridged(page);
  console.log("the page has the bridge, before and after a reload, and no Node");

  // The page sets its own text sizes: the window has no zoom, not even one an older version left.
  const roles = await app.evaluate(({ Menu }) =>
    Menu.getApplicationMenu().items.flatMap(({ submenu }) => submenu.items.map(({ role }) => role)),
  );
  assert(roles.includes("reload"), "the menu has lost its shortcuts");
  assert(!roles.some((role) => /zoom/i.test(role ?? "")), "the menu takes the zoom shortcuts");
  const zoomFactor = (set) =>
    app.evaluate(({ BrowserWindow }, factor) => {
      const { webContents } = BrowserWindow.getAllWindows()[0];
      if (factor) webContents.setZoomFactor(factor);
      return webContents.getZoomFactor();
    }, set);
  assert.equal(await zoomFactor(1.5), 1.5);
  await page.reload();
  await page.getByRole("heading", { name: "Today" }).first().waitFor();
  assert.equal(await zoomFactor(), 1);
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Algorithms" })
    .hover();
  await page.keyboard.press("Control+=");
  const sized = () =>
    page.evaluate(async () => [
      document.documentElement.style.getPropertyValue("--mc-text-scale"),
      (await (await fetch("/api/settings")).json()).app_text_percent,
    ]);
  await until("the text size to be saved", async () => (await sized())[1] === 110);
  assert.deepEqual([await sized(), await zoomFactor()], [["1.1", 110], 1]);
  console.log("the zoom shortcuts set the page's text size, and the window has no zoom");

  // A body goes through, and a run's events stream back.
  const run = await page.evaluate(async () => {
    const send = (path, method, body) =>
      fetch(path, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    const code = "class Solution:\n    def twoSum(self, nums, target):\n        return []\n";
    const saved = await send("/api/drafts/two-sum", "PUT", { code });
    const queued = await send("/api/runs", "POST", { slug: "two-sum", code });
    const { id } = await queued.json();
    const events = await (await fetch(`/api/runs/${id}/events`)).text();
    return { saved: saved.status, queued: queued.status, events };
  });
  assert(run.saved < 300, `saving a draft answered ${run.saved}`);
  assert.equal(run.queued, 202);
  assert.match(run.events, /event: finished/);

  // Export: the save dialog (stubbed, as nobody can press it here) names a file, and the file is
  // the server's backup. Cancelling writes nothing.
  const backup = join(root, "exported.db");
  const choose = (filePath) =>
    app.evaluate(({ dialog }, path) => {
      dialog.showSaveDialog = async () => ({
        canceled: path === null,
        filePath: path ?? undefined,
      });
    }, filePath);
  await choose(null);
  assert.deepEqual(await page.evaluate(() => window.morecodeDesktop.data.saveBackup()), {
    ok: false,
    reason: "cancelled",
  });
  assert(!existsSync(backup), "a cancelled save wrote a file");
  await choose(backup);
  assert.deepEqual(await page.evaluate(() => window.morecodeDesktop.data.saveBackup()), {
    ok: true,
    path: backup,
  });
  assert.equal(readFileSync(backup).subarray(0, 15).toString(), "SQLite format 3");
  console.log("Export asks the save dialog and writes the server's backup to the file it names");

  // Links leave for the browser; the window stays on the app.
  await app.evaluate(({ shell }) => {
    globalThis.opened = [];
    shell.openExternal = async (url) => void globalThis.opened.push(url);
  });
  await page.evaluate(() => {
    window.open("https://example.com/one");
    window.open("file:///etc/passwd");
    location.href = "https://example.com/two";
  });
  const opened = await until("the links", () =>
    app.evaluate(() => globalThis.opened.length >= 2 && globalThis.opened),
  );
  assert.deepEqual(opened, ["https://example.com/one", "https://example.com/two"]);
  assert.equal(await page.evaluate(() => location.origin), "morecode://app");

  // A second launch ends at once and leaves this one running.
  const second = spawn(electron, args, { env, stdio: "ignore" });
  const ended = await Promise.race([
    new Promise((done) => second.once("exit", () => done(true))),
    sleep(10_000).then(() => false),
  ]);
  assert(ended, "a second instance stayed up");

  // The server is killed: the window says so, and what was on the page is still there.
  await page.evaluate(() => {
    window.kept = "unsaved";
  });
  writeFileSync(slow, "");
  process.kill(first.pid, "SIGKILL");
  const reconnecting = await until("the reconnect state", () => covering(app));
  assert.match(reconnecting, /Reconnecting/);
  const onCover = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].contentView.children[0].webContents.executeJavaScript(
      "typeof window.morecodeDesktop",
    ),
  );
  assert.equal(onCover, "undefined", "the cover has the bridge");
  await until("the cover to lift", async () => (await covering(app)) === null);
  rmSync(slow);
  assert.notEqual(serverInfo().pid, first.pid);
  assert.notEqual(serverInfo().token, first.token);
  assert.equal(await health(page), 200);
  assert.equal(await page.evaluate(() => window.kept), "unsaved");
  console.log("a killed server shows the reconnect state, then comes back");

  // It cannot be started again: an error, and "Try again".
  writeFileSync(broken, "");
  process.kill(serverInfo().pid, "SIGKILL");
  await until("the error", async () => (await covering(app))?.includes("broken on purpose"));
  rmSync(broken);
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].contentView.children[0].webContents.executeJavaScript(
      "document.querySelector('a').click()",
    ),
  );
  await until("the retry", async () => (await covering(app)) === null);
  assert.equal(await health(page), 200);
  console.log("a server that will not start shows an error that can be retried");

  // Closing the window stops the server the app started.
  const own = serverInfo();
  await quit(app);
  await until(
    "the server to stop",
    () => !alive(own.pid) && !existsSync(join(home, "server.json")),
  );
  console.log("closing the window stops the app's own server");

  // An app that was killed leaves its server; the next one takes it back and stops it.
  const killed = await launch();
  const orphan = serverInfo();
  const gone = killed.app.waitForEvent("close");
  killed.app.process().kill("SIGKILL");
  await gone;
  assert(alive(orphan.pid), "the server died with the app");
  const next = await launch();
  assert.equal(serverInfo().pid, orphan.pid);
  await quit(next.app);
  await until("the left server to stop", () => !alive(orphan.pid));
  console.log("a server left by a killed app is stopped by the next one");

  // A server the CLI started is used and left running.
  assert.equal(spawnSync(real, ["problems"], { env, stdio: "ignore" }).status, 0);
  const other = serverInfo();
  const guest = await launch();
  assert.equal(serverInfo().pid, other.pid);
  await quit(guest.app);
  await sleep(500);
  assert(alive(other.pid), "the CLI's server was stopped");
  console.log("the CLI's server is used and left running");
}

try {
  if (packaged) await installed();
  if (!appImage) {
    // The package test leaves nothing running: start the lifecycle on clean data.
    rmSync(home, { recursive: true, force: true });
    await lifecycle();
  }
  console.log("\nSmoke test passed.");
} finally {
  const left = serverInfo();
  if (left && alive(left.pid)) process.kill(left.pid, "SIGTERM");
  // A server on its way out may still be writing: retry, and do not hide what failed.
  rmSync(root, { recursive: true, force: true, maxRetries: 10 });
}
