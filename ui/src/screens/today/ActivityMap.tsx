import type { Schemas } from "../../api/client";
import { type Day, dayWords, levelOf, weekdayName, weeksOf } from "./model";

const LEVELS = [0, 1, 2, 3, 4] as const;
/** Monday, Wednesday and Friday have their name beside their row: all seven would not fit. */
const NAMED = [0, 2, 4];

/**
 * The last year as a map: a column for each week with Monday at the top, each day as strong as what
 * was done in it, and today in a frame. The newest week comes first in the page and is drawn at the
 * right, so that a narrow window drops the oldest ones, whole. It is one picture for a screen
 * reader, with the sums; each day says what it holds to a pointer.
 */
export function ActivityMap({ days, streak }: { days: readonly Day[]; streak: Schemas["Streak"] }) {
  const sum = (key: "solved" | "reviewed" | "read" | "cards" | "quizzes") =>
    days.reduce((all, day) => all + day[key], 0);
  const today = days.at(-1);
  return (
    <section className="mc-today-section" aria-labelledby="mc-today-activity">
      <header className="mc-today-section-head">
        <h2 id="mc-today-activity">Activity</h2>
        {streak.longest > 0 && (
          <span className="mc-today-best">
            Best streak: {streak.longest} {streak.longest === 1 ? "day" : "days"}
          </span>
        )}
      </header>
      <div
        className="mc-map"
        role="img"
        aria-label={`The last year: ${sum("solved")} solved, ${sum("reviewed")} reviewed, ${sum("read")} read, ${sum("cards")} cards, ${sum("quizzes")} quizzes`}
      >
        <div className="mc-map-names">
          {NAMED.map((at) => (
            <span key={at} style={{ gridRow: at + 1 }}>
              {weekdayName(at).slice(0, 3)}
            </span>
          ))}
        </div>
        <div className="mc-map-weeks">
          {weeksOf(days)
            .map((week) => (
              <div key={week.key} className="mc-map-week">
                <span className="mc-map-month">{week.month}</span>
                {week.days.map((day, at) =>
                  day ? (
                    <i
                      key={day.date}
                      className="mc-map-day"
                      data-level={levelOf(day.amount)}
                      data-today={day === today || undefined}
                      title={dayWords(day, day === today)}
                    />
                  ) : (
                    // biome-ignore lint/suspicious/noArrayIndexKey: a place with no day is only its place.
                    <i key={at} className="mc-map-none" />
                  ),
                )}
              </div>
            ))
            .reverse()}
        </div>
      </div>
      <p className="mc-map-key" aria-hidden="true">
        Less
        {LEVELS.map((level) => (
          <i key={level} className="mc-map-day" data-level={level} />
        ))}
        More
      </p>
    </section>
  );
}
