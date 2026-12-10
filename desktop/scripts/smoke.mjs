/*
 * `npm run smoke`: drives the built app, without a screen, against the real server. It is not part of
 * scripts/checks.sh: it needs the Electron binary.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { _electron } from "playwright-core";

const desktop = resolve(import.meta.dirname, "..");
const electron = createRequire(import.meta.url)("electron");
const real = process.env.MORECODE_BIN;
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
const env = { ...process.env, MORECODE_HOME: home, MORECODE_BIN: binary };
const args = [desktop, `--user-data-dir=${join(root, "profile")}`, "--ozone-platform=headless"];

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

async function launch() {
  const started = performance.now();
  const app = await _electron.launch({ executablePath: electron, args, env });
  const page = await app.firstWindow();
  await page.getByRole("heading", { name: "Problems" }).first().waitFor();
  // Not just its heading: whatever it was loading has arrived.
  await page.locator(".mc-spin").first().waitFor({ state: "detached" });
  return { app, page, took: Math.round(performance.now() - started) };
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

try {
  // Warm the caches, then measure.
  await quit((await launch()).app);
  const { app, page, took } = await launch();
  console.log(`warm start to the problems screen: ${took} ms`);
  assert(took < 1500, `the warm start took ${took} ms`);
  const first = serverInfo();

  assert.equal(await health(page), 200);
  assert.equal(await page.evaluate(() => location.origin), "morecode://app");
  assert.equal(await page.evaluate(() => document.cookie), "");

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

  // A server somebody else started is used and left alone.
  const other = spawn(real, ["serve"], { env, stdio: "ignore" });
  await until("the other server", () => serverInfo()?.pid === other.pid);
  const guest = await launch();
  assert.equal(serverInfo().pid, other.pid);
  await quit(guest.app);
  await sleep(500);
  assert(alive(other.pid) && other.exitCode === null, "the other server was stopped");
  other.kill("SIGTERM");
  console.log("another client's server is used and left running");

  console.log("\nSmoke test passed.");
} finally {
  const left = serverInfo();
  if (left && alive(left.pid)) process.kill(left.pid, "SIGTERM");
  rmSync(root, { recursive: true, force: true });
}
