import { Route as RouteIcon } from "lucide-react";
import { useCallback } from "react";
import { Link } from "react-router";
import type { Schemas } from "../api/client";
import { unwrap } from "../api/client";
import { useApi } from "../api/context";
import { ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { DIFFICULTIES, type Difficulty } from "./problems/filters";
import "./problems/problems.css";
import { type Recent, RecentSubmissions } from "./progress/RecentSubmissions";
import { TopicsTable } from "./progress/TopicsTable";
import { WeeksChart } from "./progress/WeeksChart";
import "./progress/progress.css";

type Stats = Schemas["Stats"];

/** A solved count and its bar: `18 of 29`. */
function TallyBar({
  label,
  solved,
  total,
  tone,
}: {
  label: string;
  solved: number;
  total: number;
  tone: "success" | "accent";
}) {
  const share = total > 0 ? (solved / total) * 100 : 0;
  return (
    <div className="mc-solved-row">
      <span className={`mc-solved-name mc-difficulty-${label.toLowerCase()}`}>{label}</span>
      <span className="mc-progress-track" aria-hidden="true">
        <span
          className={tone === "success" ? "mc-progress-fill" : "mc-progress-fill mc-rft-fill"}
          style={{ width: `${share}%` }}
        />
      </span>
      <span className="mc-solved-count">
        {solved} of {total}
      </span>
    </div>
  );
}

function Solved({ stats }: { stats: Stats }) {
  return (
    <section className="mc-progress-section mc-solved" aria-labelledby="mc-solved-heading">
      <h2 id="mc-solved-heading">Solved</h2>
      <p className="mc-solved-total">
        <strong>{stats.solved}</strong> <span>of {stats.total} problems</span>
      </p>
      <div className="mc-solved-rows">
        {(Object.keys(DIFFICULTIES) as Difficulty[]).map((difficulty) => (
          <TallyBar
            key={difficulty}
            label={DIFFICULTIES[difficulty]}
            solved={stats.by_difficulty[difficulty].solved}
            total={stats.by_difficulty[difficulty].total}
            tone="success"
          />
        ))}
      </div>
    </section>
  );
}

function EmptyProgress() {
  return (
    <section className="mc-progress-empty" aria-labelledby="mc-progress-empty-heading">
      <h2 id="mc-progress-empty-heading">Progress</h2>
      <p>Nothing solved yet. Your progress will show here.</p>
      <Link className="mc-button mc-progress-empty-link" to="/roadmap">
        <RouteIcon aria-hidden="true" />
        Open the Roadmap
      </Link>
    </section>
  );
}

/**
 * `#/progress`: the stats from `GET /api/stats`, the topics with their links to the Roadmap, and
 * the last ten submissions. The stats and the recent submissions load apart: one failing still
 * shows the other.
 */
export function Progress() {
  const api = useApi();
  const loadStats = useCallback(
    async (signal: AbortSignal) => unwrap(await api.client.GET("/api/stats", { signal })),
    [api],
  );
  const loadRecent = useCallback(
    async (signal: AbortSignal): Promise<Recent> => {
      const submissions = unwrap(
        await api.client.GET("/api/submissions", {
          params: { query: { limit: 10 } },
          signal,
        }),
      );
      // The submission names only a slug; titles come from the list, and a failure leaves slugs.
      const problems = await api.client
        .GET("/api/problems", { signal })
        .then(unwrap)
        .catch(() => []);
      return {
        submissions,
        titles: new Map(problems.map((problem) => [problem.slug, problem.title])),
      };
    },
    [api],
  );
  const loadRoadmapTopics = useCallback(
    async (signal: AbortSignal): Promise<ReadonlySet<string>> => {
      try {
        const roadmaps = unwrap(await api.client.GET("/api/roadmaps", { signal }));
        const first = roadmaps[0];
        if (!first) return new Set<string>();
        const roadmap = unwrap(
          await api.client.GET("/api/roadmaps/{id}", {
            params: { path: { id: first.id } },
            signal,
          }),
        );
        return new Set(roadmap.topics.map((topic) => topic.name));
      } catch {
        return new Set<string>();
      }
    },
    [api],
  );
  const stats = useLoad(loadStats);
  const recent = useLoad(loadRecent);
  const roadmap = useLoad(loadRoadmapTopics);
  const roadmapTopics = roadmap.status === "ready" ? roadmap.data : new Set<string>();

  return (
    <div className="mc-progress">
      <h1 className="mc-sr-only">Progress</h1>
      <div className="mc-progress-inner">
        {stats.status === "loading" && (
          <div className="mc-progress-state">
            <Loading label="Reading your progress…" />
          </div>
        )}
        {stats.status === "error" && (
          <div className="mc-progress-state">
            <ErrorState
              title="Could not load your progress"
              error={stats.error}
              onRetry={stats.reload}
            />
          </div>
        )}
        {stats.status === "ready" &&
          (stats.data.solved === 0 ? (
            <EmptyProgress />
          ) : (
            <div className="mc-progress-loaded">
              <div className="mc-progress-top">
                <Solved stats={stats.data} />
                <section
                  className="mc-progress-section mc-weeks-section"
                  aria-labelledby="mc-weeks-heading"
                >
                  <h2 id="mc-weeks-heading">Last 12 weeks</h2>
                  <WeeksChart weeks={stats.data.weeks} />
                </section>
              </div>
              <TopicsTable topics={stats.data.topics} roadmapTopics={roadmapTopics} />
            </div>
          ))}
        <RecentSubmissions result={recent} onRetry={recent.reload} />
      </div>
    </div>
  );
}
