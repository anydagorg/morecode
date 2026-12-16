import { Link } from "react-router";
import { type ActivityDay, type Cell, thisWeek, total } from "./calendar";
import { dayName, plural } from "./words";

/** This week, from the last days of the activity: solved, practice days, and a bar for each day. */
export function ThisWeek({ days }: { days: readonly ActivityDay[] }) {
  const week = thisWeek(days);
  const solved = week.reduce((all, { day }) => all + (day?.solved ?? 0), 0);
  const practice = week.filter(({ day }) => day !== null && total(day) > 0).length;
  const most = Math.max(1, ...week.map(({ day }) => (day ? total(day) : 0)));
  return (
    <section className="mc-home-card mc-home-week" aria-labelledby="mc-home-week-heading">
      <h2 id="mc-home-week-heading" className="mc-home-label">
        This week
      </h2>
      <div className="mc-home-numbers">
        <p className="mc-home-number">
          <b>{solved}</b>
          <span>solved</span>
        </p>
        <p className="mc-home-number">
          <b>{practice}</b>
          <span>{practice === 1 ? "practice day" : "practice days"}</span>
        </p>
      </div>
      <div className="mc-home-bars" role="img" aria-label={weekLabel(week)}>
        {week.map(({ key, day }) => (
          <i
            key={key}
            className="mc-home-bar"
            style={{ height: `${day ? (total(day) / most) * 100 : 0}%` }}
            title={day ? `${dayName(day.date)}: ${plural(total(day), "thing")} done` : undefined}
          />
        ))}
      </div>
      <div className="mc-home-days" aria-hidden="true">
        <span>Mon</span>
        <span>Sun</span>
      </div>
      <div className="mc-home-links">
        <Link to="/progress">See progress</Link>
      </div>
    </section>
  );
}

function weekLabel(week: readonly Cell[]): string {
  const done = week.flatMap(({ day }) =>
    day && total(day) > 0 ? [`${dayName(day.date)}: ${total(day)}`] : [],
  );
  return done.length > 0 ? `Done each day: ${done.join(", ")}` : "Nothing done yet this week";
}
