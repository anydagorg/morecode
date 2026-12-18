/* The words Today says. */
const DATE = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });

/** "Thursday 17 December": today, as the app writes dates elsewhere. */
export const todayHeading = (now = new Date()): string => DATE.format(now);

const SHORT_DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });
const LONG_DAY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
const WEEKDAY = new Intl.DateTimeFormat("en-GB", { weekday: "long" });

/**
 * The day something was saved, as "your draft from <day> is kept" says it: "today", "yesterday",
 * the weekday within the last week ("Tuesday"), then the date ("12 December"), with its year when
 * that is not this one. Days are the reader's own, from midnight to midnight.
 */
export function savedDay(at: number, now = Date.now()): string {
  const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(now) - midnight(at)) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  const date = new Date(at);
  if (days < 7) return WEEKDAY.format(date);
  return (date.getFullYear() === new Date(now).getFullYear() ? SHORT_DAY : LONG_DAY).format(date);
}
