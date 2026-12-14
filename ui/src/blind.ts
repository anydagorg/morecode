/*
 * The setting `blind`: hide a problem's topics until it is solved. The app never calls it that. Which
 * problems it hides now is the server's to say, with each problem (`topics_hidden`); the setting
 * itself is for what is not about one problem, such as the order of a list.
 */
import { type Api, unwrap } from "./api/client";

const saves = new WeakMap<Api, Promise<unknown>>();
const listeners = new WeakMap<Api, Set<() => void>>();

/**
 * Calls `listener` each time the setting has changed: Settings opens over a screen that stays, and
 * what is on it has to follow. A read it starts then waits for the last save (`blindSettled`).
 */
export function onBlindChange(api: Api, listener: () => void): () => void {
  const all = listeners.get(api) ?? new Set();
  listeners.set(api, all.add(listener));
  return () => {
    all.delete(listener);
  };
}

/** Saves go one after the other, so the last change is the one the server keeps. */
export function saveBlind(api: Api, blind: boolean): Promise<void> {
  const save = blindSettled(api).then(async () => {
    unwrap(await api.client.PATCH("/api/settings", { body: { blind } }));
    for (const listener of listeners.get(api) ?? []) listener();
  });
  saves.set(
    api,
    save.catch(() => {}),
  );
  return save;
}

/**
 * A read that the setting changes waits for this: a screen opened right after the switch would
 * otherwise show the answer of before it.
 */
export async function blindSettled(api: Api): Promise<void> {
  await saves.get(api);
}

export async function readBlind(api: Api, signal?: AbortSignal): Promise<boolean> {
  await blindSettled(api);
  return unwrap(await api.client.GET("/api/settings", { signal: signal ?? null })).blind;
}

/**
 * Whether a list of `problems` is ordered so as to hide their topics. When the setting cannot be
 * read the list still opens, and what the server said of its problems is what tells.
 */
export async function orderHidden(
  api: Api,
  problems: readonly { readonly topics_hidden: boolean }[],
  signal?: AbortSignal,
): Promise<boolean> {
  return readBlind(api, signal).catch(() => problems.some((one) => one.topics_hidden));
}
