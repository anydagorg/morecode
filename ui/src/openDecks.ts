/*
 * The setting `open_decks` (P5): the decks of Cards & quizzes that are open into their parts. The
 * screen is the UI's; the server keeps the list, so that it follows the user's data (a reset leaves
 * it, a backup carries it) and the command line and the MCP tools change the same one. Like
 * `folded_sections`, the page keeps what the server last said, read at the start and again after the
 * data is replaced, and an open or a fold is shown at once and saved behind it.
 */
import { useSyncExternalStore } from "react";
import { type Api, unwrap } from "./api/client";

type Decks = readonly string[];

/* What the page knows of the setting: nothing until the server has said. */
const lists = new WeakMap<Api, Decks>();
const listeners = new Set<() => void>();

/** What the server says, or what the user just chose. */
export function setOpenDecks(api: Api, decks: Decks): void {
  lists.set(api, decks);
  for (const listener of listeners) listener();
}

/** The open decks as the page last knew them; undefined before the server has said. */
export function useOpenDecks(api: Api): Decks | undefined {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => lists.get(api),
  );
}

/** Saves go one after the other, so the last change is the one the server keeps. */
const saves = new WeakMap<Api, Promise<unknown>>();

/**
 * Opens `deck` into its parts, or folds it, at once, and saves the list. If the server does not
 * keep it, the deck goes back as it was.
 */
export function openDeck(api: Api, deck: string, open: boolean): Promise<void> {
  const before = lists.get(api) ?? [];
  const without = before.filter((one) => one !== deck);
  const after = open ? [...without, deck] : without;
  setOpenDecks(api, after);
  const save = (saves.get(api) ?? Promise.resolve()).then(async () => {
    try {
      unwrap(await api.client.PATCH("/api/settings", { body: { open_decks: after } }));
    } catch (failure) {
      // Only if nothing was chosen since: a later choice is the one to keep.
      if (lists.get(api) === after) setOpenDecks(api, before);
      throw failure;
    }
  });
  saves.set(
    api,
    save.catch(() => {}),
  );
  return save;
}
