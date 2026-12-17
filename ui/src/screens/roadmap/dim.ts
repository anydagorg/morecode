import type { Schemas } from "../../api/client";

type Topic = Schemas["RoadmapTopic"];

/**
 * Why a topic is dimmed on the graph: `empty` when the chosen set has no problem under it,
 * `filters` when it has some and the filters (difficulty, starred, status, search) leave none of
 * them. `passing` is the slugs the filters let through; null while they are not known. Under All
 * problems (`set` false) a topic no pack has a problem for is drawn as it always was.
 */
export type Dim = "empty" | "filters" | null;

export function dimOf(topic: Topic, passing: ReadonlySet<string> | null, set: boolean): Dim {
  if (topic.total === 0) return set ? "empty" : null;
  if (passing && !topic.problems.some((problem) => passing.has(problem.slug))) return "filters";
  return null;
}
