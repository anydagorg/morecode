/*
 * The old addresses of 0.4.0, which its links and bookmarks may still hold, go where the thing is
 * now (docs/architecture/ui.md, "Addresses"). Each one `replace`s its own history entry, so Back
 * never bounces through it.
 *
 *   #/workspace/<slug>?…    → #/problems/<slug>?…  (#/workspace → #/problems)
 *   #/progress              → #/today
 *
 * `#/` is the start (`shell/StartPlace.tsx`). `#/roadmap…` and `#/wiki…` lead to the learning path
 * (`learn/redirects.tsx`). The nightlies' `#/home` and `#/practice` were never in a release, and
 * lead nowhere now.
 */
import { Navigate, useLocation, useParams } from "react-router";
import { PROBLEMS, TODAY } from "../../addresses";

const slugPath = (slug: string | undefined) =>
  slug ? `${PROBLEMS}/${encodeURIComponent(slug)}` : PROBLEMS;

/** `#/workspace/<slug>?…`: the problem, with its set or origin. */
export function ProblemRedirect() {
  const { slug } = useParams();
  const { search } = useLocation();
  return <Navigate to={{ pathname: slugPath(slug), search }} replace />;
}

/** `#/progress`: Today. */
export function TodayRedirect() {
  return <Navigate to={TODAY} replace />;
}
