/*
 * What Today draws, worked out from what the server says (`GET /api/reviews`, `/api/path`,
 * `/api/activity`, `/api/today`). The rules are the server's (core.md, "Reviews"; catalog.md, "The
 * learning path"); nothing here works out a date or a state, it only picks and orders for a screen.
 */
import type { Schemas } from "../../api/client";

export type Review = Schemas["Review"];
export type Path = Schemas["Path"];
export type PathItem = Schemas["PathItem"];
export type Day = Schemas["Day"];

/** The weekday of a `YYYY-MM-DD` day, Monday being 0. */
export function weekdayOf(date: string): number {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
}

const NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** The name of the weekday at `index` (Monday is 0). */
export const weekdayName = (index: number): string => NAMES[index] ?? "";

/** The weeks the map asks for: a year, the most the route gives. */
export const YEAR = 53;

/** How strong a day is drawn, by its `amount`: nothing, 1, 2, 3 or 4, and 5 or more (the CLI's steps). */
export type Level = 0 | 1 | 2 | 3 | 4;

export function levelOf(amount: number): Level {
  if (amount <= 0) return 0;
  if (amount <= 2) return amount === 1 ? 1 : 2;
  return amount <= 4 ? 3 : 4;
}

/** A column of the map: seven places from Monday, `null` before the first day and after today. */
export interface Week {
  readonly key: string;
  /** `Dec`, over the first week that starts in a new month. */
  readonly month: string | null;
  readonly days: readonly (Day | null)[];
}

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const DATE = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** The server's days (oldest first, the last one today) as weeks, each from Monday to Sunday. */
export function weeksOf(days: readonly Day[]): Week[] {
  const first = days[0];
  if (!first) return [];
  const places: (Day | null)[] = [...Array(weekdayOf(first.date)).fill(null), ...days];
  while (places.length % 7 !== 0) places.push(null);
  const weeks = Array.from({ length: places.length / 7 }, (_, at) =>
    places.slice(at * 7, at * 7 + 7),
  );
  const months = weeks.map((week) =>
    MONTH.format(new Date(week.find((day) => day !== null)?.date ?? first.date)),
  );
  return weeks.map((week, at) => ({
    key: week.find((day) => day !== null)?.date ?? `${at}`,
    // The first week is most often a month's end, and the last has no room at its right.
    month:
      at > 0 && at < weeks.length - 1 && months[at] !== months[at - 1]
        ? (months[at] ?? null)
        : null,
    days: week,
  }));
}

/** "1 card", "12 cards". */
const some = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** What a day holds: "Monday 14 December: 2 solved, 12 cards", "Today: nothing yet". */
export function dayWords(day: Day, isToday: boolean): string {
  const parts = [
    day.solved > 0 && `${day.solved} solved`,
    day.reviewed > 0 && `${day.reviewed} reviewed`,
    day.read > 0 && `${day.read} read`,
    day.cards > 0 && some(day.cards, "card", "cards"),
    day.quizzes > 0 && some(day.quizzes, "quiz", "quizzes"),
  ].filter(Boolean);
  const name = isToday ? "Today" : DATE.format(new Date(day.date));
  return `${name}: ${parts.join(", ") || (isToday ? "nothing yet" : "nothing")}`;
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
    rest: due > 0 ? "One review today keeps it." : "Solve a problem today to keep it.",
  };
}

/** "about 25 min", at least a minute; empty when the server has no estimate. */
export function aboutMinutes(seconds: number | null | undefined): string {
  return seconds ? `about ${Math.max(1, Math.round(seconds / 60))} min` : "";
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

/**
 * Nothing read or solved yet: every topic is not started. The card then says "Start here" and offers
 * the first lesson, not a place to pick up.
 */
export const firstStart = (path: Path): boolean =>
  path.topics.length > 0 && path.topics.every((topic) => topic.state === "not_started");

/** "2 min read", empty for a topic with no lesson. */
export const readTime = (topic: PathItem): string =>
  topic.lesson.minutes > 0 ? `${topic.lesson.minutes} min read` : "";

/**
 * What the Pick up card is, from where the learner stands. Each state is its own kind with its own
 * words and buttons (`PickUp.tsx`), so a new one is one more kind here and one more case there.
 * `start`: a first start. `next`: the current topic, with its next problem. `done`: every topic done.
 */
export type PickUpState =
  | { readonly kind: "start"; readonly topic: PathItem }
  | { readonly kind: "next"; readonly topic: PathItem }
  | { readonly kind: "done" };

/** The card's state, or null when no pack has a path. */
export function pickUpState(path: Path): PickUpState | null {
  if (path.topics.length === 0) return null;
  const topic = currentTopic(path);
  if (!topic) return { kind: "done" };
  return firstStart(path) ? { kind: "start", topic } : { kind: "next", topic };
}
