import { useCallback } from "react";
import { useParams } from "react-router";
import { unwrap } from "../api/client";
import { useApi } from "../api/context";
import { ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { WikiIndex } from "./wiki/WikiIndex";
import { WikiPage } from "./wiki/WikiPage";
import { WikiTimerBar } from "./wiki/WikiTimer";
import "./problems/problems.css";
import "./workspace/workspace.css";
import "./wiki/wiki.css";

/**
 * `/learn/:slug`: a lesson, which is a wiki page, with the pages of its subject by topic on the
 * left. Learn's list is the way in; this is where the pages are read.
 */
export function Wiki() {
  const { slug = "" } = useParams();
  const api = useApi();
  const load = useCallback(
    async (signal: AbortSignal) => unwrap(await api.client.GET("/api/wiki", { signal })),
    [api],
  );
  const result = useLoad(load);

  if (result.status === "error") {
    return (
      <ErrorState title="Could not load the lessons" error={result.error} onRetry={result.reload} />
    );
  }
  if (result.status === "loading") {
    return (
      <>
        <h1 className="mc-sr-only">Learn</h1>
        <Loading />
      </>
    );
  }
  // The open page's subject; a slug no pack has keeps every page beside the page's error.
  const subject = result.data.find((page) => page.slug === slug)?.subject;
  const pages = subject ? result.data.filter((page) => page.subject === subject) : result.data;
  return (
    <div className="mc-wiki mc-wiki-open">
      <WikiIndex pages={pages} slug={slug} />
      <div className="mc-wiki-main">
        <WikiTimerBar />
        <WikiPage key={slug} slug={slug} />
      </div>
    </div>
  );
}
