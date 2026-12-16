/*
 * The places the Problems and Roadmap tabs remember (`problems/lastOpened.ts`, `problems/listView.ts`,
 * `roadmap/lastView.ts`) say here that one changed, so that `shell/keptPlaces.ts` can keep them
 * across a restart (#364). Nothing else listens, and a memory does not know whether it is kept.
 */
const listeners = new Set<() => void>();

/** Calls `listener` after each change to a remembered place. */
export function onPlaceChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function placeChanged(): void {
  for (const listener of listeners) listener();
}
