import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { REVIEW } from "../../addresses";
import { type Api, type Schemas, unwrap } from "../../api/client";
import { blindSettled, onBlindChange, orderHidden } from "../../blind";
import { lessonOf, readPath } from "../learn/path";
import { PROBLEMS, problemsAddress, withoutView } from "../practice/address";
import { practicePlace } from "../practice/place";
import { index, inListOrder } from "../problems/filters";
import { type Origin, originQuery } from "../problems/origin";
import { fetchSet, type ProblemSet } from "../problems/sets";
import { wikiPath } from "../wiki/links";

type Problem = Schemas["ProblemSummary"];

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
 * The problem's one way back, named after where it was opened from: the bar says "‹ <name>" (and
 * "· <kind>" after it), the Accepted result "Back to <name>". It goes to the place it names.
 */
export interface ProblemBack {
  /** "Fixed window", "Review" or "Problems". */
  readonly name: string;
  /** Said after the name in the bar, when the name alone does not say what it is: "lesson". */
  readonly kind?: string;
  /** What it says when it is pointed at. */
  readonly title: string;
  /** Where it goes. */
  readonly to: { readonly pathname: string; readonly search: string };
}

/**
 * What the problem was opened from has of an order, for the arrows around "n of m" under the bar,
 * and of progress, for the Accepted result: a set, or a review's due problems. A lesson has neither.
 */
export interface ProblemSetNav {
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
  /** The one way back. */
  readonly back: ProblemBack;
}

interface Read {
  readonly key: string;
  readonly set?: ProblemSet;
  readonly all?: readonly Problem[];
  /** Topics are hidden: the order is not the path's. */
  readonly hidden?: boolean;
  /** The lesson part the problem was opened from: its title and address; none when unread. */
  readonly lesson?: { readonly title: string; readonly address: string };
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

/** The way back of a problem opened from a lesson part; it has no order. */
function fromLesson(page: string, lesson: Read["lesson"]): ProblemSetNav {
  // A page that cannot be read still leads back to where it was opened, under its own address.
  const title = lesson?.title ?? page;
  return {
    steps: null,
    progress: null,
    back: {
      name: title,
      kind: "lesson",
      title: `Back to the lesson, at ${title}`,
      to: { pathname: lesson?.address ?? wikiPath(page), search: "" },
    },
  };
}

/** The way back of a problem opened from the list, or from nowhere: the list, as it was left. */
function toList(to: ProblemBack["to"], title: string): ProblemBack {
  return { name: "Problems", title: `Back to ${title}`, to };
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
    steps: due && at >= 0 ? stepsAt(due, at) : null,
    progress: null,
    back: { name: "Review", title: "Back to Review", to: { pathname: REVIEW, search: "" } },
  };
}

/**
 * Where the problem was opened from, read when the address has `set` or an origin (`from`): the one
 * way back, named after it, the order (for a set or All problems the list's, through its
 * `inListOrder`, so both follow the same rule, also while topics are hidden), the arrows and the
 * Accepted progress. A lesson part has no order and gives the way back only; a review's order is
 * the due list. A set that does not exist or does not hold this problem gives no arrows and no
 * error, and the way back is the list. `setParam` is null when the address has no `set` at all, and
 * empty for All problems; a set takes the place of an origin.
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
        if (from?.from === "wiki") {
          // Under the lesson's own address: `/learn/<topic>/<part>`.
          const path = await readPath(api);
          const at = lessonOf(path.topics, from.page);
          const part = path.topics
            .flatMap((topic) => topic.lesson.parts)
            .find((one) => one.slug === from.page);
          if (at && part) return { lesson: { title: part.title, address: at.address } };
          // A page that is no part of a lesson: the wiki route sends it where it belongs.
          const params = { path: { slug: from.page } };
          const page = await api.client.GET("/api/wiki/{slug}", { params }).then(unwrap);
          return { lesson: { title: page.title, address: wikiPath(from.page) } };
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
      if (from.from === "review") return fromReview(ready.due, slug);
      return fromLesson(from.page, ready.lesson);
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
      back: toList(listPath(api, setParam), title),
      steps: stepsAt(ordered, at),
      progress: {
        title,
        solved: counts.solved,
        total: counts.total,
        next: nextUnsolved(ordered, at),
      },
    };
  }, [api, ready, setParam, from, slug, key]);

  // Without an origin, or one that gives none, the list as it was left. `null` while the origin is
  // still being read: the bar then says nothing, rather than a name that is changed a moment later.
  const back = useMemo((): ProblemBack | null => {
    if (nav) return nav.back;
    if (key !== NO_SET && !ready) return null;
    return toList(problemsAddress(practicePlace(api).search), "Problems");
  }, [api, nav, key, ready]);

  return { nav, back, refresh };
}
