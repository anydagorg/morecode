import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TODAY } from "../../addresses";
import { type Api, type Schemas, unwrap } from "../../api/client";
import { blindSettled, onBlindChange, orderHidden } from "../../blind";
import { PROBLEMS, problemsAddress, topicAddress, withoutView } from "../practice/address";
import { practicePlace } from "../practice/place";
import { index, inSet } from "../problems/filters";
import { type Origin, originQuery } from "../problems/origin";
import { fetchSet, type ProblemSet } from "../problems/sets";
import { wikiPath } from "../wiki/links";

type Problem = Schemas["ProblemSummary"];
type Roadmap = Schemas["Roadmap"];
type Reviews = Schemas["Reviews"];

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
  /** Topics are hidden: the order is not the set's own. */
  readonly hidden?: boolean;
  readonly roadmap?: Roadmap;
  /** The review queue, read for the titles of the problems a review goes through. */
  readonly reviews?: Reviews;
  /** The wiki page's title; its address when it could not be read. */
  readonly wikiTitle?: string;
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
  origin: Origin,
  slug: string,
  wikiTitle: string | undefined,
  reviews: Reviews | undefined,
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
    // Started from Today, which is where it leads back to. Start review sends the queue: the
    // problems due, in order, which the arrows walk. A review opened without one has no order.
    case "review": {
      const titles = new Map(
        [...(reviews?.today ?? []), ...(reviews?.coming ?? []), ...(reviews?.mastered ?? [])].map(
          ({ problem }) => [problem.slug, problem.title] as const,
        ),
      );
      // A problem that is gone from the packs is skipped, as the sets do.
      const ordered = (origin.queue ?? []).flatMap((one) => {
        const title = titles.get(one);
        return title === undefined ? [] : [{ slug: one, title }];
      });
      const at = ordered.findIndex((one) => one.slug === slug);
      return {
        ...none,
        title: "Today",
        kind: "review",
        backTitle: "Back to Today",
        back: { pathname: TODAY, search: "" },
        steps: at < 0 ? null : stepsAt(ordered, at),
      };
    }
    case "wiki": {
      const title = wikiTitle ?? origin.page;
      return {
        ...none,
        title,
        kind: "wiki",
        backTitle: `Back to the wiki page ${title}`,
        back: { pathname: wikiPath(origin.page), search: "" },
      };
    }
    case "roadmap":
      throw new Error("A roadmap topic has an order of its own");
  }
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
 * title, the order (for a set through the table's `inSet`, so both follow the same rule, also
 * while topics are hidden; for a roadmap topic, the topic panel's), the arrows and the Accepted
 * progress. The wiki and Progress have no order and give the way back only, and so does a review
 * opened without its queue; one with it (`from=review&queue=…`) has the arrows. A set that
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
      if (mine === latest.current) setRead({ key, ...next });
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
        if (from?.from === "review" && from.queue) {
          return { reviews: unwrap(await api.client.GET("/api/reviews")) };
        }
        return {};
      }
      await blindSettled(api);
      if (setParam === "") {
        const all = unwrap(await api.client.GET("/api/problems"));
        return { all, hidden: await orderHidden(api, all) };
      }
      const set = await fetchSet(api, setParam);
      const problems = set.sections.flatMap((section) => section.problems);
      return { set, hidden: await orderHidden(api, problems) };
    };
    // A wiki page or a review queue that cannot be read still leads back to where it was opened.
    load().then(show, () => (from?.from === "wiki" || from?.from === "review" ? show({}) : fail()));
  }, [api, setParam, from, key, version]);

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
      return wayBack(from, slug, ready.wikiTitle, ready.reviews);
    }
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
