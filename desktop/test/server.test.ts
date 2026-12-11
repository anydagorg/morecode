/**
 * Against the real binary: the debug build that `cargo test` leaves behind, or `$MORECODE_BIN`.
 * Without it or the bundled runtime the tests are skipped, unless `MORECODE_REQUIRE_SANDBOX` is
 * set, as for the Rust tests.
 */
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readlinkSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ensureServer, healthy, type Options, readServerInfo, type Server } from "../src/server.ts";
import { image } from "./image.ts";

const repository = resolve(import.meta.dirname, "../..");
const target = resolve(repository, process.env.CARGO_TARGET_DIR ?? "target");
const binary = process.env.MORECODE_BIN ?? join(target, "debug/morecode");
const present = existsSync(binary) && existsSync(join(repository, "runtime/python/bin/python3"));

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

describe.skipIf(!present && !process.env.MORECODE_REQUIRE_SANDBOX)("a real server", () => {
  let root: string;
  let options: Options;
  const servers: Server[] = [];
  const others: ChildProcess[] = [];

  const ensure = async (changes: Partial<Options> = {}) => {
    const server = await ensureServer({ ...options, ...changes });
    servers.push(server);
    return server;
  };
  const ended = (server: Server) => new Promise<void>((done) => server.onExit(done));

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "morecode-desktop-"));
    const data = join(root, "data");
    options = {
      binary,
      data,
      log: join(root, "serve.log"),
      record: join(root, "record"),
      // The starter pack alone, as in the Rust tests: a debug server reading every bundled pack
      // takes seconds to start, and some tests start two.
      env: {
        ...process.env,
        MORECODE_HOME: data,
        MORECODE_PACKS: join(repository, "testdata/starter-only"),
      },
    };
  });

  afterEach(async () => {
    for (const server of servers.splice(0)) await server.stop();
    for (const other of others.splice(0)) other.kill("SIGKILL");
    rmSync(root, { recursive: true, force: true });
  });

  it("is started, answers with its token, and stops", async () => {
    const server = await ensure();
    expect(server.owned).toBe(true);
    expect(await healthy(server.info)).toBe(true);
    expect(await healthy({ ...server.info, token: "wrong" })).toBe(false);
    await server.stop();
    expect(alive(server.info.pid)).toBe(false);
    expect(readServerInfo(options.data)).toBeNull();
  });

  it("has a new token each time, and replaces one that was killed", async () => {
    const first = await ensure();
    const gone = ended(first);
    process.kill(first.info.pid, "SIGKILL");
    await gone;
    // The killed server left its server.json behind.
    expect(readServerInfo(options.data)?.pid).toBe(first.info.pid);
    const second = await ensure();
    expect(second.info.token).not.toBe(first.info.token);
    expect(await healthy(second.info)).toBe(true);
  });

  it("is used and not stopped when somebody else started it", async () => {
    const other = spawn(binary, ["serve"], { env: options.env, stdio: "ignore" });
    others.push(other);
    await expect.poll(() => readServerInfo(options.data)?.pid, { timeout: 10_000 }).toBe(other.pid);
    const server = await ensure();
    expect(server.owned).toBe(false);
    expect(server.info.pid).toBe(other.pid);
    await server.stop();
    expect(await healthy(server.info)).toBe(true);
  });

  it("is still the app's own when the app that started it is gone", async () => {
    const first = await ensure();
    const again = await ensure();
    expect(again.info).toEqual(first.info);
    expect(again.owned).toBe(true);
    const gone = ended(first);
    await again.stop();
    await gone;
    expect(alive(first.info.pid)).toBe(false);
  });

  it("keeps the AppImage mounted for as long as it runs, when the app is gone", async () => {
    const mounted = await image();
    try {
      const server = await ensure({ env: { ...options.env, APPIMAGE: mounted.exe } });
      const fds = `/proc/${server.info.pid}/fd`;
      // An fd can close between listing and reading it (the server's own work goes on).
      const targets = readdirSync(fds).flatMap((fd) => {
        try {
          return [readlinkSync(join(fds, fd))];
        } catch {
          return [];
        }
      });
      expect(targets).toContain(mounted.pipe);
      mounted.release();
      await sleep(200);
      expect(mounted.mounted()).toBe(true);
      await server.stop();
      await expect.poll(mounted.mounted).toBe(false);
    } finally {
      mounted.remove();
    }
  });

  it("says what went wrong when it cannot start", async () => {
    await expect(ensure({ binary: join(root, "nothing") })).rejects.toThrow("nothing");
    const env = { ...options.env, MORECODE_PACKS: join(root, "no-packs") };
    await expect(ensure({ env })).rejects.toThrow("starter pack was not found");
  });

  it("gives up on one that never answers", async () => {
    const silent = join(root, "silent");
    writeFileSync(silent, "#!/bin/sh\nexec sleep 60\n", { mode: 0o755 });
    await expect(ensure({ binary: silent, timeoutMs: 300 })).rejects.toThrow("did not answer");
  });
});
