import { Route as RouteIcon } from "lucide-react";
import { useCallback, useEffect } from "react";
import { unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import { onBlindChange, readBlind } from "../../blind";
import { EmptyState, ErrorState, Loading } from "../../shell/states";
import { useLoad } from "../../shell/useLoad";
import { Graph } from "../roadmap/Graph";
import { GraphView } from "../roadmap/GraphView";
import { TopicPanel } from "../roadmap/TopicPanel";
import "../roadmap/roadmap.css";
import type { OpenProblem } from "./OpenProblem";

/**
 * The Roadmap view of Practice: the graph of the roadmap `id` (none is the first) with the topic
 * `topic` selected, and its panel. The roadmap counts within the chosen `set` (empty is All
 * problems), which the server does; the filters the View shares with the List (difficulty, starred,
 * status, search) only dim a topic they leave empty and narrow its panel, so they are told by
 * `passing`, the slugs they let through, or null while those are not known. It is read each time the
 * view is opened, as nothing announces a change of progress.
 */
export function RoadmapView({
  id,
  topic: selected,
  set,
  passing,
  open,
}: {
  id: string | undefined;
  topic: string | undefined;
  set: string;
  passing: ReadonlySet<string> | null;
  /** Practice's open problem, for the panel to mark and offer. */
  open?: OpenProblem | undefined;
}) {
  const api = useApi();

  const load = useCallback(
    async (signal: AbortSignal) => {
      const wanted = id ?? unwrap(await api.client.GET("/api/roadmaps", { signal }))[0]?.id;
      if (wanted === undefined) return null;
      const [roadmap, blind] = await Promise.all([
        api.client
          .GET("/api/roadmaps/{id}", {
            params: { path: { id: wanted }, query: set ? { set } : {} },
            signal,
          })
          .then(unwrap),
        // Only for a link: the roadmap opens without an answer.
        readBlind(api, signal).catch(() => false),
      ]);
      return { roadmap, blind };
    },
    [api, id, set],
  );
  const result = useLoad(load);
  const { refresh } = result;
  useEffect(() => onBlindChange(api, refresh), [api, refresh]);
  // Once for the view. Without an answer the panel lists no page: the roadmap works without them.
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
  if (result.status === "loading") return <Loading />;
  if (!result.data) {
    return (
      <EmptyState icon={RouteIcon} title="Roadmap">
        <p>No problem pack has a roadmap.</p>
      </EmptyState>
    );
  }
  const { roadmap, blind } = result.data;
  const topic = roadmap.topics.find((one) => one.name === selected);
  return (
    <div className="mc-roadmap">
      <GraphView id={id}>
        <Graph key={roadmap.id} roadmap={roadmap} selected={topic?.name} passing={passing} />
      </GraphView>
      {/* A new topic starts at the top of its list. */}
      <TopicPanel
        key={topic?.name}
        roadmap={roadmap}
        topic={topic}
        pages={wiki.status === "ready" ? wiki.data : []}
        topicsHidden={blind}
        passing={passing}
        open={open}
      />
    </div>
  );
}
