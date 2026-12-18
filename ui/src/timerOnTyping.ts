/*
 * The setting `timer_on_typing`: the solve timer starts on the first change to the code (B8 of the
 * UI baseline). The timer and the editor are the page's; the server only keeps the switch, so that
 * Settings, the command line and the MCP tools change the same one. Like `remember_place`, the page
 * keeps what the server last said, read at the start and again after the data is replaced.
 */
import { type Api, unwrap } from "./api/client";

/* What the page knows of the setting: nothing until the server has said. */
const switches = new WeakMap<Api, boolean>();

/** The setting as the server last said it, or on, its default, before it has. */
export const timerOnTyping = (api: Api): boolean => switches.get(api) ?? true;

/** What the server says. */
export function setTimerOnTyping(api: Api, on: boolean): void {
  switches.set(api, on);
}

export async function readTimerOnTyping(api: Api, signal?: AbortSignal): Promise<boolean> {
  return unwrap(await api.client.GET("/api/settings", { signal: signal ?? null })).timer_on_typing;
}

/** Saves go one after the other, so the last change is the one the server keeps. */
const saves = new WeakMap<Api, Promise<unknown>>();

export function saveTimerOnTyping(api: Api, on: boolean): Promise<void> {
  const save = (saves.get(api) ?? Promise.resolve()).then(async () => {
    unwrap(await api.client.PATCH("/api/settings", { body: { timer_on_typing: on } }));
    setTimerOnTyping(api, on);
  });
  saves.set(
    api,
    save.catch(() => {}),
  );
  return save;
}
