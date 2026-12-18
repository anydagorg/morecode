import { useEffect, useState } from "react";
import { Navigate } from "react-router";
import { TODAY } from "../addresses";
import { useApi } from "../api/context";
import { readKept, restorePlaces, startedPlaces } from "./keptPlaces";
import { Loading } from "./states";

/** Where the app opens. */
export const START = TODAY;

/**
 * Where the app opens, and the old addresses that lead on to it (`#/home`, where an earlier version
 * opened and a reload of the browser leaves a tab, and `#/progress`): a page that starts at one of
 * them restores the kept places behind it, as `#/` does before it goes on.
 */
export const leadsToStart = (pathname: string): boolean =>
  pathname === START || pathname === "/home" || pathname === "/progress";

/**
 * `#/`, which opens Today (`#/today`). Before it does, the place kept for the Practice tab is read back, so
 * that the tab leads to where you left it (the setting `remember_place` asks for
 * it, and a place that is gone is dropped). With nothing kept it goes at once, and does not wait for
 * the settings. See docs/architecture/ui.md#where-you-left-off.
 */
export function StartPlace() {
  const api = useApi();
  const [nothing] = useState(() => readKept() === null);
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    if (nothing) {
      startedPlaces(api);
      return;
    }
    const controller = new AbortController();
    void restorePlaces(api, controller.signal).then(() => {
      if (!controller.signal.aborted) setRestored(true);
    });
    return () => controller.abort();
  }, [api, nothing]);
  return nothing || restored ? <Navigate to={START} replace /> : <Loading />;
}
