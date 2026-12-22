import { expect, test } from "vitest";
import type { Quiz } from "./cards";
import {
  bestLabel,
  type Deck,
  deckMeta,
  deckStatus,
  decksOf,
  folds,
  knownLabel,
  partLabel,
  quizDoes,
  quizStatus,
  quizzesStatus,
  studyDoes,
  studyOf,
  studyOfPart,
  topicRows,
  totalsOf,
} from "./cards";

const deck = (name: string, cards: number, known = 0, due = 0, group: string | null = null) =>
  ({ slug: name.toLowerCase().replaceAll(" ", "-"), name, group, cards, known, due }) as Deck;

const quiz = (title: string, topic: string, over: Partial<Quiz> = {}): Quiz => ({
  slug: title.toLowerCase().replaceAll(" ", "-"),
  pack: "sd",
  subject: "system-design",
  title,
  topic,
  question_count: 10,
  part: null,
  attempts: 0,
  passed: false,
  pass_percent: 80,
  ...over,
});

test("only the topics that have cards are decks, in the path's order", () => {
  const topics = [deck("A", 3), deck("B", 0), deck("C", 2)];
  expect(decksOf({ topics }).map(({ name }) => name)).toEqual(["A", "C"]);
});

test("the totals add the decks and count the quizzes passed", () => {
  const decks = [deck("A", 14, 14, 2), deck("B", 10, 0), deck("C", 14, 6, 3)];
  const quizzes = [quiz("One", "A", { passed: true }), quiz("Two", "C")];
  expect(totalsOf(decks, quizzes)).toEqual({
    cards: 38,
    known: 20,
    due: 5,
    quizzes: 2,
    passed: 1,
  });
});

test("a deck with cards due opens its due cards; one without opens every card", () => {
  expect(studyOf("system-design", deck("Caching", 14, 6, 3))).toBe("/study/system-design/caching");
  expect(studyOf("system-design", deck("Load balancing", 11))).toBe(
    "/study/system-design/load-balancing?all=1",
  );
});

test("a part's session holds the part's due cards, or every card when none is due (P5)", () => {
  const topic = deck("Caching", 14);
  expect(studyOfPart("system-design", topic, { slug: "cache-eviction", due: 2 })).toBe(
    "/study/system-design/caching?part=cache-eviction",
  );
  expect(studyOfPart("system-design", topic, { slug: "cache-eviction", due: 0 })).toBe(
    "/study/system-design/caching?part=cache-eviction&all=1",
  );
});

test("a row says its state and what opening it does: study, study again, start (C3)", () => {
  expect(studyDoes({ known: 3, cards: 5, due: 1 })).toBe("1 due, study");
  expect(studyDoes({ known: 5, cards: 5, due: 0 })).toBe("5 of 5 known, study again");
  expect(studyDoes({ known: 0, cards: 5, due: 0 })).toBe("new, start");
  expect(studyDoes({ known: 2, cards: 5, due: 0 })).toBe("2 of 5 known, study");
  expect(quizDoes(quiz("One", "A"))).toBe("not taken, take");
  const best = { score: 5, questions: 5 } as Quiz["best"];
  expect(quizDoes(quiz("One", "A", { attempts: 2, best }))).toBe("best 5 of 5, take again");
  expect(partLabel({ slug: "networking", title: "Networking" })).toBe("Networking");
  expect(partLabel({ slug: "networking", title: null })).toBe("networking");
});

test("a deck's dot and words follow its cards", () => {
  expect(deckStatus(deck("A", 14, 14, 2))).toBe("done");
  expect(deckStatus(deck("A", 14, 6, 3))).toBe("progress");
  expect(deckStatus(deck("A", 14, 0, 2))).toBe("progress");
  expect(deckStatus(deck("A", 14))).toBe("todo");
  expect(knownLabel(deck("A", 14, 6, 3))).toBe("6 of 14 known");
  expect(knownLabel(deck("A", 14))).toBe("new");
  // A deck answered wrong throughout was started: 0 known is not new.
  expect(knownLabel(deck("A", 14, 0, 14))).toBe("0 of 14 known");
});

test("a quiz's dot and best score", () => {
  expect(quizStatus({ passed: true, attempts: 2 })).toBe("done");
  expect(quizStatus({ passed: false, attempts: 1 })).toBe("progress");
  expect(quizStatus({ passed: false, attempts: 0 })).toBe("todo");
  expect(bestLabel({})).toBe("not taken");
  expect(bestLabel({ best: { score: 7, questions: 10, passed: false, taken_at: 0 } })).toBe(
    "best 7 of 10",
  );
});

/* A topic with a lesson of `parts` (each a slug), and a deck with the parts that have cards. */
const topic = (name: string, parts: string[], cards = 0) =>
  ({
    ...deck(name, cards),
    lesson: { parts: parts.map((slug) => ({ slug, title: slug })) },
  }) as Deck;
const deckOf = (name: string, parts: string[]) => ({
  topic: name.toLowerCase(),
  parts: parts.map((slug) => ({
    slug,
    title: `The ${slug}`,
    cards: 5,
    known: 0,
    due: 0,
    new: 5,
    mastered: 0,
  })),
});
const names = (list: readonly { name: string }[]) => list.map(({ name }) => name);
const titles = (list: readonly Quiz[]) => list.map(({ title }) => title);

test("a topic folds into its parts that have cards or a quiz, in the lesson's order (C4)", () => {
  const topics = [topic("A", ["one", "two", "three", "four"], 10)];
  const [row] = topicRows(
    { topics },
    [deckOf("A", ["elsewhere", "three", "one"])],
    [
      quiz("On four", "A", { part: "four" }),
      quiz("On one", "A", { part: "one" }),
      quiz("Again on one", "A", { part: "one" }),
      quiz("On all of it", "A"),
      quiz("On a page not in the lesson", "A", { part: "lost" }),
    ],
  );
  if (!row) throw new Error("no row");
  expect(folds(row)).toBe(true);
  // A part not in the lesson comes after, and one with nothing to practise is not listed.
  expect(names(row.parts)).toEqual(["one", "three", "four", "The elsewhere"]);
  expect(row.parts.map((part) => [part.cards?.cards, part.quiz?.title])).toEqual([
    [5, "On one"],
    [5, undefined],
    [undefined, "On four"],
    [5, undefined],
  ]);
  // Every other quiz has a row of its own: none is out of reach.
  expect(titles(row.own)).toEqual(["Again on one", "On all of it", "On a page not in the lesson"]);
  expect(row.quizzes).toHaveLength(5);
});

test("a topic with fewer than two parts is one row, unless it has several quizzes (C4)", () => {
  const topics = [topic("A", ["one"], 5), topic("B", ["one"], 5), topic("C", ["one"])];
  const decks = [deckOf("A", ["one"]), deckOf("B", ["one"])];
  const rows = topicRows({ topics }, decks, [
    quiz("A1", "A", { part: "one" }),
    quiz("B1", "B", { part: "one" }),
    quiz("B2", "B"),
  ]);
  expect(names(rows)).toEqual(["A", "B"]);
  expect(rows.map(folds)).toEqual([false, true]);
  expect(rows.map((row) => row.parts)).toEqual([[], []]);
  expect(rows.map((row) => titles(row.own))).toEqual([[], ["B1", "B2"]]);
});

test("rows follow the path, and a topic with a quiz and no cards has one too", () => {
  const topics = [topic("B", []), topic("Empty", []), topic("A", [], 3)];
  const rows = topicRows({ topics }, [], [quiz("Lost", "Z"), quiz("B1", "B")]);
  expect(names(rows)).toEqual(["B", "A", "Lost"]);
  expect(rows.map((row) => row.deck?.name)).toEqual([undefined, "A", undefined]);
});

test("the dot of a topic's quizzes follows how many are passed (C11)", () => {
  const passed = { passed: true };
  const not = { passed: false };
  expect(quizzesStatus([not, not])).toBe("todo");
  expect(quizzesStatus([passed, not])).toBe("progress");
  expect(quizzesStatus([passed, passed])).toBe("done");
});

test("a lesson says of its topic's deck how many cards it has, how many are known and due (C11)", () => {
  expect(deckMeta(deck("A", 50, 12, 15))).toBe("50 cards · 12 known · 15 due");
  expect(deckMeta(deck("A", 50, 0, 1))).toBe("50 cards · 1 due");
  expect(deckMeta(deck("A", 5, 5))).toBe("5 cards · 5 known");
  expect(deckMeta(deck("A", 1))).toBe("1 card · new");
});
