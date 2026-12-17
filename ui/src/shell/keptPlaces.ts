/*
 * Open where you left off (#364). With the setting `remember_place` on, the place the Practice tab
 * remembers (both its views, and the open problem) is also written to `localStorage`, as the split
 * sizes and the theme are, and after a restart the tab leads to it again (the app itself opens on
 * Home, #372). With it off nothing is written and what was kept is cleared. The setting is the
 * server's (the CLI and MCP change it too); the place is the browser's. Version 1 kept one place
 * for the Problems tab and one for the Roadmap tab; it is converted when it is read (#382). See
 * docs/architecture/ui.md#where-you-left-off.
 */
import type { Api } from "../api/client";
import { unwrap } from "../api/client";
import { onPlaceChange, placeChanged } from "../screens/placeChange";
import {
  listKey,
  practiceAddress,
  practiceParams,
  readRoadmap,
  readView,
} from "../screens/practice/address";
import {
  START as FIRST_PLACE,
  type PracticePlace,
  practicePlace,
  setPracticePlace,
} from "../screens/practice/place";
import { NO_FILTERS, parseFilters } from "../screens/problems/filters";
import { lastOpened, type OpenedProblem, rememberOpened } from "../screens/problems/lastOpened";

/** The one key; the version is for a later shape to tell an older one apart. */
export const KEPT_KEY = "morecode.places";
const VERSION = 2;
/** Scrolling reports often; a place is written once it has settled, and when the page goes. */
const SETTLE_MS = 250;

interface Kept {
  readonly v: typeof VERSION;
  readonly opened?: OpenedProblem;
  readonly practice: PracticePlace;
}

/* What the page knows of the setting: nothing until the server has said. */
const switches = new WeakMap<Api, boolean>();
/** Places are written only once the start has read what was kept: before, they are empty. */
const started = new WeakSet<Api>();
const switchListeners = new Set<() => void>();

/** The setting as the server last said it, or undefined before it has. */
export const rememberPlaceOn = (api: Api): boolean | undefined => switches.get(api);

/** What the server says; the places are kept or cleared to match. */
export function setRememberPlace(api: Api, on: boolean): void {
  if (switches.get(api) === on) return;
  switches.set(api, on);
  for (const listener of switchListeners) listener();
}

/** The app is where it starts, with the kept places restored or none to restore: writing may begin. */
export function startedPlaces(api: Api): void {
  if (started.has(api)) return;
  started.add(api);
  placeChanged();
}

function snapshot(api: Api): Kept {
  const opened = lastOpened(api);
  return {
    v: VERSION,
    ...(opened && { opened }),
    practice: practicePlace(api),
  };
}

function store(api: Api): void {
  try {
    const on = switches.get(api);
    if (on === true && started.has(api)) {
      localStorage.setItem(KEPT_KEY, JSON.stringify(snapshot(api)));
    } else if (on === false) {
      localStorage.removeItem(KEPT_KEY);
    }
  } catch {
    // Storage blocked or full: the app opens on the list, as it did before.
  }
}

/**
 * Keeps the places in storage for as long as the shell is up: a change is written once it has
 * settled, and the page going away writes at once. Returns what stops it.
 */
export function keepPlaces(api: Api): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    store(api);
  };
  const changed = () => {
    if (switches.get(api) !== true || !started.has(api)) return;
    clearTimeout(timer);
    timer = setTimeout(flush, SETTLE_MS);
  };
  // On, the places as they are now; off, nothing, and what was kept is gone at once.
  const switched = () => {
    clearTimeout(timer);
    timer = undefined;
    store(api);
  };
  const hidden = () => {
    if (document.visibilityState === "hidden") flush();
  };
  switchListeners.add(switched);
  const stopListening = onPlaceChange(changed);
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", hidden);
  switched();
  return () => {
    flush();
    switchListeners.delete(switched);
    stopListening();
    window.removeEventListener("pagehide", flush);
    document.removeEventListener("visibilitychange", hidden);
  };
}

const text = (value: unknown): value is string => typeof value === "string";
const scroll = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

type Fields = Partial<Record<string, unknown>>;

/** A problem as `lastOpened` holds it, or none when what is there is not one. */
function readOpened(found: unknown, was: string): OpenedProblem | undefined {
  const open = found as Fields | undefined;
  if (
    open &&
    text(open.slug) &&
    text(open.pathname) &&
    new RegExp(`^/${was}/[^/]+/?$`).test(open.pathname) &&
    text(open.search) &&
    (open.title === undefined || text(open.title)) &&
    (open.up === undefined || typeof open.up === "boolean")
  ) {
    return {
      slug: open.slug,
      pathname: open.pathname.replace(`/${was}/`, "/practice/"),
      search: open.search,
      ...(open.title !== undefined && { title: open.title }),
      ...(open.up === true && { up: true as const }),
    };
  }
  return undefined;
}

/**
 * A version 1 place as Practice's: the list's address and scroll, and the roadmap's id and graph
 * scroll. Which view it opens on follows what was left in use: the List, unless it was never
 * touched (no set, no filter, at the top) and the roadmap was (a topic, a scroll or another
 * roadmap), as then the roadmap was the last place you were at. The roadmap's topic is only kept
 * on the roadmap view, where it is a selection and not a filter.
 */
function convertV1(kept: Fields): Kept | null {
  const list = kept.list as Fields | undefined;
  if (list?.pathname !== "/problems" || !text(list.search) || !scroll(list.scrollTop)) return null;
  const roadmap = kept.roadmap as Fields | undefined;
  if (
    !roadmap ||
    !scroll(roadmap.scrollTop) ||
    !scroll(roadmap.scrollLeft) ||
    (roadmap.id !== undefined && !text(roadmap.id)) ||
    (roadmap.topic !== undefined && !text(roadmap.topic))
  ) {
    return null;
  }
  const id = roadmap.id as string | undefined;
  const topic = roadmap.topic as string | undefined;
  const listUntouched = list.search === "" && list.scrollTop === 0;
  const roadmapUsed =
    topic !== undefined || id !== undefined || roadmap.scrollTop > 0 || roadmap.scrollLeft > 0;
  const onRoadmap = listUntouched && roadmapUsed;
  const filters = parseFilters(new URLSearchParams(list.search));
  const params = onRoadmap
    ? practiceParams({ ...NO_FILTERS, ...(topic !== undefined && { topic }) }, "roadmap", id)
    : practiceParams(filters, "list", id);
  const search = practiceAddress(params).search;
  const opened = readOpened(kept.opened, "problems");
  return {
    v: VERSION,
    ...(opened && { opened }),
    practice: {
      search,
      list: { key: listKey(search), scrollTop: onRoadmap ? 0 : list.scrollTop },
      graph: { id, scrollTop: roadmap.scrollTop, scrollLeft: roadmap.scrollLeft },
    },
  };
}

function readPractice(kept: Fields): Kept | null {
  const practice = kept.practice as Fields | undefined;
  const list = practice?.list as Fields | undefined;
  const graph = practice?.graph as Fields | undefined;
  if (
    !practice ||
    !text(practice.search) ||
    !list ||
    !text(list.key) ||
    !scroll(list.scrollTop) ||
    !graph ||
    !scroll(graph.scrollTop) ||
    !scroll(graph.scrollLeft) ||
    (graph.id !== undefined && !text(graph.id))
  ) {
    return null;
  }
  const opened = readOpened(kept.opened, "practice");
  return {
    v: VERSION,
    ...(opened && { opened }),
    practice: {
      search: practice.search,
      list: { key: list.key, scrollTop: list.scrollTop },
      graph: {
        id: graph.id as string | undefined,
        scrollTop: graph.scrollTop,
        scrollLeft: graph.scrollLeft,
      },
    },
  };
}

/**
 * What storage holds as Practice's place, or null for nothing or anything that is not a place of
 * this or the previous version (which is converted, `convertV1`).
 */
export function readKept(): Kept | null {
  let found: unknown;
  try {
    found = JSON.parse(localStorage.getItem(KEPT_KEY) ?? "null");
  } catch {
    return null;
  }
  const kept = found as Fields | null;
  if (!kept || typeof kept !== "object") return null;
  if (kept.v === VERSION) return readPractice(kept);
  if (kept.v === 1) return convertV1(kept);
  return null;
}

export async function readRememberPlace(api: Api, signal?: AbortSignal): Promise<boolean> {
  return unwrap(await api.client.GET("/api/settings", { signal: signal ?? null })).remember_place;
}

/** Saves go one after the other, so the last change is the one the server keeps. */
const saves = new WeakMap<Api, Promise<unknown>>();

export function saveRememberPlace(api: Api, on: boolean): Promise<void> {
  const save = (saves.get(api) ?? Promise.resolve()).then(async () => {
    unwrap(await api.client.PATCH("/api/settings", { body: { remember_place: on } }));
    setRememberPlace(api, on);
  });
  saves.set(
    api,
    save.catch(() => {}),
  );
  return save;
}

/**
 * Fills the Practice tab's memory with what was kept and is still there, for the tab to lead to.
 * Nothing may be said of a place that cannot be read or checked: the tab then leads to the List.
 */
export async function restorePlaces(api: Api, signal: AbortSignal): Promise<void> {
  try {
    const on = await readRememberPlace(api, signal);
    setRememberPlace(api, on);
    const kept = on ? readKept() : null;
    if (kept) await restore(api, kept, signal);
  } catch {
    // The tab leads to the list and the first roadmap.
  }
  if (!signal.aborted) startedPlaces(api);
}

async function restore(api: Api, kept: Kept, signal: AbortSignal): Promise<void> {
  const [sets, roadmaps] = await Promise.all([
    api.client.GET("/api/sets", { signal }).then(unwrap),
    api.client.GET("/api/roadmaps", { signal }).then(unwrap),
  ]);
  const setIds = new Set(sets.map((one) => one.id));
  const roadmapIds = new Set(roadmaps.map((one) => one.id));

  const params = new URLSearchParams(kept.practice.search);
  const roadmap = readRoadmap(params);
  // No id is the first roadmap, which is there while any pack has one.
  const roadmapThere = roadmap === undefined ? roadmaps.length > 0 : roadmapIds.has(roadmap);
  // An empty set is the whole list, as a problem opened from it has (`?set=`).
  const set = params.get("set") || null;
  const setThere = set === null || setIds.has(set);

  let practice: PracticePlace = kept.practice;
  if (!setThere || !roadmapThere) {
    // A set that is gone: the list it filtered is the whole list, at the top. A roadmap that is
    // gone is dropped with its topic and its graph, and the first one is shown; with no roadmap at
    // all the view is the List.
    const asRoadmap = readView(params) === "roadmap";
    const view = roadmaps.length === 0 ? "list" : readView(params);
    const filters = setThere ? parseFilters(params) : NO_FILTERS;
    const topic = !roadmapThere && asRoadmap ? "" : filters.topic;
    const search = practiceAddress(
      practiceParams({ ...filters, topic }, view, roadmapThere ? roadmap : undefined),
    ).search;
    practice = {
      search,
      list: setThere ? kept.practice.list : { key: listKey(search), scrollTop: 0 },
      graph: roadmapThere ? kept.practice.graph : FIRST_PLACE.graph,
    };
  }

  let opened: OpenedProblem | undefined;
  if (kept.opened) {
    const query = new URLSearchParams(kept.opened.search);
    const openedSet = query.get("set") || null;
    const from = query.get("from") === "roadmap" ? query.get("roadmap") : null;
    const found = await api.client.GET("/api/problems/{slug}", {
      params: { path: { slug: kept.opened.slug } },
      signal,
    });
    if (
      found.response.ok &&
      (openedSet === null || setIds.has(openedSet)) &&
      (from === null || roadmapIds.has(from))
    ) {
      opened = kept.opened;
    }
  }
  if (signal.aborted) throw new DOMException("Aborted", "AbortError");

  setPracticePlace(api, practice);
  if (opened) rememberOpened(api, opened);
}
