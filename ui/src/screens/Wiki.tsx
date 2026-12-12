import { BookOpen } from "lucide-react";
import { useCallback } from "react";
import { useParams } from "react-router";
import { unwrap } from "../api/client";
import { useApi } from "../api/context";
import { EmptyState, ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { WikiIndex } from "./wiki/WikiIndex";
import { WikiPage } from "./wiki/WikiPage";
import { WikiTimerBar } from "./wiki/WikiTimer";
import "./problems/problems.css";
import "./workspace/workspace.css";
import "./wiki/wiki.css";

/** `/wiki/:slug?`: the pages by topic on the left, the open one on the right. */
export function Wiki() {
  const { slug } = useParams();
  const api = useApi();
  const load = useCallback(
    async (signal: AbortSignal) => unwrap(await api.client.GET("/api/wiki", { signal })),
    [api],
  );
  const result = useLoad(load);

  if (result.status === "error") {
    return (
      <ErrorState title="Could not load the wiki" error={result.error} onRetry={result.reload} />
    );
  }
  if (result.status === "loading") {
    return (
      <>
        <h1 className="mc-sr-only">Wiki</h1>
        <Loading />
      </>
    );
  }
  if (result.data.length === 0 && !slug) {
    return (
      <EmptyState icon={BookOpen} title="Wiki">
        <p>No problem pack has a wiki page to show.</p>
      </EmptyState>
    );
  }
  return (
    <div className={slug ? "mc-wiki mc-wiki-open" : "mc-wiki"}>
      <WikiIndex pages={result.data} />
      <div className="mc-wiki-main">
        {slug && <WikiTimerBar />}
        {slug ? (
          <WikiPage key={slug} slug={slug} />
        ) : (
          <div className="mc-wiki-page">
            <EmptyState icon={BookOpen} title="Wiki">
              <p>Pick a page to read about a topic or a pattern.</p>
            </EmptyState>
          </div>
        )}
      </div>
    </div>
  );
}
