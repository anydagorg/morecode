import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Connection, MISSES, type State } from "../src/connection.ts";
import type { Server } from "../src/server.ts";

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

/** A server whose process the test ends. */
class FakeServer implements Server {
  readonly info = { host: "127.0.0.1", port: 1, pid: 1, token: "t" };
  stopped = false;
  answers = true;
  #exit: () => void = () => {};
  constructor(readonly owned: boolean) {}
  onExit(listener: () => void): void {
    this.#exit = listener;
  }
  async stop(): Promise<void> {
    this.stopped = true;
  }
  die(): void {
    this.answers = false;
    this.#exit();
  }
}

/** A connection whose attempts the test resolves or refuses one by one. */
function harness() {
  const states: State["kind"][] = [];
  const servers: FakeServer[] = [];
  const attempts: { succeed(owned?: boolean): void; fail(message: string): void }[] = [];
  const connection = new Connection({
    connect: () =>
      new Promise<Server>((resolve, reject) => {
        attempts.push({
          succeed(owned = true) {
            const server = new FakeServer(owned);
            servers.push(server);
            resolve(server);
          },
          fail: (message) => reject(new Error(message)),
        });
      }),
    healthy: async (info) => servers.some((server) => server.info === info && server.answers),
    changed: (state) => states.push(state.kind),
  });
  return { connection, states, servers, attempts };
}

async function connected() {
  const test = harness();
  test.connection.start();
  await settle();
  test.attempts[0]?.succeed();
  await settle();
  return test;
}

describe("the connection to the server", () => {
  it("connects once, however often it is started", async () => {
    const { connection, states, attempts } = await connected();
    connection.start();
    connection.retry();
    await settle();
    expect(states).toEqual(["connecting", "connected"]);
    expect(attempts).toHaveLength(1);
    expect(connection.server).not.toBeNull();
  });

  it("connects again as soon as its own server's process ends", async () => {
    const { connection, servers, attempts } = await connected();
    servers[0]?.die();
    expect(connection.state).toEqual({ kind: "connecting", again: true });
    expect(connection.server).toBeNull();
    await settle();
    attempts[1]?.succeed();
    await settle();
    expect(connection.state.kind).toBe("connected");
  });

  it("gives a server that stops answering a few tries before replacing it", async () => {
    const { connection, servers, attempts } = await connected();
    const server = servers[0] as FakeServer;
    server.answers = false;
    for (let miss = 1; miss < MISSES; miss += 1) await connection.check();
    server.answers = true;
    await connection.check();
    expect(connection.state.kind).toBe("connected");
    server.answers = false;
    for (let miss = 0; miss < MISSES; miss += 1) await connection.check();
    await settle();
    expect(connection.state.kind).toBe("connecting");
    expect(server.stopped).toBe(true);
    expect(attempts).toHaveLength(2);
  });

  it("says why it failed, and tries again when asked", async () => {
    const { connection, attempts } = harness();
    connection.start();
    await settle();
    attempts[0]?.fail("no pack");
    await settle();
    expect(connection.state).toEqual({ kind: "failed", message: "no pack" });
    connection.retry();
    await settle();
    attempts[1]?.succeed();
    await settle();
    expect(connection.state.kind).toBe("connected");
  });

  it("stops a server that only came up after the app was closed", async () => {
    const { connection, servers, attempts, states } = harness();
    connection.start();
    await settle();
    const closed = connection.close();
    attempts[0]?.succeed();
    await closed;
    expect(servers[0]?.stopped).toBe(true);
    expect(states).toEqual(["connecting", "closed"]);
  });

  it("keeps its promises whatever happens in whatever order", async () => {
    const step = fc.constantFrom(
      "start",
      "retry",
      "succeed",
      "fail",
      "die",
      "hang",
      "check",
      "close",
    );
    await fc.assert(
      fc.asyncProperty(fc.array(step, { maxLength: 30 }), async (steps) => {
        const { connection, servers, attempts, states } = harness();
        let answered = 0;
        for (const action of steps) {
          if (action === "start") connection.start();
          else if (action === "retry") connection.retry();
          else if (action === "succeed") attempts[answered++]?.succeed();
          else if (action === "fail") attempts[answered++]?.fail("no");
          else if (action === "die") servers.at(-1)?.die();
          else if (action === "hang") {
            const last = servers.at(-1);
            if (last) last.answers = false;
          } else if (action === "check") await connection.check();
          else void connection.close();
          await settle();
          answered = Math.min(answered, attempts.length);
          // At most one attempt is ever waiting, and only while connecting or closed.
          expect(attempts.length - answered).toBeLessThanOrEqual(1);
          const waiting = attempts.length > answered;
          const { kind } = connection.state;
          expect(
            waiting ? ["connecting", "closed"] : ["idle", "connected", "failed", "closed"],
          ).toContain(kind);
          expect(connection.server !== null).toBe(kind === "connected");
        }
        const closed = connection.close();
        for (const attempt of attempts.slice(answered)) attempt.succeed();
        await closed;
        await settle();
        // Closed is the end: every server that was still up has been told to stop.
        expect(connection.state.kind).toBe("closed");
        expect(states.indexOf("closed")).toBe(states.length - 1);
        expect(servers.filter((server) => server.answers && !server.stopped)).toEqual([]);
      }),
      { numRuns: 300 },
    );
  });
});
