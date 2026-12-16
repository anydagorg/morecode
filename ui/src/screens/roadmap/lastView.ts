/*
 * Where you last were on the Roadmap, for as long as the page lives: which roadmap, its selected
 * topic and the graph's scroll. The Roadmap tab leads back there from any other screen, and
 * pressed on the roadmap itself it clears the topic. See docs/architecture/ui.md#roadmap.
 *
 * Read, write and clear are all there is, and a place is plain data, so that `shell/keptPlaces.ts`
 * can keep it in storage (#364).
 */
import type { Api } from "../../api/client";
import { placeChanged } from "../placeChange";

export interface RoadmapPlace {
  /** The roadmap's id as the address has it; none for the first roadmap. */
  readonly id: string | undefined;
  readonly topic: string | undefined;
  /** The graph's scroll position, in its own pixels. */
  readonly scrollTop: number;
  readonly scrollLeft: number;
}

const START: RoadmapPlace = { id: undefined, topic: undefined, scrollTop: 0, scrollLeft: 0 };

const last = new WeakMap<Api, RoadmapPlace>();

/** The place that was left, or the first roadmap with no topic. */
export const roadmapPlace = (api: Api): RoadmapPlace => last.get(api) ?? START;

export const rememberRoadmap = (api: Api, place: RoadmapPlace): void => {
  last.set(api, place);
  placeChanged();
};

export const forgetRoadmap = (api: Api): void => {
  last.delete(api);
  placeChanged();
};

/** The roadmap's address: `/roadmap/<id>?topic=<name>`, each part only when there is one. */
export function roadmapAddress(place: Pick<RoadmapPlace, "id" | "topic">): {
  pathname: string;
  search: string;
} {
  return {
    pathname: place.id === undefined ? "/roadmap" : `/roadmap/${encodeURIComponent(place.id)}`,
    search: place.topic === undefined ? "" : `?${new URLSearchParams({ topic: place.topic })}`,
  };
}

/** The scroll to return to: where it was left, if this is the same roadmap. */
export function roadmapScroll(
  api: Api,
  id: string | undefined,
): { scrollTop: number; scrollLeft: number } {
  const place = roadmapPlace(api);
  return place.id === id
    ? { scrollTop: place.scrollTop, scrollLeft: place.scrollLeft }
    : { scrollTop: 0, scrollLeft: 0 };
}
