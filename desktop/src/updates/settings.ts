/**
 * The update settings: `updates.json` in the Electron profile, `{ "enabled": true, "channel":
 * "stable" }`. They are read before any update code is made, so "off" holds from the start.
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Channel, UpdateSettings } from "../bridge.ts";

export const SETTINGS_FILE = "updates.json";

/** What the file holds. `forcedOff` comes from the environment, never from the file. */
export type Stored = Pick<UpdateSettings, "enabled" | "channel">;

export const DEFAULTS: Stored = { enabled: true, channel: "stable" };

type Env = Readonly<Record<string, string | undefined>>;

/** `MORECODE_UPDATES=off`, which the tests, the smoke tests and `scripts/e2e.sh` set. */
export function forcedOff(env: Env): boolean {
  return env.MORECODE_UPDATES === "off";
}

const isChannel = (value: unknown): value is Channel => value === "stable" || value === "nightly";

/** The file's text as settings: a value that is missing or of the wrong type is the default. */
export function parseSettings(text: string | null): Stored {
  let parsed: unknown = null;
  try {
    parsed = text === null ? null : JSON.parse(text);
  } catch {
    // A corrupt file is the defaults.
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return DEFAULTS;
  const { enabled, channel } = parsed as Record<string, unknown>;
  return {
    enabled: typeof enabled === "boolean" ? enabled : DEFAULTS.enabled,
    channel: isChannel(channel) ? channel : DEFAULTS.channel,
  };
}

function readText(file: string): string | null {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

/** The file's settings. */
export function readStored(file: string): Stored {
  return parseSettings(readText(file));
}

/** The settings in force: the stored ones, held off by the environment. */
export function effective(stored: Stored, env: Env): UpdateSettings {
  const forced = forcedOff(env);
  return { enabled: stored.enabled && !forced, channel: stored.channel, forcedOff: forced };
}

/** Writes the settings whole: to a temporary file beside it, then renamed over it. */
export function writeSettings(file: string, stored: Stored): void {
  mkdirSync(dirname(file), { recursive: true });
  const temporary = join(dirname(file), `.${SETTINGS_FILE}.${process.pid}.tmp`);
  const { enabled, channel } = stored;
  writeFileSync(temporary, `${JSON.stringify({ enabled, channel })}\n`, { mode: 0o600 });
  renameSync(temporary, file);
}

/**
 * The stored settings after a change from the Settings screen. While the environment holds them
 * off, the toggle cannot change; the channel still can.
 */
export function withChange(stored: Stored, change: Partial<Stored>, env: Env): Stored {
  return {
    enabled: forcedOff(env) ? stored.enabled : (change.enabled ?? stored.enabled),
    channel: change.channel ?? stored.channel,
  };
}
