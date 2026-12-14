import { useCallback, useEffect, useState } from "react";
import { Navigate, useParams } from "react-router";
import { unwrap } from "../api/client";
import { useApi } from "../api/context";
import { blindSettled } from "../blind";
import { useSolveTimer } from "../shell/SolveTimer";
import { ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { CodePane } from "./workspace/CodePane";
import { draftSaver } from "./workspace/drafts";
import { ResizeHandle } from "./workspace/ResizeHandle";
import { onSolved } from "./workspace/runs";
import { ProblemColumn } from "./workspace/WikiPanel";
import "./problems/problems.css";
import "./workspace/workspace.css";
import "./workspace/wikiPanel.css";
import "./workspace/console.css";

export function Workspace() {
  const { slug } = useParams();
  // The route always has one; the old address without one is sent to the list.
  if (!slug) return <Navigate to="/problems" replace />;
  // Another problem starts afresh: its editor, its tabs and its timer.
  return <ProblemWorkspace key={slug} slug={slug} />;
}

function ProblemWorkspace({ slug }: { slug: string }) {
  const api = useApi();
  const timer = useSolveTimer();
  /** How often a result asked for a hint, which the problem's side then shows. */
  const [hintAsked, setHintAsked] = useState(0);
  /** Its topics were asked for, or the problem was solved; for this visit. */
  const [topicsShown, setTopicsShown] = useState(false);
  const showTopics = useCallback(() => setTopicsShown(true), []);
  // From the first moment: a Submit of an earlier visit may be accepted before the problem is read.
  useEffect(() => onSolved(api, (solved) => solved === slug && setTopicsShown(true)), [api, slug]);
  const load = useCallback(
    async (signal: AbortSignal) => {
      const saver = draftSaver(api, slug);
      // A save still on its way would otherwise be missed by the read of the draft.
      await Promise.all([saver.settled(), blindSettled(api)]);
      const options = { params: { path: { slug } }, signal };
      const [problem, draft] = await Promise.all([
        api.client.GET("/api/problems/{slug}", options).then(unwrap),
        api.client.GET("/api/drafts/{slug}", options).then(unwrap),
      ]);
      return { problem, code: saver.open(draft, problem.starter) };
    },
    [api, slug],
  );
  const result = useLoad(load);
  const title = result.status === "ready" ? result.data.problem.title : undefined;

  // The Wiki screen's paused bar names the problem it is holding.
  useEffect(() => {
    if (title !== undefined) timer.setTitle(slug, title);
  }, [timer, slug, title]);

  if (result.status === "error") {
    return (
      <ErrorState title="Could not open the problem" error={result.error} onRetry={result.reload} />
    );
  }
  if (result.status === "loading") return <Loading />;
  const { problem, code } = result.data;
  return (
    <div className="mc-ws">
      <ProblemColumn
        problem={problem}
        hintAsked={hintAsked}
        topicsHidden={problem.topics_hidden && !topicsShown}
        onShowTopics={showTopics}
      />
      <ResizeHandle
        pane="left"
        label="Resize the problem"
        variable="--ws-split"
        // At 1280 px the header is then on one row, with the timer running.
        initial={44}
        storageKey="morecode.workspace.split"
      />
      <CodePane problem={problem} code={code} onHint={() => setHintAsked((n) => n + 1)} />
    </div>
  );
}
