import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type Api, type Schemas, unwrap } from "../../api/client";
import { blindSettled, onBlindChange, orderHidden } from "../../blind";
import { index, inSet } from "../problems/filters";
import { listView } from "../problems/listView";
import { fetchSet, type ProblemSet } from "../problems/sets";

type Problem = Schemas["ProblemSummary"];

export interface SetNeighbor {
  readonly slug: string;
  readonly title: string;
}

export type SetProgress = ProblemSetNav["progress"];

/** The problem's place in its set, the row above the tabs and the result after Accepted. */
export interface ProblemSetNav {
  /** The set's name, or "All problems". */
  readonly title: string;
  /** The list this set's link goes back to, where it was left when it was this set. */
  readonly listTo: { readonly pathname: string; readonly search: string };
  /** From 1. */
  readonly position: number;
  readonly total: number;
  readonly previous: SetNeighbor | undefined;
  readonly next: SetNeighbor | undefined;
  /** The set's progress, or that of all problems, for the Accepted result. */
  readonly progress: {
    readonly title: string;
    readonly solved: number;
    readonly total: number;
    /** The next problem after this one that is not solved, round the end of the set. */
    readonly next: SetNeighbor | undefined;
  };
}

interface Read {
  readonly key: string;
  readonly set?: ProblemSet;
  readonly all?: readonly Problem[];
  /** Topics are hidden: the order is not the set's own. */
  readonly hidden?: boolean;
}

const NO_SET = "\0none";
const ALL = "\0all";

function listPath(setId: string): { pathname: string; search: string } {
  const last = listView();
  const lastSet = new URLSearchParams(last.search).get("set") ?? "";
  if (last.pathname === "/problems" && lastSet === setId) {
    return { pathname: last.pathname, search: last.search };
  }
  return {
    pathname: "/problems",
    search: setId === "" ? "" : `?set=${encodeURIComponent(setId)}`,
  };
}

function nextUnsolved(ordered: readonly Problem[], at: number): SetNeighbor | undefined {
  if (at < 0) return undefined;
  for (let step = 1; step < ordered.length; step += 1) {
    const candidate = ordered[(at + step) % ordered.length];
    if (candidate && candidate.status !== "solved") {
      return { slug: candidate.slug, title: candidate.title };
    }
  }
  return undefined;
}

/**
 * The problem's set, read when the address has `set`: its title, its order (through the table's
 * `inSet`, so both follow the same rule, also while topics are hidden), the arrows and the
 * Accepted progress. A set that does not exist or does not hold this problem gives no row and no
 * error. `setParam` is null when the address has no `set` at all, and empty for All problems.
 */
export function useProblemSetNav(api: Api, slug: string, setParam: string | null) {
  const key = setParam === null ? NO_SET : setParam === "" ? ALL : setParam;
  const [read, setRead] = useState<Read>({ key: "" });
  const [version, setVersion] = useState(0);
  const latest = useRef(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` asks for the read again.
  useEffect(() => {
    if (setParam === null) return;
    latest.current += 1;
    const mine = latest.current;
    const show = (next: Omit<Read, "key">) => {
      if (mine === latest.current) setRead({ key, ...next });
    };
    const fail = () => {
      if (mine !== latest.current) return;
      setRead((before) => (before.key === key ? before : { key }));
    };
    const load = async (): Promise<Omit<Read, "key">> => {
      await blindSettled(api);
      if (setParam === "") {
        const all = unwrap(await api.client.GET("/api/problems"));
        return { all, hidden: await orderHidden(api, all) };
      }
      const set = await fetchSet(api, setParam);
      const problems = set.sections.flatMap((section) => section.problems);
      return { set, hidden: await orderHidden(api, problems) };
    };
    load().then(show, fail);
  }, [api, setParam, key, version]);

  const refresh = useCallback(() => setVersion((n) => n + 1), []);
  useEffect(() => onBlindChange(api, refresh), [api, refresh]);
  const ready = read.key === key ? read : undefined;

  const nav = useMemo((): ProblemSetNav | null => {
    if (setParam === null || !ready) return null;
    const all = setParam === "" ? ready.all : undefined;
    const set = setParam === "" ? undefined : ready.set;
    if (!all && !set) return null;
    const entries = set ? set.sections.flatMap((section) => section.problems) : [];
    const ordered: Problem[] = inSet(
      (all ?? entries).map(index),
      set ? entries.map((entry) => entry.slug) : null,
      ready.hidden === true,
    ).map((entry) => entry.problem);
    const at = ordered.findIndex((problem) => problem.slug === slug);
    if (at < 0) return null;
    const title = set ? set.title : "All problems";
    const counts = set?.counts ?? {
      solved: ordered.filter((problem) => problem.status === "solved").length,
      total: ordered.length,
    };
    const before = ordered[at - 1];
    const after = ordered[at + 1];
    return {
      title,
      listTo: listPath(setParam),
      position: at + 1,
      total: ordered.length,
      previous: before ? { slug: before.slug, title: before.title } : undefined,
      next: after ? { slug: after.slug, title: after.title } : undefined,
      progress: {
        title,
        solved: counts.solved,
        total: counts.total,
        next: nextUnsolved(ordered, at),
      },
    };
  }, [ready, setParam, slug]);

  return { nav, refresh };
}
