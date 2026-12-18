import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { REVIEW, TODAY } from "../../addresses";
import { type Api, type Schemas, unwrap } from "../../api/client";
import { blindSettled, onBlindChange, orderHidden } from "../../blind";
import { PROBLEMS, problemsAddress, topicAddress, withoutView } from "../practice/address";
import { practicePlace } from "../practice/place";
import { index, inListOrder } from "../problems/filters";
import { type Origin, originQuery } from "../problems/origin";
import { fetchSet, type ProblemSet } from "../problems/sets";
import { wikiPath } from "../wiki/links";

type Problem = Schemas["ProblemSummary"];
type Roadmap = Schemas["Roadmap"];

export interface SetNeighbor {
  readonly slug: string;
  readonly title: string;
}

export type SetProgress = NonNullable<ProblemSetNav["progress"]>;

/** The arrows around "n of m". */
export interface SetSteps {
  /** From 1. */
  readonly position: number;
  readonly total: number;
  readonly previous: SetNeighbor | undefined;
  readonly next: SetNeighbor | undefined;
}

/**
 * Where the problem was opened from, for the row above the tabs and the result after Accepted: a
 * set, a roadmap topic, or a way back only (the wiki, Progress, a review), which has no order.
 */
export interface ProblemSetNav {
  /** The set's name, "All problems", the topic's name, or the screen it leads back to. */
  readonly title: string;
  /** Said after the title, in the row, when the title alone does not say what it is: "roadmap". */
  readonly kind?: string;
  /** Opened from something other than a set: the way back then shows its arrow. */
  readonly origin: boolean;
  /** What the way back says when it is pointed at. */
  readonly backTitle: string;
  /** Where the way back goes: the list, where it was left when it was this set, or the origin. */
  readonly back: { readonly pathname: string; readonly search: string };
  /** The arrows; null where the origin has no order of its own. */
  readonly steps: SetSteps | null;
  /** The origin's progress, for the Accepted result; null where it has none. */
  readonly progress: {
    readonly title: string;
    readonly solved: number;
    readonly total: number;
    /** The next problem after this one that is not solved, round the end of the order. */
    readonly next: SetNeighbor | undefined;
  } | null;
}

interface Read {
  readonly key: string;
  readonly set?: ProblemSet;
  readonly all?: readonly Problem[];
  /** Topics are hidden: the order is not the path's. */
  readonly hidden?: boolean;
  readonly roadmap?: Roadmap;
  /** The wiki page's title; its address when it could not be read. */
  readonly wikiTitle?: string;
  /** The problems due today, in the order the Review screen has them. */
  readonly due?: readonly SetNeighbor[];
}

const NO_SET = "\0none";
const ALL = "\0all";

/** The list of a set: as it was left, when that was this set, else the set with no filters. */
function listPath(api: Api, setId: string): { pathname: string; search: string } {
  const params = withoutView(practicePlace(api).search);
  if ((params.get("set") ?? "") === setId) return problemsAddress(params);
  return {
    pathname: PROBLEMS,
    search: setId === "" ? "" : `?set=${encodeURIComponent(setId)}`,
  };
}

/** The arrows at `at` in an order: the neighbours, and the place. Previous then Next comes back. */
export function stepsAt(ordered: readonly SetNeighbor[], at: number): SetSteps {
  const neighbor = (problem: SetNeighbor | undefined) =>
    problem ? { slug: problem.slug, title: problem.title } : undefined;
  return {
    position: at + 1,
    total: ordered.length,
    previous: neighbor(ordered[at - 1]),
    next: neighbor(ordered[at + 1]),
  };
}

export function nextUnsolved(
  ordered: readonly (SetNeighbor & { readonly status: string })[],
  at: number,
): SetNeighbor | undefined {
  if (at < 0) return undefined;
  for (let step = 1; step < ordered.length; step += 1) {
    const candidate = ordered[(at + step) % ordered.length];
    if (candidate && candidate.status !== "solved") {
      return { slug: candidate.slug, title: candidate.title };
    }
  }
  return undefined;
}

/** What the way back leads to for a way back only, and the words the row says. */
function wayBack(
  origin: Exclude<Origin, { from: "roadmap" } | { from: "review" }>,
  wikiTitle: string | undefined,
): ProblemSetNav {
  const none = { origin: true, steps: null, progress: null } as const;
  switch (origin.from) {
    // Progress was a screen of an older version; Today holds what it said.
    case "progress":
      return {
        ...none,
        title: "Today",
        backTitle: "Back to Today",
        back: { pathname: TODAY, search: "" },
      };
    case "wiki": {
      const title = wikiTitle ?? origin.page;
      return {
        ...none,
        title,
        kind: "lesson",
        backTitle: `Back to the lesson, at ${title}`,
        back: { pathname: wikiPath(origin.page), search: "" },
      };
    }
  }
}

/**
 * The due problems read again after this one's review was accepted, which took it off the list: it
 * keeps its place among them, so that its arrows still lead to the problems on either side that are
 * still due, and none to one that is not. `before` is the list as it was read the last time; a
 * problem that was not in it (opened when no longer due) is not put back.
 */
export function keepPlace(
  before: readonly SetNeighbor[] | undefined,
  due: readonly SetNeighbor[],
  slug: string,
): readonly SetNeighbor[] {
  const at = before?.findIndex((problem) => problem.slug === slug) ?? -1;
  const here = before?.[at];
  if (!before || !here || due.some((problem) => problem.slug === slug)) return due;
  const still = new Set(due.map((problem) => problem.slug));
  // As many of the due problems as were before it the last time.
  const ahead = before.slice(0, at).filter((problem) => still.has(problem.slug)).length;
  return [...due.slice(0, ahead), here, ...due.slice(ahead)];
}

/**
 * A review, started from the Review screen: the due problems in the order it shows them, so the
 * arrows go along them, and the way back is the screen. Without the queue (it could not be read, or
 * the problem was not in it when it was opened) there is the way back only.
 */
function fromReview(due: readonly SetNeighbor[] | undefined, slug: string): ProblemSetNav {
  const at = due?.findIndex((problem) => problem.slug === slug) ?? -1;
  return {
    origin: true,
    title: "Review",
    backTitle: "Back to Review",
    back: { pathname: REVIEW, search: "" },
    steps: due && at >= 0 ? stepsAt(due, at) : null,
    progress: null,
  };
}

/** A roadmap topic: its problems in the order the topic panel shows, and its counts. */
function fromRoadmap(
  roadmap: Roadmap,
  origin: Extract<Origin, { from: "roadmap" }>,
  slug: string,
): ProblemSetNav | null {
  const topic = roadmap.topics.find((one) => one.name === origin.topic);
  if (!topic) return null;
  const at = topic.problems.findIndex((problem) => problem.slug === slug);
  // The Roadmap view is gone: the way back is the list at the topic, within the set.
  const back = topicAddress(topic.name, origin.set);
  const shared = {
    origin: true,
    title: topic.name,
    // Counted within a set, the row says which: "Sliding Window · Blind 75 roadmap".
    kind: roadmap.set ? `${roadmap.set.title} roadmap` : "roadmap",
    backTitle: `Back to the problems, at ${topic.name}`,
    back,
  };
  // A problem the topic no longer lists (its main topic changed) keeps the way back, with no order.
  if (at < 0) return { ...shared, steps: null, progress: null };
  return {
    ...shared,
    steps: stepsAt(topic.problems, at),
    progress: {
      title: topic.name,
      solved: topic.solved,
      total: topic.total,
      next: nextUnsolved(topic.problems, at),
    },
  };
}

/**
 * Where the problem was opened from, read when the address has `set` or an origin (`from`): the
 * title, the order (for a set or All problems the list's, through its `inListOrder`, so both
 * follow the same rule, also while topics are hidden; for a roadmap topic, the topic panel's), the
 * arrows and the Accepted progress. The wiki and Progress have no order and give the way back only;
 * a review's is the due list. A set that
 * does not exist or does not hold this problem gives no row and no error. `setParam` is null when
 * the address has no `set` at all, and empty for All problems; a set takes the place of an origin.
 */
export function useProblemSetNav(
  api: Api,
  slug: string,
  setParam: string | null,
  origin: Origin | null = null,
) {
  const from = setParam === null ? origin : null;
  const key =
    setParam !== null
      ? setParam === ""
        ? ALL
        : setParam
      : from
        ? `\0${originQuery(from)}`
        : NO_SET;
  const [read, setRead] = useState<Read>({ key: "" });
  const [version, setVersion] = useState(0);
  const latest = useRef(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` asks for the read again.
  useEffect(() => {
    if (key === NO_SET) return;
    latest.current += 1;
    const mine = latest.current;
    const show = (next: Omit<Read, "key">) => {
      if (mine !== latest.current) return;
      setRead((before) => {
        if (!next.due) return { key, ...next };
        // Read again after an accepted review: this problem keeps its place on the list.
        const due = keepPlace(before.key === key ? before.due : undefined, next.due, slug);
        return { key, ...next, due };
      });
    };
    const fail = () => {
      if (mine !== latest.current) return;
      setRead((before) => (before.key === key ? before : { key }));
    };
    const load = async (): Promise<Omit<Read, "key">> => {
      if (setParam === null) {
        if (from?.from === "roadmap") {
          await blindSettled(api);
          const params = {
            path: { id: from.roadmap },
            query: from.set ? { set: from.set } : {},
          };
          return { roadmap: unwrap(await api.client.GET("/api/roadmaps/{id}", { params })) };
        }
        if (from?.from === "wiki") {
          const params = { path: { slug: from.page } };
          const page = await api.client.GET("/api/wiki/{slug}", { params }).then(unwrap);
          // A page that cannot be read still leads back to where it was opened.
          return { wikiTitle: page.title };
        }
        if (from?.from === "review") {
          const { today } = unwrap(await api.client.GET("/api/reviews"));
          return { due: today.map(({ problem: { slug, title } }) => ({ slug, title })) };
        }
        return {};
      }
      await blindSettled(api);
      // The order of the list the problem was opened from: the learning path's, a set's problems
      // in it too (docs/architecture/ui.md, "Problem sets").
      const inPath = api.client
        .GET("/api/problems", { params: { query: { sort: "path" } } })
        .then(unwrap);
      if (setParam === "") {
        const all = await inPath;
        return { all, hidden: await orderHidden(api, all) };
      }
      const [set, all] = await Promise.all([fetchSet(api, setParam), inPath]);
      const problems = set.sections.flatMap((section) => section.problems);
      return { set, all, hidden: await orderHidden(api, problems) };
    };
    // What cannot be read keeps what was read before; with nothing before, a review keeps its way
    // back (`fromReview` with no list), as a wiki page does.
    load().then(show, () => (from?.from === "wiki" ? show({}) : fail()));
  }, [api, setParam, from, key, slug, version]);

  const refresh = useCallback(() => setVersion((n) => n + 1), []);
  useEffect(() => onBlindChange(api, refresh), [api, refresh]);
  const ready = read.key === key ? read : undefined;

  const nav = useMemo((): ProblemSetNav | null => {
    if (key === NO_SET || !ready) return null;
    if (setParam === null) {
      if (!from) return null;
      if (from.from === "roadmap") {
        return ready.roadmap ? fromRoadmap(ready.roadmap, from, slug) : null;
      }
      if (from.from === "review") return fromReview(ready.due, slug);
      return wayBack(from, ready.wikiTitle);
    }
    const { all } = ready;
    const set = setParam === "" ? undefined : ready.set;
    if (!all || (setParam !== "" && !set)) return null;
    const members = set
      ? new Set(set.sections.flatMap((section) => section.problems.map((one) => one.slug)))
      : null;
    const ordered: Problem[] = inListOrder(all.map(index), members, ready.hidden === true).map(
      (entry) => entry.problem,
    );
    const at = ordered.findIndex((problem) => problem.slug === slug);
    if (at < 0) return null;
    const title = set ? set.title : "All problems";
    const counts = set?.counts ?? {
      solved: ordered.filter((problem) => problem.status === "solved").length,
      total: ordered.length,
    };
    return {
      title,
      origin: false,
      backTitle: title,
      back: listPath(api, setParam),
      steps: stepsAt(ordered, at),
      progress: {
        title,
        solved: counts.solved,
        total: counts.total,
        next: nextUnsolved(ordered, at),
      },
    };
  }, [api, ready, setParam, from, slug, key]);

  return { nav, refresh };
}
