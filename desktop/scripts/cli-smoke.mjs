/*
 * Uses the `morecode` that PATH has, as a terminal and an MCP client would (package-smoke.sh runs it
 * once for each package). Every command is waited for until its output ends, so a server that held
 * on to a command's output would show as a hang.
 */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as sleep } from "node:timers/promises";

const home = mkdtempSync(join(tmpdir(), "morecode-cli-"));
const env = { ...process.env, MORECODE_HOME: home };
const code = `class Solution:
    def twoSum(self, nums, target):
        seen = {}
        for i, x in enumerate(nums):
            if target - x in seen:
                return [seen[target - x], i]
            seen[x] = i
`;

function morecode(args, input = "") {
  const done = spawnSync("morecode", args, { env, input, encoding: "utf8", timeout: 120_000 });
  assert.ifError(done.error);
  assert.equal(done.status, 0, `morecode ${args.join(" ")}: ${done.stderr}`);
  return done.stdout;
}

/** Stops the server that the commands left, and waits: it writes to its data as it ends. */
async function stopServer() {
  try {
    const { pid } = JSON.parse(readFileSync(join(home, "server.json"), "utf8"));
    process.kill(pid);
    for (let waited = 0; waited < 15_000; waited += 50) {
      process.kill(pid, 0);
      await sleep(50);
    }
  } catch {
    // There was none, or it has ended.
  }
}

/** `morecode mcp`: a submission through it, then the end of its input ends it. */
async function mcp() {
  const server = spawn("morecode", ["mcp"], {
    env,
    stdio: ["pipe", "pipe", "inherit"],
    signal: AbortSignal.timeout(120_000),
  });
  const closed = once(server, "close");
  const lines = createInterface({ input: server.stdout })[Symbol.asyncIterator]();
  const send = (message) =>
    server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  const ask = async (id, method, params) => {
    send({ id, method, params });
    const { value } = await lines.next();
    assert(value, `morecode mcp ended without answering ${method}`);
    return JSON.parse(value).result;
  };

  await ask(1, "initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "cli-smoke", version: "0" },
  });
  send({ method: "notifications/initialized" });
  const submitted = await ask(2, "tools/call", {
    name: "submit_solution",
    arguments: { slug: "two-sum", code },
  });
  assert.equal(JSON.parse(submitted.content[0].text).finished.verdict, "accepted");
  server.stdin.end();
  assert.deepEqual(await closed, [0, null]);
}

try {
  const version = morecode(["--version"]).trim();
  assert.match(version, /^morecode \d+\./);
  // This one starts the server; the ones after it must find it still able to judge.
  assert.match(morecode(["submit", "two-sum", "-"], code), /Accepted/);
  assert.match(morecode(["history", "two-sum"]), /Accepted/);
  await mcp();
  console.log(`${version} on PATH submits, shows its history and serves MCP`);
} finally {
  await stopServer();
  rmSync(home, { recursive: true, force: true });
}
