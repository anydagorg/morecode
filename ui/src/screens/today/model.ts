/*
 * What Today draws, worked out from what the server says (`GET /api/reviews`, `/api/path`,
 * `/api/activity`, `/api/today`). The rules are the server's (core.md, "Reviews"; catalog.md, "The
 * learning path"); nothing here works out a date or a state, it only picks and orders for a screen.
 */
import type { Schemas } from "../../api/client";
import { daysAgo } from "../../reviews";

export type Review = Schemas["Review"];
export type Reviews = Schemas["Reviews"];
export type Path = Schemas["Path"];
export type PathItem = Schemas["PathItem"];
export type Day = Schemas["Day"];

/** How many topics Progress by topic lists. */
export const TOPICS_SHOWN = 6;

/** What was done on a day, in any way: a solve, a review or a lesson. */
export const done = (day: Day): number => day.solved + day.reviewed + day.read;

/** The weekday of a `YYYY-MM-DD` day, Monday being 0. */
export function weekdayOf(date: string): number {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
}

/** One of the week's seven days. `day` is null for one still to come, or one the server did not list. */
export interface WeekDay {
  readonly key: string;
  /** M, T, W, T, F, S, S. */
  readonly letter: string;
  readonly day: Day | null;
  readonly isToday: boolean;
  /** After today. */
  readonly ahead: boolean;
  /** Something was done that day. */
  readonly done: boolean;
}

const LETTERS = ["M", "T", "W", "T", "F", "S", "S"] as const;
const NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** The name of the weekday at `index` (Monday is 0). */
export const weekdayName = (index: number): string => NAMES[index] ?? "";

/**
 * This week, Monday to Sunday, from the server's days (oldest first, the last one today): the days
 * up to today are what the server says, those after it have no day.
 */
export function weekOf(days: readonly Day[]): WeekDay[] {
  const today = days.at(-1);
  const at = today ? weekdayOf(today.date) : -1;
  const sofar = days.slice(Math.max(0, days.length - (at + 1)));
  return LETTERS.map((letter, index) => {
    const day = at < 0 ? null : (sofar[index - (at + 1 - sofar.length)] ?? null);
    return {
      key: day?.date ?? `${index}`,
      letter,
      day,
      isToday: index === at,
      ahead: index > at,
      done: day !== null && done(day) > 0,
    };
  });
}

/** What a day says to a screen reader: "Monday: done", "Thursday, today: nothing yet". */
export function dayWords(day: WeekDay, index: number): string {
  const name = weekdayName(index);
  if (day.ahead) return `${name}: to come`;
  if (day.done) return `${name}${day.isToday ? ", today" : ""}: done`;
  return day.isToday ? `${name}, today: nothing yet` : `${name}: nothing`;
}

/** "6-day streak" and what follows it. `due` is how many problems wait for review today. */
export function streakWords(
  streak: Schemas["Streak"],
  due: number,
): { lead: string | null; rest: string } {
  if (streak.current <= 0) return { lead: null, rest: "Start a streak today." };
  const lead = `${streak.current}-day streak`;
  if (streak.today_done) return { lead, rest: "Done for today." };
  return {
    lead,
    rest: due > 0 ? "Review 1 problem today to keep it." : "Solve a problem today to keep it.",
  };
}

/** The problems in review: they have a day, and are not mastered or told never to come back. */
export const inReview = (reviews: Reviews): number =>
  [...reviews.today, ...reviews.coming].filter(
    (one) => one.state === "due" || one.state === "coming",
  ).length;

/** "Yesterday", "3 days ago", "Today": when a problem was last solved; empty when it never was. */
export function lastSolved(at: number | null, now = new Date()): string {
  if (at === null) return "";
  const days = daysAgo(at, now);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

/** "about 25 min", at least a minute; empty when the server has no estimate. */
export function aboutMinutes(seconds: number | null | undefined): string {
  return seconds ? `about ${Math.max(1, Math.round(seconds / 60))} min` : "";
}

/** The moment each solved problem was last solved, from the review queue: every solve is in it. */
function solvedAt(reviews: Reviews): Map<string, number> {
  const found = new Map<string, number>();
  for (const one of [...reviews.today, ...reviews.coming, ...reviews.mastered]) {
    if (one.solved_at !== null) found.set(one.problem.slug, one.solved_at);
  }
  return found;
}

/** A topic that was started, with when it last moved. */
export interface Started {
  readonly topic: PathItem;
  /** The latest lesson page read or problem solved, in milliseconds; 0 when there is no moment. */
  readonly at: number;
}

/**
 * The topics that were started (in progress or done), the most recent first: by the latest page
 * read or problem solved in them, and, with no moment to tell them apart, in the path's order.
 */
export function started(path: Path, reviews: Reviews, count = TOPICS_SHOWN): Started[] {
  const solved = solvedAt(reviews);
  return path.topics
    .filter((topic) => topic.state !== "not_started")
    .map((topic) => ({
      topic,
      at: Math.max(
        0,
        ...topic.lesson.parts.map((part) => part.read_at ?? 0),
        ...topic.problems.map((problem) => solved.get(problem.slug) ?? 0),
      ),
    }))
    .sort((a, b) => b.at - a.at || a.topic.number - b.topic.number)
    .slice(0, count);
}

/** The topic to pick up: the path's current one. Null when every topic is done, or there is none. */
export const currentTopic = (path: Path): PathItem | null =>
  path.topics.find((topic) => topic.slug === path.current) ?? null;

/** The first problem of a topic that is not solved, in the topic's order. */
export const nextProblem = (topic: PathItem): PathItem["problems"][number] | undefined =>
  topic.problems.find((problem) => !problem.solved);

/** How much of the lesson is read, in words: "lesson read", "1 of 3 lesson parts read". */
export function lessonWords(topic: PathItem): string | null {
  const { parts, read } = topic.lesson;
  if (parts.length === 0) return null;
  if (read) return "lesson read";
  const some = parts.filter((part) => part.read).length;
  return some > 0 ? `${some} of ${parts.length} lesson parts read` : "lesson not read";
}

/** A share, 0 to 100. */
export const share = (part: number, whole: number): number =>
  whole > 0 ? Math.min(100, Math.max(0, (part / whole) * 100)) : 0;
