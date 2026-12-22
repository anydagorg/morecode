/*
 * `#/cards`: Cards & quizzes, System design's counterpart of Problems (S3, S9; docs/design/mvp.md,
 * "System design"). Two tabs. Flashcards: a row per topic that has a deck, in Learn's order and under
 * Learn's groups, with its cards, how many are known and due, and Study or Start. Quizzes: a row per
 * quiz with its best score and Take or Retake. **Study the N due**, the section's own review, opens
 * the first deck with a card due. Everything is `GET /api/path` and `GET /api/quizzes`; a row opens a
 * full-screen session or quiz (#459), which names its back after where it was opened from.
 */
import { ChevronDown, ChevronRight, Layers } from "lucide-react";
import { type KeyboardEvent, useCallback, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { CARDS, quizAddress, SYSTEM_DESIGN } from "../addresses";
import { type Schemas, unwrap } from "../api/client";
import { useApi } from "../api/context";
import { ListAction } from "../components/ListAction";
import { SectionLabel } from "../components/SectionLabel";
import { StatusDot } from "../components/StatusDot";
import { openDeck, useOpenDecks } from "../openDecks";
import { EmptyState, ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import {
  bestLabel,
  type Deck,
  type DeckPart,
  deckStatus,
  decksOf,
  knownLabel,
  partLabel,
  partVerb,
  plural,
  type Quiz,
  quizRows,
  quizStatus,
  studyDue,
  studyOf,
  studyOfPart,
  totalsOf,
} from "./cards/cards";
import { openedFrom } from "./cards/origin";
import { type Path, readPath } from "./learn/path";
import "./review/review.css";
import "./learn/learn.css";
import "./cards/cards.css";

type Tab = "flashcards" | "quizzes";

const here = { from: "cards" } as const;

/*
 * The columns that leave as the list narrows, those that say least first (components/list.css). The
 * rows are in the groups' order, and "12 of 50 known" has the cards in it; most quizzes have the
 * same number of questions, and a quiz's title says its topic or its part. In the two-line form a
 * deck has how many cards are known under its name, a quiz its topic and its best score.
 */
const DECK_GROUP = "mc-list-leaves-2";
const DECK_CARDS = "mc-list-leaves-3";
const QUIZ_GROUP = "mc-list-leaves-1";
const QUESTIONS = "mc-list-leaves-2";
const QUIZ_TOPIC = "mc-list-fact mc-list-leaves-3";

function GroupPill({ group }: { group: string | null }) {
  return group === null ? null : (
    <span className="mc-rv-pill mc-rv-topic" title={group}>
      {group}
    </span>
  );
}

/**
 * A deck's row, and, open, its parts' rows under it (P5). A deck whose cards name two or more parts
 * folds open with a chevron before its name; its parts are in the lesson's order, each with its own
 * counts and button, and which decks are open is kept as the `open_decks` setting.
 */
function DeckRow({
  deck,
  parts,
  open,
  onToggle,
}: {
  deck: Deck;
  parts: readonly DeckPart[];
  open: boolean;
  onToggle: () => void;
}) {
  const address = openedFrom(studyOf(SYSTEM_DESIGN, deck), here);
  const due = deck.due > 0;
  // A deck none of whose cards was answered is started, not studied.
  const verb = knownLabel(deck) === "new" ? "Start" : "Study";
  const folded = parts.length >= 2;
  return (
    <>
      <tr className={folded ? "mc-cards-deck" : undefined}>
        <td className="mc-list-state">
          <StatusDot status={deckStatus(deck)} />
        </td>
        <td className="mc-list-name">
          {folded && (
            <button
              type="button"
              className="mc-cards-chevron"
              aria-expanded={open}
              aria-label={
                open ? `Hide the parts of ${deck.name}` : `Show the parts of ${deck.name}`
              }
              onClick={onToggle}
            >
              {open ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
            </button>
          )}
          <Link className="mc-list-link" to={address}>
            {deck.name}
          </Link>
          {folded && <span className="mc-cards-parts">{plural(parts.length, "part")}</span>}
        </td>
        <td className={DECK_GROUP}>
          <GroupPill group={deck.group} />
        </td>
        <td className={`mc-list-muted ${DECK_CARDS}`}>{plural(deck.cards, "card")}</td>
        <td className="mc-list-fact mc-list-muted">{knownLabel(deck)}</td>
        <td className="mc-list-due">
          {due && <span className="mc-cards-due">{deck.due} due</span>}
        </td>
        <td className="mc-list-end">
          <ListAction to={address} word={verb} name={deck.name} primary={due} />
        </td>
      </tr>
      {open && parts.map((part) => <PartRow key={part.slug} deck={deck} part={part} />)}
    </>
  );
}

/** A part's row: the same columns as its deck's, over the part's cards only. */
function PartRow({ deck, part }: { deck: Deck; part: DeckPart }) {
  const name = partLabel(part);
  const due = part.due > 0;
  const verb = partVerb(part);
  const address = openedFrom(studyOfPart(SYSTEM_DESIGN, deck, part), here);
  return (
    <tr className="mc-cards-part">
      <td className="mc-list-state">
        <StatusDot status={deckStatus(part)} />
      </td>
      <td className="mc-list-name">{name}</td>
      <td className={DECK_GROUP} />
      <td className={`mc-list-muted ${DECK_CARDS}`}>{plural(part.cards, "card")}</td>
      <td className="mc-list-fact mc-list-muted">{knownLabel(part)}</td>
      <td className="mc-list-due">{due && <span className="mc-cards-due">{part.due} due</span>}</td>
      <td className="mc-list-end">
        <ListAction to={address} word={verb} name={name} primary={due} />
      </td>
    </tr>
  );
}

function Flashcards({
  decks,
  partsOf,
}: {
  decks: readonly Deck[];
  partsOf: (deck: Deck) => readonly DeckPart[];
}) {
  const api = useApi();
  const open = useOpenDecks(api) ?? [];
  if (decks.length === 0) {
    return (
      <p className="mc-cards-empty">
        No topic has flashcards yet. When a pack brings a deck, it is listed here.
      </p>
    );
  }
  return (
    <div className="mc-list">
      <table className="mc-list-table mc-cards-table">
        <thead>
          <tr>
            <th scope="col" className="mc-list-state">
              <span className="mc-sr-only">State</span>
            </th>
            <th scope="col">Deck</th>
            <th scope="col" className={DECK_GROUP}>
              Group
            </th>
            <th scope="col" className={DECK_CARDS}>
              Cards
            </th>
            <th scope="col">Known</th>
            <th scope="col">Due</th>
            <th scope="col" className="mc-list-end">
              <span className="mc-sr-only">Study</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {decks.map((deck) => {
            const parts = partsOf(deck);
            return (
              <DeckRow
                key={deck.slug}
                deck={deck}
                parts={parts}
                open={open.includes(`${SYSTEM_DESIGN}/${deck.slug}`)}
                onToggle={() =>
                  void openDeck(
                    api,
                    `${SYSTEM_DESIGN}/${deck.slug}`,
                    !open.includes(`${SYSTEM_DESIGN}/${deck.slug}`),
                  )
                }
              />
            );
          })}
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
      <td className="mc-list-state">
        <StatusDot status={quizStatus(quiz)} />
      </td>
      <td className="mc-list-name">
        <Link className="mc-list-link" to={address}>
          {quiz.title}
        </Link>
      </td>
      <td className={`mc-list-muted ${QUIZ_TOPIC}`}>
        <span className="mc-list-cut" title={quiz.topic}>
          {quiz.topic}
        </span>
      </td>
      <td className={QUIZ_GROUP}>
        <GroupPill group={group} />
      </td>
      <td className={`mc-list-muted ${QUESTIONS}`}>{plural(quiz.question_count, "question")}</td>
      <td className="mc-list-fact mc-list-muted">
        {bestLabel(quiz)}
        {quiz.passed && <span className="mc-cards-passed">passed</span>}
      </td>
      <td className="mc-list-end">
        <ListAction
          to={address}
          word={taken ? "Retake" : "Take"}
          name={quiz.title}
          primary={!taken}
        />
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
    <div className="mc-list">
      <table className="mc-list-table mc-cards-table">
        <thead>
          <tr>
            <th scope="col" className="mc-list-state">
              <span className="mc-sr-only">State</span>
            </th>
            <th scope="col">Quiz</th>
            <th scope="col" className={QUIZ_TOPIC}>
              Topic
            </th>
            <th scope="col" className={QUIZ_GROUP}>
              Group
            </th>
            <th scope="col" className={QUESTIONS}>
              Questions
            </th>
            <th scope="col">Best</th>
            <th scope="col" className="mc-list-end">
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

function Section({
  path,
  quizzes,
  decks,
}: {
  path: Path;
  quizzes: readonly Quiz[];
  decks: readonly Schemas["DeckState"][];
}) {
  const [tab, setTab] = useState<Tab>("flashcards");
  const id = useId();
  const tabs = useRef<HTMLDivElement>(null);
  const topics = decksOf(path);
  // A deck row's parts, from `GET /api/decks`, which counts them (P5).
  const partsOf = (deck: Deck): readonly DeckPart[] =>
    decks.find((one) => one.topic === deck.slug)?.parts ?? [];
  const totals = totalsOf(topics, quizzes);
  const study = studyDue(SYSTEM_DESIGN, topics);
  const counts: Record<Tab, number> = { flashcards: topics.length, quizzes: quizzes.length };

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
          <Flashcards decks={topics} partsOf={partsOf} />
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
      const [path, quizzes, decks] = await Promise.all([
        readPath(api, signal, SYSTEM_DESIGN),
        api.client
          .GET("/api/quizzes", { params: { query: { subject: SYSTEM_DESIGN } }, signal })
          .then((answer): Schemas["QuizSummary"][] => unwrap(answer)),
        api.client
          .GET("/api/decks", { params: { query: { subject: SYSTEM_DESIGN } }, signal })
          .then((answer): Schemas["DeckState"][] => unwrap(answer)),
      ]);
      return { path, quizzes, decks };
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
            <Section
              path={result.data.path}
              quizzes={result.data.quizzes}
              decks={result.data.decks}
            />
          ))}
      </div>
    </div>
  );
}
