/* The words Home says: the heading, the streak and each step's detail line. */
import { daysAgo, formatDay, localDay } from "../../reviews";

const TODAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });
const DAY_NAME = TODAY;
const WEEKDAY = new Intl.DateTimeFormat("en-GB", { weekday: "long" });

/** "Tuesday 15 December": today, as the app writes dates elsewhere. */
export const todayHeading = (now = new Date()): string => TODAY.format(now);

/** "Monday 14 December", for a `YYYY-MM-DD` day. */
export const dayName = (date: string): string => DAY_NAME.format(localDay(date));

/** "Good morning", "Good afternoon" or "Good evening", by the hour where the user is. */
export function greeting(now = new Date()): string {
  const hour = now.getHours();
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

export const plural = (count: number, one: string, many = `${one}s`): string =>
  `${count} ${count === 1 ? one : many}`;

/** The streak: its big words, and the line under them. `first` is a start with nothing done yet. */
export function streakWords(
  streak: { current: number; longest: number; today_done: boolean },
  first: boolean,
): { big: string; small: string } {
  const { current, longest, today_done } = streak;
  if (current === 0) {
    return {
      big: first ? "No streak yet" : "No streak now",
      small:
        longest > 0
          ? `Your longest was ${plural(longest, "day")}. Do one thing today to start another.`
          : "Do one thing today to start one.",
    };
  }
  const best =
    current < longest
      ? `, your longest is ${plural(longest, "day")}`
      : current > 1
        ? ", your longest yet"
        : "";
  return {
    big: plural(current, "day"),
    small: `streak${best}. ${today_done ? "Done for today." : "One more today keeps it."}`,
  };
}

/** About how long: "~10 min", at least one minute. */
export const about = (seconds: number): string => `~${Math.max(1, Math.ceil(seconds / 60))} min`;

/** When a draft was saved, as it reads in "your draft from Sunday is kept". */
export function draftDay(at: number, now = new Date()): string {
  const days = daysAgo(at, now);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  const date = new Date(at);
  if (days < 7) return WEEKDAY.format(date);
  const pad = (n: number) => String(n).padStart(2, "0");
  return formatDay(`${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`, now);
}
