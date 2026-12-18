/*
 * The sidebar's learning path (M3; docs/architecture/ui.md, "The sidebar"): eight topics around the
 * current one, from `GET /api/path` (#392), in the path's order. The current topic is the server's
 * (the first in progress, else the first not started; M10 says when a topic is done); the window
 * starts two before it, so the topics just behind it show, and moves back at the end of the path,
 * so that eight show while there are.
 */
import { useEffect, useState } from "react";
import { lessonPath } from "../addresses";
import type { Api, Schemas } from "../api/client";
import { unwrap } from "../api/client";
import type { Status } from "../components/StatusDot";

type Topic = Pick<Schemas["PathItem"], "name" | "slug" | "number" | "state">;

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
  /** Where it leads: its lesson. */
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
      to: lessonPath(topic.slug),
    })),
  };
}

async function readPath(api: Api, signal: AbortSignal): Promise<LearningPath> {
  const path = unwrap(await api.client.GET("/api/path", { signal }));
  return learningPath(path.topics, path.current);
}

/**
 * The lesson at `to` is open at `pathname`, at any of its parts. Only that topic is lit in the
 * sidebar's path (B11); the path's current one only has its bold.
 */
export const atLesson = (pathname: string, to: string) =>
  pathname === to || pathname.startsWith(`${to}/`);

/** Told when a screen changes the path where it stands, as a lesson's Read does. */
const changes = new EventTarget();

/** Says the path has changed, so that the sidebar reads it again without a move. */
export function pathChanged(): void {
  changes.dispatchEvent(new Event("change"));
}

/**
 * The learning path, read again each time `when` changes (a move to another screen), as no event
 * announces a solve, and when a screen says it changed it (`pathChanged`). What was shown stays
 * while it is read, and when a read fails.
 */
export function useLearningPath(api: Api, when: unknown): LearningPath | null {
  const [path, setPath] = useState<LearningPath | null>(null);
  const [changed, setChanged] = useState(0);
  useEffect(() => {
    const bump = () => setChanged((n) => n + 1);
    changes.addEventListener("change", bump);
    return () => changes.removeEventListener("change", bump);
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `when` and `changed` ask for the read again.
  useEffect(() => {
    const controller = new AbortController();
    readPath(api, controller.signal).then(
      (read) => {
        if (!controller.signal.aborted) setPath(read);
      },
      () => {},
    );
    return () => controller.abort();
  }, [api, when, changed]);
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
