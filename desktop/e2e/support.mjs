/* What the end-to-end scripts share: waiting, budgets, the steps' log, a server and an MCP client. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as sleep } from "node:timers/promises";

/**
 * Budgets are the plan's numbers times this factor, as a shared CI runner is slower and noisier
 * than a desktop: 4 in CI, 2 elsewhere, or `MORECODE_E2E_FACTOR`.
 */
export const FACTOR = Number(process.env.MORECODE_E2E_FACTOR || (process.env.CI ? 4 : 2));
assert(FACTOR >= 1, `MORECODE_E2E_FACTOR is ${process.env.MORECODE_E2E_FACTOR}`);

/** What a budget measured, kept for the summary at the end. */
export const measured = [];

/** Checks a measurement against `budget` ms times the factor, and says both. */
export function budget(what, ms, limit) {
  const allowed = limit * FACTOR;
  const line = `${what}: ${ms.toFixed(1)} ms (budget ${limit} ms, ${allowed} ms with the ×${FACTOR} factor)`;
  measured.push(line);
  console.log(`  ${line}`);
  assert(ms < allowed, `${what} took ${ms.toFixed(1)} ms, over ${allowed} ms`);
}

export const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? Number.NaN;
};

export async function until(what, check, timeout = 30_000) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const value = await check();
    if (value) return value;
    assert(Date.now() < deadline, `gave up waiting for ${what}`);
    await sleep(50);
  }
}

/** `promise`, or what `late` gives after `ms`. The timer ends with the race, so Node can exit. */
function within(promise, ms, late) {
  const timer = new AbortController();
  const timedOut = sleep(ms, undefined, { signal: timer.signal }).then(late);
  return Promise.race([promise, timedOut]).finally(() => timer.abort());
}

/** Runs one step of the script, saying which it is and how long it took. */
export async function step(name, body) {
  const started = performance.now();
  console.log(`\n${name}`);
  await body();
  console.log(`  ok (${((performance.now() - started) / 1000).toFixed(1)} s)`);
}

/**
 * The bundled packs and the sample System design pack (`testdata/dev-packs/`) in one directory, for
 * `MORECODE_PACKS`: a release binary loads no development pack, so a run that needs the second
 * subject installs it as a pack of its own, the way a user's would be. `remove` deletes the links.
 */
export function withSystemDesign() {
  const repo = resolve(import.meta.dirname, "../..");
  const dir = mkdtempSync(join(tmpdir(), "morecode-e2e-packs-"));
  for (const entry of readdirSync(join(repo, "packs"), { withFileTypes: true })) {
    if (entry.isDirectory()) symlinkSync(join(repo, "packs", entry.name), join(dir, entry.name));
  }
  symlinkSync(join(repo, "testdata/dev-packs/system-design"), join(dir, "system-design"));
  return { dir, remove: () => rmSync(dir, { recursive: true, force: true }) };
}

/**
 * A `morecode serve` of its own, and the address it printed. `env` is added to its environment:
 * `MORECODE_PACKS`, to give it the packs it is to load.
 */
export async function serve(env = {}) {
  const binary = process.env.MORECODE_BIN;
  assert(binary, "set MORECODE_E2E_URL, or MORECODE_BIN to start a server");
  const home = mkdtempSync(join(tmpdir(), "morecode-e2e-serve-"));
  const server = spawn(binary, ["serve"], {
    env: { ...process.env, ...env, MORECODE_HOME: home },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const stop = async () => {
    if (server.exitCode === null && server.signalCode === null) {
      const ended = new Promise((done) => server.once("exit", done));
      server.kill("SIGTERM");
      await ended;
    }
    rmSync(home, { recursive: true, force: true });
  };
  let address = null;
  createInterface({ input: server.stdout }).on("line", (line) => {
    address ??= line.match(/^MoreCode is serving (\S+)/)?.[1] ?? null;
  });
  try {
    await until("the server's address", () => address || server.exitCode !== null);
    assert(address, `morecode serve ended with ${server.exitCode}`);
  } catch (error) {
    await stop();
    throw error;
  }
  return { address, stop };
}

/** Whether this machine can reach anything outside it. The test runs with no network. */
export async function online() {
  try {
    await fetch("http://1.1.1.1/", { signal: AbortSignal.timeout(3000) });
    return true;
  } catch {
    return false;
  }
}

/**
 * An MCP client over a child's stdio, as an agent is: newline-delimited JSON-RPC, `initialize`,
 * then `tools/call`.
 */
export class Mcp {
  #child;
  #next = 0;
  #waiting = new Map();
  #stderr = "";

  constructor(binary, env) {
    this.#child = spawn(binary, ["mcp"], { env, stdio: ["pipe", "pipe", "pipe"] });
    this.#child.stderr.on("data", (chunk) => {
      this.#stderr += chunk;
    });
    createInterface({ input: this.#child.stdout }).on("line", (line) => {
      const message = JSON.parse(line);
      const answer = this.#waiting.get(message.id);
      if (!answer) return;
      this.#waiting.delete(message.id);
      answer(message);
    });
  }

  #send(message) {
    this.#child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  }

  async request(method, params, timeout = 120_000) {
    const id = ++this.#next;
    const answered = new Promise((resolve) => this.#waiting.set(id, resolve));
    this.#send({ id, method, params });
    const message = await within(answered, timeout, () =>
      assert.fail(`no answer to ${method}; stderr: ${this.#stderr}`),
    );
    assert(!message.error, `${method}: ${JSON.stringify(message.error)}`);
    return message.result;
  }

  async start() {
    const info = await this.request("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "morecode-e2e", version: "0" },
    });
    this.#send({ method: "notifications/initialized" });
    return info;
  }

  /** A tool's answer as JSON; a result marked `isError` fails. */
  async call(name, args) {
    const result = await this.request("tools/call", { name, arguments: args });
    const text = result.content?.map((part) => part.text ?? "").join("") ?? "";
    assert(!result.isError, `${name} answered an error: ${text}`);
    return JSON.parse(text);
  }

  async close() {
    const ended = new Promise((resolve) => this.#child.once("exit", resolve));
    this.#child.stdin.end();
    await within(ended, 5000, () => this.#child.kill());
  }
}
