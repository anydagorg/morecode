/*
 * A subject's places, the tabs of its page (C9; docs/architecture/ui.md, "A subject's page"): what
 * they are, where each is, and which one an address is. The sidebar lights the subject an address
 * belongs to, and its row opens the tab that was open last in it, which this file remembers for as
 * long as the page lives and `keptPlaces.ts` keeps across a restart.
 */
import { useCallback, useSyncExternalStore } from "react";
import type { To } from "react-router";
import {
  ALGORITHMS,
  CARDS,
  cardsPath,
  hasProblems,
  LEARN,
  learnPath,
  PROBLEMS,
  SD_LEARN,
  type SubjectId,
  SYSTEM_DESIGN,
} from "../addresses";
import type { Api } from "../api/client";
import { onPlaceChange, placeChanged } from "../screens/placeChange";
import { useListAddress } from "../screens/practice/place";

export type PlaceId = "learn" | "problems" | "cards";

/** A place of a subject: a tab of its page, and the address it is at. */
export interface SubjectPlace {
  readonly id: PlaceId;
  readonly name: string;
  readonly to: string;
}

/**
 * The places of `subject`, in the order of its tabs: Learn, then what it is practised with. That is
 * Problems for Algorithms, whose list is every problem there is, and Cards & quizzes for the others.
 */
export const placesOf = (subject: SubjectId): readonly [SubjectPlace, SubjectPlace] => [
  { id: "learn", name: "Learn", to: learnPath(subject) },
  hasProblems(subject)
    ? { id: "problems", name: "Problems", to: PROBLEMS }
    : { id: "cards", name: "Cards & quizzes", to: cardsPath(subject) },
];

/**
 * The addresses of a subject's own, and everything under them. A wiki page's address does not say
 * its subject: it is Algorithms' until the page shown by itself has said (`rememberPageSubject`).
 */
const UNDER: readonly (readonly [string, SubjectId])[] = [
  [PROBLEMS, ALGORITHMS],
  [LEARN, ALGORITHMS],
  ["/wiki", ALGORITHMS],
  [SD_LEARN, SYSTEM_DESIGN],
  [CARDS, SYSTEM_DESIGN],
];
const NAMED = /^\/subjects\/([^/]+)(?:\/|$)/;

/** The subject an address belongs to: one of its places, or a lesson. Null for any other screen. */
export function subjectAt(pathname: string): SubjectId | null {
  const named = NAMED.exec(pathname)?.[1];
  // What a pack may teach is the server's to say: an id it does not list has no row to light.
  if (named !== undefined) return decodeURIComponent(named) as SubjectId;
  return UNDER.find(([at]) => pathname === at || pathname.startsWith(`${at}/`))?.[1] ?? null;
}

/** The subject of each wiki page that was shown by itself, by its address. */
const pageSubjects = new WeakMap<Api, Map<string, SubjectId>>();

/** A page in no lesson, open at `pathname`, is `subject`'s: the sidebar lights that row. */
export function rememberPageSubject(api: Api, pathname: string, subject: SubjectId): void {
  const pages = pageSubjects.get(api) ?? new Map<string, SubjectId>();
  pageSubjects.set(api, pages);
  if (pages.get(pathname) === subject) return;
  pages.set(pathname, subject);
  placeChanged();
}

/** The subject the sidebar lights at `pathname`. */
export function useLitSubject(api: Api, pathname: string): SubjectId | null {
  const page = useSyncExternalStore(onPlaceChange, () => pageSubjects.get(api)?.get(pathname));
  return page ?? subjectAt(pathname);
}

/** The place of `subject` that is at `pathname`; undefined on a lesson and on any other screen. */
export const placeAt = (subject: SubjectId, pathname: string): SubjectPlace | undefined =>
  placesOf(subject).find(({ to }) => to === pathname.replace(/\/+$/, ""));

/** The tab last open in each subject, by the subject's id. */
export type LastTabs = Readonly<Record<string, PlaceId>>;

const NONE: LastTabs = {};
const last = new WeakMap<Api, LastTabs>();

export const lastTabs = (api: Api): LastTabs => last.get(api) ?? NONE;

export function setLastTabs(api: Api, tabs: LastTabs): void {
  last.set(api, tabs);
  placeChanged();
}

/** The tab of `subject` that is open now. */
export function rememberTab(api: Api, subject: SubjectId, place: PlaceId): void {
  const tabs = lastTabs(api);
  if (tabs[subject] !== place) setLastTabs(api, { ...tabs, [subject]: place });
}

export function forgetTabs(api: Api): void {
  last.delete(api);
  placeChanged();
}

/** Where a link to a place goes: Problems opens as it was left (B1), the others at their address. */
export function usePlaceAddress(api: Api): (place: SubjectPlace) => To {
  const list = useListAddress(api);
  return useCallback((place) => (place.id === "problems" ? list : place.to), [list]);
}

/** Where a subject's row goes: the tab last open in it, and Learn the first time. */
export function useSubjectAddress(api: Api): (subject: SubjectId) => To {
  const address = usePlaceAddress(api);
  const tabs = useSyncExternalStore(onPlaceChange, () => lastTabs(api));
  return useCallback(
    (subject) => {
      const places = placesOf(subject);
      return address(places.find(({ id }) => id === tabs[subject]) ?? places[0]);
    },
    [address, tabs],
  );
}
