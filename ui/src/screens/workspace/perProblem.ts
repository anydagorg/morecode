import type { Api } from "../../api/client";

/** One `T` per problem for as long as the page lives, whether or not it is on screen. */
export function perProblem<T>(create: (api: Api, slug: string) => T) {
  const all = new WeakMap<Api, Map<string, T>>();
  const get = (api: Api, slug: string): T => {
    let bySlug = all.get(api);
    if (!bySlug) {
      bySlug = new Map();
      all.set(api, bySlug);
    }
    let found = bySlug.get(slug);
    if (found === undefined) {
      found = create(api, slug);
      bySlug.set(slug, found);
    }
    return found;
  };
  /** Forgets every problem's `T`, as when the server's data was replaced: each starts afresh. */
  get.clear = (api: Api): void => {
    all.delete(api);
  };
  return get;
}

/** The listeners of a store read with `useSyncExternalStore`. */
export function listeners() {
  const all = new Set<() => void>();
  return {
    subscribe: (listener: () => void) => {
      all.add(listener);
      return () => {
        all.delete(listener);
      };
    },
    notify: () => {
      for (const listener of all) listener();
    },
  };
}
