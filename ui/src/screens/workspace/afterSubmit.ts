/*
 * What the result panel says after an accepted Submit besides the verdict (docs/design/mvp.md,
 * "After a submit"): how many of the topic's problems are solved and which is next, and the
 * streak with the number it was before. Both are read from the server (`GET /api/path` and
 * `GET /api/activity`); nothing here counts anything itself.
 */
import { type Api, type Schemas, unwrap } from "../../api/client";

type PathTopic = Schemas["PathItem"];
export type Streak = Schemas["Streak"];

/** The problem's topic as the learning path has it. */
export interface TopicProgress {
  readonly name: string;
  readonly solved: number;
  readonly total: number;
  /** The next problem of the topic that is not solved, after this one or else from its start. */
  readonly next: { readonly slug: string; readonly title: string } | null;
}

/** The topic whose problems hold `slug`, with how far it is; `null` when no topic does. */
export function topicProgress(topics: readonly PathTopic[], slug: string): TopicProgress | null {
  const topic = topics.find(({ problems }) => problems.some((one) => one.slug === slug));
  if (!topic) return null;
  const at = topic.problems.findIndex((one) => one.slug === slug);
  const ordered = [...topic.problems.slice(at + 1), ...topic.problems.slice(0, at)];
  const next = ordered.find((one) => !one.solved);
  return {
    name: topic.name,
    solved: topic.solved,
    total: topic.total,
    next: next ? { slug: next.slug, title: next.title } : null,
  };
}

export async function readTopicProgress(
  api: Api,
  slug: string,
  signal?: AbortSignal,
): Promise<TopicProgress | null> {
  const path = unwrap(await api.client.GET("/api/path", { signal: signal ?? null }));
  return topicProgress(path.topics, slug);
}

async function readStreak(api: Api): Promise<Streak> {
  const params = { query: { weeks: 1 } };
  return unwrap(await api.client.GET("/api/activity", { params })).streak;
}

/** The streak as it was when each problem's last Submit was pressed. */
const before = new WeakMap<Api, Map<string, Promise<Streak | null>>>();

/** Asks for the streak as it is now, as a Submit goes out: the Submit may be the day's first. */
export function noteStreak(api: Api, slug: string): void {
  const known = before.get(api) ?? new Map<string, Promise<Streak | null>>();
  before.set(api, known);
  known.set(
    slug,
    readStreak(api).catch(() => null),
  );
}

/** The streak now and what it was when the Submit was pressed; `null` without an answer. */
export async function streakAfter(
  api: Api,
  slug: string,
  signal?: AbortSignal,
): Promise<{ now: Streak; was: Streak | null } | null> {
  try {
    const was = (await before.get(api)?.get(slug)) ?? null;
    const now = await readStreak(api);
    return signal?.aborted ? null : { now, was };
  } catch {
    return null;
  }
}

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/** "7 days, up from 6", or "7 days" when the day was already counted. */
export function streakWords(now: Streak, was: Streak | null): string {
  const up = was !== null && was.current > 0 && now.current > was.current;
  return up ? `${days(now.current)}, up from ${was.current}` : days(now.current);
}
