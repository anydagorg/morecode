import { Check, ChevronDown, CircleSlash, Clock, LoaderCircle, Square, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Schemas } from "../../api/client";
import { useApi } from "../../api/context";
import { formatTime } from "../../solveTimer";
import { formatRuntime } from "../problems/ProblemTable";
import { AfterSubmit } from "./AfterSubmit";
import { CasesEditor } from "./CasesEditor";
import { CaseView, isCustom } from "./CaseView";
import { Comparison, Explanation, HintButton, isCompared, isCostly } from "./Comparison";
import { customCases } from "./customCases";
import { formatMemory, VERDICTS, verdictClass } from "./format";
import { ReviewDate } from "./ReviewDate";
import { busy, type CaseReport, type Finished, type RunSession, type RunState } from "./runs";
import type { ProblemBack, SetProgress } from "./setNavigation";

type Problem = Schemas["ProblemDetail"];

export type ConsoleView = "result" | "cases";

/** The bottom pane's tabs, in the design's order. */
const TABS = [
  { id: "cases", label: "Test cases" },
  { id: "result", label: "Result" },
] as const satisfies readonly { id: ConsoleView; label: string }[];

const KINDS = { run: "Run", submit: "Submit" } as const;
const count = (n: number) => `${n} ${n === 1 ? "case" : "cases"}`;

/** What a run under way is doing. */
function progress({ phase, position, step, cases, total }: RunState): string {
  if (phase === "queued" && position !== undefined) {
    return `Waiting in the queue, position ${position + 1}`;
  }
  if (phase !== "running") return "Starting…";
  if (step === "reference") return "Running the reference…";
  if (step === "comparing") return "Comparing the two…";
  return `Running${step ? " your solution" : ""}: ${cases.length} of ${count(total ?? 0)} done`;
}

function Summary({ run }: { run: RunState }) {
  const { finished, kind } = run;
  if (finished) {
    // Its card has the measures.
    const compared = isCompared(finished);
    const solved = kind === "submit" && finished.verdict === "accepted";
    return (
      <>
        <strong className={`mc-run-verdict ${verdictClass(finished.verdict)}`}>
          {VERDICTS[finished.verdict]}
        </strong>
        <span>
          {solved
            ? [
                `${finished.passed} of ${count(finished.total)} passed`,
                run.solve && `solved in ${formatTime(run.solve.seconds)}`,
              ]
                .filter(Boolean)
                .join(" · ")
            : [
                KINDS[kind],
                `${finished.passed} of ${count(finished.total)} correct`,
                !compared && finished.runtime_ns !== null && formatRuntime(finished.runtime_ns),
                !compared &&
                  finished.verdict !== "syntax_error" &&
                  finished.memory_bytes !== null &&
                  formatMemory(finished.memory_bytes),
              ]
                .filter(Boolean)
                .join(" · ")}
        </span>
      </>
    );
  }
  if (run.phase === "lost" || run.phase === "refused") return null;
  return (
    <>
      <LoaderCircle className="mc-spin" aria-hidden="true" />
      <strong>{progress(run)}</strong>
      <span>{KINDS[kind]}</span>
    </>
  );
}

/** How an Accepted Submit's time compares with the best the problem had before it. */
function SolveTime({ run }: { run: RunState }) {
  if (run.kind !== "submit" || run.finished?.verdict !== "accepted") return null;
  const solve = run.solve;
  if (!solve) {
    return <p className="mc-run-time">The timer was not running, so no time was saved.</p>;
  }
  const best = solve.previousBest;
  if (best === undefined) return null;
  if (best === null) return <p className="mc-run-time">Your first timed solve.</p>;
  if (best > solve.seconds) {
    return <p className="mc-run-time">A new best: it was {formatTime(best)}.</p>;
  }
  return <p className="mc-run-time">Your best is {formatTime(best)}.</p>;
}

/** What is said about the run as a whole: why no case ran, and what is not in a case. */
function Notes({ run, finished }: { run: RunState; finished?: Finished }) {
  const syntax = finished?.syntax_error;
  return (
    <>
      {run.skipped.map(({ id, reason }) => (
        <p key={id} className="mc-ws-empty">
          One of your test cases was left out: {reason}
        </p>
      ))}
      {syntax && (
        <pre className="mc-run-error">
          {`${syntax.type}${syntax.line === null ? "" : ` on line ${syntax.line}`}: ${syntax.message}`}
          {syntax.text && `\n    ${syntax.text.trim()}`}
        </pre>
      )}
      {!syntax && finished?.error && !isCompared(finished) && (
        <pre className="mc-run-error">{finished.error}</pre>
      )}
      {finished?.record_error && (
        <p className="mc-ws-error" role="alert">
          This run is not in the history: {finished.record_error}
        </p>
      )}
      {finished?.stdout && (
        <details>
          <summary>Printed outside the cases (stdout)</summary>
          <pre>{finished.stdout}</pre>
        </details>
      )}
      {finished?.stderr && (
        <details>
          <summary>Printed outside the cases (stderr)</summary>
          <pre>{finished.stderr}</pre>
        </details>
      )}
    </>
  );
}

const caseName = (judged: CaseReport) =>
  `Case ${judged.index + 1}${isCustom(judged) ? " (yours)" : ""}`;

/**
 * A tab for each case that has been judged. Until one is picked the first that failed is shown,
 * or the slowest of a solution that works and costs too much.
 */
function Cases({ problem, run }: { problem: Problem; run: RunState }) {
  const [picked, setPicked] = useState<number>();
  const tabs = useRef<HTMLDivElement>(null);
  const { cases, finished } = run;
  const failed = cases.find(({ verdict }) => verdict !== "accepted");
  const slowest =
    !failed && isCompared(finished) && isCostly(finished)
      ? cases.reduce<CaseReport | undefined>(
          (most, one) => ((one.time_ns ?? 0) > (most?.time_ns ?? -1) ? one : most),
          undefined,
        )
      : undefined;
  const shown = cases.find(({ index }) => index === picked) ?? failed ?? slowest ?? cases[0];

  // Dozens of tabs scroll on their own: the one shown is brought into view, and nothing else moves.
  const at = shown?.index;
  useEffect(() => {
    const list = tabs.current;
    const tab = list?.querySelector<HTMLElement>(`[data-case="${at}"]`);
    if (!list || !tab) return;
    const [outer, inner] = [list.getBoundingClientRect(), tab.getBoundingClientRect()];
    if (inner.top < outer.top) list.scrollTop += inner.top - outer.top;
    else if (inner.bottom > outer.bottom) list.scrollTop += inner.bottom - outer.bottom;
  }, [at]);
  if (!shown) return null;

  const move = (event: React.KeyboardEvent) => {
    const at = cases.indexOf(shown);
    const to = {
      ArrowRight: at + 1,
      ArrowLeft: at - 1,
      Home: 0,
      End: cases.length - 1,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = cases[(to + cases.length) % cases.length];
    if (!next) return;
    setPicked(next.index);
    tabs.current?.querySelector<HTMLElement>(`[data-case="${next.index}"]`)?.focus();
  };

  return (
    <>
      <div className="mc-case-tabs" role="tablist" aria-label="Cases" ref={tabs} onKeyDown={move}>
        {cases.map((judged) => {
          const passed = judged.verdict === "accepted";
          const slow = judged === slowest;
          const Icon = slow
            ? Clock
            : passed
              ? Check
              : judged.verdict === "cancelled"
                ? CircleSlash
                : X;
          return (
            <button
              key={judged.index}
              type="button"
              role="tab"
              id={`mc-case-tab-${judged.index}`}
              data-case={judged.index}
              className={slow ? "mc-verdict-stopped" : verdictClass(judged.verdict)}
              aria-label={`${caseName(judged)}: ${VERDICTS[judged.verdict]}${slow ? ", the slowest" : ""}`}
              aria-selected={judged === shown}
              aria-controls="mc-case-panel"
              tabIndex={judged === shown ? 0 : -1}
              onClick={() => setPicked(judged.index)}
            >
              <Icon aria-hidden="true" />
              {caseName(judged)}
            </button>
          );
        })}
      </div>
      <div id="mc-case-panel" role="tabpanel" aria-labelledby={`mc-case-tab-${shown.index}`}>
        <CaseView
          key={shown.index}
          problem={problem}
          judged={shown}
          slowest={shown === slowest}
          submission={finished?.submission ?? null}
          recorded={finished !== undefined}
        />
      </div>
    </>
  );
}

const accepted = (run: RunState) =>
  run.phase === "finished" && run.kind === "submit" && run.finished?.verdict === "accepted";

function Result({
  problem,
  session,
  run,
  onRetry,
  onHint,
  setProgress,
  back,
  onNavigate,
  inReview,
}: {
  problem: Problem;
  session: RunSession;
  run: RunState | null;
  onRetry: () => void;
  onHint: () => void;
  setProgress?: SetProgress | null;
  back?: ProblemBack | null;
  onNavigate?: (slug: string) => void;
  inReview: boolean;
}) {
  if (!run) {
    return <p className="mc-ws-empty">Run tries the examples and your test cases.</p>;
  }
  return (
    <>
      <div className="mc-run-summary">
        <div aria-live="polite">
          <Summary run={run} />
        </div>
        {busy(run) && (
          <button type="button" className="mc-button" onClick={() => void session.cancel()}>
            <Square aria-hidden="true" />
            Cancel run
          </button>
        )}
      </div>
      <SolveTime run={run} />
      {isCompared(run.finished) && (
        <>
          <Explanation of={run.finished} />
          <Comparison of={run.finished} />
          {isCostly(run.finished) && problem.hints.length > 0 && <HintButton onHint={onHint} />}
        </>
      )}
      {accepted(run) && (
        <>
          <ReviewDate slug={problem.slug} solve={run.finished?.submission ?? null} />
          <AfterSubmit
            slug={problem.slug}
            solve={run.finished?.submission ?? null}
            inReview={inReview}
            setProgress={setProgress}
            back={back}
            onNavigate={onNavigate}
          />
        </>
      )}
      {run.error && (
        <p className="mc-ws-error" role="alert">
          {run.phase === "lost" && "Lost touch with this run: "}
          {run.error}
        </p>
      )}
      {run.phase === "lost" && (
        <button type="button" className="mc-button" onClick={() => void session.reconnect()}>
          Reconnect
        </button>
      )}
      {run.phase === "refused" && (
        <button type="button" className="mc-button" onClick={onRetry}>
          Try again
        </button>
      )}
      <Notes run={run} finished={run.finished} />
      <Cases key={run.attempt} problem={problem} run={run} />
    </>
  );
}

/** Under the editor: the last Run or Submit, and the user's test cases. */
export function Console({
  problem,
  session,
  view,
  onView,
  onRetry,
  onHint,
  setProgress,
  back,
  onNavigate,
  inReview = false,
}: {
  problem: Problem;
  session: RunSession;
  /** `null` while it is folded away. */
  view: ConsoleView | null;
  onView: (view: ConsoleView | null) => void;
  onRetry: () => void;
  /** Shows the problem's first hint. */
  onHint: () => void;
  setProgress?: SetProgress | null;
  /** Where the Accepted result leads back to. */
  back?: ProblemBack | null;
  onNavigate?: (slug: string) => void;
  /** It was opened for a review. */
  inReview?: boolean;
}) {
  const api = useApi();
  const store = customCases(api, problem.slug);
  const run = useSyncExternalStore(session.subscribe, session.snapshot);
  const move = (event: React.KeyboardEvent) => {
    const at = TABS.findIndex(({ id }) => id === view);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: TABS.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = TABS[(to + TABS.length) % TABS.length];
    if (!next) return;
    if (next.id === "cases" && view !== "cases") void store.load();
    onView(next.id);
    document.getElementById(`mc-console-tab-${next.id}`)?.focus();
  };
  const toggle = (next: ConsoleView) => {
    if (next === "cases" && view !== next) void store.load();
    onView(view === next ? null : next);
  };

  return (
    <section
      className={`mc-ws-console${view ? " mc-ws-console-open" : ""}`}
      aria-label="Console"
      aria-busy={busy(run)}
    >
      <div className="mc-console-head" role="tablist" aria-label="Console" onKeyDown={move}>
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`mc-console-tab-${id}`}
            aria-selected={view === id}
            aria-controls={`mc-console-panel-${id}`}
            tabIndex={view === id || (view === null && id === "cases") ? 0 : -1}
            onClick={() => toggle(id)}
          >
            {label}
          </button>
        ))}
        <span className="mc-ws-gap" />
        {view && (
          <button
            type="button"
            className="mc-button"
            aria-label="Close the console"
            onClick={() => onView(null)}
          >
            <ChevronDown aria-hidden="true" />
          </button>
        )}
      </div>
      {/* Kept mounted, so that the case picked and a half-typed case are still there. */}
      <div
        className="mc-console-body"
        id="mc-console-panel-result"
        role="tabpanel"
        aria-labelledby="mc-console-tab-result"
        hidden={view !== "result"}
      >
        <Result
          problem={problem}
          session={session}
          run={run}
          onRetry={onRetry}
          onHint={onHint}
          setProgress={setProgress}
          back={back}
          onNavigate={onNavigate}
          inReview={inReview}
        />
      </div>
      <div
        className="mc-console-body"
        id="mc-console-panel-cases"
        role="tabpanel"
        aria-labelledby="mc-console-tab-cases"
        hidden={view !== "cases"}
      >
        <CasesEditor problem={problem} />
      </div>
    </section>
  );
}
