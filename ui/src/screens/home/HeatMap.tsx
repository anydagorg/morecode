import type { ActivityDay } from "./calendar";
import { columns, levelOf, total } from "./calendar";
import { dayName, plural } from "./words";

const LEVELS = [0, 1, 2, 3, 4] as const;

/** What a day holds, for the tooltip of its square. */
export function dayTitle(day: ActivityDay): string {
  const parts = [
    day.solved > 0 && `${day.solved} solved`,
    day.reviewed > 0 && `${day.reviewed} reviewed`,
    day.read > 0 && `${day.read} read`,
  ].filter(Boolean);
  return `${dayName(day.date)}: ${parts.length > 0 ? parts.join(", ") : "nothing"}`;
}

/**
 * The last weeks as squares, a column for each week with Monday at the top, each as dark as what
 * was done that day (solves, reviews and lessons together). It is one picture for a screen reader,
 * with the sums; each square says its day to a pointer.
 */
export function HeatMap({ days }: { days: readonly ActivityDay[] }) {
  const sum = (key: "solved" | "reviewed" | "read") => days.reduce((all, day) => all + day[key], 0);
  const weeks = Math.round(days.length / 7);
  return (
    <div
      className="mc-heat"
      role="img"
      aria-label={`The last ${plural(weeks, "week")}: ${sum("solved")} solved, ${sum("reviewed")} reviewed, ${sum("read")} read`}
    >
      {columns(days).map((column) => (
        <span className="mc-heat-column" key={column[0]?.key}>
          {column.map(({ key, day }) =>
            day ? (
              <i
                key={key}
                className={`mc-heat-cell mc-heat-${levelOf(total(day))}`}
                title={dayTitle(day)}
              />
            ) : (
              <i key={key} className="mc-heat-cell mc-heat-none" />
            ),
          )}
        </span>
      ))}
    </div>
  );
}

/** "Less ▪▪▪▪▪ More". */
export function HeatKey() {
  return (
    <span className="mc-heat-key" aria-hidden="true">
      Less
      {LEVELS.map((level) => (
        <i key={level} className={`mc-heat-swatch mc-heat-${level}`} />
      ))}
      More
    </span>
  );
}
