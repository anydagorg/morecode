import { ArrowLeft, TriangleAlert, Undo2 } from "lucide-react";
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
import type { ReviewProps } from "./LeftPane";
import { runSession } from "./runs";
import { SolveTimes } from "./SolveTimes";
import "./review.css";

type Problem = Schemas["ProblemDetail"];
type Submission = Schemas["Submission"];
type NotRun = Schemas["NotRun"];

/** A row of the list: a Run or a Submit, or code that was in the editor and never run. */
type Row =
  | { readonly notRun: false; readonly one: Submission }
  | { readonly notRun: true; readonly one: NotRun };

/** Which one is open. */
interface Opened {
  readonly id: number;
  readonly notRun: boolean;
}

/** The two lists as one, newest first. */
function rows(submissions: readonly Submission[], notRun: readonly NotRun[]): Row[] {
  return [
    ...submissions.map((one) => ({ notRun: false as const, one })),
    ...notRun.map((one) => ({ notRun: true as const, one })),
  ].sort((a, b) => b.one.created_at - a.one.created_at);
}

/** Code recorded before the review began, which opened now makes it a struggle. */
const older = (row: Row, startedAt: number) => row.one.created_at <= startedAt;

/** The editor has \n only; code sent by the command line or an agent may have \r\n. */
const lines = (code: string) => code.replace(/\r\n?/g, "\n");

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

/** One submission, or code that was never run: what it said, and its code against the draft. */
function Detail({
  problem,
  open,
  onBack,
  onRestore,
}: {
  problem: Problem;
  open: Opened;
  onBack: () => void;
  onRestore: (code: string, createdAt: number) => void;
}) {
  const api = useApi();
  const saver = draftSaver(api, problem.slug);
  const draft = useSyncExternalStore(saver.subscribe, saver.code);
  const { id, notRun } = open;
  const load = useCallback(
    async (signal: AbortSignal) => {
      const options = { params: { path: { id } }, signal };
      if (notRun) {
        const kept = unwrap(await api.client.GET("/api/not-run/{id}", options));
        return { ...kept, code: lines(kept.code), notRun: true as const };
      }
      const one = unwrap(await api.client.GET("/api/submissions/{id}", options));
      return { ...one, code: lines(one.code), notRun: false as const };
    },
    [api, id, notRun],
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
          title={notRun ? "Could not open the code" : "Could not open the submission"}
          error={result.error}
          onRetry={result.reload}
        />
      ) : result.data.notRun ? (
        <NotRunBody one={result.data} draft={draft} same={same} />
      ) : (
        <SubmissionBody problem={problem} one={result.data} draft={draft} same={same} />
      )}
    </>
  );
}

/** Its code against the draft: what putting it back would do. */
function AgainstDraft({
  code,
  draft,
  same,
  of,
}: {
  code: string;
  draft: string;
  same: boolean;
  /** What the code is, for the comparison's name. */
  of: string;
}) {
  return (
    <>
      <h2>Its code against your draft</h2>
      <p className="mc-ws-empty">
        {same
          ? "It is the same as your draft."
          : "− is in your editor now, + comes back with this code."}
      </p>
      <DiffView
        label={`Your draft against ${of}`}
        before={draft.split("\n")}
        after={code.split("\n")}
      />
    </>
  );
}

/** Code that was in the editor and never run: no verdict, no cases. */
function NotRunBody({
  one,
  draft,
  same,
}: {
  one: Schemas["NotRunDetail"];
  draft: string;
  same: boolean;
}) {
  return (
    <>
      <p className="mc-run-summary">
        <strong className="mc-verdict-none">Not run</strong>
        <span>Kept from the editor · {formatWhen(one.created_at)}</span>
      </p>
      <AgainstDraft code={one.code} draft={draft} same={same} of="this code that was not run" />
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
      <AgainstDraft code={one.code} draft={draft} same={same} of="this submission's code" />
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

/**
 * The history of this problem's Runs and Submits, with the code that was never run among them. It
 * is read when the tab is shown.
 */
export function Submissions({
  problem,
  active,
  onRestore,
  review,
  reviewOpen = false,
  onOpened,
}: {
  problem: Problem;
  active: boolean;
  onRestore: (code: string, createdAt: number) => void;
} & ReviewProps) {
  const api = useApi();
  const session = runSession(api, problem.slug);
  // A run that ends while the tab is open is added to it.
  const recorded = useSyncExternalStore(
    session.subscribe,
    () => session.snapshot()?.finished?.submission ?? null,
  );
  const [list, setList] = useState<readonly Row[]>();
  const [solves, setSolves] = useState<Schemas["SolveTimes"] | "error">();
  const [error, setError] = useState<Error>();
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState<Opened>();
  /** Older code was opened in this review: the warning has been heeded. */
  const [openedOlder, setOpenedOlder] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `recorded` and `attempt` read again.
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const options = { params: { query: { slug: problem.slug } }, signal: controller.signal };
    Promise.all([
      api.client.GET("/api/submissions", options).then(unwrap),
      api.client.GET("/api/not-run", options).then(unwrap),
    ])
      .then(([submissions, notRun]) => rows(submissions, notRun))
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
          key={`${open.notRun}-${open.id}`}
          problem={problem}
          open={open}
          onBack={() => {
            setOpen(undefined);
            // Put back may have kept the draft it replaced: read the list again.
            setAttempt((n) => n + 1);
          }}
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
  const submissions = list.flatMap((row) => (row.notRun ? [] : [row.one]));
  const fastest = best(submissions);
  const startedAt = review?.started_at ?? null;
  const warn =
    reviewOpen && !openedOlder && startedAt !== null && list.some((row) => older(row, startedAt));
  const openRow = (row: Row) => {
    setOpen({ id: row.one.id, notRun: row.notRun });
    onOpened?.(
      row.notRun
        ? { what: "submission", not_run: row.one.id }
        : { what: "submission", submission: row.one.id },
    );
    if (startedAt !== null && older(row, startedAt)) setOpenedOlder(true);
  };
  return (
    <div className="mc-submissions">
      <SolveTimes found={solves} />
      <h2>Submissions</h2>
      {warn && (
        <p className="mc-review-warning" role="note">
          <TriangleAlert className="lucide mc-review-warning-icon" aria-hidden="true" />
          Opening older code now brings this problem back in 3 days.
        </p>
      )}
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
            {list.map((row) => {
              const { one } = row;
              const when = (
                <td>
                  <time dateTime={new Date(one.created_at).toISOString()}>
                    {formatWhen(one.created_at)}
                  </time>
                </td>
              );
              // The button is the control; a click anywhere on the row does the same.
              if (row.notRun) {
                return (
                  <tr key={`not-run-${one.id}`} onClick={() => openRow(row)}>
                    <td>
                      <button
                        type="button"
                        className="mc-verdict-none"
                        aria-label={`Open code that was not run, kept ${formatWhen(one.created_at)}`}
                      >
                        Not run
                      </button>
                    </td>
                    <td />
                    <td />
                    <td />
                    {when}
                  </tr>
                );
              }
              const submission = row.one;
              return (
                <tr key={submission.id} onClick={() => openRow(row)}>
                  <td>
                    <button
                      type="button"
                      className={verdictClass(submission.verdict)}
                      aria-label={`Open ${MODES[submission.mode]} ${submission.id}: ${VERDICTS[submission.verdict]}`}
                    >
                      {VERDICTS[submission.verdict]}
                    </button>{" "}
                    <span className="mc-pill">{MODES[submission.mode]}</span>
                  </td>
                  <td>
                    {submission.passed}/{submission.total}
                  </td>
                  <td>{formatRuntime(submission.runtime_ns)}</td>
                  <td>{memory(submission)}</td>
                  {when}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {fastest && <Bars of={fastest} />}
    </div>
  );
}
