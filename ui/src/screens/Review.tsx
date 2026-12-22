import { ChevronRight, Play } from "lucide-react";
import { type KeyboardEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { PROBLEMS, SYSTEM_DESIGN } from "../addresses";
import { useApi } from "../api/context";
import { blindSettled, onBlindChange } from "../blind";
import { ListAction } from "../components/ListAction";
import { ReviewStep, reviewStepOf } from "../components/ReviewStep";
import {
  dayLabel,
  formatDay,
  type Review as ReviewOf,
  type Reviews,
  readReviews,
} from "../reviews";
import { ErrorState, Loading } from "../shell/states";
import { useSubjects } from "../shell/subjects";
import { useLoad } from "../shell/useLoad";
import { DIFFICULTIES } from "./problems/filters";
import { problemPath } from "./problems/ProblemTable";
import {
  DECK_IF_PASSED,
  type DeckRow as DeckOf,
  dueCards,
  firstReviewDone,
  ifPassedLabel,
  inTab,
  knownWords,
  lastDoneLabel,
  lastSolvedLabel,
  type QueueRow,
  rowAddress,
  rowKey,
  SUBJECT_NAMES,
  TABS,
  type Tab,
} from "./review/queue";
import "./review/review.css";

/*
 * The columns that leave as the list narrows, in this order (components/list.css): If you pass, Last
 * done, then Difficulty, which is on the second line again in the two-line form.
 */
const IF_PASSED = "mc-list-leaves-1";
const LAST = "mc-list-leaves-2";
const DIFFICULTY = "mc-list-fact mc-list-leaves-3";

/** The class of a column's header: when it leaves, as its cells do. */
const LEAVES: Readonly<Record<string, string>> = {
  "": "mc-list-end",
  Difficulty: DIFFICULTY,
  "Last solved": LAST,
  "Last done": LAST,
  "If you pass": IF_PASSED,
};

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
  return <td className="mc-list-fact">{step !== null && <ReviewStep step={step} />}</td>;
}

function Row({ review, tab }: { review: ReviewOf; tab: Tab }) {
  const { problem } = review;
  return (
    <tr>
      <td className="mc-list-name">
        <Link className="mc-list-link" to={problemPath(problem.slug, { from: "review" })}>
          {problem.title}
        </Link>
      </td>
      <td className="mc-list-fact">
        <TopicPill review={review} />
      </td>
      <td className={DIFFICULTY}>
        <DifficultyPill review={review} />
      </td>
      {tab === "mastered" ? (
        <td className="mc-list-fact mc-list-muted">
          {review.mastered_on === null ? "" : formatDay(review.mastered_on)}
        </td>
      ) : (
        <>
          <StepCell review={review} />
          {tab === "due" ? (
            <>
              <td className={`mc-list-muted ${LAST}`}>{lastSolvedLabel(review)}</td>
              <td className={IF_PASSED}>{ifPassedLabel(review)}</td>
              <td className="mc-list-end">
                <ListAction
                  to={problemPath(problem.slug, { from: "review" })}
                  word="Review"
                  name={problem.title}
                  icon={Play}
                />
              </td>
            </>
          ) : (
            <td className="mc-list-fact">
              {review.days !== null && review.day !== null && dayLabel(review.days, review.day)}
            </td>
          )}
        </>
      )}
    </tr>
  );
}

/**
 * A deck with cards due, as a row of Due today (S11): its topic, its subject as the Topic pill, how
 * many cards are due where a problem has its difficulty, how many are known where it has its step,
 * when it was last studied, and that each card keeps its own days.
 */
function DeckRow({ deck }: { deck: DeckOf }) {
  const to = rowAddress(deck);
  return (
    <tr>
      <td className="mc-list-name">
        <Link className="mc-list-link" to={to}>
          {deck.name}
        </Link>
      </td>
      <td className="mc-list-fact">
        <span className="mc-rv-pill mc-rv-topic">{SUBJECT_NAMES[deck.subject]}</span>
      </td>
      <td className={`mc-rv-cards ${DIFFICULTY}`}>{dueCards(deck)}</td>
      <td className="mc-list-fact mc-list-muted">{knownWords(deck)}</td>
      <td className={`mc-list-muted ${LAST}`}>{lastDoneLabel(deck)}</td>
      <td className={IF_PASSED}>{DECK_IF_PASSED}</td>
      <td className="mc-list-end">
        <ListAction to={to} word="Review" name={deck.name} icon={Play} />
      </td>
    </tr>
  );
}

const HEADS: Readonly<Record<Tab, readonly string[]>> = {
  due: ["Problem", "Topic", "Difficulty", "Step", "Last solved", "If you pass", ""],
  upcoming: ["Problem", "Topic", "Difficulty", "Step", "Comes back"],
  mastered: ["Problem", "Topic", "Difficulty", "Mastered on"],
};

/** Due today's heads once a deck is among the problems: a row is not always a problem. */
const DUE_WITH_DECKS = ["To review", "Topic", "Difficulty", "Step", "Last done", "If you pass", ""];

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

function Heads({ names }: { names: readonly string[] }) {
  return (
    <thead>
      <tr>
        {names.map((name, at) => (
          // The heads of one table never move.
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed row
          <th key={at} scope="col" className={LEAVES[name]}>
            {name === "" ? <span className="mc-sr-only">Review</span> : name}
          </th>
        ))}
      </tr>
    </thead>
  );
}

function Table({ reviews, tab }: { reviews: readonly ReviewOf[]; tab: Tab }) {
  if (reviews.length === 0) return <Empty tab={tab} />;
  return (
    <div className="mc-list">
      <table className="mc-list-table">
        <Heads names={HEADS[tab]} />
        <tbody>
          {reviews.map((review) => (
            <Row key={review.problem.slug} review={review} tab={tab} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Due today: the queue, problems and decks with cards due in one (S11). */
function DueTable({ rows }: { rows: readonly QueueRow[] }) {
  if (rows.length === 0) return <Empty tab="due" />;
  const decks = rows.some((row) => row.kind === "deck");
  return (
    <div className="mc-list">
      <table className="mc-list-table">
        <Heads names={decks ? DUE_WITH_DECKS : HEADS.due} />
        <tbody>
          {rows.map((row) =>
            row.kind === "deck" ? (
              <DeckRow key={rowKey(row)} deck={row} />
            ) : (
              <Row key={rowKey(row)} review={row} tab="due" />
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

const STAGES = ["Solved", "Day 1", "Day 3", "Day 7", "Day 30"] as const;

/**
 * What a review is, behind "How it works": the rule in words, then "Solved → Day 1 → Day 3 → Day 7 →
 * Day 30 → Mastered". It is open until a first review is done, as it is read once, and folds after.
 */
function HowItWorks({
  open,
  cards,
  onToggle,
}: {
  open: boolean;
  /** A pack with flashcards is installed: the rule says what a card does too. */
  cards: boolean;
  onToggle: () => void;
}) {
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
          {cards ? (
            <p className="mc-rv-intro">
              Solve each problem again without looking at your old answer, and go through each due
              card again. A problem moves one step at a time; each card keeps its own day.
            </p>
          ) : (
            <p className="mc-rv-intro">
              Solve each problem again without looking at your old code. Pass and it moves to the
              next step. Miss and it starts again from day 1. Your old code stays hidden until you
              submit.
            </p>
          )}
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
  // Today's queue: a deck with cards due is one row among the problems (S11, S12).
  const due = reviews.queue;
  const first = due[0];
  const cards = useSubjects().some((subject) => subject.id === SYSTEM_DESIGN);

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
          <Link className="mc-button mc-button-primary mc-rv-start" to={rowAddress(first)}>
            <Play aria-hidden="true" />
            Start review · {due.length}
          </Link>
        )}
      </header>
      <HowItWorks open={how} cards={cards} onToggle={() => setHow((was) => !was)} />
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
            {label}{" "}
            <span className="mc-rv-count">
              {one === "due" ? due.length : inTab(reviews, one).length}
            </span>
          </button>
        ))}
      </div>
      <div
        id={`${id}-panel`}
        role="tabpanel"
        aria-labelledby={`${id}-${tab}`}
        className="mc-rv-panel"
      >
        {tab === "due" ? (
          <DueTable rows={due} />
        ) : (
          <Table reviews={inTab(reviews, tab)} tab={tab} />
        )}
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
