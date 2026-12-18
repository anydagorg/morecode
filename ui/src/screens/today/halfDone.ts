/*
 * The problem left half done (B2), as Today's Pick up offers it: the problem last opened
 * (`problems/lastOpened.ts`) while the server says it is not solved, with when its draft was saved.
 * The time on its clock is the solve timer's, which holds it while another screen is open.
 */
import { useCallback } from "react";
import { type Api, type Schemas, unwrap } from "../../api/client";
import { useLoad } from "../../shell/useLoad";
import { isHalfDone, type OpenedProblem, useLastOpened } from "../problems/lastOpened";

export interface HalfDone {
  readonly problem: Schemas["ProblemSummary"];
  /** The address it was left at, its set or origin included. */
  readonly to: { readonly pathname: string; readonly search: string };
  /** When its draft was saved; null when it has none, and shows its starter code. */
  readonly draftSavedAt: number | null;
}

/** What is known of it: still loading, none (nothing opened, solved, or gone), or the problem. */
export type HalfDoneState =
  | { readonly status: "loading" }
  | { readonly status: "none" }
  | { readonly status: "ready"; readonly halfDone: HalfDone };

async function readHalfDone(
  api: Api,
  opened: OpenedProblem,
  signal: AbortSignal,
): Promise<HalfDone | null> {
  const path = { path: { slug: opened.slug } };
  const [problem, draft] = await Promise.all([
    api.client.GET("/api/problems/{slug}", { params: path, signal }).then(unwrap),
    // Without its draft it is still half done; it only says less.
    api.client
      .GET("/api/drafts/{slug}", { params: path, signal })
      .then(unwrap)
      .catch(() => null),
  ]);
  if (!isHalfDone(opened, problem)) return null;
  return {
    problem,
    to: { pathname: opened.pathname, search: opened.search },
    draftSavedAt: draft?.saved_at ?? null,
  };
}

/** The problem left half done, read each time Today opens and each time another one is opened. */
export function useHalfDone(api: Api): HalfDoneState {
  const opened = useLastOpened(api);
  const slug = opened?.slug;
  const pathname = opened?.pathname;
  const search = opened?.search;
  const load = useCallback(
    async (signal: AbortSignal) =>
      slug === undefined || pathname === undefined || search === undefined
        ? null
        : readHalfDone(api, { slug, pathname, search }, signal),
    [api, slug, pathname, search],
  );
  const found = useLoad(load);
  if (found.status === "loading") return opened ? { status: "loading" } : { status: "none" };
  // One that cannot be read (gone with its pack, say) is not offered.
  if (found.status === "error" || found.data === null) return { status: "none" };
  return { status: "ready", halfDone: found.data };
}
