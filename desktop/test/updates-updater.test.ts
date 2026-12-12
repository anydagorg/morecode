/**
 * The updater, with the real electron-updater, against the fake feed on 127.0.0.1: nothing here
 * reaches the network.
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { AppImageUpdater } from "electron-updater";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UpdateState } from "../src/bridge.ts";
import { replaceAppImage } from "../src/updates/appimage.ts";
import {
  allowedUrl,
  CACHE_NAME,
  checkFailure,
  downloadFailure,
  EVERY_MS,
  engineApp,
  FIRST_CHECK_MS,
  feedFrom,
  GITHUB,
  HttpStatus,
  type InstallOutcome,
  type Options,
  prepare,
  Updater,
} from "../src/updates/updater.ts";
import { type FakeFeed, fakeFeed, NodeHttp } from "./fake-feed.ts";

let dir: string;
let feed: FakeFeed;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "morecode-updater-"));
  feed = await fakeFeed(join(dir, "feed"));
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  await feed.close();
  rmSync(dir, { recursive: true, force: true });
});

interface Rig {
  readonly updater: Updater;
  readonly states: UpdateState[];
  readonly appImage: string;
  readonly link: string;
  readonly profile: string;
  readonly cache: string;
  /** What `install` relaunched into. */
  readonly installed: string[];
}

/** An updater as `main.ts` makes one for an AppImage, on the fake feed unless `env` says. */
function rig(
  version: string,
  settings: object | null = null,
  extra: Omit<Partial<Options>, "busy"> & { busy?: boolean } = {},
): Rig {
  const profile = join(dir, "profile");
  const cache = join(dir, "cache");
  const apps = join(dir, "Apps");
  mkdirSync(apps, { recursive: true });
  mkdirSync(profile, { recursive: true });
  const appImage = join(apps, `MoreCode-${version}-x86_64.AppImage`);
  if (!existsSync(appImage))
    writeFileSync(appImage, `#!/bin/sh\necho ${version}\n`, { mode: 0o755 });
  const link = join(dir, "morecode");
  rmSync(link, { force: true });
  symlinkSync(appImage, link);
  // electron-updater's AppImage updater reads it.
  vi.stubEnv("APPIMAGE", appImage);
  if (settings) writeFileSync(join(profile, "updates.json"), JSON.stringify(settings));
  const installed: string[] = [];
  const { busy = false, ...options } = extra;
  const updater = new Updater({
    version,
    arch: process.arch,
    env: { MORECODE_UPDATE_FEED: feed.url },
    settingsFile: join(profile, "updates.json"),
    logFile: join(profile, "updates.log"),
    unsupported: null,
    cache,
    engine: () =>
      prepare(
        new AppImageUpdater(null, engineApp({ version, userData: profile, cache })),
        new NodeHttp(),
      ),
    fetch: (url, init) => fetch(url, init),
    busy: async () => busy,
    install: async ({ file }): Promise<InstallOutcome> => {
      installed.push(replaceAppImage(file, appImage, link));
      return { outcome: "relaunch" };
    },
    ...options,
  });
  const states: UpdateState[] = [];
  updater.onState((state) => states.push(state));
  return { updater, states, appImage, link, profile, cache, installed };
}

async function until(updater: Updater, kind: UpdateState["kind"], timeout = 15_000) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const state = await updater.state();
    if (state.kind === kind) return state;
    if (Date.now() > deadline)
      throw new Error(`gave up waiting for ${kind}: ${JSON.stringify(state)}`);
    await sleep(10);
  }
}

const pending = (cache: string) => {
  const folder = join(cache, CACHE_NAME, "pending");
  return existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith(".AppImage")) : [];
};
const log = (profile: string) => {
  try {
    return readFileSync(join(profile, "updates.log"), "utf8");
  } catch {
    return "";
  }
};
const kinds = (states: UpdateState[]) => [...new Set(states.map((state) => state.kind))];

/** A port on 127.0.0.1 that nothing listens on: a machine with no network. */
async function closedPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as { port: number };
  await new Promise<void>((done) => server.close(() => done()));
  return port;
}

describe("an update", () => {
  it("is found, downloaded with its sha512 matched, and ready", async () => {
    feed.publish("v0.2.0");
    const served = feed.publish("v0.2.1");
    const { updater, states, cache } = rig("0.2.0");

    const checked = await updater.check();
    expect(checked.ok).toBe(true);
    const ready = await until(updater, "ready");
    expect(ready).toEqual({ kind: "ready", version: "0.2.1" });
    expect(kinds(states)).toEqual(["checking", "available", "downloading", "ready"]);
    expect(pending(cache)).toEqual(["MoreCode-0.2.1-x86_64.AppImage"]);
    const file = join(cache, CACHE_NAME, "pending", "MoreCode-0.2.1-x86_64.AppImage");
    expect(readFileSync(file)).toEqual(readFileSync(served.appImage));
    // The list, the chosen release's manifest and its file: nothing else.
    const manifest = process.arch === "arm64" ? "latest-linux-arm64.yml" : "latest-linux.yml";
    expect(feed.requests).toEqual([
      "/repos/anydagorg/morecode/releases",
      `/anydagorg/morecode/releases/download/v0.2.1/${manifest}`,
      `/anydagorg/morecode/releases/download/v0.2.1/${served.appImage.split("/").at(-1)}`,
    ]);
  });

  it("is installed on Restart to update: the file is replaced and the link follows it", async () => {
    feed.publish("v0.2.1");
    const { updater, appImage, link, installed } = rig("0.2.0");
    await updater.check();
    await until(updater, "ready");

    expect(await updater.restart()).toEqual({ ok: true });
    const into = join(dir, "Apps", "MoreCode-0.2.1-x86_64.AppImage");
    expect(installed).toEqual([into]);
    expect(existsSync(appImage)).toBe(false);
    expect(readFileSync(into, "utf8")).toContain("echo 0.2.1");
    expect(readlinkSync(link)).toBe(into);
    expect(await updater.state()).toEqual({ kind: "installing", version: "0.2.1" });
  });

  it("is not installed while a run is going: the answer is busy and it stays ready", async () => {
    feed.publish("v0.2.1");
    const { updater, appImage, installed } = rig("0.2.0", null, { busy: true });
    await updater.check();
    await until(updater, "ready");
    expect(await updater.restart()).toEqual({
      ok: false,
      reason: "busy",
      message: "A run is going: restart when it ends",
    });
    expect(installed).toEqual([]);
    expect(existsSync(appImage)).toBe(true);
    expect(await updater.state()).toEqual({ kind: "ready", version: "0.2.1" });
  });

  it("with a wrong sha512 is an error with Retry, and the file is deleted", async () => {
    feed.publish("v0.2.1", { damaged: true });
    const { updater, cache, profile } = rig("0.2.0");
    await updater.check();
    const error = await until(updater, "error");
    expect(error).toEqual({
      kind: "error",
      version: "0.2.1",
      stage: "download",
      message: "The download was damaged: its sha512 did not match",
    });
    expect(pending(cache)).toEqual([]);
    expect(log(profile)).toContain("sha512");

    // Retry checks and downloads again.
    const before = feed.requests.length;
    await updater.retry();
    await until(updater, "error");
    expect(feed.requests.length).toBeGreaterThan(before);
  });

  it("downloaded survives a restart of the app: the next launch goes straight to ready", async () => {
    const served = feed.publish("v0.2.1");
    const first = rig("0.2.0");
    await first.updater.check();
    await until(first.updater, "ready");
    const file = `/anydagorg/morecode/releases/download/v0.2.1/${served.appImage.split("/").at(-1)}`;
    expect(feed.requests.filter((path) => path === file)).toHaveLength(1);

    const second = rig("0.2.0");
    await second.updater.check();
    await until(second.updater, "ready");
    expect(feed.requests.filter((path) => path === file)).toHaveLength(1);
  });

  it("is never one at or below the running version", async () => {
    feed.publish("v0.2.0");
    feed.publish("v0.1.1");
    const { updater, states } = rig("0.2.0");
    const answer = await updater.check();
    expect(answer).toEqual({ ok: true, state: { kind: "idle", checkedAt: expect.any(String) } });
    expect(kinds(states)).toEqual(["checking", "idle"]);
    expect(feed.requests).toEqual(["/repos/anydagorg/morecode/releases"]);
  });
});

describe("with updates off", () => {
  it("no request leaves the app, at start-up, on its timers or on Check now", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "setInterval", "clearTimeout", "clearInterval"] });
    feed.publish("v0.2.1");
    const { updater, states } = rig("0.2.0", { enabled: false, channel: "nightly" });
    expect(await updater.state()).toEqual({ kind: "disabled" });
    updater.start();
    await vi.advanceTimersByTimeAsync(FIRST_CHECK_MS + 3 * EVERY_MS);
    updater.resumed();
    expect(await updater.check()).toEqual({ ok: false, message: "Checking for updates is off" });
    await updater.retry();
    expect(feed.requests).toEqual([]);
    expect(states).toEqual([]);
  });

  it("MORECODE_UPDATES=off holds them off whatever the file says, and the toggle with it", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "setInterval", "clearTimeout", "clearInterval"] });
    feed.publish("v0.2.1");
    const { updater } = rig(
      "0.2.0",
      { enabled: true, channel: "stable" },
      {
        env: { MORECODE_UPDATE_FEED: feed.url, MORECODE_UPDATES: "off" },
      },
    );
    expect(await updater.settings()).toEqual({
      enabled: false,
      channel: "stable",
      forcedOff: true,
    });
    updater.start();
    await vi.advanceTimersByTimeAsync(FIRST_CHECK_MS + EVERY_MS);
    expect(await updater.setSettings({ enabled: true })).toEqual({
      enabled: false,
      channel: "stable",
      forcedOff: true,
    });
    expect(await updater.check()).toMatchObject({ ok: false });
    expect(feed.requests).toEqual([]);
  });

  it("turning them off cancels and deletes a download; turning them on checks at once", async () => {
    feed.publish("v0.2.1");
    const { updater, cache, profile } = rig("0.2.0");
    await updater.check();
    await until(updater, "ready");
    expect(await updater.setSettings({ enabled: false })).toMatchObject({ enabled: false });
    expect(await updater.state()).toEqual({ kind: "disabled" });
    expect(pending(cache)).toEqual([]);
    expect(JSON.parse(readFileSync(join(profile, "updates.json"), "utf8"))).toEqual({
      enabled: false,
      channel: "stable",
    });
    expect(await updater.restart()).toMatchObject({ ok: false, reason: "failed" });

    const before = feed.requests.length;
    await updater.setSettings({ enabled: true });
    await until(updater, "ready");
    expect(feed.requests[before]).toBe("/repos/anydagorg/morecode/releases");
  });
});

describe("a check", () => {
  it("runs 10 s after the window shows, then every 4 hours, and on resume after that", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "setInterval", "clearTimeout", "clearInterval"] });
    const asked: string[] = [];
    const { updater } = rig("0.2.0", null, {
      fetch: async (url) => {
        asked.push(url);
        return new Response("[]", { status: 200 });
      },
    });
    updater.resumed();
    updater.start();
    await vi.advanceTimersByTimeAsync(FIRST_CHECK_MS - 1);
    expect(asked).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(asked).toEqual([`${feed.url}/repos/anydagorg/morecode/releases?per_page=50`]);
    // Just checked: resuming does not ask again.
    updater.resumed();
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(EVERY_MS);
    expect(asked).toHaveLength(2);
    updater.stop();
    await vi.advanceTimersByTimeAsync(EVERY_MS);
    expect(asked).toHaveLength(2);
  });

  it("without a network is back in idle, shows nothing and logs one line", async () => {
    const port = await closedPort();
    const { updater, states, profile } = rig("0.2.0", null, {
      env: { MORECODE_UPDATE_FEED: `http://127.0.0.1:${port}` },
    });
    const answer = await updater.check();
    expect(answer).toEqual({ ok: false, message: "No network" });
    expect(await updater.state()).toEqual({ kind: "idle", checkedAt: null });
    expect(kinds(states)).toEqual(["checking", "idle"]);
    expect(log(profile).trim().split("\n")).toHaveLength(1);
    expect(log(profile)).toContain("check failed: No network");
  });

  it("refused by GitHub's rate limit is silent too, and says so to Check now", async () => {
    feed.failList(403);
    const { updater, states } = rig("0.2.0");
    expect(await updater.check()).toEqual({
      ok: false,
      message: "GitHub's limit on checks was reached: try again in an hour",
    });
    expect(kinds(states)).toEqual(["checking", "idle"]);
  });

  it("asked twice at once is one check", async () => {
    feed.publish("v0.2.1");
    const { updater } = rig("0.2.0");
    const [first, second] = await Promise.all([updater.check(), updater.check()]);
    expect(first).toEqual(second);
    expect(feed.requests.filter((path) => path.endsWith("/releases"))).toHaveLength(1);
  });
});

describe("the channel", () => {
  it("from Nightly on a nightly to Stable offers nothing until a higher stable exists", async () => {
    feed.publish("v0.2.1");
    feed.publish("0.3.0-nightly.20261222");
    const { updater, cache, states } = rig("0.3.0-nightly.20261220", {
      enabled: true,
      channel: "nightly",
    });
    await updater.check();
    expect(await until(updater, "ready")).toEqual({
      kind: "ready",
      version: "0.3.0-nightly.20261222",
    });

    states.length = 0;
    await updater.setSettings({ channel: "stable" });
    const idle = await until(updater, "idle");
    expect(idle).toEqual({ kind: "idle", checkedAt: expect.any(String) });
    expect(kinds(states)).toEqual(["idle", "checking"]);
    // The nightly that Stable would not offer is dropped.
    expect(pending(cache)).toEqual([]);
    expect(JSON.parse(readFileSync(join(dir, "profile/updates.json"), "utf8")).channel).toBe(
      "stable",
    );

    feed.publish("v0.3.0-rc.1");
    expect(await updater.check()).toMatchObject({ ok: true, state: { kind: "idle" } });
    feed.publish("v0.3.0");
    await updater.check();
    expect(await until(updater, "ready")).toEqual({ kind: "ready", version: "0.3.0" });
  });

  it("changed during a download cancels it and checks again", async () => {
    feed.publish("v0.2.1");
    feed.publish("0.3.0-nightly.20261222");
    const { updater } = rig("0.2.0");
    await updater.check();
    await updater.setSettings({ channel: "nightly" });
    expect(await until(updater, "ready")).toEqual({
      kind: "ready",
      version: "0.3.0-nightly.20261222",
    });
  });
});

describe("an install it cannot update", () => {
  it("is unsupported for good and never asks", async () => {
    feed.publish("v0.2.1");
    const { updater } = rig("0.2.0", null, { unsupported: "the AppImage's folder is read-only" });
    updater.start();
    expect(await updater.check()).toEqual({
      ok: false,
      message: "the AppImage's folder is read-only",
    });
    await updater.setSettings({ channel: "nightly" });
    await updater.setSettings({ enabled: false });
    await updater.setSettings({ enabled: true });
    expect(await updater.state()).toEqual({
      kind: "unsupported",
      reason: "the AppImage's folder is read-only",
    });
    updater.stop();
    expect(feed.requests).toEqual([]);
  });

  it("is an architecture with no packages, or a feed that is not loopback", async () => {
    expect(await rig("0.2.0", null, { arch: "ia32" }).updater.state()).toEqual({
      kind: "unsupported",
      reason: "no updates are built for ia32",
    });
    const remote = rig("0.2.0", null, { env: { MORECODE_UPDATE_FEED: "https://example.com" } });
    expect((await remote.updater.state()).kind).toBe("unsupported");
  });
});

describe("the feed", () => {
  it("is GitHub, or a loopback address over http for the tests", () => {
    expect(feedFrom({})).toBe(GITHUB);
    expect(feedFrom({ MORECODE_UPDATE_FEED: "http://127.0.0.1:4321" })).toEqual({
      api: "http://127.0.0.1:4321",
      downloads: "http://127.0.0.1:4321",
      loopback: "http://127.0.0.1:4321",
    });
    expect(feedFrom({ MORECODE_UPDATE_FEED: "http://[::1]:80/" }).loopback).toBe("http://[::1]:80");
    for (const refused of [
      "https://127.0.0.1:4321",
      "http://localhost:4321",
      "http://127.0.0.2:4321",
      "http://127.0.0.1",
      "http://127.0.0.1:0",
      "http://127.0.0.1:70000",
      "http://127.0.0.1:4321/path",
      "http://example.com:80",
      "file:///tmp/feed",
    ]) {
      expect(() => feedFrom({ MORECODE_UPDATE_FEED: refused }), refused).toThrow(
        "MORECODE_UPDATE_FEED",
      );
    }
  });

  it("lets a request, or a redirect, go to https or to the test feed only", () => {
    expect(allowedUrl("https://api.github.com/repos/anydagorg/morecode/releases", GITHUB)).toBe(
      true,
    );
    expect(allowedUrl("https://release-assets.githubusercontent.com/x", GITHUB)).toBe(true);
    expect(allowedUrl("http://github.com/anydagorg/morecode/releases", GITHUB)).toBe(false);
    expect(allowedUrl("http://127.0.0.1:4321/x", GITHUB)).toBe(false);
    const test = feedFrom({ MORECODE_UPDATE_FEED: "http://127.0.0.1:4321" });
    expect(allowedUrl("http://127.0.0.1:4321/x", test)).toBe(true);
    expect(allowedUrl("http://127.0.0.1:4322/x", test)).toBe(false);
    expect(allowedUrl("not a url", test)).toBe(false);
  });
});

describe("the classifier of silent errors", () => {
  const coded = (code: string) => Object.assign(new Error(`connect ${code}`), { code });

  it("names each failure the design lists", () => {
    expect(checkFailure(new TypeError("fetch failed", { cause: coded("ENETUNREACH") }))).toBe(
      "No network",
    );
    expect(checkFailure(new Error("net::ERR_INTERNET_DISCONNECTED"))).toBe("No network");
    expect(checkFailure(new TypeError("fetch failed", { cause: coded("ENOTFOUND") }))).toBe(
      "GitHub could not be found: is there a network?",
    );
    expect(checkFailure(new Error("net::ERR_NAME_NOT_RESOLVED"))).toBe(
      "GitHub could not be found: is there a network?",
    );
    expect(checkFailure(new DOMException("The operation timed out.", "TimeoutError"))).toBe(
      "GitHub did not answer in time",
    );
    expect(checkFailure(new HttpStatus(403))).toBe(
      "GitHub's limit on checks was reached: try again in an hour",
    );
    expect(checkFailure(new HttpStatus(429))).toMatch(/limit/);
    expect(checkFailure(new HttpStatus(502))).toBe("GitHub is not answering (502)");
    expect(checkFailure(Object.assign(new Error("x"), { statusCode: 503 }))).toBe(
      "GitHub is not answering (503)",
    );
    expect(checkFailure(new Error("something else\nwith a stack"))).toBe("something else");
  });

  it("tells a damaged download from a lost one", () => {
    expect(
      downloadFailure(Object.assign(new Error("sha512"), { code: "ERR_CHECKSUM_MISMATCH" })),
    ).toBe("The download was damaged: its sha512 did not match");
    expect(downloadFailure(coded("ECONNRESET"))).toBe("The download failed: No network");
  });
});
