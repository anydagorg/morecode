/*
 * Practice's open problem, for as long as the page lives: with its whole address (its set or its
 * origin included), whatever it was opened from. The Practice tab leads back to it from any other
 * screen, and to the place (`practice/place.ts`) when there is none or when the reader went up from
 * it (`up`); it is also what the List and the topic panel mark Open, and what Continue opens. Read,
 * write and clear are `lastOpened`, `rememberOpened` and `forgetOpened`; an opened problem is plain
 * data, so that `shell/keptPlaces.ts` can keep it in storage (#364). See
 * docs/architecture/ui.md#problems.
 */

import type { Api } from "../../api/client";
import { placeChanged } from "../placeChange";
import { PROBLEM_PATH } from "../practice/address";

export interface OpenedProblem {
  readonly slug: string;
  readonly pathname: string;
  /** What follows it, a `set` included. */
  readonly search: string;
  /** Once the problem has loaded. */
  readonly title?: string;
  /**
   * The reader pressed the Practice tab on it and went up a level: it stays the open problem
   * (marked Open, offered by Continue), but the tab leads to the place, not back to it. Opening a
   * problem again, this one included, clears it.
   */
  readonly up?: true;
}

const last = new WeakMap<Api, OpenedProblem>();

export const lastOpened = (api: Api) => last.get(api);

export const rememberOpened = (api: Api, problem: OpenedProblem): void => {
  last.set(api, problem);
  placeChanged();
};

/** Pressed Practice on the open problem: the tab leads to the place from now on (#384). */
export function leaveOpen(api: Api): void {
  const open = last.get(api);
  if (open && !open.up) rememberOpened(api, { ...open, up: true });
}

/** The open problem the Practice tab leads back to from another screen: none once gone up. */
export const resumed = (api: Api): OpenedProblem | undefined => {
  const open = last.get(api);
  return open && !open.up ? open : undefined;
};

export const forgetOpened = (api: Api): void => {
  last.delete(api);
  placeChanged();
};

/**
 * A problem's address: what every move to a problem tells. The list's own address tells nothing:
 * going back to the list leaves the problem remembered.
 */
export function visitedProblems(api: Api, pathname: string, search: string): void {
  const slug = PROBLEM_PATH.exec(pathname)?.[1];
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

/** It could not be opened: the Practice tab then leads to its place. */
export function forgetProblem(api: Api, slug: string): void {
  if (last.get(api)?.slug === slug) forgetOpened(api);
}
