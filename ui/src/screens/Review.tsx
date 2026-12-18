import { ChevronRight, Play } from "lucide-react";
import { type KeyboardEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { PROBLEMS } from "../addresses";
import { useApi } from "../api/context";
import { blindSettled, onBlindChange } from "../blind";
import { ReviewStep, reviewStepOf } from "../components/ReviewStep";
import {
  dayLabel,
  formatDay,
  type Review as ReviewOf,
  type Reviews,
  readReviews,
} from "../reviews";
import { ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { DIFFICULTIES } from "./problems/filters";
import { problemPath } from "./problems/ProblemTable";
import {
  firstReviewDone,
  ifPassedLabel,
  inTab,
  lastSolvedLabel,
  TABS,
  type Tab,
} from "./review/queue";
import "./review/review.css";

/** The problem's main topic, or none while topics are hidden until a problem is solved. */
function TopicPill({ review }: { review: ReviewOf }) {
  const { topics, topics_hidden: hidden } = review.problem;
  const topic = hidden ? undefined : topics[0];
  return topic === undefined ? null : (
    <span className="mc-rv-pill mc-rv-topic" title={topic}>
      {topic}
    </span>
  );
}

function DifficultyPill({ review }: { review: ReviewOf }) {
  const { difficulty } = review.problem;
  return <span className={`mc-rv-pill mc-rv-${difficulty}`}>{DIFFICULTIES[difficulty]}</span>;
}

/** The step the problem is on, none when it has none: a mastered one. */
function StepCell({ review }: { review: ReviewOf }) {
  const step = reviewStepOf(review.step);
  return <td>{step !== null && <ReviewStep step={step} />}</td>;
}

function Row({ review, tab }: { review: ReviewOf; tab: Tab }) {
  const { problem } = review;
  return (
    <tr>
      <td className="mc-rv-name">
        <Link className="mc-rv-link" to={problemPath(problem.slug, { from: "review" })}>
          {problem.title}
        </Link>
      </td>
      <td>
        <TopicPill review={review} />
      </td>
      <td>
        <DifficultyPill review={review} />
      </td>
      {tab === "mastered" ? (
        <td className="mc-rv-muted">
          {review.mastered_on === null ? "" : formatDay(review.mastered_on)}
        </td>
      ) : (
        <>
          <StepCell review={review} />
          {tab === "due" ? (
            <>
              <td className="mc-rv-muted">{lastSolvedLabel(review)}</td>
              <td>{ifPassedLabel(review)}</td>
              <td className="mc-rv-end">
                <Link
                  className="mc-button mc-rv-review"
                  to={problemPath(problem.slug, { from: "review" })}
                  aria-label={`Review ${problem.title}`}
                >
                  Review
                </Link>
              </td>
            </>
          ) : (
            <td>
              {review.days !== null && review.day !== null && dayLabel(review.days, review.day)}
            </td>
          )}
        </>
      )}
    </tr>
  );
}

const HEADS: Readonly<Record<Tab, readonly string[]>> = {
  due: ["Problem", "Topic", "Difficulty", "Step", "Last solved", "If you pass", ""],
  upcoming: ["Problem", "Topic", "Difficulty", "Step", "Comes back"],
  mastered: ["Problem", "Topic", "Difficulty", "Mastered on"],
};

/** What a tab with no problems says: Today's words for the first. */
function Empty({ tab }: { tab: Tab }) {
  if (tab === "due") {
    return (
      <div className="mc-rv-empty">
        <p>Nothing to review today. Solve a new problem and it comes back tomorrow.</p>
        <Link className="mc-button mc-button-primary" to={PROBLEMS}>
          Find a problem
        </Link>
      </div>
    );
  }
  return (
    <div className="mc-rv-empty">
      <p>
        {tab === "upcoming"
          ? "Nothing is waiting for a later day. A problem you solve comes back here."
          : "No problem is mastered yet. Pass its Day 30 review and it comes here."}
      </p>
    </div>
  );
}

function Table({ reviews, tab }: { reviews: readonly ReviewOf[]; tab: Tab }) {
  if (reviews.length === 0) return <Empty tab={tab} />;
  return (
    <table className="mc-rv-table">
      <thead>
        <tr>
          {HEADS[tab].map((name, at) => (
            // The heads of one table never move.
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed row
            <th key={at} scope="col" className={name === "" ? "mc-rv-end" : undefined}>
              {name === "" ? <span className="mc-sr-only">Review</span> : name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {reviews.map((review) => (
          <Row key={review.problem.slug} review={review} tab={tab} />
        ))}
      </tbody>
    </table>
  );
}

const STAGES = ["Solved", "Day 1", "Day 3", "Day 7", "Day 30"] as const;

/**
 * What a review is, behind "How it works": the rule in words, then "Solved → Day 1 → Day 3 → Day 7 →
 * Day 30 → Mastered". It is open until a first review is done, as it is read once, and folds after.
 */
function HowItWorks({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const id = useId();
  return (
    <section className="mc-rv-how">
      <button
        type="button"
        className="mc-rv-how-toggle"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
      >
        How it works
        <ChevronRight className="lucide" aria-hidden="true" />
      </button>
      {open && (
        <div id={id}>
          <p className="mc-rv-intro">
            Solve each problem again without looking at your old code. Pass and it moves to the next
            step. Miss and it starts again from day 1. Your old code stays hidden until you submit.
          </p>
          <ol className="mc-rv-stages" aria-label="The steps">
            {STAGES.map((stage) => (
              <li key={stage}>
                <span className="mc-rv-stage">{stage}</span>
                <span className="mc-rv-arrow" aria-hidden="true">
                  →
                </span>
              </li>
            ))}
            <li>
              <span className="mc-rv-stage mc-rv-stage-done">Mastered</span>
            </li>
          </ol>
        </div>
      )}
    </section>
  );
}

function Queue({ reviews }: { reviews: Reviews }) {
  const [tab, setTab] = useState<Tab>("due");
  // Open for a first visit; folded once a review is done. The reader's own choice is kept after.
  const [how, setHow] = useState(() => !firstReviewDone(reviews));
  const id = useId();
  const tabs = useRef<HTMLDivElement>(null);
  const due = reviews.today;
  const first = due[0];

  const move = (event: KeyboardEvent) => {
    const at = TABS.findIndex(({ id: one }) => one === tab);
    const to = {
      ArrowRight: at + 1,
      ArrowLeft: at - 1,
      Home: 0,
      End: TABS.length - 1,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = TABS[(to + TABS.length) % TABS.length];
    if (!next) return;
    setTab(next.id);
    tabs.current?.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus();
  };

  return (
    <>
      <header className="mc-rv-head">
        <h1 className="mc-page-title">Review</h1>
        {first && (
          <Link
            className="mc-button mc-button-primary mc-rv-start"
            to={problemPath(first.problem.slug, { from: "review" })}
          >
            <Play aria-hidden="true" />
            Start review · {due.length}
          </Link>
        )}
      </header>
      <HowItWorks open={how} onToggle={() => setHow((was) => !was)} />
      <div className="mc-rv-tabs" role="tablist" aria-label="Reviews" ref={tabs} onKeyDown={move}>
        {TABS.map(({ id: one, label }) => (
          <button
            key={one}
            id={`${id}-${one}`}
            data-tab={one}
            type="button"
            role="tab"
            aria-selected={tab === one}
            aria-controls={`${id}-panel`}
            tabIndex={tab === one ? 0 : -1}
            onClick={() => setTab(one)}
          >
            {label} <span className="mc-rv-count">{inTab(reviews, one).length}</span>
          </button>
        ))}
      </div>
      <div
        id={`${id}-panel`}
        role="tabpanel"
        aria-labelledby={`${id}-${tab}`}
        className="mc-rv-panel"
      >
        <Table reviews={inTab(reviews, tab)} tab={tab} />
      </div>
    </>
  );
}

/**
 * `#/review`: the review queue as the server gives it (`GET /api/reviews`; docs/design/mvp.md,
 * "Review"). What is due today, what comes back later and what is mastered, each in a tab; a problem
 * opens as a review, which the workspace starts, and the due ones go one after another with its
 * arrows (`from=review`).
 */
export function Review() {
  const api = useApi();
  // Each problem says whether its topics are hidden: a switch still being saved would be missed.
  const load = useCallback(
    async (signal: AbortSignal) => {
      await blindSettled(api);
      return readReviews(api, signal);
    },
    [api],
  );
  const result = useLoad(load);
  // The quick settings can hide the topics over this screen: the Topic pills follow at once.
  const { refresh } = result;
  useEffect(() => onBlindChange(api, refresh), [api, refresh]);
  return (
    <div className="mc-page mc-review">
      <div className="mc-page-inner">
        {result.status === "loading" && (
          <>
            <h1 className="mc-page-title">Review</h1>
            <Loading label="Reading the review queue…" />
          </>
        )}
        {result.status === "error" && (
          <>
            <h1 className="mc-page-title">Review</h1>
            <ErrorState
              title="Could not read the review queue"
              error={result.error}
              onRetry={result.reload}
            />
          </>
        )}
        {result.status === "ready" && <Queue reviews={result.data} />}
      </div>
    </div>
  );
}
