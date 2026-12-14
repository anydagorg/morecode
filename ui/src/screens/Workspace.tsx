import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router";
import { unwrap } from "../api/client";
import { useApi } from "../api/context";
import { useSolveTimer } from "../shell/SolveTimer";
import { ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { forgetProblem, namedProblem, visitedProblems } from "./problems/lastOpened";
import { problemPath } from "./problems/ProblemTable";
import { CodePane } from "./workspace/CodePane";
import { draftSaver } from "./workspace/drafts";
import { placeOf } from "./workspace/place";
import { ResizeHandle } from "./workspace/ResizeHandle";
import type { RestoreRequest } from "./workspace/RestoreBar";
import { restoreScroll } from "./workspace/restoreScroll";
import { useProblemSetNav } from "./workspace/setNavigation";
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
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const query = new URLSearchParams(search);
  const setParam = query.has("set") ? (query.get("set") ?? "") : null;
  const { nav, refresh: refreshSet } = useProblemSetNav(api, slug, setParam);
  const go = useCallback(
    (nextSlug: string) => {
      // The draft goes out before the next problem opens; the saver keeps it in memory too.
      void draftSaver(api, slug).flush();
      void navigate(problemPath(nextSlug, setParam ?? ""));
    },
    [api, slug, setParam, navigate],
  );
  /** How often a result asked for a hint, which the problem's side then shows. */
  const [hintAsked, setHintAsked] = useState(0);
  /** The submission whose code was asked back, for the editor's side. */
  const [restore, setRestore] = useState<RestoreRequest>();
  const restoreCode = useCallback(
    (code: string, createdAt: number) =>
      setRestore((last) => ({ code, createdAt, at: (last?.at ?? 0) + 1 })),
    [],
  );
  const load = useCallback(
    async (signal: AbortSignal) => {
      const saver = draftSaver(api, slug);
      // A save still on its way would otherwise be missed by the read of the draft.
      await saver.settled();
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

  // The Wiki screen's paused bar and the Problems tab name the problem they lead back to.
  useEffect(() => {
    if (title === undefined) return;
    timer.setTitle(slug, title);
    // Again here: one that failed and then loaded was forgotten in between.
    visitedProblems(api, pathname, search);
    namedProblem(api, slug, title);
  }, [api, timer, slug, title, pathname, search]);

  // One that cannot be opened is not led back to.
  const failed = result.status === "error";
  useEffect(() => {
    if (failed) forgetProblem(api, slug);
  }, [api, slug, failed]);

  // In one column the whole screen scrolls, so where it was is kept too.
  const view = useRef<HTMLDivElement>(null);
  const ready = result.status === "ready";
  useLayoutEffect(() => {
    const screen = view.current?.closest(".mc-main");
    if (!ready || !screen) return;
    const place = placeOf(api, slug);
    const stop = restoreScroll(screen, place.scroll.screen ?? 0);
    const scrolled = () => {
      place.scroll.screen = screen.scrollTop;
    };
    screen.addEventListener("scroll", scrolled, { passive: true });
    return () => {
      stop();
      screen.removeEventListener("scroll", scrolled);
    };
  }, [api, slug, ready]);

  if (result.status === "error") {
    return (
      <ErrorState title="Could not open the problem" error={result.error} onRetry={result.reload} />
    );
  }
  if (result.status === "loading") return <Loading />;
  const { problem, code } = result.data;
  return (
    <div className="mc-ws" ref={view}>
      <ProblemColumn
        problem={problem}
        hintAsked={hintAsked}
        nav={nav}
        onNavigate={go}
        onRestore={restoreCode}
      />
      <ResizeHandle
        pane="left"
        label="Resize the problem"
        variable="--ws-split"
        // At 1280 px the header is then on one row, with the timer running.
        initial={44}
        storageKey="morecode.workspace.split"
      />
      <CodePane
        problem={problem}
        code={code}
        restore={restore}
        onHint={() => setHintAsked((n) => n + 1)}
        nav={nav}
        onNavigate={go}
        onAccepted={refreshSet}
      />
    </div>
  );
}
