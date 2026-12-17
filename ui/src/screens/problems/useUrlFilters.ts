import { useCallback, useState } from "react";
import { useLocation, useNavigationType, useSearchParams } from "react-router";
import { practiceParams, readRoadmap, readView } from "../practice/address";
import { type Filters, parseFilters } from "./filters";

/** Marks the history entries this screen writes. */
const OWN = { filters: true };

/**
 * The filters, kept in the URL hash beside the view and the roadmap, which a change of filters
 * leaves as they are. The page holds its own copy, because the router applies a navigation as a
 * transition and a text field bound to it would lag behind the keys.
 */
export function useUrlFilters(): [Filters, (next: Filters) => void] {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigation = useNavigationType();
  const [filters, setFilters] = useState(() => parseFilters(params));
  const [seen, setSeen] = useState(location.key);

  if (location.key !== seen) {
    setSeen(location.key);
    // A link or the Back button changed the URL. What this screen wrote is already shown.
    const own = navigation === "REPLACE" && (location.state as typeof OWN | null)?.filters;
    if (!own) setFilters(parseFilters(params));
  }

  const view = readView(params);
  const roadmap = readRoadmap(params);
  const update = useCallback(
    (next: Filters) => {
      setFilters(next);
      setParams(practiceParams(next, view, roadmap), { replace: true, state: OWN });
    },
    [setParams, view, roadmap],
  );
  return [filters, update];
}
