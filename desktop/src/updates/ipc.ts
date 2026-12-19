/**
 * The main process's end of the bridge: one handler per method, answered by an `UpdatesPort`, and
 * each new state sent to the window. Electron is passed in, so this is tested without it.
 */
import { IPC } from "../bridge.ts";
import { isApp } from "../links.ts";
import type { UpdatesPort } from "./port.ts";

/** What is read of Electron's `IpcMainInvokeEvent`. */
export interface Call {
  readonly sender: unknown;
  readonly senderFrame: { readonly url: string } | null;
}

/** What is used of Electron's `ipcMain`. */
export interface Handlers {
  handle(channel: string, listener: (call: Call, ...args: unknown[]) => unknown): void;
}

/** What is used of the main window's `webContents`. */
export interface Contents {
  readonly mainFrame: unknown;
  send(channel: string, ...args: unknown[]): void;
}

type Change = Parameters<UpdatesPort["setSettings"]>[0];

/**
 * A `setSettings` argument as the bridge's type has it: a plain object with a boolean `enabled`,
 * a known `channel`, both or neither. Anything else throws.
 */
export function settingsChange(value: unknown): Change {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("setSettings takes an object");
  }
  const change: { -readonly [Key in keyof Change]: Change[Key] } = {};
  for (const [key, given] of Object.entries(value)) {
    if (key !== "enabled" && key !== "channel") {
      throw new Error(`setSettings has no ${JSON.stringify(key)}`);
    }
    if (given === undefined) continue;
    if (key === "enabled" && typeof given === "boolean") change.enabled = given;
    else if (key === "channel" && (given === "stable" || given === "nightly")) {
      change.channel = given;
    } else throw new Error(`setSettings was given a wrong ${key}`);
  }
  return change;
}

/**
 * A way to register a handler that answers a call only when it comes from the main frame of the
 * window that `contents` gives, showing the app, and with as many arguments as the channel takes.
 */
export function answerer(ipc: Handlers, contents: () => Contents | null) {
  return (channel: string, arity: number, reply: (argument: unknown) => unknown): void => {
    ipc.handle(channel, (call, ...args) => {
      const window = contents();
      const frame = call.senderFrame;
      if (
        !window ||
        call.sender !== window ||
        !frame ||
        frame !== window.mainFrame ||
        !isApp(frame.url)
      ) {
        throw new Error(`${channel} is answered only to the app's own window`);
      }
      if (args.length !== arity) throw new Error(`${channel} takes ${arity} arguments`);
      return reply(args[0]);
    });
  };
}

/** Registers the handlers and sends the port's states to the window. */
export function serveUpdates(
  ipc: Handlers,
  port: UpdatesPort,
  contents: () => Contents | null,
): void {
  const answer = answerer(ipc, contents);
  answer(IPC.state, 0, () => port.state());
  answer(IPC.check, 0, () => port.check());
  answer(IPC.download, 0, () => port.download());
  answer(IPC.retry, 0, () => port.retry());
  answer(IPC.restart, 0, () => port.restart());
  answer(IPC.settings, 0, () => port.settings());
  answer(IPC.setSettings, 1, (change) => port.setSettings(settingsChange(change)));
  port.onState((state) => contents()?.send(IPC.changed, state));
}
