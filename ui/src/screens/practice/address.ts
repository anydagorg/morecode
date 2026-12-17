/*
 * Practice's addresses (docs/architecture/ui.md, "Practice"). One screen with two views of the same
 * problems, in one query: `?set=…&view=roadmap&roadmap=<id>&topic=…` plus the list's other filters.
 * `view` left out is the List; `roadmap` left out is the first roadmap. A problem is
 * `#/practice/<slug>`, with its own `?set=` or origin (`problems/origin.ts`).
 *
 * This file is the one place that writes and reads those, and the old addresses (`#/problems`,
 * `#/roadmap/<id>`, `#/workspace/<slug>`) are turned into them by `redirects.tsx`.
 */
import { type Filters, filterParams } from "../problems/filters";

export const PRACTICE = "/practice";

export type View = "list" | "roadmap";

/** The view an address asks for; anything but `roadmap` is the List. */
export const readView = (params: URLSearchParams): View =>
  params.get("view") === "roadmap" ? "roadmap" : "list";

/** The roadmap an address names; none is the first roadmap. */
export const readRoadmap = (params: URLSearchParams): string | undefined =>
  params.get("roadmap") || undefined;

/**
 * The query of a Practice address: the set first, then the view and the roadmap (each only when it
 * is not the default), then the other filters. The topic is the filters' own: it is what the
 * Roadmap selects and what the List scrolls to, or filters by.
 */
export function practiceParams(filters: Filters, view: View, roadmap?: string): URLSearchParams {
  const rest = filterParams(filters);
  const params = new URLSearchParams();
  const set = rest.get("set");
  if (set) params.set("set", set);
  rest.delete("set");
  if (view === "roadmap") params.set("view", "roadmap");
  if (roadmap) params.set("roadmap", roadmap);
  for (const [name, value] of rest) params.append(name, value);
  return params;
}

/** The address for a `Link` or `navigate`: `search` is `?…`, or empty. */
export function practiceAddress(search: string | URLSearchParams): {
  pathname: string;
  search: string;
} {
  const text = search.toString().replace(/^\?/, "");
  return { pathname: PRACTICE, search: text ? `?${text}` : "" };
}

/** The same query with another view, in the order `practiceParams` writes; the rest stays. */
export function withView(search: string | URLSearchParams, view: View): URLSearchParams {
  const from = new URLSearchParams(search);
  const params = new URLSearchParams();
  const set = from.get("set");
  if (set !== null) params.set("set", set);
  if (view === "roadmap") params.set("view", "roadmap");
  const roadmap = from.get("roadmap");
  if (roadmap) params.set("roadmap", roadmap);
  for (const [name, value] of from) {
    if (name !== "set" && name !== "view" && name !== "roadmap") params.append(name, value);
  }
  return params;
}

/**
 * What identifies a List to scroll back to: its query without the view and the roadmap, which
 * are not about the list.
 */
export function listKey(search: string): string {
  const params = new URLSearchParams(search);
  params.delete("view");
  params.delete("roadmap");
  return params.toString();
}

/**
 * The roadmap view's address for a roadmap, a topic and the set it was counted within (none is All
 * problems): where a problem's way back goes.
 */
export function roadmapAddress(roadmap: string | undefined, topic?: string, set?: string) {
  const params = new URLSearchParams();
  if (set) params.set("set", set);
  params.set("view", "roadmap");
  if (roadmap) params.set("roadmap", roadmap);
  if (topic) params.set("topic", topic);
  return practiceAddress(params);
}

/** The same, as the one string a link takes. */
export function roadmapPath(roadmap: string | undefined, topic?: string, set?: string): string {
  const { pathname, search } = roadmapAddress(roadmap, topic, set);
  return `${pathname}${search}`;
}

/** A problem's pathname; the slug is the first group. */
export const PROBLEM_PATH = /^\/practice\/([^/]+)\/?$/;
