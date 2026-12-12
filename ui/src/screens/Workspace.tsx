import { useCallback } from "react";
import { Navigate, useParams } from "react-router";
import { unwrap } from "../api/client";
import { useApi } from "../api/context";
import { ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { CodePane } from "./workspace/CodePane";
import { draftSaver } from "./workspace/drafts";
import { Split } from "./workspace/Split";
import { stopwatch } from "./workspace/Timer";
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
  const load = useCallback(
    async (signal: AbortSignal) => {
      const saver = draftSaver(api, slug);
      // A save still on its way would otherwise be missed by the read of the draft.
      await saver.settled();
      const options = { params: { path: { slug } }, signal };
      const [problem, draft, time] = await Promise.all([
        api.client.GET("/api/problems/{slug}", options).then(unwrap),
        api.client.GET("/api/drafts/{slug}", options).then(unwrap),
        api.client.GET("/api/problems/{slug}/time", options).then(unwrap),
      ]);
      stopwatch(api, slug).stored = time.seconds;
      return { problem, code: saver.open(draft, problem.starter) };
    },
    [api, slug],
  );
  const result = useLoad(load);

  if (result.status === "error") {
    return (
      <ErrorState title="Could not open the problem" error={result.error} onRetry={result.reload} />
    );
  }
  if (result.status === "loading") return <Loading />;
  const { problem, code } = result.data;
  return (
    <Split
      left={<ProblemColumn problem={problem} />}
      right={<CodePane problem={problem} code={code} />}
    />
  );
}
