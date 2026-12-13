import { BookmarkCheck, BookmarkPlus } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import type { Schemas } from "../../api/client";
import { useApi } from "../../api/context";
import { formatRuntime } from "../problems/ProblemTable";
import { customCases } from "./customCases";
import { DiffView } from "./DiffView";
import { valueLines } from "./diff";
import { compact, cut } from "./format";

type Problem = Schemas["ProblemDetail"];

/** A case of a run, live or from the history; the history keeps no stdout. */
export interface JudgedCase {
  readonly index: number;
  readonly name: string;
  readonly verdict: Schemas["Verdict"];
  readonly time_ns?: number | null;
  readonly input?: unknown;
  readonly expected?: unknown;
  readonly output?: unknown;
  readonly output_truncated?: boolean;
  readonly message: string | null;
  readonly stdout?: string;
  readonly stderr?: string | null;
}

export const isCustom = ({ name }: JudgedCase) => name.startsWith("custom:");

function Value({ label, children }: { label: string; children: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>
        <pre>{children}</pre>
      </dd>
    </>
  );
}

/** A failing case becomes one of the user's, which every later Run includes. */
function Keep({ problem, judged, submission }: Props) {
  const api = useApi();
  const store = customCases(api, problem.slug);
  const { cases } = useSyncExternalStore(store.subscribe, store.snapshot);
  const [state, setState] = useState<"idle" | "keeping" | { readonly error: string }>("idle");
  const input = JSON.stringify(judged.input);
  const kept = cases?.some((one) => JSON.stringify(one.input) === input);

  if (isCustom(judged)) return <p className="mc-case-kept">This is one of your test cases.</p>;
  if (kept) {
    return (
      <p className="mc-case-kept">
        <BookmarkCheck aria-hidden="true" />
        Kept in your test cases. Run includes it.
      </p>
    );
  }
  const keep = async () => {
    setState("keeping");
    try {
      // From the history where there is one: the server has the values exactly.
      await store.add(
        submission === null
          ? {
              input: judged.input as unknown[],
              ...(judged.expected != null && { expected: judged.expected }),
            }
          : { submission, index: judged.index },
      );
      setState("idle");
    } catch (error) {
      setState({ error: error instanceof Error ? error.message : String(error) });
    }
  };
  return (
    <>
      <button
        type="button"
        className="mc-button mc-case-keep"
        disabled={state === "keeping"}
        onClick={() => void keep()}
      >
        <BookmarkPlus aria-hidden="true" />
        Keep as test case
      </button>
      {typeof state === "object" && (
        <p className="mc-ws-error" role="alert">
          Could not keep it: {state.error}
        </p>
      )}
    </>
  );
}

interface Props {
  problem: Problem;
  judged: JudgedCase;
  /** The history entry the case is in; `null` for a run that is not kept. */
  submission: number | null;
  /** Whether the run has ended, and with it whether `submission` is final. */
  recorded?: boolean;
  /** Whether it took the most time of a solution that costs too much. */
  slowest?: boolean;
}

/** One case: what went in, what came out, what was expected, and what explains it. */
export function CaseView({ problem, judged, submission, recorded = true, slowest }: Props) {
  const [diff, setDiff] = useState(false);
  const failed = judged.verdict !== "accepted";
  const input = Array.isArray(judged.input) ? judged.input : [];
  const names = problem.signature.params.map(({ name }) => name);
  const hasOutput = judged.output !== undefined && judged.output !== null;
  // A `None` that was returned is worth showing when something else was expected.
  const returned = hasOutput || judged.verdict === "wrong_answer";
  const comparable = failed && returned && judged.expected != null;
  const anyOrder = problem.checker.kind.startsWith("unordered");
  // As in the CLI: the two values explain a wrong answer, unless the problem's own checker judged
  // it, there is nothing to compare with, or it is a design problem, whose reason names the call.
  const explains =
    judged.verdict !== "wrong_answer" ||
    judged.expected == null ||
    problem.checker.kind === "custom" ||
    problem.design != null;
  return (
    <div className="mc-case">
      <dl>
        <Value label="Input">
          {input.map((value, i) => `${names[i] ?? i} = ${compact(value)}`).join("\n")}
        </Value>
        {!diff && returned && (
          <Value label={judged.output_truncated ? "Your output (cut off)" : "Your output"}>
            {judged.output_truncated ? cut(String(judged.output)) : compact(judged.output)}
          </Value>
        )}
        {!diff && judged.expected != null && (
          <Value label="Expected">{compact(judged.expected)}</Value>
        )}
        {judged.time_ns != null && (
          <Value label="CPU time">
            {`${formatRuntime(judged.time_ns)}${slowest ? ", the slowest case" : ""}`}
          </Value>
        )}
        {/* The server bounds these, and the end of a traceback says the most: nothing is cut. */}
        {judged.stdout && <Value label="Stdout">{judged.stdout}</Value>}
        {judged.stderr && <Value label="Stderr">{judged.stderr}</Value>}
        {judged.message && explains && (
          <Value label={judged.verdict === "wrong_answer" ? "Why" : "Error"}>
            {judged.message}
          </Value>
        )}
      </dl>
      {diff && comparable && (
        <DiffView
          label="Expected against your output"
          before={valueLines(judged.expected)}
          after={valueLines(judged.output ?? null)}
        />
      )}
      {diff && anyOrder && <p className="mc-ws-empty">This problem accepts any order.</p>}
      {(comparable || (failed && recorded)) && (
        <div className="mc-case-actions">
          {comparable && (
            <button
              type="button"
              className="mc-button"
              aria-pressed={diff}
              onClick={() => setDiff(!diff)}
            >
              Diff
            </button>
          )}
          {failed && recorded && <Keep problem={problem} judged={judged} submission={submission} />}
        </div>
      )}
    </div>
  );
}
