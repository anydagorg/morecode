import type { Schemas } from "../../api/client";
import { dayWords, weekOf } from "./model";

/** This week, Monday to Sunday: a square for each day, and the best streak there ever was. */
export function ThisWeek({
  days,
  streak,
}: {
  days: readonly Schemas["Day"][];
  streak: Schemas["Streak"];
}) {
  const week = weekOf(days);
  return (
    <section className="mc-today-section" aria-labelledby="mc-today-week">
      <header className="mc-today-section-head">
        <h2 id="mc-today-week">This week</h2>
        {streak.longest > 0 && (
          <span className="mc-today-best">
            Best: {streak.longest} {streak.longest === 1 ? "day" : "days"}
          </span>
        )}
      </header>
      <ul className="mc-today-week" aria-label="This week, day by day">
        {week.map((day, at) => (
          <li
            key={day.key}
            className="mc-today-day"
            data-state={day.isToday ? "today" : day.done ? "done" : day.ahead ? "ahead" : "missed"}
            data-done={day.done}
          >
            <span className="mc-sr-only">{dayWords(day, at)}</span>
            <span className="mc-today-square" aria-hidden="true" />
            <span className="mc-today-letter" aria-hidden="true">
              {day.isToday ? "Today" : day.letter}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
