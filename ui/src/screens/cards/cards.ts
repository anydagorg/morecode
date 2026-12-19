/*
 * What Cards & quizzes and a lesson's Practice section show of a subject's decks and quizzes, worked
 * out from `GET /api/path` (a deck's counts and its place) and `GET /api/quizzes` (the best scores).
 * Nothing here counts a state: the server decides them (S6, S7, S8).
 */
import { type SubjectId, studyAddress } from "../../addresses";
import type { Schemas } from "../../api/client";
import type { Status } from "../../components/StatusDot";
import type { Path, Topic } from "../learn/path";

export type Quiz = Schemas["QuizSummary"];

/** A topic with a deck, with where it is on the path: the row of Flashcards. */
export type Deck = Topic;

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
 * "Study the N due": N counts every due card of the section. Sessions are one deck's (`POST
 * /api/decks/{subject}/{topic}/sessions`), so the button opens the first deck with a card due, in
 * the path's order; null when nothing is due.
 */
export function studyDue(subject: SubjectId, decks: readonly Deck[]): string | null {
  const first = decks.find((deck) => deck.due > 0);
  return first ? studyOf(subject, first) : null;
}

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

/** A deck's known cards in words: "6 of 14 known", or "new" before any card was answered. */
export const knownLabel = (deck: Pick<Deck, "known" | "due" | "cards">): string =>
  deck.known === 0 && deck.due === 0 ? "new" : `${deck.known} of ${deck.cards} known`;

/** A quiz's best score in words: "best 7 of 10", or "not taken". */
export const bestLabel = (quiz: Pick<Quiz, "best">): string =>
  quiz.best ? `best ${quiz.best.score} of ${quiz.best.questions}` : "not taken";

export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${n} ${n === 1 ? one : many}`;

/**
 * The quizzes in the path's order, topic by topic (as Learn lists them), each with its topic's
 * group. A quiz's topic is named as the path names it; one the path does not have comes last.
 */
export function quizRows(
  path: Pick<Path, "topics">,
  quizzes: readonly Quiz[],
): { quiz: Quiz; topic: Topic | undefined }[] {
  const at = (quiz: Quiz) => path.topics.findIndex((topic) => topic.name === quiz.topic);
  const place = (quiz: Quiz) => (at(quiz) < 0 ? path.topics.length : at(quiz));
  return quizzes
    .map((quiz, order) => ({ quiz, order }))
    .sort((a, b) => place(a.quiz) - place(b.quiz) || a.order - b.order)
    .map(({ quiz }) => ({ quiz, topic: path.topics[at(quiz)] }));
}
