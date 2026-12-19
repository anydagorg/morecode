/** The main process's end of the bridge: who is answered, and with what arguments. */
import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import { IPC, type UpdateState } from "../src/bridge.ts";
import { type Call, serveUpdates, settingsChange } from "../src/updates/ipc.ts";
import { notBuiltYet, type UpdatesPort } from "../src/updates/port.ts";

const CALLED = Object.values(IPC).filter(
  (channel) => channel.startsWith("updates:") && channel !== IPC.changed,
);

function served(port: UpdatesPort = notBuiltYet()) {
  const handlers = new Map<string, (call: Call, ...args: unknown[]) => unknown>();
  const frame = { url: "morecode://app/#/settings" };
  const window = { mainFrame: frame, send: vi.fn() };
  let open: typeof window | null = window;
  serveUpdates(
    { handle: (channel, listener) => void handlers.set(channel, listener) },
    port,
    () => open,
  );
  const own: Call = { sender: window, senderFrame: frame };
  const ask = async (channel: string, call: Call, ...args: unknown[]) => {
    const handler = handlers.get(channel);
    if (!handler) throw new Error(`no handler for ${channel}`);
    return handler(call, ...args);
  };
  const close = () => {
    open = null;
  };
  return { handlers, window, frame, own, ask, close };
}

const argumentsFor = (channel: string) => (channel === IPC.setSettings ? [{}] : []);

function watched() {
  const stub = notBuiltYet();
  return {
    state: vi.fn(stub.state),
    onState: vi.fn(stub.onState),
    check: vi.fn(stub.check),
    download: vi.fn(stub.download),
    retry: vi.fn(stub.retry),
    restart: vi.fn(stub.restart),
    settings: vi.fn(stub.settings),
    setSettings: vi.fn(stub.setSettings),
  } satisfies UpdatesPort;
}

describe("the bridge's handlers", () => {
  it("has one for every channel the page asks on", () => {
    expect([...served().handlers.keys()].sort()).toEqual([...CALLED].sort());
  });

  it("answers the app's own window with the port's answer", async () => {
    const { ask, own } = served();
    expect(await ask(IPC.state, own)).toEqual({ kind: "unsupported", reason: "not built yet" });
    expect(await ask(IPC.check, own)).toEqual({ ok: false, message: "not built yet" });
    expect(await ask(IPC.download, own)).toBeUndefined();
    expect(await ask(IPC.retry, own)).toBeUndefined();
    expect(await ask(IPC.restart, own)).toMatchObject({ ok: false, reason: "failed" });
    const settings = { enabled: false, channel: "stable", forcedOff: false };
    expect(await ask(IPC.settings, own)).toEqual(settings);
    expect(await ask(IPC.setSettings, own, { enabled: true })).toEqual(settings);
  });

  it("refuses another frame, another URL, another window and no window", async () => {
    const port = watched();
    const { ask, window, frame, own, close } = served(port);
    const refused: Call[] = [
      // A frame inside the page, even one showing the app.
      { sender: window, senderFrame: { url: frame.url } },
      // Another view, such as the cover.
      { sender: {}, senderFrame: frame },
      { sender: window, senderFrame: null },
    ];
    for (const channel of CALLED) {
      for (const call of refused) {
        await expect(ask(channel, call, ...argumentsFor(channel))).rejects.toThrow("only");
      }
      for (const url of ["https://example.com/", "morecode://elsewhere/", "data:text/html,x"]) {
        frame.url = url;
        await expect(ask(channel, own, ...argumentsFor(channel))).rejects.toThrow("only");
      }
      frame.url = "morecode://app/";
    }
    close();
    await expect(ask(IPC.state, own)).rejects.toThrow("only");
    for (const [name, method] of Object.entries(port)) {
      if (name !== "onState") expect(method).not.toHaveBeenCalled();
    }
  });

  it("refuses a malformed setSettings argument and arguments nobody takes", async () => {
    const port = watched();
    const { ask, own } = served(port);
    const malformed = [
      undefined,
      null,
      true,
      "nightly",
      [],
      { enabled: "yes" },
      { enabled: null },
      { channel: "beta" },
      { forcedOff: false },
      { enabled: true, extra: 1 },
    ];
    for (const change of malformed) {
      await expect(ask(IPC.setSettings, own, change)).rejects.toThrow("setSettings");
    }
    await expect(ask(IPC.setSettings, own)).rejects.toThrow("arguments");
    await expect(ask(IPC.setSettings, own, {}, {})).rejects.toThrow("arguments");
    await expect(ask(IPC.restart, own, "now")).rejects.toThrow("arguments");
    expect(port.setSettings).not.toHaveBeenCalled();
    expect(port.restart).not.toHaveBeenCalled();
  });

  it("passes on only a well-formed change, whatever it is given", () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.anything(),
          fc.record(
            {
              enabled: fc.oneof(fc.boolean(), fc.anything()),
              channel: fc.oneof(fc.constantFrom("stable", "nightly"), fc.anything()),
            },
            { requiredKeys: [] },
          ),
        ),
        (value) => {
          let change: ReturnType<typeof settingsChange>;
          try {
            change = settingsChange(value);
          } catch {
            return;
          }
          for (const [key, given] of Object.entries(change)) {
            if (key === "enabled") expect(typeof given).toBe("boolean");
            else {
              expect(key).toBe("channel");
              expect(["stable", "nightly"]).toContain(given);
            }
            expect(given).toBe((value as Record<string, unknown>)[key]);
          }
        },
      ),
    );
  });

  it("sends each new state to the window, while there is one", () => {
    let emit: (state: UpdateState) => void = () => {};
    const port: UpdatesPort = {
      ...notBuiltYet(),
      onState: (listener) => {
        emit = listener;
        return () => {};
      },
    };
    const { window, close } = served(port);
    emit({ kind: "checking" });
    close();
    emit({ kind: "disabled" });
    expect(window.send.mock.calls).toEqual([[IPC.changed, { kind: "checking" }]]);
  });
});
