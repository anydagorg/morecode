/*
 * The sidebar's learning path (M3; docs/architecture/ui.md, "The sidebar"): eight topics around the
 * current one, from `GET /api/path` (#392), in the path's order. The current topic is the server's
 * (the first in progress, else the first not started; M10 says when a topic is done); the window
 * starts two before it, so the topics just behind it show, and moves back at the end of the path,
 * so that eight show while there are.
 */
import { useEffect, useState } from "react";
import type { Api, Schemas } from "../api/client";
import { unwrap } from "../api/client";
import type { Status } from "../components/StatusDot";
import { topicPath } from "../screens/practice/address";
import { wikiPath } from "../screens/wiki/links";

type Topic = Pick<Schemas["PathItem"], "name" | "slug" | "number" | "state" | "total"> & {
  readonly lesson: { readonly parts: readonly { readonly slug: string }[] };
};

/** How many topics the sidebar shows. */
export const SHOWN = 8;
/** How many topics before the current one. */
export const BEFORE = 2;

export interface PathTopic {
  readonly name: string;
  /** Its place on the whole path, from 1. */
  readonly number: number;
  readonly status: Status;
  readonly current: boolean;
  /** Where it leads: the list at the topic, or for a topic with no problem its lesson's first page. */
  readonly to: string;
}

export interface LearningPath {
  readonly topics: readonly PathTopic[];
  /** How many topics the whole path has. */
  readonly total: number;
}

/** The status dot for the server's state of a topic. */
export const STATUS_OF: Readonly<Record<Schemas["TopicState"], Status>> = {
  done: "done",
  in_progress: "progress",
  not_started: "todo",
};

/** Until the lesson has its screen (#399): a topic with no problem leads to its first page. */
function whereTo(topic: Topic): string {
  const [first] = topic.lesson.parts;
  return topic.total === 0 && first ? wikiPath(first.slug) : topicPath(topic.name);
}

/** Where the eight start, for a path of `total` topics whose current one is at `current` (-1: none). */
export function windowStart(total: number, current: number): number {
  const at = current < 0 ? total : current;
  return Math.max(0, Math.min(at - BEFORE, total - SHOWN));
}

/** The path as the sidebar shows it: `current` is the slug of the current topic, or null. */
export function learningPath(topics: readonly Topic[], current: string | null): LearningPath {
  const at = current === null ? -1 : topics.findIndex((topic) => topic.slug === current);
  const start = windowStart(topics.length, at);
  return {
    total: topics.length,
    topics: topics.slice(start, start + SHOWN).map((topic, offset) => ({
      name: topic.name,
      number: topic.number,
      status: STATUS_OF[topic.state],
      current: start + offset === at,
      to: whereTo(topic),
    })),
  };
}

async function readPath(api: Api, signal: AbortSignal): Promise<LearningPath> {
  const path = unwrap(await api.client.GET("/api/path", { signal }));
  return learningPath(path.topics, path.current);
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
