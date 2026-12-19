import { Play } from "lucide-react";
import { useCallback, useEffect } from "react";
import { Link } from "react-router";
import { SYSTEM_DESIGN } from "../addresses";
import { unwrap } from "../api/client";
import { useApi } from "../api/context";
import { blindSettled, onBlindChange } from "../blind";
import { readReviews } from "../reviews";
import { ErrorState, Loading } from "../shell/states";
import { useSubjects } from "../shell/subjects";
import { useLoad } from "../shell/useLoad";
import { readPath } from "./learn/path";
import { rowAddress } from "./review/queue";
import { DueForReview } from "./today/DueTable";
import { Numbers } from "./today/Numbers";
import { PickUp } from "./today/PickUp";
import { ThisWeek } from "./today/ThisWeek";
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
 * one line of numbers; the problems due; where the learning path stands (or Start here, on a first
 * start); and this week. The one primary button is Start review while something is due, else Pick
 * up's. The reviews, the path, the activity and the totals load apart, so one failing still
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
  // System design's path, for its Pick up card (S13), once a pack of it is installed.
  const design = useSubjects().some((subject) => subject.id === SYSTEM_DESIGN);
  const loadDesign = useCallback(
    async (signal: AbortSignal) => (design ? readPath(api, signal, SYSTEM_DESIGN) : null),
    [api, design],
  );
  const reviews = useLoad(loadReviews);
  const path = useLoad(loadPath);
  const designPath = useLoad(loadDesign);
  const activity = useLoad(loadActivity);
  const totals = useLoad(loadTotals);
  // The quick settings can hide the topics over this screen: the Topic pills follow at once.
  const { refresh: refreshReviews } = reviews;
  useEffect(() => onBlindChange(api, refreshReviews), [api, refreshReviews]);
  const now = new Date();

  const numbers = [reviews, activity, totals];
  const failed = numbers.find((one) => one.status === "error");
  // Today's queue: the problems due and the decks with cards due, in one (S11).
  const due = reviews.status === "ready" ? reviews.data.queue : [];
  // The server's estimate for what is due is in the review step of GET /api/today.
  const estimate =
    totals.status === "ready"
      ? totals.data.areas
          .flatMap((area) => area.steps)
          .flatMap((step) => (step.kind === "review" ? [step.estimate_seconds] : []))
          .find((seconds) => seconds !== undefined)
      : undefined;
  const cards =
    totals.status === "ready"
      ? {
          known: totals.data.areas.reduce((all, area) => all + area.cards_known, 0),
          total: totals.data.areas.reduce((all, area) => all + area.cards, 0),
        }
      : undefined;
  const first = due[0];

  return (
    <div className="mc-page mc-today">
      <div className="mc-page-inner">
        <p className="mc-today-date">{todayHeading(now)}</p>
        <div className="mc-today-title">
          <h1 className="mc-page-title">Today</h1>
          {first && (
            <Link className="mc-button mc-button-primary mc-today-start" to={rowAddress(first)}>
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
              cards={cards}
            />
          ) : (
            <Waiting what="your numbers" load={failed ?? reviews} />
          )}
        </div>

        {reviews.status === "ready" ? (
          <DueForReview due={reviews.data.queue} estimateSeconds={estimate} />
        ) : (
          <Waiting what="the problems due" load={reviews} />
        )}

        {path.status === "ready" ? (
          <PickUp
            path={path.data}
            design={designPath.status === "ready" ? designPath.data : null}
            primary={first === undefined}
          />
        ) : (
          <Waiting what="your path" load={path} />
        )}

        {activity.status === "ready" ? (
          <ThisWeek days={activity.data.days} streak={activity.data.streak} />
        ) : (
          <Waiting what="this week" load={activity} />
        )}
      </div>
    </div>
  );
}
