/*
 * Pressing the Practice tab goes one level up (docs/architecture/ui.md, "Practice", "One level
 * up"). This is the rule, apart from React: queries in, a query out. The rungs are:
 *
 *   a problem                → the place it was opened from, at its topic
 *   a topic selected         → the whole set, with no topic
 *   a search or filters      → cleared
 *   the bare set             → nothing
 *
 * Where a problem was opened from is `problemUp`: the place as it was left when the problem came
 * from Practice (the List with `?set=`, or a roadmap topic), and `placeAt` when it came from
 * anywhere else (a wiki page, Progress, Home), which needs the problem's topic and the set.
 */
import { NO_FILTERS, parseFilters } from "../problems/filters";
import { readOrigin } from "../problems/origin";
import { practiceParams, readRoadmap, readView, roadmapAddress } from "./address";

/** The query of a Practice address without the `?`. */
const text = (params: URLSearchParams): string => params.toString();

/**
 * One level up from the screen itself: the same address with no topic or, with no topic, with no
 * search or filters. The set, the view and the roadmap stay. `null` at the bare set, where there is
 * nothing to go up from.
 */
export function screenUp(search: string): string | null {
  const params = new URLSearchParams(search);
  const filters = parseFilters(params);
  const view = readView(params);
  const roadmap = readRoadmap(params);
  if (filters.topic) {
    return text(practiceParams({ ...filters, topic: "" }, view, roadmap));
  }
  const bare =
    !filters.text &&
    filters.difficulties.length === 0 &&
    !filters.status &&
    !filters.starred &&
    // Nothing else the screen does not know how to write is in the way either.
    text(practiceParams(filters, view, roadmap)) === text(params);
  return bare ? null : text(practiceParams({ ...NO_FILTERS, set: filters.set }, view, roadmap));
}

/** The set a Practice query picks; empty is All problems. */
export const setOf = (search: string): string => new URLSearchParams(search).get("set") ?? "";

/** The topic a Practice query selects, if any. */
export const topicOf = (search: string): string => new URLSearchParams(search).get("topic") ?? "";

/**
 * The place with only its set, view and roadmap and the topic `topic`: what the List goes to (a
 * section of a set that has one, or the Topic filter) and the Roadmap selects. The set is dropped
 * when it does not hold the problem, which leaves the topic in All problems.
 */
export function placeAt(place: string, topic: string, holdsProblem: boolean): string {
  const params = new URLSearchParams(place);
  const filters = parseFilters(params);
  return text(
    practiceParams(
      { ...NO_FILTERS, set: holdsProblem ? filters.set : "", topic },
      readView(params),
      readRoadmap(params),
    ),
  );
}

/**
 * Where a problem opened from Practice leads up to, or `null` for one opened from elsewhere (a
 * wiki page, Progress, a review, Home), or when the place is not the one it came from. `problem`
 * is the problem's query, `place` Practice's.
 *
 * - From the List, `?set=…`: the place, when it is that set's. It has the view, the search, the
 *   filters and the topic as they were.
 * - From a roadmap topic, `?from=roadmap&roadmap=…&topic=…`: the place when it is that roadmap's
 *   view at that topic within the same set, so the filters and the roadmap's other parts stay;
 *   otherwise the roadmap at its topic, within the set it was counted in (`in=`).
 */
export function problemUp(problem: string, place: string): string | null {
  const query = new URLSearchParams(problem);
  const set = query.get("set");
  if (set !== null) return set === setOf(place) ? place : null;
  const origin = readOrigin(query);
  if (origin?.from !== "roadmap") return null;
  const params = new URLSearchParams(place);
  const roadmap = readRoadmap(params);
  const same =
    readView(params) === "roadmap" &&
    params.get("topic") === origin.topic &&
    setOf(place) === (origin.set ?? "") &&
    (roadmap === undefined || roadmap === origin.roadmap);
  return same
    ? place
    : roadmapAddress(origin.roadmap, origin.topic, origin.set).search.replace(/^\?/, "");
}
