import { useCallback, useState } from "react";
import { useLocation, useNavigationType, useSearchParams } from "react-router";
import { problemsParams } from "../practice/address";
import { type Filters, parseFilters } from "./filters";

/** Marks the history entries this screen writes. */
const OWN = { filters: true };

/**
 * The filters, kept in the URL hash. The page holds its own copy, because the router applies a navigation as a
 * transition and a text field bound to it would lag behind the keys.
 *
 * The address is read again whenever it is not one this screen wrote: a link, the Back button, or an
 * address typed by hand. A typed one has no key of its own (`default`, as the first entry has), so
 * what is compared is the key and the query together (#335).
 */
export function useUrlFilters(): [Filters, (next: Filters) => void] {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigation = useNavigationType();
  const [filters, setFilters] = useState(() => parseFilters(params));
  const at = `${location.key}${location.search}`;
  const [seen, setSeen] = useState(at);

  if (at !== seen) {
    setSeen(at);
    // What this screen wrote is already shown, and may already be behind what was typed since.
    const own = navigation === "REPLACE" && (location.state as typeof OWN | null)?.filters;
    if (!own) setFilters(parseFilters(params));
  }

  const update = useCallback(
    (next: Filters) => {
      setFilters(next);
      setParams(problemsParams(next), { replace: true, state: OWN });
    },
    [setParams],
  );
  return [filters, update];
}
