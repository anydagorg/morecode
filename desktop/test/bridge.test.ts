/** The bridge: the UI's copy of it, and what the preload puts in the page. */
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { type DesktopBridge, IPC } from "../src/bridge.ts";

const root = resolve(import.meta.dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

describe("the UI's copy of the bridge", () => {
  it("is the same file as the shell's", () => {
    expect(
      read("ui/src/shell/desktop.ts"),
      "ui/src/shell/desktop.ts is stale: cp desktop/src/bridge.ts ui/src/shell/desktop.ts",
    ).toBe(read("desktop/src/bridge.ts"));
  });
});

// `satisfies` makes the compiler name a member added to the interface and not listed here.
const MEMBERS = Object.keys({
  version: 0,
  appVersion: 0,
  data: 0,
  updates: 0,
} satisfies Record<keyof DesktopBridge, 0>);
const METHODS = Object.keys({
  state: 0,
  onState: 0,
  check: 0,
  download: 0,
  retry: 0,
  restart: 0,
  settings: 0,
  setSettings: 0,
} satisfies Record<keyof DesktopBridge["updates"], 0>);
const DATA_METHODS = Object.keys({ saveBackup: 0 } satisfies Record<
  keyof DesktopBridge["data"],
  0
>);

/** Runs the preload as a sandbox would: only Electron can be required. */
function preload() {
  const exposed: Record<string, unknown> = {};
  const ipcRenderer = {
    invoke: vi.fn(async (..._sent: unknown[]) => "answer"),
    on: vi.fn(),
    removeListener: vi.fn(),
  };
  const contextBridge = {
    exposeInMainWorld: (key: string, api: unknown) => {
      exposed[key] = api;
    },
  };
  runInNewContext(stripTypeScriptTypes(read("desktop/src/preload.cts")), {
    require: (name: string) => {
      if (name !== "electron") throw new Error(`a sandboxed preload cannot require ${name}`);
      return { contextBridge, ipcRenderer };
    },
    process: { argv: ["electron", "--morecode-app-version=9.8.7"] },
  });
  return { exposed, ipcRenderer, bridge: exposed.morecodeDesktop as DesktopBridge };
}

describe("the preload", () => {
  it("exposes the declared API and nothing else", () => {
    const { exposed, bridge } = preload();
    expect(Object.keys(exposed)).toEqual(["morecodeDesktop"]);
    expect(Object.keys(bridge).sort()).toEqual([...MEMBERS].sort());
    expect(Object.keys(bridge.updates).sort()).toEqual([...METHODS].sort());
    for (const method of Object.values(bridge.updates)) expect(typeof method).toBe("function");
    expect(Object.keys(bridge.data).sort()).toEqual([...DATA_METHODS].sort());
    expect(bridge.version).toBe(4);
    expect(bridge.appVersion).toBe("9.8.7");
  });

  it("asks each method on its own channel, passing on only what the method takes", async () => {
    const { bridge, ipcRenderer } = preload();
    const asked = ["state", "check", "retry", "restart", "settings"] as const;
    for (const method of asked) {
      // A page can pass anything: it goes no further.
      await (bridge.updates[method] as (extra: unknown) => unknown)("extra");
      expect(ipcRenderer.invoke).toHaveBeenLastCalledWith(IPC[method]);
    }
    await bridge.updates.setSettings({ channel: "nightly" });
    expect(ipcRenderer.invoke).toHaveBeenLastCalledWith(IPC.setSettings, { channel: "nightly" });
  });

  it("asks the backup on its own channel and passes on nothing", async () => {
    const { bridge, ipcRenderer } = preload();
    await (bridge.data.saveBackup as (extra: unknown) => unknown)("extra");
    expect(ipcRenderer.invoke).toHaveBeenLastCalledWith(IPC.saveBackup);
  });

  it("gives a listener each state, not the event, until it is stopped", () => {
    const { bridge, ipcRenderer } = preload();
    const listener = vi.fn();
    const stop = bridge.updates.onState(listener);
    const [channel, heard] = ipcRenderer.on.mock.calls[0] ?? [];
    expect(channel).toBe(IPC.changed);
    heard({ sender: "the event" }, { kind: "checking" });
    expect(listener.mock.calls).toEqual([[{ kind: "checking" }]]);
    stop();
    expect(ipcRenderer.removeListener).toHaveBeenCalledWith(IPC.changed, heard);
  });
});
