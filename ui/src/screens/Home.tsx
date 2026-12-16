import { House } from "lucide-react";
import { useCallback } from "react";
import { unwrap } from "../api/client";
import { useApi } from "../api/context";
import { ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { AreaCard } from "./home/AreaCard";
import { total, WEEKS } from "./home/calendar";
import { HeatKey, HeatMap } from "./home/HeatMap";
import { Streak } from "./home/Streak";
import { ThisWeek } from "./home/ThisWeek";
import { greeting, todayHeading } from "./home/words";
import "./home/home.css";

/**
 * `#/home`, where the app opens: the last 16 weeks with the streak, then a card for each area with
 * today's steps in order. The activity and the steps load apart, so one failing still shows the
 * other. Both are read each time the screen is opened, as no event announces a change.
 */
export function Home() {
  const api = useApi();
  const loadToday = useCallback(
    async (signal: AbortSignal) => unwrap(await api.client.GET("/api/today", { signal })),
    [api],
  );
  const loadActivity = useCallback(
    async (signal: AbortSignal) =>
      unwrap(
        await api.client.GET("/api/activity", { params: { query: { weeks: WEEKS } }, signal }),
      ),
    [api],
  );
  const today = useLoad(loadToday);
  const activity = useLoad(loadActivity);
  const now = new Date();

  return (
    <div className="mc-home">
      <div className="mc-home-inner">
        <h1 className="mc-sr-only">Home</h1>
        <p className="mc-home-day">
          <span className="mc-home-date">{todayHeading(now)}</span>
          <span className="mc-home-greeting">{greeting(now)}</span>
        </p>

        <section className="mc-home-strip" aria-label="Your last 16 weeks">
          {activity.status === "loading" && <Loading label="Loading your activity…" />}
          {activity.status === "error" && (
            <ErrorState
              title="Could not load your activity"
              error={activity.error}
              onRetry={activity.reload}
            />
          )}
          {activity.status === "ready" && (
            <>
              <div className="mc-home-map">
                <span className="mc-home-k">Your last {WEEKS} weeks, every area</span>
                <HeatMap days={activity.data.days} />
                <HeatKey />
              </div>
              <Streak
                streak={activity.data.streak}
                first={
                  activity.data.streak.longest === 0 &&
                  activity.data.days.every((d) => total(d) === 0)
                }
              />
              <p className="mc-home-rule">
                A day counts when you solve a problem, do a review or read a lesson, in any area.
              </p>
            </>
          )}
        </section>

        <div className="mc-home-cards">
          <div className="mc-home-areas">
            {today.status === "loading" && <Loading label="Loading today's steps…" />}
            {today.status === "error" && (
              <ErrorState
                title="Could not load today's steps"
                error={today.error}
                onRetry={today.reload}
              />
            )}
            {today.status === "ready" &&
              (today.data.areas.length === 0 ? (
                <section className="mc-home-card mc-home-empty">
                  <House className="lucide" aria-hidden="true" />
                  <p>No problem pack has a problem to show.</p>
                </section>
              ) : (
                today.data.areas.map((area) => <AreaCard key={area.id} area={area} />)
              ))}
          </div>
          <div className="mc-home-aside">
            {activity.status === "ready" && <ThisWeek days={activity.data.days} />}
            <section className="mc-home-card mc-home-more" aria-labelledby="mc-home-more-heading">
              <h2 id="mc-home-more-heading">More areas</h2>
              <p>System design gets a card of its own here once it ships.</p>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
