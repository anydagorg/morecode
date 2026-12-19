/*
 * The addresses of the problem list (docs/architecture/ui.md, "Addresses" and "Problems"):
 * `#/problems?set=…&text=…&difficulty=…&topic=…&status=…&starred=true`. A problem is
 * `#/problems/<slug>`, with its own `?set=` or origin (`problems/origin.ts`).
 *
 * This file is the one place that writes and reads the list's, and 0.4.0's `#/workspace/<slug>` is
 * turned into a problem's by `redirects.tsx`.
 */
import { PROBLEMS } from "../../addresses";
import { type Filters, filterParams } from "../problems/filters";

export { PROBLEMS };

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

/** What identifies a list to scroll back to: its query, as it is written. */
export const listKey = (search: string): string => new URLSearchParams(search).toString();

/** A problem's pathname; the slug is the first group. */
export const PROBLEM_PATH = /^\/problems\/([^/]+)\/?$/;
