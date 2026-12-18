/* The words Today says. */
const DATE = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });

/** "Thursday 17 December": today, as the app writes dates elsewhere. */
export const todayHeading = (now = new Date()): string => DATE.format(now);
