import { ArrowLeft, Undo2 } from "lucide-react";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { type Schemas, unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import { ErrorState, Loading } from "../../shell/states";
import { useLoad } from "../../shell/useLoad";
import { formatRuntime } from "../problems/ProblemTable";
import { CaseView } from "./CaseView";
import { DiffView } from "./DiffView";
import { draftSaver } from "./drafts";
import { formatMemory, formatRatio, formatWhen, VERDICTS, verdictClass } from "./format";
import { runSession } from "./runs";
import { SolveTimes } from "./SolveTimes";

type Problem = Schemas["ProblemDetail"];
type Submission = Schemas["Submission"];

const MODES = { run: "Run", submit: "Submit" } as const;
/** Failing cases shown with a submission; a Run may have failed every one of many. */
const FAILURES = 20;

/** Nothing of code that does not compile ran, so it has no memory to show. */
const memory = ({ verdict, memory_kb }: Submission) =>
  formatMemory(verdict === "syntax_error" || memory_kb === null ? null : memory_kb * 1024);

type Timed = Submission & { runtime_ns: number; ref_ratio: number };

/** The fastest accepted Submit that was measured against the reference solution. */
export function best(submissions: readonly Submission[]): Timed | undefined {
  return submissions
    .filter(
      (one): one is Timed =>
        one.mode === "submit" &&
        one.verdict === "accepted" &&
        one.runtime_ns !== null &&
        one.ref_ratio !== null &&
        one.ref_ratio > 0,
    )
    .sort((a, b) => a.runtime_ns - b.runtime_ns)[0];
}

function Bars({ of }: { of: Timed }) {
  const longest = Math.max(of.ref_ratio, 1);
  const bars = [
    { label: "Your best", share: of.ref_ratio / longest, runtime: of.runtime_ns },
    { label: "Reference", share: 1 / longest, runtime: of.runtime_ns / of.ref_ratio },
  ];
  return (
    <figure className="mc-bars" aria-label="Your best run against the reference solution">
      {bars.map(({ label, share, runtime }) => (
        <div key={label}>
          <span>{label}</span>
          <span className="mc-bar-track">
            <span className="mc-bar" style={{ width: `${share * 100}%` }} />
          </span>
          <span>{formatRuntime(runtime)}</span>
        </div>
      ))}
      <figcaption>
        Your best accepted run takes {formatRatio(of.ref_ratio)} the CPU time of the reference
        solution on this machine.
      </figcaption>
    </figure>
  );
}

/** One submission: what it said, and its code against the draft. */
function Detail({
  problem,
  id,
  onBack,
  onRestore,
}: {
  problem: Problem;
  id: number;
  onBack: () => void;
  onRestore: (code: string, createdAt: number) => void;
}) {
  const api = useApi();
  const saver = draftSaver(api, problem.slug);
  const draft = useSyncExternalStore(saver.subscribe, saver.code);
  const load = useCallback(
    async (signal: AbortSignal) => {
      const options = { params: { path: { id } }, signal };
      const one = unwrap(await api.client.GET("/api/submissions/{id}", options));
      // The editor has \n only; code sent by the command line or an agent may have \r\n.
      return { ...one, code: one.code.replace(/\r\n?/g, "\n") };
    },
    [api, id],
  );
  const result = useLoad(load);
  const one = result.status === "ready" ? result.data : undefined;
  const same = one?.code === draft;
  return (
    <>
      <div className="mc-submission-head">
        <button type="button" className="mc-button" onClick={onBack}>
          <ArrowLeft aria-hidden="true" />
          All submissions
        </button>
        {one && (
          <button
            type="button"
            className="mc-button mc-submission-put"
            disabled={same}
            onClick={() => onRestore(one.code, one.created_at)}
          >
            <Undo2 aria-hidden="true" />
            Put this code in the editor
          </button>
        )}
      </div>
      {result.status === "loading" ? (
        <Loading />
      ) : result.status === "error" ? (
        <ErrorState
          title="Could not open the submission"
          error={result.error}
          onRetry={result.reload}
        />
      ) : (
        <SubmissionBody problem={problem} one={result.data} draft={draft} same={same} />
      )}
    </>
  );
}

function SubmissionBody({
  problem,
  one,
  draft,
  same,
}: {
  problem: Problem;
  one: Schemas["SubmissionDetail"];
  draft: string;
  same: boolean;
}) {
  const failures = one.cases.filter(({ verdict }) => verdict !== "accepted");
  return (
    <>
      <p className="mc-run-summary">
        <strong className={verdictClass(one.verdict)}>{VERDICTS[one.verdict]}</strong>
        <span>
          {MODES[one.mode]} · {one.passed} of {one.total} correct · {formatRuntime(one.runtime_ns)}{" "}
          {one.ref_ratio !== null && `(${formatRatio(one.ref_ratio)} the reference) `}·{" "}
          {memory(one)} · {formatWhen(one.created_at)}
        </span>
      </p>
      {one.error && <pre className="mc-run-error">{one.error}</pre>}
      <h2>Its code against your draft</h2>
      <p className="mc-ws-empty">
        {same
          ? "It is the same as your draft."
          : "− is in your editor now, + comes back with this code."}
      </p>
      <DiffView
        label="Your draft against this submission's code"
        before={draft.split("\n")}
        after={one.code.split("\n")}
      />
      {failures.length > 0 && <h2>Failing cases</h2>}
      {failures.slice(0, FAILURES).map((judged) => (
        <section key={judged.index} aria-label={`Case ${judged.index + 1}`}>
          <h3>
            Case {judged.index + 1}: {VERDICTS[judged.verdict]}
          </h3>
          <CaseView problem={problem} judged={judged} submission={one.id} />
        </section>
      ))}
      {failures.length > FAILURES && <p>{failures.length - FAILURES} more cases failed.</p>}
    </>
  );
}

/** The history of this problem's Runs and Submits. It is read when the tab is shown. */
export function Submissions({
  problem,
  active,
  onRestore,
}: {
  problem: Problem;
  active: boolean;
  onRestore: (code: string, createdAt: number) => void;
}) {
  const api = useApi();
  const session = runSession(api, problem.slug);
  // A run that ends while the tab is open is added to it.
  const recorded = useSyncExternalStore(
    session.subscribe,
    () => session.snapshot()?.finished?.submission ?? null,
  );
  const [list, setList] = useState<readonly Submission[]>();
  const [solves, setSolves] = useState<Schemas["SolveTimes"] | "error">();
  const [error, setError] = useState<Error>();
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState<number>();

  // biome-ignore lint/correctness/useExhaustiveDependencies: `recorded` and `attempt` read again.
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    api.client
      .GET("/api/submissions", {
        params: { query: { slug: problem.slug } },
        signal: controller.signal,
      })
      .then(unwrap)
      .then(
        (found) => {
          setList(found);
          setError(undefined);
        },
        (failure: unknown) => {
          if (controller.signal.aborted) return;
          setError(failure instanceof Error ? failure : new Error(String(failure)));
        },
      );
    api.client
      .GET("/api/problems/{slug}/solve-times", {
        params: { path: { slug: problem.slug } },
        signal: controller.signal,
      })
      .then(unwrap)
      .then(
        (found) => setSolves(found),
        () => {
          if (!controller.signal.aborted) setSolves("error");
        },
      );
    return () => controller.abort();
  }, [api, problem.slug, active, recorded, attempt]);

  if (open !== undefined) {
    return (
      <div className="mc-submissions">
        <Detail
          key={open}
          problem={problem}
          id={open}
          onBack={() => setOpen(undefined)}
          onRestore={onRestore}
        />
      </div>
    );
  }
  if (error) {
    return (
      <ErrorState
        title="Could not load the submissions"
        error={error}
        onRetry={() => {
          setError(undefined);
          setAttempt((n) => n + 1);
        }}
      />
    );
  }
  if (!list) return <Loading />;
  const fastest = best(list);
  return (
    <div className="mc-submissions">
      <SolveTimes found={solves} />
      <h2>Submissions</h2>
      {list.length === 0 ? (
        <p className="mc-ws-empty">Nothing run or submitted yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Verdict</th>
              <th>Cases</th>
              <th>CPU time</th>
              <th>Memory</th>
              <th>When</th>
            </tr>
          </thead>
          <tbody>
            {list.map((one) => (
              // The button is the control; a click anywhere on the row does the same.
              <tr key={one.id} onClick={() => setOpen(one.id)}>
                <td>
                  <button
                    type="button"
                    className={verdictClass(one.verdict)}
                    aria-label={`Open ${MODES[one.mode]} ${one.id}: ${VERDICTS[one.verdict]}`}
                  >
                    {VERDICTS[one.verdict]}
                  </button>{" "}
                  <span className="mc-pill">{MODES[one.mode]}</span>
                </td>
                <td>
                  {one.passed}/{one.total}
                </td>
                <td>{formatRuntime(one.runtime_ns)}</td>
                <td>{memory(one)}</td>
                <td>
                  <time dateTime={new Date(one.created_at).toISOString()}>
                    {formatWhen(one.created_at)}
                  </time>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {fastest && <Bars of={fastest} />}
    </div>
  );
}
