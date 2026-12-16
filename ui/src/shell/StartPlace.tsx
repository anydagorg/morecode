import { useEffect, useState } from "react";
import { Navigate } from "react-router";
import { useApi } from "../api/context";
import { readKept, restorePlaces, startedPlaces } from "./keptPlaces";
import { Loading } from "./states";

/** Where the app opens. */
export const START = "/home";

/**
 * `#/`, which opens Home. Before it does, the places kept for the Problems and Roadmap tabs are
 * read back, so that each tab leads to where you left it (the setting `remember_place` asks for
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
