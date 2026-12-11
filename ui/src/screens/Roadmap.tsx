import { Route as RouteIcon } from "lucide-react";
import { useCallback } from "react";
import { useParams, useSearchParams } from "react-router";
import { unwrap } from "../api/client";
import { useApi } from "../api/context";
import { EmptyState, ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { Graph } from "./roadmap/Graph";
import { TopicPanel } from "./roadmap/TopicPanel";
import "./problems/problems.css";
import "./roadmap/roadmap.css";

/**
 * `#/roadmap/<id>?topic=<name>`; without an id, the first roadmap. It is read each time the screen
 * is opened, as nothing announces a change of progress.
 */
export function Roadmap() {
  const api = useApi();
  const { id } = useParams();
  const [params] = useSearchParams();

  const load = useCallback(
    async (signal: AbortSignal) => {
      const wanted = id ?? unwrap(await api.client.GET("/api/roadmaps", { signal }))[0]?.id;
      if (wanted === undefined) return null;
      return unwrap(
        await api.client.GET("/api/roadmaps/{id}", { params: { path: { id: wanted } }, signal }),
      );
    },
    [api, id],
  );
  const result = useLoad(load);
  // Once for the screen. Without an answer the panel lists no page: the roadmap works without them.
  const loadPages = useCallback(
    async (signal: AbortSignal) => unwrap(await api.client.GET("/api/wiki", { signal })),
    [api],
  );
  const wiki = useLoad(loadPages);

  if (result.status === "error") {
    return (
      <ErrorState title="Could not load the roadmap" error={result.error} onRetry={result.reload} />
    );
  }
  if (result.status === "loading") {
    return (
      <>
        <h1 className="mc-sr-only">Roadmap</h1>
        <Loading />
      </>
    );
  }
  const roadmap = result.data;
  if (!roadmap) {
    return (
      <EmptyState icon={RouteIcon} title="Roadmap">
        <p>No problem pack has a roadmap.</p>
      </EmptyState>
    );
  }
  const topic = roadmap.topics.find((one) => one.name === params.get("topic"));
  return (
    <div className="mc-roadmap">
      <h1 className="mc-sr-only">Roadmap</h1>
      <div className="mc-graph-view">
        <Graph key={roadmap.id} roadmap={roadmap} selected={topic?.name} />
      </div>
      {/* A new topic starts at the top of its list. */}
      <TopicPanel
        key={topic?.name}
        roadmap={roadmap}
        topic={topic}
        pages={wiki.status === "ready" ? wiki.data : []}
      />
    </div>
  );
}
