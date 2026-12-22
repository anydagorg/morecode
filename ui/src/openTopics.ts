/*
 * The setting `open_topics` (C6): the topics of Learn that are open into their parts. It is kept as
 * `open_decks` is (openDecks.ts): the server keeps the list, the page what the server last said, and
 * an open or a fold is shown at once and saved behind it. It is null until one was opened or folded,
 * and Learn then has the current topic open.
 */
import { useSyncExternalStore } from "react";
import { type Api, unwrap } from "./api/client";

type Topics = readonly string[];

/* What the page knows of the setting: nothing until the server has said. */
const lists = new WeakMap<Api, { readonly topics: Topics | null }>();
const listeners = new Set<() => void>();

/** What the server says, or what the user just chose. */
export function setOpenTopics(api: Api, topics: Topics | null): void {
  lists.set(api, { topics });
  for (const listener of listeners) listener();
}

/**
 * The open topics as the page last knew them; null when none was ever opened or folded, undefined
 * before the server has said.
 */
export function useOpenTopics(api: Api): Topics | null | undefined {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => lists.get(api)?.topics,
  );
}

/** Saves go one after the other, so the last change is the one the server keeps. */
const saves = new WeakMap<Api, Promise<unknown>>();

/**
 * Opens `topic` into its parts, or folds it, at once, and saves the list. `shown` is what is open on
 * the screen, which the current topic is in while nothing was chosen. If the server does not keep
 * it, the list goes back as it was.
 */
export function openTopic(api: Api, topic: string, open: boolean, shown: Topics): Promise<void> {
  const before = lists.get(api)?.topics ?? null;
  const without = shown.filter((one) => one !== topic);
  const after = open ? [...without, topic] : without;
  setOpenTopics(api, after);
  const save = (saves.get(api) ?? Promise.resolve()).then(async () => {
    try {
      unwrap(await api.client.PATCH("/api/settings", { body: { open_topics: after } }));
    } catch (failure) {
      // Only if nothing was chosen since: a later choice is the one to keep.
      if (lists.get(api)?.topics === after) setOpenTopics(api, before);
      throw failure;
    }
  });
  saves.set(
    api,
    save.catch(() => {}),
  );
  return save;
}
