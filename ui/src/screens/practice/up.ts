/*
 * Pressing Problems in the sidebar goes one level up (docs/architecture/ui.md, "Problems", "One
 * level up"). This is the rule, apart from React: queries in, a query out. The rungs are:
 *
 *   a problem                → the place it was opened from, at its topic
 *   a topic selected         → the whole set, with no topic
 *   a search or filters      → cleared
 *   the bare set             → nothing
 *
 * Where a problem was opened from is `problemUp`: the place as it was left when the problem came
 * from the list (`?set=`), and `placeAt` when it came from anywhere else (a lesson, Today, a review,
 * an older version's Roadmap), which needs the problem's topic and the set.
 */
import { NO_FILTERS, parseFilters } from "../problems/filters";
import { problemsParams } from "./address";

/** The query of a list address without the `?`. */
const text = (params: URLSearchParams): string => params.toString();

/**
 * One level up from the list itself: the same address with no topic or, with no topic, with no
 * search or filters. The set stays. `null` at the bare set, where there is nothing to go up from.
 */
export function screenUp(search: string): string | null {
  const params = new URLSearchParams(search);
  const filters = parseFilters(params);
  if (filters.topic) return text(problemsParams({ ...filters, topic: "" }));
  const bare =
    !filters.text &&
    filters.difficulties.length === 0 &&
    !filters.status &&
    !filters.starred &&
    // Nothing else the screen does not know how to write is in the way either.
    text(problemsParams(filters)) === text(params);
  return bare ? null : text(problemsParams({ ...NO_FILTERS, set: filters.set }));
}

/** The set a list query picks; empty is All problems. */
export const setOf = (search: string): string => new URLSearchParams(search).get("set") ?? "";

/** The topic a list query selects, if any. */
export const topicOf = (search: string): string => new URLSearchParams(search).get("topic") ?? "";

/**
 * The place with only its set and the topic `topic`: what the list goes to (a section of a set
 * that has one, or the Topic filter). The set is dropped when it does not hold the problem, which
 * leaves the topic in All problems.
 */
export function placeAt(place: string, topic: string, holdsProblem: boolean): string {
  const filters = parseFilters(new URLSearchParams(place));
  return text(problemsParams({ ...NO_FILTERS, set: holdsProblem ? filters.set : "", topic }));
}

/**
 * Where a problem opened from the list (`?set=…`) leads up to: the place, when it is that set's,
 * with the search, the filters and the topic as they were. `null` for one opened from elsewhere (a
 * lesson, a review, Today), or when the place is not the one it came from. `problem` is the
 * problem's query, `place` the list's.
 */
export function problemUp(problem: string, place: string): string | null {
  const set = new URLSearchParams(problem).get("set");
  return set !== null && set === setOf(place) ? place : null;
}
