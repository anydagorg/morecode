/*
 * The review step of the redesign (docs/design/mvp.md, "Two indicators"; docs/architecture/ui.md,
 * "Shared parts"): four segments, then the step's name. A review comes back on day 1, 3, 7 and 30
 * (M4). The step is the API's `Review.step`, counted from 0: step 0 is Day 1. Its accessible name
 * says the step in words, counted from 1: "Day 3 review, step 2 of 4" is step 1.
 */
import "./indicators.css";

/** The days the four steps wait, in order (M4). */
export const REVIEW_DAYS = [1, 3, 7, 30] as const;

/** A step as the API gives it (`Review.step`): 0 to 3 for Day 1, Day 3, Day 7 and Day 30. */
export type ReviewStepIndex = 0 | 1 | 2 | 3;

/**
 * The API's `step` as a step to draw, or `null` for none: before the first solve, once mastered,
 * and for a number the four steps do not have.
 */
export const reviewStepOf = (step: number | null | undefined): ReviewStepIndex | null =>
  step === 0 || step === 1 || step === 2 || step === 3 ? step : null;

/** What a segment draws: a step done, the one under way, or one still to come. */
export type Segment = "done" | "current" | "future";

/** The four segments for a step. */
export function segments(step: ReviewStepIndex): readonly Segment[] {
  return REVIEW_DAYS.map((_, at) => (at < step ? "done" : at === step ? "current" : "future"));
}

/** "Day 3" for step 1. */
export const stepName = (step: ReviewStepIndex): string => `Day ${REVIEW_DAYS[step]}`;

/** "Day 3 review, step 2 of 4" for step 1. */
export const stepLabel = (step: ReviewStepIndex): string =>
  `${stepName(step)} review, step ${step + 1} of ${REVIEW_DAYS.length}`;

export function ReviewStep({ step }: { step: ReviewStepIndex }) {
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
