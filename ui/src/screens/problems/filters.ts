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

export interface Filters {
  /** A set's id: only its problems. Empty is all problems. */
  readonly set: string;
  readonly text: string;
  /** Any of these; empty is all. In the order of `DIFFICULTIES`. */
  readonly difficulties: readonly Difficulty[];
  /** Finds a problem under any of its topics, the main one or not. Empty is every topic. */
  readonly topic: string;
  readonly status: Status | "";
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

/** The parameters are named like those of `GET /api/problems`. Unknown values are dropped. */
export function parseFilters(params: URLSearchParams): Filters {
  const difficulties = params.getAll("difficulty");
  const status = params.get("status") ?? "";
  return {
    set: params.get("set") ?? "",
    text: params.get("text") ?? "",
    difficulties: ALL_DIFFICULTIES.filter((d) => difficulties.includes(d)),
    topic: params.get("topic") ?? "",
    status: Object.hasOwn(STATUSES, status) ? (status as Status) : "",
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

/**
 * The order in which a set's problems, or all of them, are shown and gone through: as they come or,
 * while topics are `hidden`, the easiest first, then by title. A pack and a set group their problems
 * by topic, so their own order would give it away. It is the order of `GET /api/problems`.
 */
export function inOrder<T extends Pick<Problem, "slug" | "title" | "difficulty">>(
  problems: readonly T[],
  hidden: boolean,
): readonly T[] {
  if (!hidden) return problems;
  return problems
    .map((problem) => ({ problem, title: fold(problem.title) }))
    .sort(
      ({ problem: a, title }, { problem: b, title: other }) =>
        RANK[a.difficulty] - RANK[b.difficulty] ||
        (title < other ? -1 : title > other ? 1 : a.slug < b.slug ? -1 : 1),
    )
    .map(({ problem }) => problem);
}

/** The problems of a set, given the slugs in the order to show: what the other filters search. */
export function inSet(list: readonly Indexed[], slugs: readonly string[]): Indexed[] {
  const bySlug = new Map(list.map((entry) => [entry.problem.slug, entry]));
  return slugs.flatMap((slug) => bySlug.get(slug) ?? []);
}

/** The problems that pass every filter but `set` (see `inSet`), in the list's order. */
export function search(list: readonly Indexed[], filters: Filters): Problem[] {
  const matches = nameMatcher(filters.text);

  const found: Problem[] = [];
  for (const entry of list) {
    const { problem } = entry;
    if (filters.difficulties.length > 0 && !filters.difficulties.includes(problem.difficulty)) {
      continue;
    }
    if (filters.topic && !problem.topics.includes(filters.topic)) continue;
    if (filters.status && problem.status !== filters.status) continue;
    if (filters.starred && !problem.starred) continue;
    if (matches(problem.slug, entry)) found.push(problem);
  }
  return found;
}
