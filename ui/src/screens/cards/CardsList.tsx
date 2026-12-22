/*
 * The list of Cards & quizzes (C4; docs/architecture/ui.md, "Cards & quizzes"): a row per topic,
 * which folds open into its lesson parts, each with how many of its cards are known and its quiz. A
 * row is the link to its cards (C3), and its Quiz cell a second one, to the quiz. It is a component of
 * its own so that another page can show it: it needs the rows (`useCards`) and nothing of the screen.
 */
import { ChevronDown, ChevronRight } from "lucide-react";
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { Link, useLocation } from "react-router";
import { quizAddress, type SubjectId } from "../../addresses";
import { useApi } from "../../api/context";
import { RowChevron, RowLink } from "../../components/RowLink";
import { StatusDot } from "../../components/StatusDot";
import { openDeck, useOpenDecks } from "../../openDecks";
import { Bar } from "../Learn";
import { percent } from "../learn/path";
import {
  bestLabel,
  type Deck,
  deckStatus,
  folds,
  type PartRow,
  plural,
  type Quiz,
  quizDoes,
  studyDoes,
  studyOf,
  studyOfPart,
  type TopicRow,
} from "./cards";
import { openedFrom } from "./origin";
import "../../components/list.css";
import "./cards.css";

const here = { from: "cards" } as const;
const quizLink = (quiz: Quiz) => openedFrom(quizAddress(quiz.slug), here);

/** A word that a column's header says, so that only the two-line form shows it (C1). */
const Narrow = ({ children }: { children: string }) => (
  <span className="mc-list-narrow">{children}</span>
);

/** The bar and "3 of 5", or "5 cards" while none was studied. */
function Known({ of }: { of: Pick<Deck, "cards" | "known" | "due"> }) {
  // A card answered wrong is due until it is known, so neither known nor due is not studied.
  if (of.known === 0 && of.due === 0) return plural(of.cards, "card");
  return (
    <span className="mc-cards-known">
      <Bar className="mc-share-progress" value={percent(of.known, of.cards)} />
      <span>
        {of.known} of {of.cards}
        <Narrow> known</Narrow>
      </span>
    </span>
  );
}

const quizState = (quiz: Quiz): string =>
  quiz.passed ? "Passed" : quiz.attempts > 0 ? "Not passed yet" : "Not taken";

/** The tick when it is passed, else the empty ring, and the best score once it was taken. */
function QuizMark({ quiz }: { quiz: Quiz }) {
  return (
    <>
      <Narrow>Quiz</Narrow>
      <StatusDot status={quiz.passed ? "done" : "todo"} name={quizState(quiz)} />
      {quiz.best && <span>{`${quiz.best.score} of ${quiz.best.questions}`}</span>}
    </>
  );
}

/** A row of the list. Its Quiz cell is a link when the row opens something else than that quiz. */
function Row({
  className,
  dot,
  name,
  known,
  quiz,
  quizLinked = false,
  passed,
  due,
  opens,
}: {
  className?: string | undefined;
  dot?: ReactNode;
  name: ReactNode;
  known: Pick<Deck, "cards" | "known" | "due"> | null;
  quiz: Quiz | null;
  quizLinked?: boolean;
  /** "2 of 10 passed", over a topic's quizzes. */
  passed?: ReactNode;
  due: number;
  /** Whether the row is a link. */
  opens: boolean;
}) {
  const kinds = [opens ? "mc-link-row" : "", className ?? ""].filter(Boolean).join(" ");
  return (
    <tr className={kinds}>
      <td className="mc-list-state">{dot}</td>
      <td className="mc-list-name">{name}</td>
      <td className="mc-list-fact mc-list-muted">{known && <Known of={known} />}</td>
      <td className={`mc-list-fact mc-list-muted${quiz && quizLinked ? " mc-row-second" : ""}`}>
        {quiz &&
          (quizLinked ? (
            <Link
              className="mc-cards-quiz"
              to={quizLink(quiz)}
              aria-label={`Quiz: ${quiz.title}, ${bestLabel(quiz)}`}
              title={quizState(quiz)}
            >
              <QuizMark quiz={quiz} />
            </Link>
          ) : (
            <span className="mc-cards-quiz">
              <QuizMark quiz={quiz} />
            </span>
          ))}
        {passed}
      </td>
      <td className="mc-list-due">{due > 0 && <span className="mc-cards-due">{due} due</span>}</td>
      <td className="mc-list-end">{opens && <RowChevron />}</td>
    </tr>
  );
}

/** A topic's row: its cards' session, or its one quiz when it has no cards. */
function Topic({
  subject,
  row,
  open,
  onToggle,
}: {
  subject: SubjectId;
  row: TopicRow;
  open: boolean;
  onToggle: () => void;
}) {
  const { deck, name, quizzes } = row;
  const folding = folds(row);
  const quiz = folding ? null : (quizzes[0] ?? null);
  const inside = row.parts.length > 0 ? "parts" : "quizzes";
  return (
    <Row
      className={folding ? "mc-cards-folding" : undefined}
      dot={deck && <StatusDot status={deckStatus(deck)} />}
      name={
        <>
          {folding && (
            <button
              type="button"
              className="mc-cards-chevron"
              aria-expanded={open}
              aria-label={`${open ? "Hide" : "Show"} the ${inside} of ${name}`}
              onClick={onToggle}
            >
              {open ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
            </button>
          )}
          {deck ? (
            <RowLink
              to={openedFrom(studyOf(subject, deck), here)}
              does={`flashcards, ${studyDoes(deck)}`}
            >
              {name}
            </RowLink>
          ) : quiz ? (
            <RowLink to={quizLink(quiz)} does={`quiz, ${quizDoes(quiz)}`}>
              {name}
            </RowLink>
          ) : (
            // Several quizzes and no cards: there is no one thing to open.
            <span className="mc-cards-name">{name}</span>
          )}
          {folding && (
            <span className="mc-cards-parts">
              {inside === "parts"
                ? plural(row.parts.length, "part")
                : plural(quizzes.length, "quiz", "quizzes")}
            </span>
          )}
        </>
      }
      known={deck}
      quiz={quiz}
      quizLinked={deck !== null}
      passed={
        folding &&
        quizzes.length > 0 && (
          <span>
            {quizzes.filter((one) => one.passed).length} of {quizzes.length}
            <Narrow> quizzes</Narrow> passed
          </span>
        )
      }
      due={deck?.due ?? 0}
      opens={deck !== null || quiz !== null}
    />
  );
}

/** A part's row: its cards' session, or its quiz when it has no cards. */
function LessonPart({
  subject,
  topic,
  part,
}: {
  subject: SubjectId;
  topic: Pick<TopicRow, "slug" | "name">;
  part: PartRow;
}) {
  const { cards, quiz } = part;
  const to = cards
    ? openedFrom(studyOfPart(subject, topic, cards), here)
    : quiz
      ? quizLink(quiz)
      : null;
  if (to === null) return null;
  const does = cards ? studyDoes(cards) : quiz ? `quiz ${quizDoes(quiz)}` : "";
  return (
    <Row
      className="mc-cards-part"
      dot={cards && <StatusDot status={deckStatus(cards)} />}
      name={
        <RowLink to={to} does={`part of ${topic.name}, ${does}`}>
          {part.name}
        </RowLink>
      }
      known={cards}
      quiz={quiz}
      quizLinked={cards !== null}
      due={cards?.due ?? 0}
      opens
    />
  );
}

/** A quiz that no part's row leads to. */
function OwnQuiz({ quiz }: { quiz: Quiz }) {
  return (
    <Row
      className="mc-cards-part"
      name={
        <RowLink to={quizLink(quiz)} does={`quiz, ${quizDoes(quiz)}`}>
          {quiz.title}
        </RowLink>
      }
      known={null}
      quiz={quiz}
      due={0}
      opens
    />
  );
}

export function CardsList({
  subject,
  rows,
  at = null,
}: {
  subject: SubjectId;
  rows: readonly TopicRow[];
  /** The slug of the topic a link opened the list at: open, and in view (`cardsAt`). */
  at?: string | null;
}) {
  const api = useApi();
  const kept = useOpenDecks(api);
  const { key: visit } = useLocation();
  const keyOf = (row: TopicRow) => `${subject}/${row.slug}`;
  const linked = rows.find((row) => row.slug === at);
  const linkedKey = linked && folds(linked) ? keyOf(linked) : null;
  const open = kept ?? (linkedKey ? [linkedKey] : []);
  const shown = linked !== undefined && (linkedKey === null || open.includes(linkedKey));

  // A visit opens the topic once, as a press on its chevron does: folded again, it stays folded.
  const opened = useRef<string>(undefined);
  useLayoutEffect(() => {
    if (linkedKey === null || kept === undefined || opened.current === visit) return;
    opened.current = visit;
    if (!kept.includes(linkedKey)) void openDeck(api, linkedKey, true).catch(() => {});
  }, [api, kept, linkedKey, visit]);

  const group = useRef<HTMLTableSectionElement>(null);
  const seen = useRef<string>(undefined);
  useLayoutEffect(() => {
    if (!shown || seen.current === visit) return;
    seen.current = visit;
    // All its rows when they fit, else from the topic's own. jsdom has no scrollIntoView.
    const all = group.current?.rows;
    all?.[all.length - 1]?.scrollIntoView?.({ block: "nearest" });
    all?.[0]?.scrollIntoView?.({ block: "nearest" });
  }, [shown, visit]);

  if (rows.length === 0) {
    return (
      <p className="mc-cards-empty">
        No topic has cards or a quiz yet. When a pack brings some, they are listed here.
      </p>
    );
  }
  return (
    <div className="mc-list">
      <table className="mc-list-table">
        <thead>
          <tr>
            <th scope="col" className="mc-list-state">
              <span className="mc-sr-only">State</span>
            </th>
            <th scope="col">Topic and part</th>
            <th scope="col">Cards known</th>
            <th scope="col">Quiz</th>
            <th scope="col">Due</th>
            <th scope="col" className="mc-list-end">
              <span className="mc-sr-only">Open</span>
            </th>
          </tr>
        </thead>
        {rows.map((row) => {
          const isOpen = folds(row) && open.includes(keyOf(row));
          return (
            <tbody key={row.slug} className="mc-cards-topic" ref={row === linked ? group : null}>
              <Topic
                subject={subject}
                row={row}
                open={isOpen}
                onToggle={() => void openDeck(api, keyOf(row), !isOpen).catch(() => {})}
              />
              {isOpen &&
                row.parts.map((part) => (
                  <LessonPart key={part.slug} subject={subject} topic={row} part={part} />
                ))}
              {isOpen && row.own.map((quiz) => <OwnQuiz key={quiz.slug} quiz={quiz} />)}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
