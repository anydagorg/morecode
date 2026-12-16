/*
 * Where you last were under Problems, for as long as the page lives: the open problem, with its
 * whole address (its set included), or the list, which `listView.ts` remembers. The Problems tab
 * leads back there from any other screen. Read, write and clear are `lastOpened`, `rememberOpened`
 * and `forgetOpened`; an opened problem is plain data, so that `shell/keptPlaces.ts` can keep it
 * in storage (#364). See docs/architecture/ui.md#problems.
 */
import type { Api } from "../../api/client";
import { placeChanged } from "../placeChange";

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

export const rememberOpened = (api: Api, problem: OpenedProblem): void => {
  last.set(api, problem);
  placeChanged();
};

export const forgetOpened = (api: Api): void => {
  last.delete(api);
  placeChanged();
};

/**
 * A problem's address: what every move under Problems tells. The list's address tells nothing:
 * going to the list leaves the problem remembered.
 */
export function visitedProblems(api: Api, pathname: string, search: string): void {
  const slug = /^\/problems\/([^/]+)\/?$/.exec(pathname)?.[1];
  if (slug === undefined) return;
  const before = last.get(api);
  const decoded = decodeURIComponent(slug);
  const title = before?.slug === decoded ? before.title : undefined;
  rememberOpened(api, { slug: decoded, pathname, search, ...(title && { title }) });
}

export function namedProblem(api: Api, slug: string, title: string): void {
  const open = last.get(api);
  if (open?.slug === slug) rememberOpened(api, { ...open, title });
}

/** It could not be opened: the Problems tab then leads to the list. */
export function forgetProblem(api: Api, slug: string): void {
  if (last.get(api)?.slug === slug) forgetOpened(api);
}
