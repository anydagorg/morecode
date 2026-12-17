/*
 * Where you last were in Practice, for as long as the page lives: ONE place for both views. It is
 * the address (the view, the set, the filters, the topic and the roadmap, all in its query), the
 * List's scroll and the graph's scroll. The Practice tab leads back to it from any other screen
 * (docs/architecture/ui.md, "Practice"). The open problem is remembered beside it (`lastOpened`).
 *
 * Read, write and clear are all there is, and a place is plain data, so that `shell/keptPlaces.ts`
 * can keep it in storage (#364).
 */
import type { Api } from "../../api/client";
import { placeChanged } from "../placeChange";

export interface PracticePlace {
  /** The address's query, `?…` or empty. */
  readonly search: string;
  /** The List's scroll, and the `listKey` of the list it belongs to. */
  readonly list: { readonly key: string; readonly scrollTop: number };
  /** The graph's scroll, in its own pixels, and the roadmap it belongs to (none: the first). */
  readonly graph: {
    readonly id: string | undefined;
    readonly scrollTop: number;
    readonly scrollLeft: number;
  };
}

export const START: PracticePlace = {
  search: "",
  list: { key: "", scrollTop: 0 },
  graph: { id: undefined, scrollTop: 0, scrollLeft: 0 },
};

const last = new WeakMap<Api, PracticePlace>();

/** The place that was left, or the List with no filters. */
export const practicePlace = (api: Api): PracticePlace => last.get(api) ?? START;

/** Replaces the place. */
export const setPracticePlace = (api: Api, place: PracticePlace): void => {
  last.set(api, place);
  placeChanged();
};

/** Changes a part of the place; the rest stays. */
export function rememberPractice(api: Api, change: Partial<PracticePlace>): void {
  setPracticePlace(api, { ...practicePlace(api), ...change });
}

export const forgetPractice = (api: Api): void => {
  last.delete(api);
  placeChanged();
};

/** The List's scroll to return to: where it was left, if this is the same list. */
export const listScroll = (api: Api, key: string): number => {
  const { list } = practicePlace(api);
  return list.key === key ? list.scrollTop : 0;
};

/** The graph's scroll to return to: where it was left, if this is the same roadmap. */
export function graphScroll(
  api: Api,
  id: string | undefined,
): { scrollTop: number; scrollLeft: number } {
  const { graph } = practicePlace(api);
  return graph.id === id
    ? { scrollTop: graph.scrollTop, scrollLeft: graph.scrollLeft }
    : { scrollTop: 0, scrollLeft: 0 };
}
