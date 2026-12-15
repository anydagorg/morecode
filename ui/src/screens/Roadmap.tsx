import { useCallback, useEffect } from "react";
import { Navigate, useLocation, useParams, useSearchParams } from "react-router";
import { unwrap } from "../api/client";
import { useApi } from "../api/context";
import { onBlindChange, readBlind } from "../blind";
import { ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { learnPath } from "./learn/paths";
import { Graph } from "./roadmap/Graph";
import { TopicPanel } from "./roadmap/TopicPanel";
import "./problems/problems.css";
import "./roadmap/roadmap.css";

/**
 * A roadmap's graph and the selected topic's panel, as Learn's Roadmap view shows them
 * (`?view=roadmap&topic=<name>`). It is read each time it is shown, as nothing announces a change of
 * progress.
 */
export function RoadmapView({ id, subject }: { id: string; subject: string }) {
  const api = useApi();
  const [params] = useSearchParams();

  const load = useCallback(
    async (signal: AbortSignal) => {
      const [roadmap, blind] = await Promise.all([
        api.client.GET("/api/roadmaps/{id}", { params: { path: { id } }, signal }).then(unwrap),
        // Only for a link: the roadmap opens without an answer.
        readBlind(api, signal).catch(() => false),
      ]);
      return { roadmap, blind };
    },
    [api, id],
  );
  const result = useLoad(load);
  const { refresh } = result;
  useEffect(() => onBlindChange(api, refresh), [api, refresh]);
  // Once for the view. Without an answer the panel lists no page: the roadmap works without them.
  const loadPages = useCallback(
    async (signal: AbortSignal) =>
      unwrap(await api.client.GET("/api/wiki", { params: { query: { subject } }, signal })),
    [api, subject],
  );
  const wiki = useLoad(loadPages);

  if (result.status === "error") {
    return (
      <ErrorState title="Could not load the roadmap" error={result.error} onRetry={result.reload} />
    );
  }
  if (result.status === "loading") return <Loading />;
  const { roadmap, blind } = result.data;
  const topic = roadmap.topics.find((one) => one.name === params.get("topic"));
  return (
    <div className="mc-roadmap">
      <div className="mc-graph-view">
        <Graph key={roadmap.id} roadmap={roadmap} selected={topic?.name} />
      </div>
      {/* A new topic starts at the top of its list. */}
      <TopicPanel
        key={topic?.name}
        roadmap={roadmap}
        topic={topic}
        pages={wiki.status === "ready" ? wiki.data : []}
        topicsHidden={blind}
      />
    </div>
  );
}

/** The old `#/roadmap/<id>?topic=<name>`: Learn's Roadmap view of the same roadmap and topic. */
export function RoadmapRedirect() {
  const { id } = useParams();
  const topic = new URLSearchParams(useLocation().search).get("topic") ?? undefined;
  return <Navigate to={learnPath({ view: "roadmap", roadmap: id, topic })} replace />;
}
