import { useCallback, useEffect } from "react";
import { hasProblems } from "../addresses";
import { unwrap } from "../api/client";
import { useApi } from "../api/context";
import { blindSettled, onBlindChange } from "../blind";
import { readReviews } from "../reviews";
import { ErrorState, Loading } from "../shell/states";
import { useSubjects } from "../shell/subjects";
import { useLoad } from "../shell/useLoad";
import { readPath } from "./learn/path";
import { StartReview } from "./review/StartReview";
import { ActivityMap } from "./today/ActivityMap";
import { DueForReview } from "./today/DueTable";
import { YEAR } from "./today/model";
import { Numbers } from "./today/Numbers";
import { PickUp } from "./today/PickUp";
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
 * one line of numbers; the last year's activity; what is due, in a group per subject; and where the
 * learning path stands (or Start here, on a first start). How many are due is in the line of numbers and on
 * the button, and nowhere else (C12). The one primary button is Start review while something is due,
 * else Pick up's. The reviews, the path, the activity and the totals load apart, so one failing still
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
  const loadActivity = useCallback(
    async (signal: AbortSignal) =>
      unwrap(await api.client.GET("/api/activity", { params: { query: { weeks: YEAR } }, signal })),
    [api],
  );
  const loadTotals = useCallback(
    async (signal: AbortSignal) => unwrap(await api.client.GET("/api/today", { signal })),
    [api],
  );
  // The paths of the subjects with no problems, for their Pick up cards (S13), once a pack teaches
  // one. One that cannot be read leaves its own card out.
  const subjects = useSubjects();
  const loadOthers = useCallback(
    async (signal: AbortSignal) => {
      const read = subjects
        .filter((subject) => !hasProblems(subject.id))
        .map(({ id, name }) =>
          readPath(api, signal, id).then(
            (path) => [{ subject: id, name, path }],
            () => [],
          ),
        );
      return (await Promise.all(read)).flat();
    },
    [api, subjects],
  );
  const reviews = useLoad(loadReviews);
  const path = useLoad(loadPath);
  const others = useLoad(loadOthers);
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

  return (
    <div className="mc-page mc-today">
      <div className="mc-page-inner">
        <p className="mc-today-date">{todayHeading(now)}</p>
        <div className="mc-today-title">
          <h1 className="mc-page-title">Today</h1>
          <StartReview queue={due} />
        </div>

        <div className="mc-today-line">
          {reviews.status === "ready" &&
          activity.status === "ready" &&
          totals.status === "ready" ? (
            <Numbers
              streak={activity.data.streak}
              due={due.length}
              estimateSeconds={estimate}
              solved={totals.data.areas.reduce((all, area) => all + area.solved, 0)}
              total={totals.data.areas.reduce((all, area) => all + area.total, 0)}
              cards={cards}
            />
          ) : (
            <Waiting what="your numbers" load={failed ?? reviews} />
          )}
        </div>

        {activity.status === "ready" ? (
          <ActivityMap days={activity.data.days} streak={activity.data.streak} />
        ) : (
          <Waiting what="your activity" load={activity} />
        )}

        {reviews.status === "ready" ? (
          <DueForReview due={due} />
        ) : (
          <Waiting what="the problems due" load={reviews} />
        )}

        {path.status === "ready" ? (
          <PickUp
            path={path.data}
            others={others.status === "ready" ? others.data : undefined}
            primary={due.length === 0}
          />
        ) : (
          <Waiting what="your path" load={path} />
        )}
      </div>
    </div>
  );
}
