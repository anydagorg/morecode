/*
 * The update smoke test of the built packages (docs/architecture/desktop.md, "Trying the updates").
 * update-smoke.sh runs it in an Ubuntu 24.04 container with no network, once for each scenario:
 *
 *   node update-smoke.mjs appimage    the AppImage replaces itself and starts again
 *   node update-smoke.mjs appimage-extracted
 *                                     the same on a machine with no fusermount3, run with
 *                                     --appimage-extract-and-run (it starts again the same way)
 *   node update-smoke.mjs deb         as a user: a cancelled password dialog, then a granted one
 *   node update-smoke.mjs deb-root    as root: apt-get runs with no pkexec
 *
 * The app that is installed or copied is the real, current package; the update is the real package
 * of the same build as 99.0.0, served by the tests' fake feed. The app is started as a person
 * would and driven over Chromium's debugging port, which it keeps across its own relaunch (what
 * Playwright's launcher injects would not survive one).
 */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  closeSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright-core";
import { fakeFeed } from "../test/fake-feed.ts";

const repo = resolve(import.meta.dirname, "../..");
const OLD = JSON.parse(readFileSync(join(repo, "desktop/package.json"), "utf8")).version;
const NEW = "99.0.0";
const ARCH =
  process.arch === "arm64"
    ? { appImage: "arm64", deb: "arm64" }
    : { appImage: "x86_64", deb: "amd64" };
const PORT = 9223;
/** The updater's first check is 10 s after the window shows (`FIRST_CHECK_MS`). */
const PAST_FIRST_CHECK = 14_000;

const CODE = [
  "class Solution:",
  "    def twoSum(self, nums, target):",
  "        seen = {}",
  "        for i, x in enumerate(nums):",
  "            if target - x in seen:",
  "                return [seen[target - x], i]",
  "            seen[x] = i",
].join("\n");

// A home of its own: the data, the profile, the updater's cache and ~/.local/bin are the
// defaults inside it.
const home = mkdtempSync(join(tmpdir(), "morecode-update-smoke-"));
const data = join(home, ".local/share/morecode");
const profile = join(home, ".config/MoreCode");
const appLog = join(home, "app.log");
const env = { ...process.env, HOME: home };
for (const name of ["XDG_CACHE_HOME", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "MORECODE_HOME"]) {
  delete env[name];
}

const step = (message) => console.log(`  ${message}`);

async function until(what, check, timeout = 30_000) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const value = await check();
    if (value) return value;
    assert(Date.now() < deadline, `gave up after ${timeout / 1000} s waiting for ${what}`);
    await sleep(100);
  }
}

const quietly = (read, otherwise) => {
  try {
    return read();
  } catch {
    return otherwise;
  }
};

const alive = (pid) => quietly(() => process.kill(pid, 0), false);

const processes = () =>
  readdirSync("/proc")
    .filter((name) => /^\d+$/.test(name))
    .map(Number);

/** The app's main processes: Electron itself, not its helpers or the AppImage's runtime. */
const mains = () =>
  processes().filter((pid) =>
    quietly(() => {
      const args = readFileSync(`/proc/${pid}/cmdline`, "utf8").split(/[\0 ]/);
      return (
        args.includes(`--remote-debugging-port=${PORT}`) &&
        !args.some((arg) => arg.startsWith("--type=")) &&
        /\/morecode-desktop(\.bin)?( \(deleted\))?$/.test(readlinkSync(`/proc/${pid}/exe`))
      );
    }, false),
  );

const serverInfo = () =>
  quietly(() => JSON.parse(readFileSync(join(data, "server.json"), "utf8")), null);

/** Starts the app, as a person would: nothing of it is held on to. */
function start(executable, extra, first = []) {
  // A file, not a pipe: the relaunched app inherits it.
  const log = openSync(appLog, "a");
  spawn(executable, [...first, "--no-sandbox", `--remote-debugging-port=${PORT}`], {
    env: { ...env, ...extra },
    stdio: ["ignore", log, log],
    detached: true,
  }).unref();
  closeSync(log);
}

/** Connects to the running app's window, once it shows the problems. */
async function attach() {
  const found = await until(
    "the app's window",
    async () => {
      const browser = await chromium
        .connectOverCDP(`http://127.0.0.1:${PORT}`, { timeout: 5000 })
        .catch(() => null);
      if (!browser) return null;
      const page = browser
        .contexts()
        .flatMap((context) => context.pages())
        .find((each) => each.url().startsWith("morecode://app"));
      if (page) return { browser, page };
      await browser.close();
      return null;
    },
    60_000,
  );
  await found.page.getByRole("heading", { name: "Today" }).first().waitFor();
  return found;
}

const bridge = (page) =>
  page.evaluate(async () => ({
    version: window.morecodeDesktop.appVersion,
    state: await window.morecodeDesktop.updates.state(),
  }));

/** A state's kind and version, without the release notes it carries. */
const stateOf = ({ kind, version }) => ({ kind, version });

/** Judges Two Sum on the app's server and answers with the finished run. */
const judge = (page, path) =>
  page.evaluate(
    async ({ path, code }) => {
      const queued = await fetch(path, {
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
      return JSON.parse(last.slice("data: ".length));
    },
    { path, code: CODE },
  );

const history = (page) =>
  page.evaluate(async () => (await fetch("/api/submissions?slug=two-sum")).json());

/** Quits the app and waits for it and its server to be gone. */
async function quit() {
  const server = serverInfo();
  for (const pid of mains()) process.kill(pid, "SIGTERM");
  await until("the app to quit", () => mains().length === 0);
  if (server) await until("its server to stop", () => !alive(server.pid));
}

/** With updates off, an install that could update asks nothing, however long it is left. */
async function off(executable, feed) {
  const asked = feed.requests.length;
  start(executable, { MORECODE_UPDATE_FEED: feed.url, MORECODE_UPDATES: "off" });
  const { browser, page } = await attach();
  await sleep(PAST_FIRST_CHECK);
  assert.deepEqual((await bridge(page)).state, { kind: "disabled" });
  assert.deepEqual(feed.requests.slice(asked), [], "updates are off, yet the feed was asked");
  await browser.close();
  await quit();
  step("MORECODE_UPDATES=off: the feed saw no request");
}

/** The old version, with something of the user's in it, left until the update is ready. */
async function ready(executable, feed, first = []) {
  start(executable, { MORECODE_UPDATE_FEED: feed.url }, first);
  const { browser, page } = await attach();
  assert.equal((await bridge(page)).version, OLD);
  const { verdict } = await judge(page, "/api/submissions");
  assert.equal(verdict, "accepted");
  const [solved] = await history(page);
  assert.equal(solved?.verdict, "accepted");
  // Found, it waits for Download: nothing of the new version is downloaded until it is clicked.
  const found = await until(
    `${NEW} to be found`,
    async () => {
      const { state } = await bridge(page);
      return state.kind === "available" ? state : null;
    },
    90_000,
  );
  assert.equal(found.version, NEW);
  await sleep(2000);
  assert.equal((await bridge(page)).state.kind, "available");
  const packages = () => feed.requests.filter((path) => /\.(AppImage|deb)$/.test(path));
  assert.deepEqual(packages(), [], "a package was downloaded before Download");
  await page.evaluate(() => window.morecodeDesktop.updates.download());
  const button = page.getByRole("button", { name: /^Restart to update/ });
  await button.waitFor({ timeout: 90_000 });
  assert.deepEqual(stateOf((await bridge(page)).state), { kind: "ready", version: NEW });
  assert.equal(packages().length, 1, "one package is downloaded on Download");
  assert.equal(mains().length, 1);
  const server = serverInfo();
  step(
    `${OLD} solved Two Sum, found ${NEW}, downloaded it on Download and shows Restart to update`,
  );
  return { browser, page, button, solved, server, main: mains()[0] };
}

/**
 * The app that came back after Restart to update: the new version, its own new server, and the
 * history of before. Nothing is offered to it again.
 */
async function relaunched(before, feed) {
  await until("the old app to quit", () => !alive(before.main), 120_000);
  await until("the app to start again", () => mains().some((pid) => pid !== before.main), 60_000);
  const { browser, page } = await attach();
  assert.equal((await bridge(page)).version, NEW, "the app that came back is not the new one");
  // Started by the app as it quit, it must not be what Electron's own relaunch makes: that sets
  // no_new_privs, which stops fusermount mounting an AppImage and pkexec asking for a password.
  const [after] = mains().filter((pid) => pid !== before.main);
  assert.match(
    readFileSync(`/proc/${after}/status`, "utf8"),
    /^NoNewPrivs:\s+0$/m,
    "the new app cannot gain privileges (no_new_privs): it could not update itself again",
  );
  const server = await until("the new server", () => {
    const info = serverInfo();
    return info && info.pid !== before.server.pid && alive(info.pid) ? info : null;
  });
  assert(!alive(before.server.pid), "the old server is still running");
  const health = await page.evaluate(async () => (await fetch("/api/health")).json());
  assert.equal(health.status, "ok");
  const kept = (await history(page)).find((each) => each.id === before.solved.id);
  assert.deepEqual(kept, before.solved, "the solved problem's history did not survive");
  const asked = feed.requests.length;
  assert.equal((await judge(page, "/api/runs")).verdict, "accepted");
  const state = await until(
    "the new version's own check",
    async () => {
      const { state } = await bridge(page);
      return state.kind === "idle" && state.checkedAt !== null ? state : null;
    },
    60_000,
  );
  assert(feed.requests.length > asked, "the new version did not check");
  step(`${NEW} came back: its server answers and judges, the history is there, ${state.kind}`);
  await browser.close();
  return server;
}

const exe = (pid) => readlinkSync(`/proc/${pid}/exe`);
const sha512 = (file) => createHash("sha512").update(readFileSync(file)).digest("base64");
const md5 = (file) => createHash("md5").update(readFileSync(file)).digest("hex");
const variable = (pid, name) =>
  readFileSync(`/proc/${pid}/environ`, "utf8")
    .split("\0")
    .find((entry) => entry.startsWith(`${name}=`))
    ?.slice(name.length + 1);

async function appImage(feed, published) {
  const built = join(repo, "desktop/out", `MoreCode-${OLD}-${ARCH.appImage}.AppImage`);
  const apps = join(home, "Apps");
  mkdirSync(apps);
  const old = join(apps, basename(built));
  const next = join(apps, basename(published.appImage));
  copyFileSync(built, old);
  chmodSync(old, 0o755);
  const link = join(home, ".local/bin/morecode");
  mkdirSync(join(home, ".local/bin"), { recursive: true });
  symlinkSync(old, link);

  await off(old, feed);
  const before = await ready(old, feed);
  const inode = statSync(old).ino;
  // Mounted, not extracted: the server's files are in the image.
  assert.match(exe(before.server.pid), /^\/tmp\/\.mount_/, "the AppImage is not mounted");
  await before.button.click();

  const server = await relaunched(before, feed);
  assert(!existsSync(old), "the old AppImage is still there");
  assert(existsSync(next), "the new AppImage did not take its name");
  assert.notEqual(statSync(next).ino, inode, "the AppImage was not replaced");
  assert.equal(sha512(next), sha512(published.appImage), "not the file that was served");
  assert.equal(statSync(next).mode & 0o111, 0o111);
  assert.equal(readlinkSync(link), next, "~/.local/bin/morecode does not follow the new file");
  // The running server is the new file's.
  assert.equal(variable(server.pid, "APPIMAGE"), next);
  const mounted = exe(server.pid).replace(/\/resources\/morecode$/, "");
  const mount = readFileSync("/proc/mounts", "utf8")
    .split("\n")
    .find((line) => line.split(" ")[1] === mounted);
  assert(mount?.startsWith(`${basename(next)} `), `the server runs from ${mount}`);
  const cli = spawnSync(link, ["--version"], { env, encoding: "utf8", timeout: 60_000 });
  assert.equal(cli.status, 0, `the morecode link: ${cli.stderr}`);
  step(`the file was replaced (${basename(old)} → ${basename(next)}) and the link follows it`);
  await quit();
}

/** Whether any fusermount (what mounts an AppImage for a user who is not root) is on the PATH. */
const hasFusermount = () =>
  spawnSync("sh", ["-c", "command -v fusermount3 || command -v fusermount"], { env }).status === 0;

/**
 * What README.md tells a machine with no fusermount3 to do: run the AppImage with
 * `--appimage-extract-and-run`. The runtime takes that argument before the app sees its own, and
 * sets no `APPIMAGE_EXTRACT_AND_RUN`; the new AppImage must still start the same way, or it cannot
 * mount itself, prints `Cannot mount AppImage` and the app never comes back (#242).
 */
async function appImageExtracted(feed, published) {
  assert(!hasFusermount(), "fusermount3 is installed: this is not a machine without FUSE");
  const built = join(repo, "desktop/out", `MoreCode-${OLD}-${ARCH.appImage}.AppImage`);
  const apps = join(home, "Apps");
  mkdirSync(apps);
  const old = join(apps, basename(built));
  const next = join(apps, basename(published.appImage));
  copyFileSync(built, old);
  chmodSync(old, 0o755);
  const link = join(home, ".local/bin/morecode");
  mkdirSync(join(home, ".local/bin"), { recursive: true });
  symlinkSync(old, link);

  // Started plain, it cannot mount itself, and exits 127 (the runtime's words for why vary).
  const plain = spawnSync(old, ["--no-sandbox"], { env, encoding: "utf8", timeout: 60_000 });
  assert.equal(plain.status, 127, `the plain AppImage: ${plain.status} ${plain.stderr}`);

  // The runtime names the folder after the file's md5; the old file is gone after the update.
  const folders = new Map([old, next].map((file) => [file, null]));
  const extracted = (file) => `/tmp/appimage_extracted_${folders.get(file)}`;
  folders.set(old, md5(old));
  folders.set(next, md5(published.appImage));
  const before = await ready(old, feed, ["--appimage-extract-and-run"]);
  // Started by the argument alone, as #242 saw: nothing in the environment says so.
  const [runtimeBefore] = processes().filter((pid) => quietly(() => exe(pid) === old, false));
  assert(runtimeBefore, "the AppImage's runtime is not running");
  assert.equal(variable(runtimeBefore, "APPIMAGE_EXTRACT_AND_RUN"), undefined);
  assert.equal(variable(before.server.pid, "APPDIR"), extracted(old));
  assert.equal(exe(before.server.pid), `${extracted(old)}/resources/morecode`, "not unpacked");
  const inode = statSync(old).ino;
  await before.button.click();

  const server = await relaunched(before, feed);
  assert(!existsSync(old), "the old AppImage is still there");
  assert(existsSync(next), "the new AppImage did not take its name");
  assert.notEqual(statSync(next).ino, inode, "the AppImage was not replaced");
  assert.equal(sha512(next), sha512(published.appImage), "not the file that was served");
  assert.equal(readlinkSync(link), next, "~/.local/bin/morecode does not follow the new file");
  // It came back the way it was started: unpacked, from the new file's own folder.
  // The runtime takes the variable out of the environment it gives the app, so it is read from the
  // runtime's own process: the new file, run by the relaunch.
  const [runtime] = processes().filter((pid) => quietly(() => exe(pid) === next, false));
  assert(runtime, "the new AppImage's runtime is not running");
  assert.equal(variable(runtime, "APPIMAGE_EXTRACT_AND_RUN"), "1");
  // The server has what the app was given (the app's own environment is overwritten by Chromium).
  assert.equal(variable(server.pid, "APPIMAGE"), next);
  assert.equal(variable(server.pid, "APPDIR"), extracted(next));
  assert.equal(exe(server.pid), `${extracted(next)}/resources/morecode`);
  assert(!readFileSync("/proc/mounts", "utf8").includes("/.mount_"), "something was mounted");
  // Another folder than the old one's (the name is the file's hash), so the two do not meet.
  assert.notEqual(extracted(next), extracted(old));
  await quit();
  // The command, through the link, as README.md has it.
  const cli = spawnSync(link, ["--version"], {
    env: { ...env, APPIMAGE_EXTRACT_AND_RUN: "1", NO_CLEANUP: "1" },
    encoding: "utf8",
    timeout: 120_000,
  });
  assert.equal(cli.status, 0, `the morecode link: ${cli.stderr}`);
  step(`unpacked, no FUSE: ${basename(old)} → ${basename(next)}, back unpacked, the link follows`);
}

const dpkgVersion = () => {
  // dpkg-query's own placeholder, not JavaScript's.
  // biome-ignore lint/suspicious/noTemplateCurlyInString: dpkg-query's format
  const asked = spawnSync("dpkg-query", ["-W", "-f=${Version}", "morecode-desktop"], {
    encoding: "utf8",
  });
  assert.equal(asked.status, 0, asked.stderr);
  return asked.stdout.trim().replaceAll("~", "-");
};

/** What the stand-in pkexec (update-smoke.sh) was run with, one line a call. */
const pkexec = () =>
  quietly(() => readFileSync(join(home, "pkexec.log"), "utf8").trim().split("\n"), []);
const pkexecAnswers = (mode) => writeFileSync(join(home, "pkexec-mode"), mode);

const DEB_APP = "/opt/MoreCode/morecode-desktop";
const ASKED = new RegExp(
  `^--disable-internal-agent /usr/bin/apt-get install -y \\S+/MoreCode-${NEW}-${ARCH.deb}\\.deb$`,
);

async function debRelaunched(before, feed) {
  const server = await relaunched(before, feed);
  assert.equal(dpkgVersion(), NEW, "the .deb was not installed");
  assert.equal(exe(server.pid), "/opt/MoreCode/resources/morecode");
}

async function deb(feed) {
  assert.notEqual(process.getuid(), 0);
  assert.equal(dpkgVersion(), OLD);
  await off(DEB_APP, feed);

  // The password dialog is dismissed.
  pkexecAnswers("cancel");
  const before = await ready(DEB_APP, feed);
  await before.button.click();
  // In the button's popover, as a person sees it: a screen reader's line has the same words.
  const popover = before.page.getByRole("region", { name: /^What's new in/ });
  await popover.getByText("Update cancelled").waitFor();
  await sleep(3000);
  assert.equal(pkexec().length, 1, `pkexec ran ${pkexec().length} times`);
  assert.match(pkexec()[0], ASKED);
  assert.deepEqual(mains(), [before.main], "the app did not keep running");
  assert.deepEqual(stateOf((await bridge(before.page)).state), { kind: "ready", version: NEW });
  assert.equal(dpkgVersion(), OLD);
  assert.equal(serverInfo().pid, before.server.pid);
  step("a cancelled dialog: one pkexec call, the app runs on, unchanged, still ready");

  // Then granted: apt-get installs it as root.
  pkexecAnswers("grant");
  await before.button.click();
  await debRelaunched(before, feed);
  assert.equal(pkexec().length, 2);
  assert.match(pkexec()[1], ASKED);
  step("granted: installed through pkexec and relaunched");
  await quit();
}

async function debRoot(feed) {
  assert.equal(process.getuid(), 0);
  assert.equal(dpkgVersion(), OLD);
  pkexecAnswers("cancel");
  const before = await ready(DEB_APP, feed);
  await before.button.click();
  await debRelaunched(before, feed);
  assert.deepEqual(pkexec(), [], "as root, pkexec is not run");
  step("as root: installed with apt-get and relaunched");
  await quit();
}

/** What there is to see when a step fails. */
function report(feed) {
  console.error(`\nfeed requests:\n${feed.requests.join("\n")}`);
  for (const file of [
    join(profile, "updates.log"),
    join(profile, "serve.log"),
    join(home, "pkexec.log"),
    appLog,
  ]) {
    const text = quietly(() => readFileSync(file, "utf8").slice(-4000), null);
    if (text !== null) console.error(`\n--- ${file}\n${text}`);
  }
  console.error("\nprocesses:");
  for (const pid of processes()) {
    const command = quietly(
      () => readFileSync(`/proc/${pid}/cmdline`, "utf8").replaceAll("\0", " "),
      "",
    );
    if (/morecode|AppImage|pkexec|apt-get/i.test(command)) console.error(`${pid} ${command}`);
  }
  if (quietly(() => lstatSync(join(home, "Apps")).isDirectory(), false)) {
    console.error(`\nApps: ${readdirSync(join(home, "Apps")).join(", ")}`);
  }
}

const scenarios = {
  appimage: appImage,
  "appimage-extracted": appImageExtracted,
  deb,
  "deb-root": debRoot,
};
const scenario = scenarios[process.argv[2]];
assert(scenario, `usage: update-smoke.mjs ${Object.keys(scenarios).join("|")}`);

console.log(`== update: ${process.argv[2]} (${OLD} → ${NEW})`);
const feed = await fakeFeed(join(home, "feed"));
let failed = false;
try {
  const published = feed.publish(`v${NEW}`, { from: join(repo, "desktop/out", NEW) });
  await scenario(feed, published);
} catch (error) {
  failed = true;
  console.error(error);
  report(feed);
} finally {
  // Nothing may be left running for the next scenario, and the feed would hold this process.
  for (const pid of mains()) quietly(() => process.kill(pid, "SIGKILL"));
  const left = serverInfo();
  if (left) quietly(() => process.kill(left.pid, "SIGTERM"));
  await feed.close();
}
process.exit(failed ? 1 : 0);
