/*
 * Where a card session or a quiz was opened from, when its address says so: a plain query string,
 * as a problem's origin is (`screens/problems/origin.ts`; `screens/cards/origin.ts` writes them):
 * `?from=cards` for Cards & quizzes, `?from=review` for Review and `?from=wiki&page=<part slug>` for a
 * lesson's part, after `?all=1` when that is there too. It names the screen's back and says where
 * the back goes; without one the back follows where the user came from (`back.ts`).
 */

import type { Opened as OpenedFromCards } from "../cards/origin";

/** What Cards & quizzes writes (`cards/origin.ts`), and Review's `?from=review`. */
export type Opened = OpenedFromCards | { readonly from: "review" };

/** The origin a query names; null for none, an unknown one, or one that lacks what it needs. */
export function readOpened(query: URLSearchParams): Opened | null {
  switch (query.get("from")) {
    case "cards":
      return { from: "cards" };
    case "review":
      return { from: "review" };
    case "wiki": {
      const page = query.get("page");
      return page ? { from: "wiki", page } : null;
    }
    default:
      return null;
  }
}
