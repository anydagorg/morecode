import { RotateCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Schemas } from "../../api/client";
import { useApi } from "../../api/context";

type Calibration = Schemas["MachineCalibration"];
type OtherWork = Schemas["OtherWork"];
type Event = Schemas["CalibrationEvent"];
type End = Extract<Event, { event: "finished" }>;
type Step = Exclude<Event, End>;

/** What the button's last press is doing, or how it went. */
type Run =
  | { readonly status: "idle" }
  | { readonly status: "running"; readonly step: Step | null }
  | { readonly status: "finished"; readonly end: End }
  | { readonly status: "broken"; readonly message: string };

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * What kept the machine busy while a calibration measured, as a sentence's start. `cpus` is 12, or
 * 1.5 under a CPU quota.
 */
const busyText = (other: OtherWork) =>
  `Other work kept ${other.busy_cpus.toFixed(1)} of ${Number(other.cpus.toFixed(1))} CPUs busy while it measured`;

const SLOWER =
  "so it is likely slower than this machine. It is measured again at the next start; or Recalibrate when the machine is idle.";

function stepText(step: Step | null): string {
  if (!step) return "Starting the calibration…";
  if (step.event === "queued") return "Waiting for the runs before it to end…";
  const what = step.slug === null ? "Measuring the machine" : `Timing ${step.slug}`;
  // One step is the machine alone: there is nothing to count.
  return step.total > 1 ? `${what} (${step.done + 1} of ${step.total})…` : `${what}…`;
}

/**
 * The speed and last calibration rows of "This machine", and Recalibrate. `onCalibrated` reads the
 * machine again.
 */
export function Speed({
  calibration,
  onCalibrated,
}: {
  calibration: Calibration | null;
  onCalibrated: () => Promise<void>;
}) {
  const api = useApi();
  const [run, setRun] = useState<Run>({ status: "idle" });
  const following = useRef<AbortController | null>(null);
  // Leaving the screen stops reading; the server calibrates on.
  useEffect(() => () => following.current?.abort(), []);

  const recalibrate = async () => {
    const controller = new AbortController();
    following.current = controller;
    setRun({ status: "running", step: null });
    const broken = (message: string) => setRun({ status: "broken", message });
    let end = null as End | null;
    try {
      await api.events(
        "/api/machine/calibration",
        ({ data }) => {
          const event = JSON.parse(data) as Event;
          if (event.event === "finished") end = event;
          else setRun({ status: "running", step: event });
        },
        controller.signal,
        "POST",
      );
    } catch (error) {
      broken(`Recalibrating failed: ${reason(error)}`);
      return;
    }
    if (controller.signal.aborted) return;
    if (!end) {
      broken("Recalibrating failed: the connection ended before the calibration did.");
      return;
    }
    try {
      if (end.outcome === "calibrated") await onCalibrated();
      setRun({ status: "finished", end });
    } catch (error) {
      broken(`The machine was calibrated, but its new speed was not read: ${reason(error)}`);
    }
  };

  const running = run.status === "running";

  return (
    <>
      <dt>Speed</dt>
      <dd>
        {calibration ? (
          <>
            {calibration.speed_factor.toFixed(2)}×{" "}
            <span className="mc-settings-muted">
              the speed of the machine the time limits were designed on
            </span>
          </>
        ) : (
          <span className="mc-settings-muted">Never calibrated.</span>
        )}
      </dd>
      <dt>Last calibration</dt>
      <dd className="mc-settings-calibration">
        {calibration ? (
          <time dateTime={new Date(calibration.calibrated_at).toISOString()}>
            {new Date(calibration.calibrated_at).toLocaleString()}
          </time>
        ) : (
          <span className="mc-settings-muted">None.</span>
        )}
        {calibration && !calibration.current && (
          <p className="mc-settings-stale">
            It was measured with another runtime, processor or sandbox. Recalibrate.
          </p>
        )}
        {calibration?.other_work?.busy && (
          <p className="mc-settings-stale">
            {busyText(calibration.other_work)}, {SLOWER}
          </p>
        )}
        <button
          type="button"
          className="mc-button"
          disabled={running}
          onClick={() => void recalibrate()}
        >
          <RotateCw className="lucide" aria-hidden="true" />
          Recalibrate
        </button>
        {run.status === "running" && (
          <>
            {run.step?.event === "progress" && run.step.total > 1 && (
              <progress aria-label="Calibration" value={run.step.done} max={run.step.total} />
            )}
            <p role="status">{stepText(run.step)}</p>
          </>
        )}
        {run.status === "finished" && <Result end={run.end} />}
        {run.status === "broken" && (
          <p className="mc-settings-refusal" role="alert">
            {run.message}
          </p>
        )}
      </dd>
    </>
  );
}

/**
 * How a Recalibrate ended. A busy calibration that was kept is warned of once, in the rows above,
 * which show the machine read again; one that was not kept says why in its error.
 */
function Result({ end }: { end: End }) {
  if (end.outcome !== "calibrated") {
    return (
      <p className="mc-settings-refusal" role="alert">
        The machine was not calibrated: {end.error ?? end.outcome}
      </p>
    );
  }
  return (
    <>
      <p role="status">
        {end.timed === 0 && end.failed.length === 0
          ? "Calibrated. Each problem is timed on its next run."
          : `Calibrated: ${end.timed} ${end.timed === 1 ? "problem" : "problems"} timed.`}
      </p>
      {end.failed.length > 0 && (
        <>
          <p>Not timed:</p>
          <ul className="mc-settings-untimed">
            {end.failed.map((problem) => (
              <li key={problem.slug}>
                <strong>{problem.slug}</strong>: {problem.reason}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
