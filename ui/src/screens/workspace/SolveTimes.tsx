import { useState } from "react";
import type { Schemas } from "../../api/client";
import { formatTime } from "../../solveTimer";
import "./SolveTimes.css";

type SolveTime = Schemas["SolveTime"];

/** The number of newest times shown before "Show all". */
export const NEWEST = 10;

/** "2 Nov": the day, then the month. Another year adds its year. */
const SHORT_DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
/** The whole date for a screen reader: "2 November 2026". */
const LONG_DATE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

const shortDate = (at: number, now = new Date()) => {
  const date = new Date(at);
  const day = SHORT_DATE.format(date);
  return date.getFullYear() === now.getFullYear() ? day : `${day} ${date.getFullYear()}`;
};

/** "18 minutes 8 seconds": how long a time took, for a screen reader. */
export function spokenTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = seconds % 60;
  const parts: string[] = [];
  if (hours) parts.push(`${hours} hour${hours === 1 ? "" : "s"}`);
  if (minutes) parts.push(`${minutes} minute${minutes === 1 ? "" : "s"}`);
  if (rest || parts.length === 0) parts.push(`${rest} second${rest === 1 ? "" : "s"}`);
  return parts.join(" ");
}

const byAge = (a: SolveTime, b: SolveTime) =>
  a.created_at - b.created_at || a.submission - b.submission;

/** The best is the fastest; the server says which, and this agrees with its rule. */
function bestOf(times: readonly SolveTime[]): SolveTime | null {
  return times.reduce<SolveTime | null>(
    (best, one) =>
      best === null ||
      one.seconds < best.seconds ||
      (one.seconds === best.seconds && one.submission < best.submission)
        ? one
        : best,
    null,
  );
}

/** The newest ten, with the best even when it is older than all of them. */
function shown(
  times: readonly SolveTime[],
  best: SolveTime | null,
  all: boolean,
): readonly SolveTime[] {
  if (all || times.length <= NEWEST) return times;
  const newest = times.slice(-NEWEST);
  if (best === null || newest.some((one) => one.submission === best.submission)) return newest;
  return [...newest, best].sort(byAge);
}

function Summary({ times, best }: { times: readonly SolveTime[]; best: SolveTime }) {
  if (times.length === 1) {
    return (
      <p className="mc-solve-summary">
        Solved once with the timer, in <strong>{formatTime(best.seconds)}</strong>.
      </p>
    );
  }
  return (
    <p className="mc-solve-summary">
      Solved {times.length} times with the timer. Your best is{" "}
      <strong>{formatTime(best.seconds)}</strong>.
    </p>
  );
}

export interface SolveTimesProps {
  /** The times and the server's best, or the error that stopped them loading. */
  readonly found: Schemas["SolveTimes"] | "error" | undefined;
}

/** Each accepted Submit's solve time, oldest first, with the best marked. */
export function SolveTimes({ found }: SolveTimesProps) {
  const [all, setAll] = useState(false);
  const times = found !== "error" && found !== undefined ? found.times : [];
  const best = found !== "error" && found !== undefined ? (found.best ?? bestOf(times)) : null;
  const longest = Math.max(1, ...times.map(({ seconds }) => seconds));

  return (
    <section className="mc-solve-times" aria-labelledby="mc-solve-times-heading">
      <h2 id="mc-solve-times-heading">Solve times</h2>
      {found === undefined ? null : found === "error" ? (
        <p className="mc-ws-empty">Solve times could not be loaded.</p>
      ) : times.length === 0 ? (
        <p className="mc-solve-summary">
          No solve time yet. Start the timer before you solve it, and an Accepted submission keeps
          the time.
        </p>
      ) : (
        <>
          {best !== null && <Summary times={times} best={best} />}
          <ul className="mc-solve-list">
            {shown(times, best, all).map((one) => {
              const marked = best?.submission === one.submission;
              const said = [LONG_DATE.format(new Date(one.created_at)), spokenTime(one.seconds)];
              if (marked) said.push("best");
              return (
                <li key={one.submission} className="mc-solve-row">
                  <span className="mc-sr-only">{said.join(", ")}</span>
                  <time
                    className="mc-solve-date"
                    dateTime={new Date(one.created_at).toISOString()}
                    aria-hidden="true"
                  >
                    {shortDate(one.created_at)}
                  </time>
                  <span className="mc-solve-track" aria-hidden="true">
                    <span
                      className={marked ? "mc-solve-bar mc-solve-bar-best" : "mc-solve-bar"}
                      style={{ width: `${(one.seconds / longest) * 100}%` }}
                    />
                  </span>
                  <span className="mc-solve-time" aria-hidden="true">
                    {formatTime(one.seconds)}
                    {marked && <span className="mc-solve-best">best</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          {times.length > NEWEST && (
            <button
              type="button"
              className="mc-button mc-solve-all"
              aria-expanded={all}
              onClick={() => setAll((showing) => !showing)}
            >
              {all ? `Show the newest ${NEWEST}` : `Show all ${times.length}`}
            </button>
          )}
        </>
      )}
    </section>
  );
}
