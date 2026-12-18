import { Play } from "lucide-react";
import { useCallback, useEffect } from "react";
import { Link } from "react-router";
import { unwrap } from "../api/client";
import { useApi } from "../api/context";
import { blindSettled, onBlindChange } from "../blind";
import { readReviews } from "../reviews";
import { ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { DueForReview, reviewPath } from "./today/DueTable";
import { started } from "./today/model";
import { Numbers } from "./today/Numbers";
import { PickUp } from "./today/PickUp";
import { ThisWeek } from "./today/ThisWeek";
import { TopicProgress } from "./today/TopicProgress";
import { todayHeading } from "./today/words";
import "./today/today.css";

/** A small state in the place of a part that is loading, or could not be read. */
function Waiting({
  what,
  load,
}: {
  what: string;
  load: { status: "loading" | "ready" | "error"; error?: Error; reload: () => void };
}) {
  return load.status === "error" && load.error ? (
    <ErrorState title={`Could not load ${what}`} error={load.error} onRetry={load.reload} />
  ) : (
    <Loading label={`Loading ${what}…`} />
  );
}

/**
 * `#/today`, where the app opens (docs/design/mvp.md, "Today"): the date, Today and Start review;
 * one line of numbers; the problems due; where the learning path stands; the topics started and
 * this week. The reviews, the path, the activity and the totals load apart, so one failing still
 * shows the rest; all are read each time the screen opens, and the reviews again when the topics are
 * hidden or shown over it (each problem says whether its topics are hidden).
 */
export function Today() {
  const api = useApi();
  // Each problem says whether its topics are hidden: a switch still being saved would be missed.
  const loadReviews = useCallback(
    async (signal: AbortSignal) => {
      await blindSettled(api);
      return readReviews(api, signal);
    },
    [api],
  );
  const loadPath = useCallback(
    async (signal: AbortSignal) => unwrap(await api.client.GET("/api/path", { signal })),
    [api],
  );
  // Monday to today is at most seven days.
  const loadActivity = useCallback(
    async (signal: AbortSignal) =>
      unwrap(await api.client.GET("/api/activity", { params: { query: { weeks: 1 } }, signal })),
    [api],
  );
  const loadTotals = useCallback(
    async (signal: AbortSignal) => unwrap(await api.client.GET("/api/today", { signal })),
    [api],
  );
  const reviews = useLoad(loadReviews);
  const path = useLoad(loadPath);
  const activity = useLoad(loadActivity);
  const totals = useLoad(loadTotals);
  // The quick settings can hide the topics over this screen: the Topic pills follow at once.
  const { refresh: refreshReviews } = reviews;
  useEffect(() => onBlindChange(api, refreshReviews), [api, refreshReviews]);
  const now = new Date();

  const numbers = [reviews, activity, totals];
  const failed = numbers.find((one) => one.status === "error");
  const due = reviews.status === "ready" ? reviews.data.today : [];
  // The server's estimate for what is due is in the review step of GET /api/today.
  const estimate =
    totals.status === "ready"
      ? totals.data.areas
          .flatMap((area) => area.steps)
          .flatMap((step) => (step.kind === "review" ? [step.estimate_seconds] : []))[0]
      : undefined;
  const first = due[0];

  return (
    <div className="mc-page mc-today">
      <div className="mc-page-inner">
        <p className="mc-today-date">{todayHeading(now)}</p>
        <div className="mc-today-title">
          <h1 className="mc-page-title">Today</h1>
          {first && (
            <Link
              className="mc-button mc-button-primary mc-today-start"
              to={reviewPath(first.problem.slug)}
            >
              <Play className="lucide" aria-hidden="true" />
              Start review
            </Link>
          )}
        </div>

        <div className="mc-today-line">
          {reviews.status === "ready" &&
          activity.status === "ready" &&
          totals.status === "ready" ? (
            <Numbers
              streak={activity.data.streak}
              reviews={reviews.data}
              solved={totals.data.areas.reduce((all, area) => all + area.solved, 0)}
              total={totals.data.areas.reduce((all, area) => all + area.total, 0)}
            />
          ) : (
            <Waiting what="your numbers" load={failed ?? reviews} />
          )}
        </div>

        {reviews.status === "ready" ? (
          <DueForReview due={reviews.data.today} estimateSeconds={estimate} />
        ) : (
          <Waiting what="the problems due" load={reviews} />
        )}

        {path.status === "ready" ? (
          <PickUp path={path.data} />
        ) : (
          <Waiting what="your path" load={path} />
        )}

        <div className="mc-today-columns">
          {path.status === "ready" ? (
            <TopicProgress
              topics={started(
                path.data,
                // Without the reviews, the topics keep the path's order.
                reviews.status === "ready" ? reviews.data : { today: [], coming: [], mastered: [] },
              )}
            />
          ) : null}
          {activity.status === "ready" ? (
            <ThisWeek days={activity.data.days} streak={activity.data.streak} />
          ) : (
            <Waiting what="this week" load={activity} />
          )}
        </div>
      </div>
    </div>
  );
}
