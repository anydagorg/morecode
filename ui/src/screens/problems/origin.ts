/*
 * Where a problem was opened from, kept in its address as a plain query string, so that it survives
 * a reload and a move of the screens: `?from=wiki&page=<slug>`, `?from=progress` and `?from=review`.
 * A set is the older origin and has its own `?set=`; with both, the set wins. An older version also
 * wrote `?from=roadmap&…` for a Roadmap topic; with the Roadmap gone it is no origin, and the problem
 * opens as one from elsewhere. This file is the one place that writes and reads them. See
 * docs/architecture/ui.md#a-problem.
 */

export type Origin =
  | { readonly from: "wiki"; readonly page: string }
  | { readonly from: "progress" }
  | { readonly from: "review" };

/** The origin's query, without the `?`. */
export function originQuery(origin: Origin): string {
  const params = new URLSearchParams({ from: origin.from });
  if (origin.from === "wiki") {
    params.set("page", origin.page);
  }
  return params.toString();
}

/** The origin a query names; null for none, an unknown one, or one that lacks what it needs. */
export function readOrigin(query: URLSearchParams): Origin | null {
  switch (query.get("from")) {
    case "wiki": {
      const page = query.get("page");
      return page ? { from: "wiki", page } : null;
    }
    case "progress":
      return { from: "progress" };
    case "review":
      return { from: "review" };
    default:
      return null;
  }
}
