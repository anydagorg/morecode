/*
 * The list's place (`practice/place.ts`) and the problem last opened (`problems/lastOpened.ts`) say
 * here that one changed, so that `shell/keptPlaces.ts` can keep them across a restart (#364), and
 * the links and marks drawn from them follow (`useListAddress`, `useLastOpened`). A memory does not
 * know whether it is kept.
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
