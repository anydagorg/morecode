/*
 * The old addresses, which every link and bookmark of an earlier version may still hold, go where
 * the thing is now. Each one `replace`s its own history entry, so Back never bounces through it,
 * and keeps the query it was given (docs/architecture/ui.md, "Practice").
 *
 *   #/problems?…            → #/practice?…
 *   #/problems/<slug>?…     → #/practice/<slug>?…
 *   #/roadmap/<id>?topic=…  → #/practice?view=roadmap&roadmap=<id>&topic=…
 *   #/workspace/<slug>?…    → #/practice/<slug>?…
 */
import { Navigate, useLocation, useParams } from "react-router";
import { PRACTICE, practiceAddress } from "./address";

const slugPath = (slug: string | undefined) =>
  slug ? `${PRACTICE}/${encodeURIComponent(slug)}` : PRACTICE;

/** `#/problems`, `#/problems/<slug>` and `#/workspace/<slug>?`: the same path under Practice. */
export function ProblemsRedirect() {
  const { slug } = useParams();
  const { search } = useLocation();
  return <Navigate to={{ pathname: slugPath(slug), search }} replace />;
}

/**
 * `#/roadmap/<id>?…`: the roadmap view, with the roadmap named when the address named one (the
 * first roadmap is the default) and the rest of the query, the topic included, as it was.
 */
export function RoadmapRedirect() {
  const { id } = useParams();
  const { search } = useLocation();
  const params = new URLSearchParams({ view: "roadmap" });
  if (id) params.set("roadmap", id);
  for (const [name, value] of new URLSearchParams(search)) {
    if (name !== "view" && name !== "roadmap") params.append(name, value);
  }
  return <Navigate to={practiceAddress(params)} replace />;
}
