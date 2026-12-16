import { useEffect, useState } from "react";
import { Navigate } from "react-router";
import { useApi } from "../api/context";
import { placeToOpen, readKept, startedPlaces } from "./keptPlaces";
import { Loading } from "./states";

/**
 * `#/`, what the app opens on: where you left off when the setting asks for it and the place is
 * still there, and the problem list otherwise. With nothing kept it goes to the list at once, and
 * does not wait for the settings. See docs/architecture/ui.md#where-you-left-off.
 */
export function StartPlace() {
  const api = useApi();
  const [nothing] = useState(() => readKept() === null);
  const [to, setTo] = useState<string>();
  useEffect(() => {
    if (nothing) {
      startedPlaces(api);
      return;
    }
    const controller = new AbortController();
    void placeToOpen(api, controller.signal).then((address) => {
      if (!controller.signal.aborted) setTo(address);
    });
    return () => controller.abort();
  }, [api, nothing]);
  if (nothing) return <Navigate to="/problems" replace />;
  return to === undefined ? <Loading /> : <Navigate to={to} replace />;
}
