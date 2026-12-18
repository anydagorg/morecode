/*
 * The sidebar's learning path (M3; docs/architecture/ui.md, "The sidebar"): eight topics around the
 * current one, in the roadmap's order, which is the path until the pack has its own (#392). The
 * current topic is the first that is not done; the window starts two before it, so the two done
 * ones before it show, and moves back at the end of the path, so that eight show while there are.
 */
import { useEffect, useState } from "react";
import type { Api, Schemas } from "../api/client";
import { unwrap } from "../api/client";
import type { Status } from "../components/StatusDot";

type Topic = Schemas["RoadmapTopic"];

/** How many topics the sidebar shows. */
export const SHOWN = 8;
/** How many done topics before the current one. */
export const BEFORE = 2;

export interface PathTopic {
  readonly name: string;
  /** Its place on the whole path, from 1. */
  readonly number: number;
  readonly status: Status;
  readonly current: boolean;
}

export interface LearningPath {
  readonly topics: readonly PathTopic[];
  /** How many topics the whole path has. */
  readonly total: number;
}

/** Done when the topic is; in progress once a problem of it is solved or tried; else not started. */
export function statusOf(topic: Pick<Topic, "done" | "solved" | "attempted">): Status {
  if (topic.done) return "done";
  return topic.solved > 0 || topic.attempted > 0 ? "progress" : "todo";
}

/** The first topic that is not done; `-1` when every one is. */
export const currentAt = (statuses: readonly Status[]): number =>
  statuses.findIndex((status) => status !== "done");

/** Where the eight start, for a path of `total` topics whose current one is at `current`. */
export function windowStart(total: number, current: number): number {
  const at = current < 0 ? total : current;
  return Math.max(0, Math.min(at - BEFORE, total - SHOWN));
}

/** The path as the sidebar shows it, from the roadmap's topics in their order. */
export function learningPath(topics: readonly Topic[]): LearningPath {
  const statuses = topics.map(statusOf);
  const current = currentAt(statuses);
  const start = windowStart(topics.length, current);
  return {
    total: topics.length,
    topics: topics.slice(start, start + SHOWN).map((topic, at) => ({
      name: topic.name,
      number: start + at + 1,
      status: statuses[start + at] ?? "todo",
      current: start + at === current,
    })),
  };
}

/** The first roadmap's topics, by layer and then position, as the server gives them. */
async function readPath(api: Api, signal: AbortSignal): Promise<LearningPath | null> {
  const [first] = unwrap(await api.client.GET("/api/roadmaps", { signal }));
  if (!first) return null;
  const roadmap = unwrap(
    await api.client.GET("/api/roadmaps/{id}", { params: { path: { id: first.id } }, signal }),
  );
  return learningPath(roadmap.topics);
}

/**
 * The learning path, read again each time `when` changes (a move to another screen), as no event
 * announces a change of progress. What was shown stays while it is read, and when a read fails.
 */
export function useLearningPath(api: Api, when: unknown): LearningPath | null {
  const [path, setPath] = useState<LearningPath | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `when` asks for the read again.
  useEffect(() => {
    const controller = new AbortController();
    readPath(api, controller.signal).then(
      (read) => {
        if (!controller.signal.aborted) setPath(read);
      },
      () => {},
    );
    return () => controller.abort();
  }, [api, when]);
  return path;
}

/** How many reviews are due today, read again like the path; `0` until it is known. */
export function useDueCount(api: Api, when: unknown): number {
  const [due, setDue] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `when` asks for the read again.
  useEffect(() => {
    const controller = new AbortController();
    api.client
      .GET("/api/reviews", { signal: controller.signal })
      .then(unwrap)
      .then(
        (reviews) => {
          if (!controller.signal.aborted) setDue(reviews.today.length);
        },
        () => {},
      );
    return () => controller.abort();
  }, [api, when]);
  return due;
}
