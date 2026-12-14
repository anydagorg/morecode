/*
 * The last 12 weeks: the quiet scale, the labels, and what one week says. Pure functions, apart
 * from the screen, so the scale and the words can be tested on their own.
 */
import type { Schemas } from "../../api/client";

export interface WeekScale {
  /** The top line: a whole number at or above the highest week. */
  readonly top: number;
  /** From 0 to the top, at most three lines, all whole numbers. */
  readonly ticks: readonly number[];
}

/**
 * A quiet scale from 0 for the highest week's bars: at most three lines (0, half when it is whole,
 * the top), in whole numbers, where the top fits the highest week. 10 gives 0, 5, 10; 40 gives
 * 0, 25, 50; an empty chart gives just 0.
 */
export function weekScale(highest: number): WeekScale {
  if (!Number.isFinite(highest) || highest <= 0) return { top: 0, ticks: [0] };
  const magnitude = 10 ** Math.floor(Math.log10(highest));
  let top = 0;
  for (const factor of [1, 2, 5, 10]) {
    const value = factor * magnitude;
    if (value >= highest) {
      top = Math.round(value);
      break;
    }
  }
  if (top === 0) top = Math.ceil(highest);
  const ticks = [0];
  if (top % 2 === 0 && top / 2 > 0 && top / 2 < top) ticks.push(top / 2);
  ticks.push(top);
  return { top, ticks };
}

function dateOf(start: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(start);
  if (!match) return null;
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return Number.isNaN(date.getTime()) ? null : date;
}

const LONG_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** `2026-10-26` as `26 October`. */
export function weekName(start: string): string {
  const date = dateOf(start);
  if (!date) return start;
  return `${date.getUTCDate()} ${LONG_MONTHS[date.getUTCMonth()]}`;
}

/** `2026-09-28` as `28 Sep`. */
export function weekShort(start: string): string {
  const date = dateOf(start);
  if (!date) return start;
  return `${date.getUTCDate()} ${SHORT_MONTHS[date.getUTCMonth()]}`;
}

/** What pointing at, or focusing, a week says: `Week of 26 October: 4 new, 2 reviewed`. */
export function weekText(week: Schemas["StatsWeek"]): string {
  return `Week of ${weekName(week.start)}: ${week.new} new, ${week.reviewed} reviewed`;
}
