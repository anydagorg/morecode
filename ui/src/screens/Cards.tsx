/*
 * `#/cards`: Cards & quizzes, System design's counterpart of Problems (S3, S9; docs/design/mvp.md,
 * "System design"). Two tabs. Flashcards: a row per topic that has a deck, in Learn's order and under
 * Learn's groups, with its cards, how many are known and due, and Study or Start. Quizzes: a row per
 * quiz with its best score and Take or Retake. **Study the N due**, the section's own review, opens
 * the first deck with a card due. Everything is `GET /api/path` and `GET /api/quizzes`; a row opens a
 * full-screen session or quiz (#459), which names its back after where it was opened from.
 */
import { Layers } from "lucide-react";
import { type KeyboardEvent, useCallback, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { CARDS, quizAddress, SYSTEM_DESIGN } from "../addresses";
import { type Schemas, unwrap } from "../api/client";
import { useApi } from "../api/context";
import { SectionLabel } from "../components/SectionLabel";
import { StatusDot } from "../components/StatusDot";
import { EmptyState, ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import {
  bestLabel,
  type Deck,
  deckStatus,
  decksOf,
  knownLabel,
  plural,
  type Quiz,
  quizRows,
  quizStatus,
  studyDue,
  studyOf,
  totalsOf,
} from "./cards/cards";
import { openedFrom } from "./cards/origin";
import { type Path, readPath } from "./learn/path";
import "./review/review.css";
import "./learn/learn.css";
import "./cards/cards.css";

type Tab = "flashcards" | "quizzes";

const here = { from: "cards" } as const;

function GroupPill({ group }: { group: string | null }) {
  return group === null ? null : (
    <span className="mc-rv-pill mc-rv-topic" title={group}>
      {group}
    </span>
  );
}

function DeckRow({ deck }: { deck: Deck }) {
  const address = openedFrom(studyOf(SYSTEM_DESIGN, deck), here);
  const due = deck.due > 0;
  // A deck none of whose cards was answered is started, not studied.
  const verb = knownLabel(deck) === "new" ? "Start" : "Study";
  return (
    <tr>
      <td className="mc-cards-dot">
        <StatusDot status={deckStatus(deck)} />
      </td>
      <td className="mc-rv-name">
        <Link className="mc-rv-link" to={address}>
          {deck.name}
        </Link>
      </td>
      <td>
        <GroupPill group={deck.group} />
      </td>
      <td className="mc-rv-muted">{plural(deck.cards, "card")}</td>
      <td className="mc-rv-muted">{knownLabel(deck)}</td>
      <td>{due && <span className="mc-cards-due">{deck.due} due</span>}</td>
      <td className="mc-rv-end">
        <Link
          className={`mc-button mc-rv-review${due ? " mc-button-primary" : ""}`}
          to={address}
          aria-label={`${verb} ${deck.name}`}
        >
          {verb}
        </Link>
      </td>
    </tr>
  );
}

function Flashcards({ decks }: { decks: readonly Deck[] }) {
  if (decks.length === 0) {
    return (
      <p className="mc-cards-empty">
        No topic has flashcards yet. When a pack brings a deck, it is listed here.
      </p>
    );
  }
  return (
    <div className="mc-cards-scroll">
      <table className="mc-rv-table mc-cards-table">
        <thead>
          <tr>
            <th scope="col" className="mc-cards-dot">
              <span className="mc-sr-only">State</span>
            </th>
            <th scope="col">Deck</th>
            <th scope="col">Group</th>
            <th scope="col">Cards</th>
            <th scope="col">Known</th>
            <th scope="col">Due</th>
            <th scope="col" className="mc-rv-end">
              <span className="mc-sr-only">Study</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {decks.map((deck) => (
            <DeckRow key={deck.slug} deck={deck} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function QuizRow({ quiz, group }: { quiz: Quiz; group: string | null }) {
  const address = openedFrom(quizAddress(quiz.slug), here);
  const taken = quiz.attempts > 0;
  return (
    <tr>
      <td className="mc-cards-dot">
        <StatusDot status={quizStatus(quiz)} />
      </td>
      <td className="mc-rv-name">
        <Link className="mc-rv-link" to={address}>
          {quiz.title}
        </Link>
      </td>
      <td>
        <span className="mc-rv-muted">{quiz.topic}</span>
      </td>
      <td>
        <GroupPill group={group} />
      </td>
      <td className="mc-rv-muted">{plural(quiz.question_count, "question")}</td>
      <td className="mc-rv-muted">
        {bestLabel(quiz)}
        {quiz.passed && <span className="mc-cards-passed">passed</span>}
      </td>
      <td className="mc-rv-end">
        <Link
          className={`mc-button mc-rv-review${taken ? "" : " mc-button-primary"}`}
          to={address}
          aria-label={`${taken ? "Retake" : "Take"} ${quiz.title}`}
        >
          {taken ? "Retake" : "Take"}
        </Link>
      </td>
    </tr>
  );
}

function Quizzes({ path, quizzes }: { path: Path; quizzes: readonly Quiz[] }) {
  if (quizzes.length === 0) {
    return (
      <p className="mc-cards-empty">
        No quiz yet. When a pack brings one for a topic, it is listed here.
      </p>
    );
  }
  return (
    <div className="mc-cards-scroll">
      <table className="mc-rv-table mc-cards-table">
        <thead>
          <tr>
            <th scope="col" className="mc-cards-dot">
              <span className="mc-sr-only">State</span>
            </th>
            <th scope="col">Quiz</th>
            <th scope="col">Topic</th>
            <th scope="col">Group</th>
            <th scope="col">Questions</th>
            <th scope="col">Best</th>
            <th scope="col" className="mc-rv-end">
              <span className="mc-sr-only">Take</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {quizRows(path, quizzes).map(({ quiz, topic }) => (
            <QuizRow key={quiz.slug} quiz={quiz} group={topic?.group ?? null} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

const TABS: readonly { id: Tab; label: string }[] = [
  { id: "flashcards", label: "Flashcards" },
  { id: "quizzes", label: "Quizzes" },
];

function Section({ path, quizzes }: { path: Path; quizzes: readonly Quiz[] }) {
  const [tab, setTab] = useState<Tab>("flashcards");
  const id = useId();
  const tabs = useRef<HTMLDivElement>(null);
  const decks = decksOf(path);
  const totals = totalsOf(decks, quizzes);
  const study = studyDue(SYSTEM_DESIGN, decks);
  const counts: Record<Tab, number> = { flashcards: decks.length, quizzes: quizzes.length };

  const move = (event: KeyboardEvent) => {
    const at = TABS.findIndex(({ id: one }) => one === tab);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: TABS.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = TABS[(to + TABS.length) % TABS.length];
    if (!next) return;
    setTab(next.id);
    tabs.current?.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus();
  };

  return (
    <>
      <header className="mc-cards-head">
        <div>
          <SectionLabel subject={SYSTEM_DESIGN} />
          <h1 className="mc-page-title">Cards &amp; quizzes</h1>
        </div>
        {study !== null && (
          <Link className="mc-button mc-button-primary mc-cards-study" to={openedFrom(study, here)}>
            Study the {totals.due} due
          </Link>
        )}
      </header>
      <p className="mc-learn-lede mc-cards-line">
        {plural(totals.cards, "card")} · {totals.known} known · {totals.due} due
        {totals.quizzes > 0 &&
          ` · ${totals.passed} of ${plural(totals.quizzes, "quiz", "quizzes")} passed`}{" "}
        · by topic, easiest first
      </p>
      <div
        className="mc-rv-tabs"
        role="tablist"
        aria-label="Cards and quizzes"
        ref={tabs}
        onKeyDown={move}
      >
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
            {label} <span className="mc-rv-count">{counts[one]}</span>
          </button>
        ))}
      </div>
      <div
        id={`${id}-panel`}
        role="tabpanel"
        aria-labelledby={`${id}-${tab}`}
        className="mc-rv-panel"
      >
        {tab === "flashcards" ? (
          <Flashcards decks={decks} />
        ) : (
          <Quizzes path={path} quizzes={quizzes} />
        )}
      </div>
    </>
  );
}

export function Cards() {
  const api = useApi();
  const load = useCallback(
    async (signal: AbortSignal) => {
      const [path, quizzes] = await Promise.all([
        readPath(api, signal, SYSTEM_DESIGN),
        api.client
          .GET("/api/quizzes", { params: { query: { subject: SYSTEM_DESIGN } }, signal })
          .then((answer): Schemas["QuizSummary"][] => unwrap(answer)),
      ]);
      return { path, quizzes };
    },
    [api],
  );
  const result = useLoad(load);
  return (
    <div className="mc-page mc-cards" data-place={CARDS}>
      <div className="mc-page-inner">
        {result.status === "loading" && (
          <>
            <h1 className="mc-sr-only">Cards &amp; quizzes</h1>
            <Loading label="Reading the decks and quizzes…" />
          </>
        )}
        {result.status === "error" && (
          <ErrorState
            title="Could not read the decks and quizzes"
            error={result.error}
            onRetry={result.reload}
          />
        )}
        {result.status === "ready" &&
          (result.data.path.topics.length === 0 ? (
            <EmptyState icon={Layers} title="Cards & quizzes">
              <p>No system design pack has a learning path to show.</p>
            </EmptyState>
          ) : (
            <Section path={result.data.path} quizzes={result.data.quizzes} />
          ))}
      </div>
    </div>
  );
}
