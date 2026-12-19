/*
 * The problem last opened, for as long as the page lives: with its whole address (its set or its
 * origin included), whatever it was opened from. While it is not solved it is the problem left half
 * done (B2): the list marks it Open, the jump box puts it first, and Today's Pick up offers to
 * continue it, at that address. Read, write and clear are `lastOpened`, `rememberOpened` and
 * `forgetOpened`; an opened problem is plain data, so that `shell/keptPlaces.ts` can keep it in
 * storage (#364). See docs/architecture/ui.md#problems.
 */

import { useSyncExternalStore } from "react";
import type { Api, Schemas } from "../../api/client";
import { onPlaceChange, placeChanged } from "../placeChange";
import { PROBLEM_PATH } from "../practice/address";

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

/** The problem last opened, read again each time it changes. */
export function useLastOpened(api: Api): OpenedProblem | undefined {
  return useSyncExternalStore(onPlaceChange, () => last.get(api));
}

/**
 * The problem left half done is the one last opened while it is not solved: `problem` is it, as
 * the server says it is now, so a problem solved since is not.
 */
export const isHalfDone = (
  opened: OpenedProblem | undefined,
  problem: Pick<Schemas["ProblemSummary"], "slug" | "status">,
): boolean => opened?.slug === problem.slug && problem.status !== "solved";

/**
 * A problem's address: what every move to a problem tells (the shell listens to them all). The
 * list's own address tells nothing: going back to the list leaves the problem remembered.
 */
export function visitedProblems(api: Api, pathname: string, search: string): void {
  const slug = PROBLEM_PATH.exec(pathname)?.[1];
  if (slug === undefined) return;
  const before = last.get(api);
  const decoded = decodeURIComponent(slug);
  if (before?.slug === decoded && before.pathname === pathname && before.search === search) return;
  const title = before?.slug === decoded ? before.title : undefined;
  rememberOpened(api, { slug: decoded, pathname, search, ...(title && { title }) });
}

export function namedProblem(api: Api, slug: string, title: string): void {
  const open = last.get(api);
  if (open?.slug === slug && open.title !== title) rememberOpened(api, { ...open, title });
}

/** It could not be opened: nothing is half done. */
export function forgetProblem(api: Api, slug: string): void {
  if (last.get(api)?.slug === slug) forgetOpened(api);
}
