/*
 * Open where you left off (#364). With the setting `remember_place` on, the places the Problems and
 * Roadmap tabs remember are also written to `localStorage`, as the split sizes and the theme are,
 * and the app opens on them after a restart. With it off nothing is written and what was kept is
 * cleared. The setting is the server's (the CLI and MCP change it too); the places are the
 * browser's. See docs/architecture/ui.md#where-you-left-off.
 */
import type { Api } from "../api/client";
import { unwrap } from "../api/client";
import { onPlaceChange, placeChanged } from "../screens/placeChange";
import { lastOpened, type OpenedProblem, rememberOpened } from "../screens/problems/lastOpened";
import { forgetList, type ListView, listView, rememberList } from "../screens/problems/listView";
import {
  type RoadmapPlace,
  rememberRoadmap,
  roadmapAddress,
  roadmapPlace,
} from "../screens/roadmap/lastView";

/** The one key; the version is for a later shape to tell an older one apart. */
export const KEPT_KEY = "morecode.places";
const VERSION = 1;
/** Scrolling reports often; a place is written once it has settled, and when the page goes. */
const SETTLE_MS = 250;

type Tab = "problems" | "roadmap";

interface Kept {
  readonly v: typeof VERSION;
  /** Which of the two tabs was the last one in. */
  readonly tab: Tab;
  readonly opened?: OpenedProblem;
  readonly list: ListView;
  readonly roadmap: RoadmapPlace;
}

/* What the page knows of the setting: nothing until the server has said. */
const switches = new WeakMap<Api, boolean>();
const tabs = new WeakMap<Api, Tab>();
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

/** The Problems or Roadmap tab is the one you are in: the app opens there. Other screens are not. */
export function enteredTab(api: Api, pathname: string): void {
  const tab = /^\/problems(?:\/|$)/.test(pathname)
    ? "problems"
    : /^\/roadmap(?:\/|$)/.test(pathname)
      ? "roadmap"
      : undefined;
  if (tab === undefined || tabs.get(api) === tab) return;
  tabs.set(api, tab);
  placeChanged();
}

/** The app is where it starts, with the kept place restored or none to restore: writing may begin. */
export function startedPlaces(api: Api): void {
  if (started.has(api)) return;
  started.add(api);
  placeChanged();
}

function snapshot(api: Api): Kept {
  const opened = lastOpened(api);
  return {
    v: VERSION,
    tab: tabs.get(api) ?? "problems",
    ...(opened && { opened }),
    list: listView(),
    roadmap: roadmapPlace(api),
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

/** What storage holds, or null for nothing or anything that is not a place this version wrote. */
export function readKept(): Kept | null {
  let found: unknown;
  try {
    found = JSON.parse(localStorage.getItem(KEPT_KEY) ?? "null");
  } catch {
    return null;
  }
  const kept = found as Partial<Record<keyof Kept, unknown>> | null;
  if (!kept || typeof kept !== "object" || kept.v !== VERSION) return null;
  const list = kept.list as Partial<ListView> | undefined;
  if (list?.pathname !== "/problems" || !text(list.search) || !scroll(list.scrollTop)) return null;
  const roadmap = kept.roadmap as Partial<Record<keyof RoadmapPlace, unknown>> | undefined;
  if (
    !roadmap ||
    !scroll(roadmap.scrollTop) ||
    !scroll(roadmap.scrollLeft) ||
    (roadmap.id !== undefined && !text(roadmap.id)) ||
    (roadmap.topic !== undefined && !text(roadmap.topic))
  ) {
    return null;
  }
  const open = kept.opened as Partial<Record<keyof OpenedProblem, unknown>> | undefined;
  const opened =
    open &&
    text(open.slug) &&
    text(open.pathname) &&
    /^\/problems\/[^/]+\/?$/.test(open.pathname) &&
    text(open.search) &&
    (open.title === undefined || text(open.title))
      ? (open as unknown as OpenedProblem)
      : undefined;
  return {
    v: VERSION,
    tab: kept.tab === "roadmap" ? "roadmap" : "problems",
    ...(opened && { opened }),
    list: { pathname: "/problems", search: list.search, scrollTop: list.scrollTop },
    roadmap: {
      id: roadmap.id as string | undefined,
      topic: roadmap.topic as string | undefined,
      scrollTop: roadmap.scrollTop,
      scrollLeft: roadmap.scrollLeft,
    },
  };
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

/** The address the app opens on: where you left off, or the list when there is nothing to open. */
export async function placeToOpen(api: Api, signal: AbortSignal): Promise<string> {
  let address = "/problems";
  try {
    const on = await readRememberPlace(api, signal);
    setRememberPlace(api, on);
    const kept = on ? readKept() : null;
    if (kept) address = await restore(api, kept, signal);
  } catch {
    // Nothing may be said of a place that cannot be read or checked: the list opens.
  }
  if (!signal.aborted) startedPlaces(api);
  return address;
}

/** Fills the memories with what is kept and still there, and says where to open. */
async function restore(api: Api, kept: Kept, signal: AbortSignal): Promise<string> {
  const [sets, roadmaps] = await Promise.all([
    api.client.GET("/api/sets", { signal }).then(unwrap),
    api.client.GET("/api/roadmaps", { signal }).then(unwrap),
  ]);
  const setIds = new Set(sets.map((one) => one.id));
  const roadmapIds = new Set(roadmaps.map((one) => one.id));

  // A set that is gone: the list it filtered opens as the whole list.
  const listSet = new URLSearchParams(kept.list.search).get("set");
  const list = listSet === null || setIds.has(listSet) ? kept.list : undefined;
  // No id is the first roadmap, which is there while any pack has one.
  const there =
    kept.roadmap.id === undefined ? roadmaps.length > 0 : roadmapIds.has(kept.roadmap.id);
  const roadmap = there ? kept.roadmap : undefined;

  let opened: OpenedProblem | undefined;
  if (kept.opened) {
    const query = new URLSearchParams(kept.opened.search);
    const set = query.get("set");
    const from = query.get("from") === "roadmap" ? query.get("roadmap") : null;
    const found = await api.client.GET("/api/problems/{slug}", {
      params: { path: { slug: kept.opened.slug } },
      signal,
    });
    if (
      found.response.ok &&
      (set === null || setIds.has(set)) &&
      (from === null || roadmapIds.has(from))
    ) {
      opened = kept.opened;
    }
  }
  if (signal.aborted) throw new DOMException("Aborted", "AbortError");

  if (list) rememberList(list);
  else forgetList();
  if (roadmap) rememberRoadmap(api, roadmap);
  if (opened) rememberOpened(api, opened);

  if (kept.tab === "roadmap" && roadmap) {
    const address = roadmapAddress(roadmap);
    return address.pathname + address.search;
  }
  if (opened) return opened.pathname + opened.search;
  const at = listView();
  return at.pathname + at.search;
}
