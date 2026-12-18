/*
 * Where you last were in the problem list, for as long as the page lives: the address (the set,
 * the filters and the topic, all in its query) and the list's scroll. Problems in the sidebar leads
 * back to it from any other screen (docs/architecture/ui.md, "Problems"). The open problem is
 * remembered beside it (`lastOpened`).
 *
 * Read, write and clear are all there is, and a place is plain data, so that `shell/keptPlaces.ts`
 * can keep it in storage (#364).
 */
import type { Api } from "../../api/client";
import { placeChanged } from "../placeChange";

export interface PracticePlace {
  /** The address's query, `?…` or empty. */
  readonly search: string;
  /** The list's scroll, and the `listKey` of the list it belongs to. */
  readonly list: { readonly key: string; readonly scrollTop: number };
}

export const START: PracticePlace = {
  search: "",
  list: { key: "", scrollTop: 0 },
};

const last = new WeakMap<Api, PracticePlace>();

/** The place that was left, or the list with no filters. */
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

/** The list's scroll to return to: where it was left, if this is the same list. */
export const listScroll = (api: Api, key: string): number => {
  const { list } = practicePlace(api);
  return list.key === key ? list.scrollTop : 0;
};
