/*
 * The problem sets: the requests (`docs/architecture/ui.md`, "Problem sets").
 */
import { type Api, type Schemas, unwrap } from "../../api/client";

export type SetSummary = Schemas["SetSummary"];
export type ProblemSet = Schemas["ProblemSet"];

export async function fetchSets(api: Api, signal?: AbortSignal): Promise<SetSummary[]> {
  return unwrap(await api.client.GET("/api/sets", { signal: signal ?? null }));
}

export async function fetchSet(api: Api, id: string): Promise<ProblemSet> {
  return unwrap(await api.client.GET("/api/sets/{id}", { params: { path: { id } } }));
}

/** Whether the set holds the problem. */
export const holds = (set: ProblemSet, slug: string) =>
  set.sections.some((section) => section.problems.some((problem) => problem.slug === slug));
