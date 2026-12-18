/*
 * The addresses of the problem list (docs/architecture/ui.md, "Addresses" and "Problems"):
 * `#/problems?set=…&text=…&difficulty=…&topic=…&status=…&starred=true`. A problem is
 * `#/problems/<slug>`, with its own `?set=` or origin (`problems/origin.ts`).
 *
 * This file is the one place that writes and reads the list's, and the old addresses (`#/practice`,
 * `#/roadmap/<id>`, `#/workspace/<slug>`, …) are turned into them by `redirects.tsx`.
 */
import { PROBLEMS } from "../../addresses";
import { type Filters, filterParams } from "../problems/filters";

export { PROBLEMS };

/** What the list's addresses once held and no longer do: the List | Roadmap switch (#390). */
const GONE = ["view", "roadmap"] as const;

/** The query of a list address: the set first, then the other filters. */
export function problemsParams(filters: Filters): URLSearchParams {
  const rest = filterParams(filters);
  const params = new URLSearchParams();
  const set = rest.get("set");
  if (set) params.set("set", set);
  rest.delete("set");
  for (const [name, value] of rest) params.append(name, value);
  return params;
}

/** The address for a `Link` or `navigate`: `search` is `?…`, or empty. */
export function problemsAddress(search: string | URLSearchParams): {
  pathname: string;
  search: string;
} {
  const text = search.toString().replace(/^\?/, "");
  return { pathname: PROBLEMS, search: text ? `?${text}` : "" };
}

/** A query without what the list no longer reads (the view and the roadmap), the rest in order. */
export function withoutView(search: string | URLSearchParams): URLSearchParams {
  const params = new URLSearchParams(search);
  for (const name of GONE) params.delete(name);
  return params;
}

/** What identifies a list to scroll back to: its query, as it is written. */
export const listKey = (search: string): string => withoutView(search).toString();

/** The list at a topic, within a set (none is All problems): a section of the set, or the filter. */
export function topicAddress(topic: string, set?: string) {
  const params = new URLSearchParams();
  if (set) params.set("set", set);
  params.set("topic", topic);
  return problemsAddress(params);
}

/** The same, as the one string a link takes. */
export function topicPath(topic: string, set?: string): string {
  const { pathname, search } = topicAddress(topic, set);
  return `${pathname}${search}`;
}

/**
 * The history state of a move to the list that asks for its search field: Search problems in the
 * sidebar, until the jump box (M11) takes its place.
 */
export const FOCUS_SEARCH = { focusSearch: true } as const;

/** Whether a location's state asks the list to focus its search field. */
export const asksForSearch = (state: unknown): boolean =>
  typeof state === "object" &&
  state !== null &&
  (state as Partial<typeof FOCUS_SEARCH>).focusSearch === true;

/** A problem's pathname; the slug is the first group. */
export const PROBLEM_PATH = /^\/problems\/([^/]+)\/?$/;
