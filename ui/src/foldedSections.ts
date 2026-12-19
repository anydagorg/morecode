/*
 * The setting `folded_sections` (S1): the sidebar's sections that are folded to their name. The
 * sidebar is the page's; the server keeps the list, so that it follows the user's data (a reset
 * leaves it, a backup carries it) and the command line and the MCP tools change the same one. Like
 * `remember_place`, the page keeps what the server last said, read at the start and again after the
 * data is replaced, and a fold is shown at once and saved behind it.
 */
import { useSyncExternalStore } from "react";
import type { SubjectId } from "./addresses";
import { type Api, type Schemas, unwrap } from "./api/client";

type Folded = readonly Schemas["Subject"][];

/* What the page knows of the setting: nothing until the server has said. */
const lists = new WeakMap<Api, Folded>();
const listeners = new Set<() => void>();

/** What the server says, or what the user just chose. */
export function setFoldedSections(api: Api, folded: Folded): void {
  lists.set(api, folded);
  for (const listener of listeners) listener();
}

/** The folded sections as the page last knew them; undefined before the server has said. */
export function useFoldedSections(api: Api): Folded | undefined {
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
 * Folds `section`, or unfolds it, at once, and saves the list. If the server does not keep it, the
 * section goes back as it was.
 */
export function foldSection(api: Api, section: SubjectId, folded: boolean): Promise<void> {
  const before = lists.get(api) ?? [];
  const without = before.filter((one) => one !== section);
  const after = folded ? [...without, section] : without;
  setFoldedSections(api, after);
  const save = (saves.get(api) ?? Promise.resolve()).then(async () => {
    try {
      unwrap(await api.client.PATCH("/api/settings", { body: { folded_sections: after } }));
    } catch (failure) {
      // Only if nothing was chosen since: a later choice is the one to keep.
      if (lists.get(api) === after) setFoldedSections(api, before);
      throw failure;
    }
  });
  saves.set(
    api,
    save.catch(() => {}),
  );
  return save;
}
