import { Route as RouteIcon } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect } from "react";
import { useParams, useSearchParams } from "react-router";
import { unwrap } from "../api/client";
import { useApi } from "../api/context";
import { onBlindChange, readBlind } from "../blind";
import { EmptyState, ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { Graph } from "./roadmap/Graph";
import { GraphView } from "./roadmap/GraphView";
import { rememberRoadmap, roadmapScroll } from "./roadmap/lastView";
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
      const [roadmap, blind] = await Promise.all([
        api.client
          .GET("/api/roadmaps/{id}", { params: { path: { id: wanted } }, signal })
          .then(unwrap),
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
  // Once for the screen. Without an answer the panel lists no page: the roadmap works without them.
  const loadPages = useCallback(
    async (signal: AbortSignal) => unwrap(await api.client.GET("/api/wiki", { signal })),
    [api],
  );
  const wiki = useLoad(loadPages);

  // Where the roadmap is left, so the Roadmap tab leads back to it. The topic is written once the
  // roadmap is read, as only then is a name in the address known to be a topic.
  const loaded = result.status === "ready" ? result.data : undefined;
  const topicName = loaded?.roadmap.topics.find((one) => one.name === params.get("topic"))?.name;
  const known = loaded !== undefined && loaded !== null;
  useLayoutEffect(() => {
    if (!known) return;
    const { scrollTop, scrollLeft } = roadmapScroll(api, id);
    rememberRoadmap(api, { id, topic: topicName, scrollTop, scrollLeft });
  }, [api, known, id, topicName]);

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
  if (!result.data) {
    return (
      <EmptyState icon={RouteIcon} title="Roadmap">
        <p>No problem pack has a roadmap.</p>
      </EmptyState>
    );
  }
  const { roadmap, blind } = result.data;
  const topic = roadmap.topics.find((one) => one.name === params.get("topic"));
  return (
    <div className="mc-roadmap">
      <h1 className="mc-sr-only">Roadmap</h1>
      <GraphView id={id}>
        <Graph key={roadmap.id} roadmap={roadmap} selected={topic?.name} />
      </GraphView>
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
