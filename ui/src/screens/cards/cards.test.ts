import { expect, test } from "vitest";
import type { Quiz } from "./cards";
import {
  bestLabel,
  type Deck,
  deckStatus,
  decksOf,
  knownLabel,
  partLabel,
  quizDoes,
  quizRows,
  quizStatus,
  studyDoes,
  studyDue,
  studyOf,
  studyOfPart,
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

test("Study the N due opens one session of the section, none when nothing is due", () => {
  const decks = [deck("A", 14, 14), deck("B", 10, 4, 1), deck("C", 14, 6, 3)];
  expect(studyDue("system-design", decks)).toBe("/study/system-design");
  expect(studyDue("system-design", [deck("A", 14, 14), deck("B", 10)])).toBeNull();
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

test("quizzes follow the path's topics, with their groups; a quiz of an unknown topic is last", () => {
  const topics = [deck("A", 1, 0, 0, "One"), deck("B", 1, 0, 0, "Two")] as never;
  const rows = quizRows({ topics }, [
    quiz("Lost", "Z"),
    quiz("B1", "B"),
    quiz("A2", "A"),
    quiz("A1", "A"),
  ]);
  expect(rows.map((row) => row.quiz.title)).toEqual(["A2", "A1", "B1", "Lost"]);
  expect(rows.map((row) => row.topic?.group ?? null)).toEqual(["One", "One", "Two", null]);
});
