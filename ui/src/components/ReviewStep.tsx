/*
 * The review step of the redesign (docs/design/mvp.md, "Two indicators"; docs/architecture/ui.md,
 * "Shared parts"): four segments, then the step's name. A review comes back on day 1, 3, 7 and 30
 * (M4); step 1 is Day 1. Its accessible name says the step in words: "Day 3 review, step 2 of 4".
 */
import "./indicators.css";

/** The days the four steps wait, in order (M4). */
export const REVIEW_DAYS = [1, 3, 7, 30] as const;

export type ReviewStepNumber = 1 | 2 | 3 | 4;

/** What a segment draws: a step done, the one under way, or one still to come. */
export type Segment = "done" | "current" | "future";

/** The four segments for a step. */
export function segments(step: ReviewStepNumber): readonly Segment[] {
  return REVIEW_DAYS.map((_, at) =>
    at < step - 1 ? "done" : at === step - 1 ? "current" : "future",
  );
}

/** "Day 3". */
export const stepName = (step: ReviewStepNumber): string => `Day ${REVIEW_DAYS[step - 1]}`;

/** "Day 3 review, step 2 of 4". */
export const stepLabel = (step: ReviewStepNumber): string =>
  `${stepName(step)} review, step ${step} of ${REVIEW_DAYS.length}`;

export function ReviewStep({ step }: { step: ReviewStepNumber }) {
  return (
    <span className="mc-step" role="img" aria-label={stepLabel(step)}>
      <span className="mc-step-bars" aria-hidden="true">
        {segments(step).map((segment, at) => (
          // The four segments never move: their place is their key.
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed row of four
          <span key={at} className="mc-step-bar" data-segment={segment} />
        ))}
      </span>
      <span className="mc-step-name" aria-hidden="true">
        {stepName(step)}
      </span>
    </span>
  );
}
