import { ChevronRight, Play } from "lucide-react";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { Link } from "react-router";
import { PROBLEMS, SYSTEM_DESIGN } from "../addresses";
import { useApi } from "../api/context";
import { blindSettled, onBlindChange } from "../blind";
import { ReviewStep, reviewStepOf } from "../components/ReviewStep";
import { RowChevron, RowLink } from "../components/RowLink";
import { StepTip } from "../components/StepTip";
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
import { Bar } from "./Learn";
import { percent } from "./learn/path";
import { DIFFICULTIES } from "./problems/filters";
import { problemPath } from "./problems/ProblemTable";
import { DueGroups } from "./review/DueGroups";
import { decksIn, problemsIn } from "./review/groups";
import {
  type DeckRow as DeckOf,
  dueCards,
  firstReviewDone,
  ifPassedTip,
  inTab,
  lastDoneLabel,
  lastSolvedLabel,
  type QueueRow,
  rowAddress,
  rowDoes,
  rowKey,
  TABS,
  type Tab,
} from "./review/queue";
import "../components/list.css";
import "./review/review.css";

/*
 * The columns that leave as the list narrows, in this order (components/list.css): Last solved, then
 * Difficulty, which is on the second line again in the two-line form. A deck has fewer: its Last
 * studied is in no two-line row, and leaves the columns only for a large text.
 */
const LAST_SOLVED = "mc-list-leaves-2";
const DIFFICULTY = "mc-list-fact mc-list-leaves-3";
const LAST_STUDIED = "mc-list-leaves-4";

/** The class of a column's header: when it leaves, as its cells do. */
const LEAVES: Readonly<Record<string, string>> = {
  "": "mc-list-end",
  Difficulty: DIFFICULTY,
  "Last solved": LAST_SOLVED,
  "Last studied": LAST_STUDIED,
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

function Row({ review, tab }: { review: ReviewOf; tab: Tab }) {
  const { problem } = review;
  // None when it has none: a mastered one. Of a due one, its tooltip says what passing gives.
  const step = reviewStepOf(review.step);
  const id = useId();
  const tip = tab === "due" && step !== null ? id : undefined;
  return (
    <tr className="mc-link-row">
      <td className="mc-list-name">
        <RowLink
          to={problemPath(problem.slug, { from: "review" })}
          does={tab === "due" ? "review" : "open"}
          describedBy={tip}
        >
          {problem.title}
        </RowLink>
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
          <td className="mc-list-fact">
            {step !== null &&
              (tip === undefined ? (
                <ReviewStep step={step} />
              ) : (
                <StepTip step={step} id={tip}>
                  {ifPassedTip(review)}
                </StepTip>
              ))}
          </td>
          {tab === "due" ? (
            <td className={`mc-list-muted ${LAST_SOLVED}`}>{lastSolvedLabel(review)}</td>
          ) : (
            <td className="mc-list-fact">
              {review.days !== null && review.day !== null && dayLabel(review.days, review.day)}
            </td>
          )}
        </>
      )}
      <td className="mc-list-end">
        <RowChevron />
      </td>
    </tr>
  );
}

/**
 * A deck with cards due, as a row of Due today (S11, C2): its topic, how many cards are due, how
 * many are known, with Learn's bar, and when it was last studied.
 */
function DeckRow({ deck }: { deck: DeckOf }) {
  return (
    <tr className="mc-link-row">
      <td className="mc-list-name">
        <RowLink to={rowAddress(deck)} does={rowDoes(deck)}>
          {deck.name}
        </RowLink>
      </td>
      <td className="mc-list-fact">
        <span>
          {dueCards(deck)}
          <span className="mc-list-word"> due</span>
        </span>
      </td>
      <td className="mc-list-fact mc-list-muted">
        <span className="mc-rv-known">
          <Bar className="mc-share-progress" value={percent(deck.known, deck.cards)} />
          <span>
            {deck.known} of {deck.cards}
            <span className="mc-list-word"> known</span>
          </span>
        </span>
      </td>
      <td className={`mc-list-muted ${LAST_STUDIED}`}>{lastDoneLabel(deck)}</td>
      <td className="mc-list-end">
        <RowChevron />
      </td>
    </tr>
  );
}

const HEADS: Readonly<Record<Tab, readonly string[]>> = {
  due: ["Problem", "Topic", "Difficulty", "Step", "Last solved", ""],
  upcoming: ["Problem", "Topic", "Difficulty", "Step", "Comes back", ""],
  mastered: ["Problem", "Topic", "Difficulty", "Mastered on", ""],
};

const DECK_HEADS = ["Deck", "Due", "Known", "Last studied", ""];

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
            {name === "" ? <span className="mc-sr-only">Open</span> : name}
          </th>
        ))}
      </tr>
    </thead>
  );
}

function List({ heads, children }: { heads: readonly string[]; children: ReactNode }) {
  return (
    <div className="mc-list">
      <table className="mc-list-table">
        <Heads names={heads} />
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function ProblemList({ reviews, tab }: { reviews: readonly ReviewOf[]; tab: Tab }) {
  return (
    <List heads={HEADS[tab]}>
      {reviews.map((review) => (
        <Row key={review.problem.slug} review={review} tab={tab} />
      ))}
    </List>
  );
}

/**
 * Due today: the queue (S11), in a group per subject (C2). Problems and decks each have the columns
 * that fit them, so a subject with both due has a list of each under its label.
 */
function DueToday({ rows }: { rows: readonly QueueRow[] }) {
  return (
    <DueGroups rows={rows}>
      {(group) => {
        const problems = problemsIn(group.rows);
        const decks = decksIn(group.rows);
        return (
          <>
            {problems.length > 0 && <ProblemList reviews={problems} tab="due" />}
            {decks.length > 0 && (
              <List heads={DECK_HEADS}>
                {decks.map((deck) => (
                  <DeckRow key={rowKey(deck)} deck={deck} />
                ))}
              </List>
            )}
          </>
        );
      }}
    </DueGroups>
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
  // Today's queue, in the server's order: a deck with cards due is one row of it (S11, S12).
  const due = reviews.queue;
  const first = due[0];
  const listed = tab === "due" ? due : inTab(reviews, tab);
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
        {listed.length === 0 ? (
          <Empty tab={tab} />
        ) : tab === "due" ? (
          <DueToday rows={due} />
        ) : (
          <ProblemList reviews={inTab(reviews, tab)} tab={tab} />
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
