/*
 * A quiz that was left before its last question, kept for as long as the page lives, so that the
 * link to a lesson part in a question's answer, and Back from the lesson, bring it back as it was.
 * Nothing of a quiz is kept by the server until its last question is answered (`POST …/attempts`).
 */
import type { Api, Schemas } from "../../api/client";

export interface KeptQuiz {
  /** The question shown, from 0. */
  readonly index: number;
  /** The choice picked and not yet checked, or the one that was checked. */
  readonly picked: number | null;
  /** The check of that choice, once made. */
  readonly checked: Schemas["CheckedAnswer"] | null;
  /** The choices of the questions before it, and whether each was right. */
  readonly given: readonly number[];
  readonly rights: readonly boolean[];
}

export const FRESH: KeptQuiz = { index: 0, picked: null, checked: null, given: [], rights: [] };

const kept = new WeakMap<Api, Map<string, KeptQuiz>>();

export function keptQuiz(api: Api, slug: string, questions: number): KeptQuiz {
  const one = kept.get(api)?.get(slug);
  return one && one.index < questions ? one : FRESH;
}

export function keepQuiz(api: Api, slug: string, state: KeptQuiz | null): void {
  let all = kept.get(api);
  if (!all) {
    all = new Map();
    kept.set(api, all);
  }
  if (state === null || state === FRESH) all.delete(slug);
  else all.set(slug, state);
}
