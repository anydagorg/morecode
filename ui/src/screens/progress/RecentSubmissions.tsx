import { Link } from "react-router";
import type { Schemas } from "../../api/client";
import type { Load } from "../../shell/useLoad";
import { formatTime } from "../../solveTimer";
import { problemPath } from "../problems/ProblemTable";
import { VERDICTS, verdictClass } from "../workspace/format";

export interface Recent {
  readonly submissions: readonly Schemas["Submission"][];
  readonly titles: ReadonlyMap<string, string>;
}

const SHORT_DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

/** How many midnights there were between two times: 1 is yesterday, however few hours ago. */
function daysBetween(at: number, now: number): number {
  const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);
  return Math.round((midnight(now) - midnight(at)) / 86_400_000);
}

/** `08:05` when the solve carried a time, or nothing. */
function took(seconds: number | null): string {
  return seconds === null ? "" : formatTime(seconds);
}

/** When a submission was recorded, as a person reads it: "2 hours ago", "Yesterday", or a date. */
export function whenSaid(at: number, now = Date.now()): string {
  const seconds = Math.max(0, Math.floor((now - at) / 1000));
  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  const days = daysBetween(at, now);
  if (days === 0) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  const date = new Date(at);
  const day = SHORT_DATE.format(date);
  return date.getFullYear() === new Date(now).getFullYear() ? day : `${day} ${date.getFullYear()}`;
}

/** The last ten Runs and Submits, newest first. A row opens its problem. */
export function RecentSubmissions({
  result,
  onRetry,
}: {
  result: Load<Recent>;
  onRetry: () => void;
}) {
  if (result.status === "ready" && result.data.submissions.length === 0) return null;
  return (
    <section className="mc-progress-section mc-recent" aria-labelledby="mc-recent-heading">
      <h2 id="mc-recent-heading">Recent submissions</h2>
      {result.status === "loading" && (
        <p className="mc-progress-muted" role="status">
          Reading recent submissions…
        </p>
      )}
      {result.status === "error" && (
        <div className="mc-recent-error" role="alert">
          <p>Could not load recent submissions: {result.error.message}</p>
          <button type="button" className="mc-button" onClick={onRetry}>
            Try again
          </button>
        </div>
      )}
      {result.status === "ready" && result.data.submissions.length > 0 && (
        <div className="mc-recent-list">
          {result.data.submissions.slice(0, 10).map((submission) => {
            const title = result.data.titles.get(submission.slug) ?? submission.slug;
            const time = took(submission.solve_time_seconds);
            return (
              <Link
                key={submission.id}
                className="mc-recent-row"
                to={problemPath(submission.slug, { from: "progress" })}
                aria-label={[
                  VERDICTS[submission.verdict],
                  title,
                  time,
                  whenSaid(submission.created_at),
                ]
                  .filter(Boolean)
                  .join(", ")}
              >
                <span className={`mc-recent-verdict ${verdictClass(submission.verdict)}`}>
                  {VERDICTS[submission.verdict]}
                </span>
                <span className="mc-recent-title">{title}</span>
                <span className="mc-recent-time">{time}</span>
                <time
                  className="mc-recent-when"
                  dateTime={new Date(submission.created_at).toISOString()}
                >
                  {whenSaid(submission.created_at)}
                </time>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
