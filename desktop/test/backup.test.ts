/** Saving a backup: the server's file, the dialog's place for it, and every way that can fail. */
import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import {
  type BackupPort,
  backupName,
  FALLBACK_NAME,
  saveBackup,
  serveBackup,
} from "../src/backup.ts";
import { IPC } from "../src/bridge.ts";
import type { ServerInfo } from "../src/server.ts";
import type { Call } from "../src/updates/ipc.ts";

const server: ServerInfo = { host: "127.0.0.1", port: 4401, pid: 7, token: "secret" };
const BYTES = new Uint8Array([83, 81, 76, 105, 116, 101]);

function backupResponse(disposition = 'attachment; filename="morecode-backup-2026-12-18.db"') {
  return new Response(BYTES, { headers: { "content-disposition": disposition } });
}

function port(over: Partial<BackupPort> = {}) {
  const written: { path: string; bytes: Uint8Array }[] = [];
  const send = vi.fn<typeof fetch>(async () => backupResponse());
  const choose = vi.fn(async (name: string) => `/home/me/${name}`);
  const made: BackupPort = {
    server: () => server,
    send,
    choose,
    write: async (path, bytes) => void written.push({ path, bytes }),
    ...over,
  };
  return { port: made, written, send, choose };
}

describe("the name of a backup", () => {
  it("is the server's", () => {
    expect(backupName('attachment; filename="morecode-backup-2026-12-18.db"')).toBe(
      "morecode-backup-2026-12-18.db",
    );
  });

  it("is the fallback without one, or with one that is not a file name", () => {
    for (const header of [
      null,
      "",
      "attachment",
      'attachment; filename=""',
      'attachment; filename=".."',
    ]) {
      expect(backupName(header)).toBe(FALLBACK_NAME);
    }
  });

  it("never holds a folder or a character a file system refuses", () => {
    fc.assert(
      fc.property(fc.string(), (name) => {
        const given = backupName(`attachment; filename="${name.replaceAll('"', "")}"`);
        expect(given).not.toMatch(/[/\\:*?<>|\0]/);
        expect(given.length).toBeGreaterThan(0);
        expect(given.startsWith(".")).toBe(false);
      }),
    );
    expect(backupName('attachment; filename="../../etc/passwd"')).toBe("passwd");
  });
});

describe("saving a backup", () => {
  it("asks the server with its token, suggests the server's name and writes what it sent", async () => {
    const { port: made, written, send, choose } = port();
    expect(await saveBackup(made)).toEqual({
      ok: true,
      path: "/home/me/morecode-backup-2026-12-18.db",
    });
    expect(send).toHaveBeenCalledOnce();
    const [url, init] = send.mock.calls[0] ?? [];
    expect(url).toBe("http://127.0.0.1:4401/api/backup");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer secret");
    expect(choose).toHaveBeenCalledWith("morecode-backup-2026-12-18.db");
    expect(written).toEqual([{ path: "/home/me/morecode-backup-2026-12-18.db", bytes: BYTES }]);
  });

  it("writes nothing when the dialog is closed", async () => {
    const { port: made, written } = port({ choose: async () => null });
    expect(await saveBackup(made)).toEqual({ ok: false, reason: "cancelled" });
    expect(written).toEqual([]);
  });

  it("says why when there is no server, it refuses, it cannot be reached or the file cannot be written", async () => {
    expect(await saveBackup(port({ server: () => null }).port)).toMatchObject({
      ok: false,
      reason: "failed",
      message: expect.stringContaining("reconnecting"),
    });

    const refused = port({
      send: async () =>
        Response.json({ code: "internal", message: "the database is locked" }, { status: 500 }),
    });
    expect(await saveBackup(refused.port)).toEqual({
      ok: false,
      reason: "failed",
      message: "the database is locked",
    });
    // No dialog for a backup that was not made.
    expect(refused.choose).not.toHaveBeenCalled();

    const unreadable = port({ send: async () => new Response("<html>", { status: 502 }) });
    expect(await saveBackup(unreadable.port)).toMatchObject({
      message: "the server answered 502",
    });

    const down = port({
      send: async () => {
        throw new Error("connect ECONNREFUSED");
      },
    });
    expect(await saveBackup(down.port)).toMatchObject({
      ok: false,
      message: expect.stringContaining("ECONNREFUSED"),
    });

    const full = port({
      write: async () => {
        throw new Error("ENOSPC: no space left on device");
      },
    });
    expect(await saveBackup(full.port)).toMatchObject({
      ok: false,
      message: expect.stringContaining("ENOSPC"),
    });
  });
});

describe("the backup's handler", () => {
  function served() {
    const handlers = new Map<string, (call: Call, ...args: unknown[]) => unknown>();
    const frame = { url: "morecode://app/#/settings" };
    const window = { mainFrame: frame, send: vi.fn() };
    const { port: made, written } = port();
    serveBackup(
      { handle: (channel, listener) => void handlers.set(channel, listener) },
      made,
      () => window,
    );
    const handler = handlers.get(IPC.saveBackup);
    if (!handler) throw new Error("no handler");
    return { handler, window, frame, written };
  }

  it("saves for the app's own window", async () => {
    const { handler, window, frame, written } = served();
    expect(await handler({ sender: window, senderFrame: frame })).toMatchObject({ ok: true });
    expect(written).toHaveLength(1);
  });

  it("refuses another sender, another address and an argument, and writes nothing", () => {
    const { handler, window, frame, written } = served();
    expect(() => handler({ sender: {}, senderFrame: frame })).toThrow("only");
    expect(() => handler({ sender: window, senderFrame: { url: "https://example.com/" } })).toThrow(
      "only",
    );
    expect(() => handler({ sender: window, senderFrame: frame }, "extra")).toThrow("takes 0");
    expect(written).toEqual([]);
  });
});
