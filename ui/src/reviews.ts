/*
 * The review queue as the screens show it: what the server says of when a solved problem comes back
 * (`GET /api/reviews`), and the words for it. The rules are the server's alone
 * (`docs/architecture/core.md`, "Reviews"); nothing here works out a date.
 */
import { type Api, type Schemas, unwrap } from "./api/client";
import { formatTime } from "./solveTimer";

export type Review = Schemas["Review"];
export type Reviews = Schemas["Reviews"];

/** What is due today (at most five, in order) and every other date, soonest first. */
export async function readReviews(api: Api, signal?: AbortSignal): Promise<Reviews> {
  return unwrap(await api.client.GET("/api/reviews", { signal: signal ?? null }));
}

export async function readReview(api: Api, slug: string, signal?: AbortSignal): Promise<Review> {
  const options = { params: { path: { slug } }, signal: signal ?? null };
  return unwrap(await api.client.GET("/api/reviews/{slug}", options));
}

/** A review is going on: the problem's day has come and it was started, not yet solved. */
export const reviewing = (review: Review | null | undefined) =>
  review?.state === "due" && review.started_at !== null;

/**
 * Notes that the user opened a hint, the solution or some older code, which may make the solve a
 * struggle: the server decides. A failure is not shown and stops nothing.
 */
export function noteOpened(api: Api, slug: string, body: Schemas["Opened"]): void {
  api.client
    .POST("/api/reviews/{slug}/opened", { params: { path: { slug } }, body })
    .then(unwrap)
    .catch(() => {});
}

const WEEKDAY = new Intl.DateTimeFormat("en-GB", { weekday: "long" });
const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });
const DAY_WITH_YEAR = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** A `YYYY-MM-DD` day of the user's, at its local midnight. */
export function localDay(day: string): Date {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  return new Date(year, month - 1, date);
}

/** "4 January", with the year when it is not this one. */
export function formatDay(day: string, now = new Date()): string {
  const date = localDay(day);
  return (date.getFullYear() === now.getFullYear() ? DAY : DAY_WITH_YEAR).format(date);
}

/** How soon a day is, as a list says it: "2 days late", "Today", "Tomorrow", "Thursday", "4 January". */
export function dayLabel(days: number, day: string, now = new Date()): string {
  if (days < 0) return `${-days} ${-days === 1 ? "day" : "days"} late`;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 7) return WEEKDAY.format(localDay(day));
  return formatDay(day, now);
}

/** Whole calendar days, where the user is, from `at` to `now`. */
export function daysAgo(at: number, now = new Date()): number {
  const midnight = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((midnight(now).getTime() - midnight(new Date(at)).getTime()) / 86_400_000);
}

/** "Solved 7 days ago in 18:40.", without the time when there was none. */
export function solvedLine(review: Review, now = new Date()): string {
  if (review.solved_at === null) return "";
  const days = daysAgo(review.solved_at, now);
  const when = days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
  const time = review.solve_time_seconds;
  return `Solved ${when}${time === null ? "" : ` in ${formatTime(time)}`}.`;
}

const MINUTES: Readonly<Record<Schemas["Difficulty"], number>> = {
  easy: 15,
  medium: 30,
  hard: 45,
};

/** Why a solve was a struggle, as the end of a sentence. */
export function struggleReason(struggle: Schemas["Struggle"], review: Review): string {
  switch (struggle) {
    case "solution":
      return "the solution was opened";
    case "hint":
      return "a hint was opened";
    case "older_code":
      return "older code was opened";
    case "failed_submits":
      return "two Submits or more were not accepted";
    case "slow":
      return `it took over ${MINUTES[review.problem.difficulty]} minutes`;
  }
}

/** "a, b and c". */
export function joined(parts: readonly string[]): string {
  if (parts.length < 2) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}
