/** What answers the bridge's calls: the updater. */
import type { DesktopBridge, UpdateSettings, UpdateState } from "../bridge.ts";

/**
 * The shell's side of `window.morecodeDesktop.updates`. `onState` is how a new state reaches the
 * window: whoever implements this calls the listener on each change.
 */
export type UpdatesPort = DesktopBridge["updates"];

const REASON = "not built yet";

/** The updater until there is one: it never goes online and never changes. */
export function notBuiltYet(): UpdatesPort {
  const state: UpdateState = { kind: "unsupported", reason: REASON };
  const settings: UpdateSettings = { enabled: false, channel: "stable", forcedOff: false };
  return {
    state: async () => state,
    onState: () => () => {},
    check: async () => ({ ok: false, message: REASON }),
    retry: async () => {},
    restart: async () => ({ ok: false, reason: "failed", message: REASON }),
    settings: async () => settings,
    setSettings: async () => settings,
  };
}
