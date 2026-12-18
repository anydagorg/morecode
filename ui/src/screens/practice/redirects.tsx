/*
 * The old addresses, which every link and bookmark of an earlier version may still hold, go where
 * the thing is now (docs/architecture/ui.md, "Addresses"). Each one `replace`s its own history
 * entry, so Back never bounces through it.
 *
 *   #/home?…                → #/today
 *   #/practice?…            → #/problems?…, without the List | Roadmap switch's `view` and `roadmap`
 *   #/practice/<slug>?…     → #/problems/<slug>?…
 *   #/workspace/<slug>?…    → #/problems/<slug>?…  (#/workspace → #/problems)
 *   #/progress              → #/today
 *   #/roadmap/<id>?…        → #/learn
 *
 * `#/` is the start (`shell/StartPlace.tsx`), and `#/problems…` and `#/wiki/<slug>` are addresses of
 * their own still.
 */
import { Navigate, useLocation, useParams } from "react-router";
import { LEARN, PROBLEMS, TODAY } from "../../addresses";
import { withoutView } from "./address";

const slugPath = (slug: string | undefined) =>
  slug ? `${PROBLEMS}/${encodeURIComponent(slug)}` : PROBLEMS;

const query = (params: URLSearchParams) => {
  const text = params.toString();
  return text ? `?${text}` : "";
};

/** `#/practice?…`: the list, its set and filters kept, the view and the roadmap dropped. */
export function PracticeRedirect() {
  const { search } = useLocation();
  return <Navigate to={{ pathname: PROBLEMS, search: query(withoutView(search)) }} replace />;
}

/** `#/practice/<slug>?…` and `#/workspace/<slug>?…`: the problem, with its set or origin. */
export function ProblemRedirect() {
  const { slug } = useParams();
  const { search } = useLocation();
  return <Navigate to={{ pathname: slugPath(slug), search }} replace />;
}

/** `#/home` and `#/progress`: Today. */
export function TodayRedirect() {
  return <Navigate to={TODAY} replace />;
}

/** `#/roadmap/<id>?…`: the learning path, which the Roadmap graph made way for. */
export function RoadmapRedirect() {
  return <Navigate to={LEARN} replace />;
}
