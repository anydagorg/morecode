/**
 * Finding the `morecode serve` of a data directory, or starting one. `server.json` there says how
 * to reach it; the server makes a new token each time it starts.
 */
import { type ChildProcess, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { keepalives } from "./appimage.ts";

export interface ServerInfo {
  readonly host: string;
  readonly port: number;
  readonly pid: number;
  readonly token: string;
}

export interface Server {
  readonly info: ServerInfo;
  /** Whether the desktop app started it, and so stops it. */
  readonly owned: boolean;
  /** Calls `listener` when the process ends, if this process spawned it. */
  onExit(listener: () => void): void;
  /** Stops an owned server and waits for it to end; does nothing to any other. */
  stop(): Promise<void>;
}

export interface Options {
  readonly binary: string;
  readonly data: string;
  /** Where the spawned server's stderr goes. */
  readonly log: string;
  /** Where the hash of the last spawned server's token is kept. */
  readonly record: string;
  readonly env?: NodeJS.ProcessEnv;
  /** How long to wait for a server to answer. */
  readonly timeoutMs?: number;
}

const START_TIMEOUT = 15_000;
/** `serve` gives its runs 5 s to end, and its blocking threads 5 s more. */
const STOP_TIMEOUT = 12_000;

export function serverUrl({ host, port }: ServerInfo): string {
  return `http://${host.includes(":") ? `[${host}]` : host}:${port}`;
}

export function readServerInfo(data: string): ServerInfo | null {
  try {
    const info = JSON.parse(readFileSync(join(data, "server.json"), "utf8")) as ServerInfo;
    const complete =
      typeof info.host === "string" &&
      Number.isInteger(info.port) &&
      Number.isInteger(info.pid) &&
      info.pid > 0 &&
      typeof info.token === "string";
    return complete ? info : null;
  } catch {
    return null;
  }
}

/** Whether a server answers there and takes this token. */
export async function healthy(info: ServerInfo, timeoutMs = 2000): Promise<boolean> {
  try {
    const response = await fetch(`${serverUrl(info)}/api/health`, {
      headers: { authorization: `Bearer ${info.token}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = (await response.json()) as { status?: unknown };
    return response.ok && body.status === "ok";
  } catch {
    return false;
  }
}

/**
 * Whether the server has a run going or queued (`GET /api/machine`, `load`), from any client: the
 * app, the CLI or MCP. With no server, or none that answers, nothing is running.
 */
export async function busy(info: ServerInfo | null, timeoutMs = 2000): Promise<boolean> {
  if (!info) return false;
  try {
    const response = await fetch(`${serverUrl(info)}/api/machine`, {
      headers: { authorization: `Bearer ${info.token}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return false;
    const { load } = (await response.json()) as { load?: { running?: unknown; queued?: unknown } };
    return Number(load?.running ?? 0) > 0 || Number(load?.queued ?? 0) > 0;
  } catch {
    return false;
  }
}

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

function recorded(record: string): string | null {
  try {
    return readFileSync(record, "utf8").trim();
  } catch {
    return null;
  }
}

function tail(log: string): string {
  try {
    return readFileSync(log, "utf8").trim().slice(-2000);
  } catch {
    return "";
  }
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** A server somebody else started, or one this app started and was not there to stop. */
function adopted(info: ServerInfo, owned: boolean): Server {
  return {
    info,
    owned,
    onExit: () => {},
    async stop() {
      // Asking first: a pid whose server is gone may be another program's by now.
      if (!owned || !(await healthy(info))) return;
      try {
        process.kill(info.pid, "SIGTERM");
        for (let waited = 0; alive(info.pid) && waited < STOP_TIMEOUT; waited += 50)
          await sleep(50);
        if (alive(info.pid)) process.kill(info.pid, "SIGKILL");
      } catch {
        // It ended between the question and the signal.
      }
    },
  };
}

interface Child {
  readonly process: ChildProcess;
  readonly ended: Promise<void>;
  /** Set once it has ended, or could not start. */
  over: boolean;
  failure?: string;
}

/**
 * Closes every file descriptor above `$1`, then becomes the server, with the same pid. Chromium's
 * sockets are inherited otherwise, and a server left by an app that was killed would hold them
 * open: its helper processes would never see it go.
 *
 * No redirection on the loop: bash would keep the old descriptor at a number the loop closes.
 */
const CLOSE_INHERITED = `for fd in /proc/self/fd/*; do
  fd=\${fd##*/}; [ "$fd" -gt "$1" ] && eval "exec $fd>&-"
done
exec "$0" serve`;

function launch({ binary, log, env }: Options): Child {
  mkdirSync(dirname(log), { recursive: true });
  const stderr = openSync(log, "w", 0o600);
  // In an AppImage the server's files are in the image, which has to stay mounted when the app is
  // killed. What keeps it so becomes descriptor 3 onwards, below what bash closes.
  const keep = keepalives(env ?? process.env);
  // Not stdout: `serve` prints its token there.
  const started = spawn("/bin/bash", ["-c", CLOSE_INHERITED, binary, String(2 + keep.length)], {
    stdio: ["ignore", "ignore", stderr, ...keep],
    env: env ?? process.env,
  });
  closeSync(stderr);
  const child: Child = {
    process: started,
    over: false,
    ended: new Promise<void>((resolve) => {
      const end = (failure?: string) => {
        child.over = true;
        if (failure) child.failure = failure;
        resolve();
      };
      started.once("exit", () => end());
      started.once("error", (error) => end(`cannot run ${binary}: ${error.message}`));
    }),
  };
  return child;
}

async function terminate(child: Child): Promise<void> {
  if (child.over) return;
  child.process.kill("SIGTERM");
  const kill = setTimeout(() => child.process.kill("SIGKILL"), STOP_TIMEOUT);
  await child.ended;
  clearTimeout(kill);
}

function spawned(info: ServerInfo, child: Child): Server {
  return {
    info,
    owned: true,
    onExit: (listener) => void child.ended.then(listener),
    stop: () => terminate(child),
  };
}

/** The running server of the data directory, or a new one. Throws with a message for a person. */
export async function ensureServer(options: Options): Promise<Server> {
  const timeout = options.timeoutMs ?? START_TIMEOUT;
  const deadline = Date.now() + timeout;
  for (;;) {
    const running = readServerInfo(options.data);
    if (running && (await healthy(running))) {
      return adopted(running, recorded(options.record) === hash(running.token));
    }
    const child = launch(options);
    while (!child.over) {
      const info = readServerInfo(options.data);
      if (info && info.pid === child.process.pid && (await healthy(info))) {
        mkdirSync(dirname(options.record), { recursive: true });
        writeFileSync(options.record, `${hash(info.token)}\n`, { mode: 0o600 });
        return spawned(info, child);
      }
      if (Date.now() > deadline) {
        await terminate(child);
        throw new Error(
          `The MoreCode server did not answer within ${timeout / 1000} s.\n${tail(options.log)}`,
        );
      }
      await sleep(20);
    }
    const said = child.failure ?? tail(options.log);
    // Somebody else's server holds the data directory: it is starting up or shutting down, so
    // look again. Anything else will not get better by itself.
    if (!said.includes("already running") || Date.now() > deadline) {
      throw new Error(`The MoreCode server stopped while starting.\n${said}`);
    }
    await sleep(100);
  }
}
