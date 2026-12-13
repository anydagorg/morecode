import { Lightbulb } from "lucide-react";
import type { ReactNode } from "react";
import { formatRuntime } from "../problems/ProblemTable";
import { formatMemory, formatRatio, formatSeconds } from "./format";
import type { Finished } from "./runs";

type Compared = NonNullable<Finished["comparison"]>;
/** What was compared, with the measures it was compared on. */
type Result = Finished & { comparison: Compared };

/** Whether `finished` was judged next to the reference, and not stopped before it said anything. */
export const isCompared = (finished: Finished | undefined): finished is Result =>
  finished?.comparison != null && (!finished.comparison.stopped || finished.comparison.too_slow);

/** Whether the solution works but costs more than it should, or probably does. */
export const isCostly = ({ comparison }: Result) =>
  comparison.too_slow || comparison.too_much_memory || comparison.faster_approach;

const moreMemory = ({ memory_bytes, comparison }: Result) =>
  (memory_bytes ?? 0) - (comparison.reference_memory_bytes ?? 0);

/** What the comparison means, and what to do about it. Nothing for a solution that is fine. */
export function Explanation({ of }: { of: Result }) {
  const { comparison, passed, total } = of;
  const ratio = `${formatRatio(comparison.ratio)} the CPU time`;
  if (comparison.stopped) {
    const after = of.wall_time_ns === null ? "" : ` after ${formatSeconds(of.wall_time_ns)}`;
    return (
      <p className="mc-run-say">
        {passed > 0 &&
          `The first ${passed === 1 ? "case" : `${passed} cases`} gave the correct answer, so the idea may be right. `}
        Case {(of.failed_case ?? passed) + 1} was still running{after}
        {passed + 1 < total && ", so the rest were not tried"}. The reference solution finishes all{" "}
        {total} in {formatRuntime(comparison.reference_runtime_ns)}.
      </p>
    );
  }
  if (!comparison.too_slow && !comparison.too_much_memory) {
    if (!comparison.faster_approach) return null;
    return (
      <p className="mc-run-say">
        <strong className="mc-verdict-stopped">There is probably a faster approach:</strong> this
        one takes {ratio} of the reference solution.
      </p>
    );
  }
  const right =
    total === 1
      ? "Your logic is right: the case gave the correct answer."
      : `Your logic is right: all ${total} cases gave the correct answer.`;
  const memory = `${formatMemory(moreMemory(of))} more memory`;
  return (
    <p className="mc-run-say">
      {right} It is not accepted because it{" "}
      {comparison.too_slow && (
        <>
          takes <strong>{ratio}</strong> of the reference solution
        </>
      )}
      {comparison.too_slow && comparison.too_much_memory && " and "}
      {comparison.too_much_memory && (
        <>
          uses <strong>{memory}</strong>
          {!comparison.too_slow && " than the reference solution"}
        </>
      )}
      .{!comparison.too_much_memory && " Look for an approach that does less work."}
      {!comparison.too_slow && " Look for an approach that keeps less at once."}
    </p>
  );
}

type Level = "fine" | "near" | "over";
const LEVELS: Record<Level, string> = {
  fine: "mc-verdict-pass",
  near: "mc-verdict-stopped",
  over: "mc-verdict-fail",
};

/** Two bars on one scale: the solution's and the reference's. */
function Measure({
  name,
  note,
  level,
  yours,
  reference,
}: {
  name: string;
  note: ReactNode;
  level: Level;
  yours: { value: number; text: string };
  reference: { value: number; text: string };
}) {
  const longest = Math.max(yours.value, reference.value);
  const bars = [
    { label: "Yours", ...yours },
    { label: "Reference", ...reference },
  ];
  return (
    <div className={`mc-compare-row mc-compare-${level}`}>
      <p>
        <strong>{name}</strong>
        <span className={LEVELS[level]}>{note}</span>
      </p>
      {bars.map(({ label, value, text }) => (
        <div key={label} className="mc-compare-bar">
          <span>{label}</span>
          <span className="mc-bar-track">
            <span
              className="mc-bar"
              style={{ width: `${longest > 0 ? (value / longest) * 100 : 0}%` }}
            />
          </span>
          <span>{text}</span>
        </div>
      ))}
    </div>
  );
}

const MEGABYTE = 1024 * 1024;

/** The card under the verdict: CPU time and memory, the solution's against the reference's. */
export function Comparison({ of }: { of: Result }) {
  const { comparison, memory_bytes, verdict } = of;
  const { ratio, reference_runtime_ns, reference_memory_bytes, stopped } = comparison;
  const spent = ratio * reference_runtime_ns;
  const limit = verdict === "accepted" ? "" : ` · limit ${formatRatio(comparison.time_factor)}`;
  const more = moreMemory(of);
  const slowness = comparison.too_slow ? "over" : comparison.faster_approach ? "near" : "fine";
  return (
    <figure className="mc-compare" aria-label="Your solution against the reference solution">
      <Measure
        name="CPU time"
        level={slowness}
        note={`${stopped ? "Over " : ""}${formatRatio(ratio)} the reference${limit}`}
        yours={{
          value: spent,
          text: stopped ? `> ${formatSeconds(spent)}` : formatRuntime(of.runtime_ns),
        }}
        reference={{ value: reference_runtime_ns, text: formatRuntime(reference_runtime_ns) }}
      />
      {!stopped && memory_bytes !== null && reference_memory_bytes !== null && (
        <Measure
          name="Memory"
          level={comparison.too_much_memory ? "over" : "fine"}
          // Two runs of the same code differ by less than a megabyte.
          note={
            Math.abs(more) < MEGABYTE
              ? "About the same as the reference"
              : more < 0
                ? "Less than the reference"
                : `${formatMemory(more)} more${comparison.too_much_memory ? ` · limit ${formatMemory(comparison.extra_memory_bytes)} more` : ""}`
          }
          yours={{ value: memory_bytes, text: formatMemory(memory_bytes) }}
          reference={{ value: reference_memory_bytes, text: formatMemory(reference_memory_bytes) }}
        />
      )}
    </figure>
  );
}

export function HintButton({ onHint }: { onHint: () => void }) {
  return (
    <div className="mc-case-actions mc-run-hint">
      <button type="button" className="mc-button" onClick={onHint}>
        <Lightbulb aria-hidden="true" />
        Show a hint
      </button>
    </div>
  );
}
