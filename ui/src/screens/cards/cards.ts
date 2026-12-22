/*
 * What Cards & quizzes and a lesson's Practice section show of a subject's decks and quizzes, worked
 * out from `GET /api/path` (a deck's counts and its place) and `GET /api/quizzes` (the best scores).
 * Nothing here counts a state: the server decides them (S6, S7, S8).
 */
import { type SubjectId, studyAddress, studyDueAddress } from "../../addresses";
import type { Schemas } from "../../api/client";
import type { Status } from "../../components/StatusDot";
import type { Path, Topic } from "../learn/path";

export type Quiz = Schemas["QuizSummary"];

/** A topic with a deck, with where it is on the path: the row of Flashcards. */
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

/**
 * "Study the N due": one session of every due card of the section, across its decks (`POST
 * /api/card-sessions`), so it holds the N the button counts; null when nothing is due.
 */
export function studyDue(subject: SubjectId, decks: readonly Deck[]): string | null {
  return decks.some((deck) => deck.due > 0) ? studyDueAddress(subject) : null;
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
