/*
 * Where a problem was opened from, kept in its address as a plain query string, so that it survives
 * a reload and a move of the screens: `?from=roadmap&roadmap=<id>&topic=<name>[&in=<set id>]`, `?from=wiki&page=<slug>`,
 * `?from=progress` and `?from=review`. A set is the older origin and has its own `?set=`; with both,
 * the set wins. A roadmap's topic opened within a set says which in `in`, not `set`, which would be
 * the older origin; an address without it counts every problem. This file is the one place that writes and reads them. See
 * docs/architecture/ui.md#a-problem.
 */

export type Origin =
  | {
      readonly from: "roadmap";
      readonly roadmap: string;
      readonly topic: string;
      /** The set the roadmap was counted within; absent for All problems. */
      readonly set?: string;
    }
  | { readonly from: "wiki"; readonly page: string }
  | { readonly from: "progress" }
  | { readonly from: "review" };

/** The origin's query, without the `?`. */
export function originQuery(origin: Origin): string {
  const params = new URLSearchParams({ from: origin.from });
  if (origin.from === "roadmap") {
    params.set("roadmap", origin.roadmap);
    params.set("topic", origin.topic);
    if (origin.set) params.set("in", origin.set);
  } else if (origin.from === "wiki") {
    params.set("page", origin.page);
  }
  return params.toString();
}

/** The origin a query names; null for none, an unknown one, or one that lacks what it needs. */
export function readOrigin(query: URLSearchParams): Origin | null {
  switch (query.get("from")) {
    case "roadmap": {
      const roadmap = query.get("roadmap");
      const topic = query.get("topic");
      const set = query.get("in");
      return roadmap && topic ? { from: "roadmap", roadmap, topic, ...(set && { set }) } : null;
    }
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
