/*
 * The learning path as Learn and a lesson read it (`GET /api/path`; docs/architecture/ui.md,
 * "Learn"): where a wiki page is shown, a lesson's parts and their addresses, its neighbours and
 * the problem to solve next. The server decides every state (M10); nothing here counts one.
 */
import { useCallback } from "react";
import { ALGORITHMS, lessonPath, type SubjectId } from "../../addresses";
import type { Api, Schemas } from "../../api/client";
import { unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import { useLoad } from "../../shell/useLoad";

export type Path = Schemas["Path"];
export type Topic = Schemas["PathItem"];
export type Part = Schemas["LessonPart"];

/** The path of `subject`: Algorithms' when none is given, as the server answers. */
export async function readPath(
  api: Api,
  signal?: AbortSignal,
  subject: SubjectId = ALGORITHMS,
): Promise<Path> {
  return unwrap(
    await api.client.GET("/api/path", {
      params: { query: subject === ALGORITHMS ? {} : { subject } },
      signal: signal ?? null,
    }),
  );
}

/** The path, read once for the screen; `refresh` reads it again behind what is shown. */
export function usePath(subject: SubjectId = ALGORITHMS) {
  const api = useApi();
  const load = useCallback((signal: AbortSignal) => readPath(api, signal, subject), [api, subject]);
  return useLoad(load);
}

/**
 * A part's address: the lesson's own for its first part (the overview, when it has one), and
 * `/learn/<topic>/<page>` for the others.
 */
export function partPath(
  topic: Pick<Topic, "slug" | "lesson">,
  part: string,
  subject: SubjectId = ALGORITHMS,
): string {
  return topic.lesson.parts[0]?.slug === part
    ? lessonPath(topic.slug, undefined, subject)
    : lessonPath(topic.slug, part, subject);
}

/** What a part is called in the row of parts: the overview is "Overview", the others their title. */
export const partName = (part: Pick<Part, "overview" | "title">): string =>
  part.overview ? "Overview" : part.title;

/** The topic whose lesson shows the page `slug`, and where; null when no lesson does. */
export function lessonOf(
  topics: readonly Pick<Topic, "slug" | "lesson">[],
  slug: string,
  subject: SubjectId = ALGORITHMS,
): { topic: string; address: string } | null {
  for (const topic of topics) {
    if (topic.lesson.parts.some((part) => part.slug === slug)) {
      return { topic: topic.slug, address: partPath(topic, slug, subject) };
    }
  }
  return null;
}

/**
 * The part an address names: the first for none, and undefined for a page that is not one of the
 * topic's parts.
 */
export function partOf(topic: Pick<Topic, "lesson">, part: string | undefined): Part | undefined {
  const { parts } = topic.lesson;
  return part === undefined ? parts[0] : parts.find((one) => one.slug === part);
}

/**
 * The problems a lesson lists: those that may be named under the topic. While topics are hidden, a
 * problem that is not solved is not (`topics_hidden`): being listed here would say its topic.
 */
export const shownProblems = (topic: Pick<Topic, "problems">) =>
  topic.problems.filter((problem) => !problem.topics_hidden);

/** The problem the lesson offers to solve: the first one not solved, of those it lists. */
export const nextUnsolved = (topic: Pick<Topic, "problems">) =>
  shownProblems(topic).find((problem) => !problem.solved);

/** The topic after `slug` on the path: where a lesson's last part leads. None for the last topic. */
export function nextTopic<T extends Pick<Topic, "slug">>(
  topics: readonly T[],
  slug: string,
): T | undefined {
  const at = topics.findIndex((topic) => topic.slug === slug);
  return at >= 0 ? topics[at + 1] : undefined;
}

/**
 * The parts either side of `part` in its lesson's order: each part ends with the one after it, and
 * the last part, which has none, is the lesson's end. A part the lesson does not have has neither.
 */
export function neighbours(
  topic: Pick<Topic, "lesson">,
  part: Pick<Part, "slug"> | undefined,
): { previous: Part | undefined; next: Part | undefined } {
  const { parts } = topic.lesson;
  const at = part ? parts.findIndex((one) => one.slug === part.slug) : -1;
  return at < 0
    ? { previous: undefined, next: undefined }
    : { previous: parts[at - 1], next: parts[at + 1] };
}

/**
 * A part that has a page of its own, with its number in the lesson: any part after the first (C5).
 * Null for the first, which is the topic's own page and has its title and totals, and for a part the
 * lesson does not have.
 */
export function pageOf<P extends Pick<Part, "slug">>(
  topic: { readonly lesson: { readonly parts: readonly P[] } },
  part: Pick<Part, "slug"> | undefined,
): { part: P; number: number } | null {
  const at = topic.lesson.parts.findIndex((one) => one.slug === part?.slug);
  const own = topic.lesson.parts[at];
  return own && at > 0 ? { part: own, number: at + 1 } : null;
}

/** The path's topics in runs of the same group, in the path's order. A run's group may be null. */
export function groupsOf<T extends Pick<Topic, "group">>(
  topics: readonly T[],
): { group: string | null; topics: T[] }[] {
  const runs: { group: string | null; topics: T[] }[] = [];
  for (const topic of topics) {
    const last = runs.at(-1);
    if (last && last.group === topic.group) last.topics.push(topic);
    else runs.push({ group: topic.group, topics: [topic] });
  }
  return runs;
}

/** A share as a whole percentage for a bar, 0 when there is nothing to share. */
export const percent = (part: number, whole: number): number =>
  whole > 0 ? Math.round((Math.min(part, whole) / whole) * 100) : 0;

/**
 * How much of a topic is known, for the row of Learn and the facts of a lesson (S5): where
 * Algorithms counts problems solved, System design counts the cards of its deck known, their last
 * answer right.
 */
export function knownOf(topic: Pick<Topic, "cards" | "known">): { known: number; total: number } {
  return { known: topic.known, total: topic.cards };
}
