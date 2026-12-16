/*
 * What Home draws from `GET /api/activity`: the heat map's columns, a day's shade, and this week.
 * The server sends the days (oldest first, ending today) and says what each holds; the layout is
 * worked out here from each day's `date`, as `crates/morecode/src/render.rs` does for the CLI.
 */
import type { Schemas } from "../../api/client";

export type ActivityDay = Schemas["Day"];

/** The weeks the strip shows. */
export const WEEKS = 16;

/** Everything done on a day, in any area. */
export const total = (day: ActivityDay): number => day.solved + day.reviewed + day.read;

/** How dark a day is drawn, 0 to 4: nothing, 1, 2, 3 or 4, and 5 or more (the CLI's steps). */
export type Level = 0 | 1 | 2 | 3 | 4;

export function levelOf(count: number): Level {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count === 2) return 2;
  return count <= 4 ? 3 : 4;
}

/** The weekday of a `YYYY-MM-DD` day, Monday being 0. */
export function weekdayOf(date: string): number {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
}

/** A place in the heat map: a day, or none (before the first day, after today). */
export interface Cell {
  readonly key: string;
  readonly day: ActivityDay | null;
}

/**
 * The days as columns of seven, a week to each, Monday at the top. The first column starts with
 * what the first day left of its week, the last ends where today does: a `null` is no day.
 */
export function columns(days: readonly ActivityDay[]): Cell[][] {
  const first = days[0];
  if (!first) return [];
  const cells: (ActivityDay | null)[] = [...Array(weekdayOf(first.date)).fill(null), ...days];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, column) =>
    cells.slice(column * 7, column * 7 + 7).map((day, row) => ({
      key: day?.date ?? `blank-${column}-${row}`,
      day,
    })),
  );
}

/** This week, Monday to Sunday: the days up to today, and no day for those still to come. */
export function thisWeek(days: readonly ActivityDay[]): Cell[] {
  const today = days.at(-1);
  if (!today) return [];
  const sofar = weekdayOf(today.date) + 1;
  const week = days.slice(-sofar);
  const found: (ActivityDay | null)[] = Array(7).fill(null);
  for (const [at, day] of week.entries()) found[sofar - week.length + at] = day;
  return found.map((day, at) => ({ key: day?.date ?? `ahead-${at}`, day }));
}
