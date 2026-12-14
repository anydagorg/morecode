/*
 * Where you last were under Problems, for as long as the page lives: the open problem, with its
 * whole address (its set included), or the list, which `listView.ts` remembers. The Problems tab
 * leads back there from any other screen. See docs/architecture/ui.md#problems.
 */
import type { Api } from "../../api/client";

export interface OpenedProblem {
  readonly slug: string;
  readonly pathname: string;
  /** What follows it, a `set` included. */
  readonly search: string;
  /** Once the problem has loaded. */
  readonly title?: string;
}

const last = new WeakMap<Api, OpenedProblem>();

export const lastOpened = (api: Api) => last.get(api);

/** A problem's address, or the list's: what every move under Problems tells. */
export function visitedProblems(api: Api, pathname: string, search: string): void {
  if (pathname === "/problems") {
    last.delete(api);
    return;
  }
  const slug = /^\/problems\/([^/]+)\/?$/.exec(pathname)?.[1];
  if (slug === undefined) return;
  const before = last.get(api);
  const decoded = decodeURIComponent(slug);
  const title = before?.slug === decoded ? before.title : undefined;
  last.set(api, { slug: decoded, pathname, search, ...(title && { title }) });
}

export function namedProblem(api: Api, slug: string, title: string): void {
  const open = last.get(api);
  if (open?.slug === slug) last.set(api, { ...open, title });
}

/** It could not be opened: the Problems tab then leads to the list. */
export function forgetProblem(api: Api, slug: string): void {
  if (last.get(api)?.slug === slug) last.delete(api);
}
