/*
 * What Cards & quizzes and a lesson's Practice section show of a subject's decks and quizzes, worked
 * out from `GET /api/path` (a deck's counts and its place) and `GET /api/quizzes` (the best scores).
 * Nothing here counts a state: the server decides them (S6, S7, S8).
 */
import { type SubjectId, studyAddress } from "../../addresses";
import type { Schemas } from "../../api/client";
import type { Status } from "../../components/StatusDot";
import type { Part, Path, Topic } from "../learn/path";

export type Quiz = Schemas["QuizSummary"];

/** A topic with a deck, with where it is on the path. */
export type Deck = Topic;

/** A lesson part of a deck (P5): the deck's cards that come from that wiki page. */
export type DeckPart = Schemas["DeckPart"];

/** The decks of a path, in the path's order: its topics that have cards. */
export const decksOf = (path: Pick<Path, "topics">): Deck[] =>
  path.topics.filter((topic) => topic.cards > 0);

/** What the section holds, for the line under its title. */
export function totalsOf(decks: readonly Deck[], quizzes: readonly Quiz[]) {
  return {
    cards: decks.reduce((sum, deck) => sum + deck.cards, 0),
    known: decks.reduce((sum, deck) => sum + deck.known, 0),
    due: decks.reduce((sum, deck) => sum + deck.due, 0),
    quizzes: quizzes.length,
    passed: quizzes.filter((quiz) => quiz.passed).length,
  };
}

/**
 * A deck's session: the due cards when some are due, else every card. A deck never answered has
 * none due, and the server refuses a session of due cards when none is (`nothing_due`).
 */
export const studyOf = (subject: SubjectId, deck: Pick<Deck, "slug" | "due">): string =>
  studyAddress(subject, deck.slug, deck.due > 0 ? undefined : { all: true });

/**
 * A part's session (P5): the part's due cards when some are due, else every card of the part, as
 * a deck's session does.
 */
export const studyOfPart = (
  subject: SubjectId,
  deck: Pick<Deck, "slug">,
  part: Pick<DeckPart, "slug" | "due">,
): string =>
  studyAddress(
    subject,
    deck.slug,
    part.due > 0 ? { part: part.slug } : { part: part.slug, all: true },
  );

/** A part's name: its title, or its slug when no installed pack has the page. */
export const partLabel = (part: Pick<DeckPart, "slug" | "title">): string =>
  part.title ?? part.slug;

/** The dot of a deck: done when every card is known (S6), started when one was answered. */
export const deckStatus = (deck: Pick<Deck, "known" | "cards" | "due">): Status =>
  deck.known === deck.cards && deck.cards > 0
    ? "done"
    : deck.known > 0 || deck.due > 0
      ? "progress"
      : "todo";

/** The dot of a quiz: passed, taken and not passed yet, or not taken. */
export const quizStatus = (quiz: Pick<Quiz, "passed" | "attempts">): Status =>
  quiz.passed ? "done" : quiz.attempts > 0 ? "progress" : "todo";

/** The dot of a topic's quizzes together (C11): done when all are passed, started when some are. */
export function quizzesStatus(quizzes: readonly Pick<Quiz, "passed">[]): Status {
  const passed = quizzes.filter((quiz) => quiz.passed).length;
  if (passed === 0) return "todo";
  return passed === quizzes.length ? "done" : "progress";
}

/** What a lesson says of its topic's deck (C11): "50 cards · 12 known · 15 due", "50 cards · new". */
export function deckMeta(deck: Pick<Deck, "known" | "due" | "cards">): string {
  const counts = [
    ...(deck.known > 0 ? [`${deck.known} known`] : []),
    ...(deck.due > 0 ? [`${deck.due} due`] : []),
  ];
  return [plural(deck.cards, "card"), ...(counts.length > 0 ? counts : ["new"])].join(" · ");
}

/** A deck's known cards in words: "6 of 14 known", or "new" before any card was answered. */
export const knownLabel = (deck: Pick<Deck, "known" | "due" | "cards">): string =>
  deck.known === 0 && deck.due === 0 ? "new" : `${deck.known} of ${deck.cards} known`;

/** A quiz's best score in words: "best 7 of 10", or "not taken". */
export const bestLabel = (quiz: Pick<Quiz, "best">): string =>
  quiz.best ? `best ${quiz.best.score} of ${quiz.best.questions}` : "not taken";

/**
 * What the row of a deck or of a part says in its link's name, and what opening it does (C3): "3 due,
 * study", "new, start", "5 of 5 known, study again".
 */
export function studyDoes(deck: Pick<Deck, "known" | "due" | "cards">): string {
  if (deck.due > 0) return `${deck.due} due, study`;
  const known = knownLabel(deck);
  if (deck.known === 0) return `${known}, start`;
  return `${known}, ${deck.known === deck.cards ? "study again" : "study"}`;
}

/** The same of a quiz: "not taken, take", "best 5 of 5, take again". */
export const quizDoes = (quiz: Pick<Quiz, "best" | "attempts">): string =>
  `${bestLabel(quiz)}, ${quiz.attempts > 0 ? "take again" : "take"}`;

export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${n} ${n === 1 ? one : many}`;

/** A lesson part's row (C4): its cards and its quiz, one of which it has. */
export interface PartRow {
  slug: string;
  name: string;
  cards: DeckPart | null;
  quiz: Quiz | null;
}

/** A topic's row (C4), and the rows it folds open into. */
export interface TopicRow {
  slug: string;
  name: string;
  /** Null for a topic with quizzes and no cards. */
  deck: Deck | null;
  /** Its quizzes, those of its parts too: what its Quiz cell counts. */
  quizzes: readonly Quiz[];
  /** The parts that have cards or a quiz, in the lesson's order; none when there are fewer than two. */
  parts: readonly PartRow[];
  /** The quizzes with a row of their own, after the parts: no other row leads to them. */
  own: readonly Quiz[];
}

/** Whether a topic folds open: it has a row to show under its own. */
export const folds = (row: Pick<TopicRow, "parts" | "own">): boolean =>
  row.parts.length + row.own.length > 0;

/** A topic's parts that have cards or a quiz; a part that is not in the lesson comes after. */
function partRows(
  lesson: readonly Pick<Part, "slug" | "title">[],
  cards: readonly DeckPart[],
  quizzes: readonly Quiz[],
): PartRow[] {
  const named = lesson.map(({ slug, title }) => ({ slug, name: title }));
  const others = cards
    .filter((part) => !lesson.some(({ slug }) => slug === part.slug))
    .map((part) => ({ slug: part.slug, name: partLabel(part) }));
  return [...named, ...others]
    .map((part) => ({
      ...part,
      cards: cards.find((one) => one.slug === part.slug && one.cards > 0) ?? null,
      quiz: quizzes.find((quiz) => quiz.part === part.slug) ?? null,
    }))
    .filter((part) => part.cards || part.quiz);
}

/**
 * The rows of Cards & quizzes: a topic for each that has cards or a quiz, in the path's order. A
 * topic with fewer than two parts is one row, unless it has several quizzes, as a row leads to one.
 */
export function topicRows(
  path: Pick<Path, "topics">,
  decks: readonly Pick<Schemas["DeckState"], "topic" | "parts">[],
  quizzes: readonly Quiz[],
): TopicRow[] {
  const rows = path.topics.map((topic): TopicRow => {
    const own = quizzes.filter((quiz) => quiz.topic === topic.name);
    const cards = decks.find((deck) => deck.topic === topic.slug)?.parts ?? [];
    const parts = partRows(topic.lesson.parts, cards, own);
    const row = {
      slug: topic.slug,
      name: topic.name,
      deck: topic.cards > 0 ? topic : null,
      quizzes: own,
    };
    return parts.length < 2
      ? { ...row, parts: [], own: own.length > 1 ? own : [] }
      : { ...row, parts, own: own.filter((quiz) => !parts.some((part) => part.quiz === quiz)) };
  });
  // A quiz on a topic the path does not have is still one to take.
  const lost = quizzes
    .filter((quiz) => !path.topics.some((topic) => topic.name === quiz.topic))
    .map((quiz) => ({
      slug: quiz.slug,
      name: quiz.title,
      deck: null,
      quizzes: [quiz],
      parts: [],
      own: [],
    }));
  return [...rows.filter((row) => row.deck || row.quizzes.length > 0), ...lost];
}
