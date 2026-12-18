import { Repeat } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import {
  formatWeekdayDay,
  joined,
  type Review,
  readReview,
  struggleReason,
  thenLine,
} from "../../reviews";
import "./review.css";

/** What the select offers, with what it sends (`PUT /api/reviews/{slug}`). */
const CHOICES = [
  { date: "1d", label: "Tomorrow" },
  { date: "3d", label: "In 3 days" },
  { date: "never", label: "Don't review" },
] as const;

type Choice = (typeof CHOICES)[number]["date"] | "auto";

/** The day `days` from today, as the server writes days. */
function dayIn(days: number, now = new Date()): string {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** What the sentence shows at once for a choice, before the server has answered. */
function guess(review: Review, choice: Choice, auto: Review | undefined): Review | undefined {
  if (choice === "auto") return auto;
  if (choice === "never") {
    return { ...review, state: "never", day: null, days: null, by_hand: true };
  }
  const days = Number.parseInt(choice, 10);
  return { ...review, state: "coming", day: dayIn(days), days, by_hand: true };
}

/**
 * "Comes back for review tomorrow, Friday 18 December. Then on day 3, 7 and 30.", with why when it
 * was a struggle; and for the two ends, "mastered" and "Don't review".
 */
export function ReviewSentence({ review }: { review: Review }) {
  if (review.state === "finished") {
    return <>Mastered. It does not come back for review.</>;
  }
  if (review.state === "never") {
    return <>It does not come back for review: you chose Don't review.</>;
  }
  if (review.day === null || review.days === null) return null;
  const when: ReactNode =
    review.days <= 0 ? (
      <strong>today</strong>
    ) : review.days === 1 ? (
      <strong>tomorrow</strong>
    ) : (
      <>
        in <strong>{review.days} days</strong>
      </>
    );
  // Only what the rule decided: a date set by hand has no reason.
  const why =
    review.by_hand || review.struggles.length === 0
      ? ""
      : `, because ${joined(review.struggles.map((struggle) => struggleReason(struggle, review)))}`;
  const then = thenLine(review);
  return (
    <>
      Comes back for review {when}, {formatWeekdayDay(review.day)}
      {why}.{then && ` ${then}`}
    </>
  );
}

/** What the select shows now: one of its choices, or the one it needs to name what is set. */
function current(review: Review): { value: Choice | "kept"; label?: string } {
  if (review.state === "never") return { value: "never" };
  if (review.state === "finished") return { value: "kept", label: "Mastered" };
  if (review.days === 1) return { value: "1d" };
  if (review.days === 3) return { value: "3d" };
  if (review.days !== null) return { value: "kept", label: `In ${review.days} days` };
  return { value: "kept", label: "Not set" };
}

/** The select of dates; the app's own date is named when none of the three is it. */
function DateSelect({ review, onPick }: { review: Review; onPick: (choice: Choice) => void }) {
  const now = current(review);
  return (
    <select
      className="mc-review-select"
      aria-label="When it comes back"
      value={now.value}
      onChange={(event) => {
        const picked = event.target.value as Choice | "kept";
        if (picked !== "kept") onPick(picked);
      }}
    >
      {now.value === "kept" && <option value="kept">{now.label}</option>}
      {CHOICES.map(({ date, label }) => (
        <option key={date} value={date}>
          {label}
        </option>
      ))}
      {review.by_hand && <option value="auto">The app's choice</option>}
    </select>
  );
}

/**
 * After an accepted Submit: the row that says when the problem comes back, with its select.
 * `solve` is the accepted submission, which reads it all again.
 */
export function ReviewDate({ slug, solve }: { slug: string; solve: number | null }) {
  const api = useApi();
  const [review, setReview] = useState<Review>();
  /** What the rule said after the solve, for "The app's choice" before the server answers. */
  const auto = useRef<Review>(undefined);
  const [error, setError] = useState<string>();
  /** Choices go out one after the other; only the last one's answer is shown. */
  const asked = useRef(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new solve reads it all again.
  useEffect(() => {
    let live = true;
    readReview(api, slug).then(
      (found) => {
        if (!live) return;
        setReview(found);
        if (!found.by_hand) auto.current = found;
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [api, slug, solve]);

  const pick = (choice: Choice) => {
    if (!review) return;
    const before = review;
    const mine = ++asked.current;
    setError(undefined);
    const shown = guess(review, choice, auto.current);
    if (shown) setReview(shown);
    api.client
      .PUT("/api/reviews/{slug}", { params: { path: { slug } }, body: { date: choice } })
      .then(unwrap)
      .then(
        (answer) => {
          if (mine !== asked.current) return;
          setReview(answer);
          if (!answer.by_hand) auto.current = answer;
        },
        (failure: unknown) => {
          if (mine !== asked.current) return;
          setReview(before);
          const why = failure instanceof Error ? failure.message : String(failure);
          setError(`Could not change the date: ${why}`);
        },
      );
  };

  return (
    <>
      {review && review.state !== "unsolved" && (
        <div className="mc-review-date">
          <Repeat className="lucide mc-review-icon" aria-hidden="true" />
          <p className="mc-review-date-text" role="status">
            <ReviewSentence review={review} />
          </p>
          <DateSelect review={review} onPick={pick} />
        </div>
      )}
      {error && (
        <p className="mc-ws-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
