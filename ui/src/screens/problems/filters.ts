/*
 * The list's filters: how they are written in the URL, and what passes them. The screen filters the
 * whole list in the page, so that a keystroke needs no request; the text rule is the server's
 * (`docs/architecture/catalog.md`, "Search"), so the app, the CLI and MCP find the same problems.
 */
import type { Schemas } from "../../api/client";

type Problem = Schemas["ProblemSummary"];
export type Difficulty = Schemas["Difficulty"];
export type Status = Schemas["Status"];

export const DIFFICULTIES: Readonly<Record<Difficulty, string>> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};

export const STATUSES: Readonly<Record<Status, string>> = {
  solved: "Solved",
  attempted: "Attempted",
  todo: "Not started",
};

/**
 * The status filter's choices (docs/design/mvp.md, "Problems"): the solved ones, or every one that
 * is not (a problem not started and one attempted).
 */
export type StatusFilter = "solved" | "unsolved";

/** The status filter's words, in the order of its select. */
export const STATUS_FILTERS: Readonly<Record<StatusFilter, string>> = {
  solved: "Solved",
  unsolved: "Not solved",
};

export interface Filters {
  /** A set's id: only its problems. Empty is all problems. */
  readonly set: string;
  readonly text: string;
  /** Any of these; empty is all. In the order of `DIFFICULTIES`. */
  readonly difficulties: readonly Difficulty[];
  /** Finds a problem under any of its topics, the main one or not. Empty is every topic. */
  readonly topic: string;
  readonly status: StatusFilter | "";
  readonly starred: boolean;
}

export const NO_FILTERS: Filters = {
  set: "",
  text: "",
  difficulties: [],
  topic: "",
  status: "",
  starred: false,
};

const ALL_DIFFICULTIES = Object.keys(DIFFICULTIES) as Difficulty[];

/**
 * What an address says of the status. `todo` and `attempted`, which earlier versions wrote, are
 * what `unsolved` says; `review`, which the Review screen took over, and anything else say nothing.
 */
function statusOf(status: string): StatusFilter | "" {
  if (status === "solved") return "solved";
  return status === "unsolved" || status === "todo" || status === "attempted" ? "unsolved" : "";
}

/** The parameters are named like those of `GET /api/problems`. Unknown values are dropped. */
export function parseFilters(params: URLSearchParams): Filters {
  const difficulties = params.getAll("difficulty");
  const status = params.get("status") ?? "";
  return {
    set: params.get("set") ?? "",
    text: params.get("text") ?? "",
    difficulties: ALL_DIFFICULTIES.filter((d) => difficulties.includes(d)),
    topic: params.get("topic") ?? "",
    status: statusOf(status),
    starred: params.get("starred") === "true",
  };
}

export function filterParams(filters: Filters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.set) params.set("set", filters.set);
  if (filters.text) params.set("text", filters.text);
  for (const difficulty of filters.difficulties) params.append("difficulty", difficulty);
  if (filters.topic) params.set("topic", filters.topic);
  if (filters.status) params.set("status", filters.status);
  if (filters.starred) params.set("starred", "true");
  return params;
}

export function toggleDifficulty(filters: Filters, difficulty: Difficulty): Filters {
  const on = filters.difficulties.includes(difficulty);
  return {
    ...filters,
    difficulties: ALL_DIFFICULTIES.filter((d) =>
      d === difficulty ? !on : filters.difficulties.includes(d),
    ),
  };
}

/** Lowercased one character at a time, so a part of a title folds the same way as the whole. */
const fold = (text: string) => Array.from(text, (c) => c.toLowerCase()).join("");

/** The words of `text`, without case or accents. */
const words = (text: string) =>
  fold(text.normalize("NFD").replace(/[̀-ͯ]/g, ""))
    .split(/[^\p{Alphabetic}\p{N}]+/u)
    .filter(Boolean);

/** A title already folded: done once per list, not once per keystroke. */
export interface Name {
  readonly title: string;
  readonly words: readonly string[];
}

export const nameOf = (title: string): Name => ({ title: fold(title), words: words(title) });

/** The server's text rule, for what has a title and a slug: problems and wiki pages. */
export function nameMatcher(wanted: string): (slug: string, name: Name) => boolean {
  const text = fold(wanted.trim());
  const prefixes = words(text);
  return (slug, name) =>
    !text ||
    name.title.includes(text) ||
    slug.includes(text) ||
    (prefixes.length > 0 &&
      prefixes.every((prefix) => name.words.some((word) => word.startsWith(prefix))));
}

export interface Indexed extends Name {
  readonly problem: Problem;
}

export const index = (problem: Problem): Indexed => ({ problem, ...nameOf(problem.title) });

const RANK: Readonly<Record<Difficulty, number>> = { easy: 0, medium: 1, hard: 2 };

const compare = (a: string, b: string) => (a < b ? -1 : Number(a > b));

/** The server's `Easiest` order: by difficulty, then title ignoring case, then slug. */
const byEasiest = (a: Indexed, b: Indexed) =>
  RANK[a.problem.difficulty] - RANK[b.problem.difficulty] ||
  compare(a.title, b.title) ||
  compare(a.problem.slug, b.problem.slug);

/**
 * The problems in the order they are shown and worked through: the set's own order over `list`, or
 * `list`'s own order for all problems (`slugs` null). While topics are `hidden` it is the easiest
 * first instead, as a pack and a set group their problems by topic. A slug that no pack has now is
 * skipped, and neither the other filters nor a problem's status change the order. The table and a
 * problem's arrows both use this.
 */
export function inSet(
  list: readonly Indexed[],
  slugs: readonly string[] | null,
  hidden: boolean,
): Indexed[] {
  const bySlug = new Map(list.map((entry) => [entry.problem.slug, entry]));
  const own = slugs === null ? [...list] : slugs.flatMap((slug) => bySlug.get(slug) ?? []);
  return hidden ? own.sort(byEasiest) : own;
}

/**
 * The problems of the list, in the order they are shown: the order `list` has (the learning path's,
 * which is what `GET /api/problems?sort=path` gives), narrowed to the set's problems when `members`
 * is given. While topics are `hidden` it is the easiest first instead, as the path groups problems
 * by topic. A problem's status never changes the order.
 */
export function inListOrder(
  list: readonly Indexed[],
  members: ReadonlySet<string> | null,
  hidden: boolean,
): Indexed[] {
  const own = members === null ? [...list] : list.filter((one) => members.has(one.problem.slug));
  return hidden ? own.sort(byEasiest) : own;
}

/** The problems that pass every filter but `set` (see `inListOrder`), in the list's order. */
export function search(list: readonly Indexed[], filters: Filters): Problem[] {
  const matches = nameMatcher(filters.text);
  const found: Problem[] = [];
  for (const entry of list) {
    const { problem } = entry;
    if (filters.difficulties.length > 0 && !filters.difficulties.includes(problem.difficulty)) {
      continue;
    }
    if (filters.topic && !problem.topics.includes(filters.topic)) continue;
    if (filters.status === "solved" && problem.status !== "solved") continue;
    if (filters.status === "unsolved" && problem.status === "solved") continue;
    if (filters.starred && !problem.starred) continue;
    if (matches(problem.slug, entry)) found.push(problem);
  }
  return found;
}
