import fc from "fast-check";
import { expect, test } from "vitest";
import { continueIn, foldsInto, partsRead, repeatsTopic } from "./folds";

/** A lesson of up to 12 parts, each read or not, with some cards or none and a quiz or none. */
const lesson = fc
  .array(fc.record({ read: fc.boolean(), cards: fc.nat(3), quiz: fc.boolean() }), { maxLength: 12 })
  .map((made) => {
    const parts = made.map(({ read }, at) => ({
      slug: `part-${at}`,
      title: `Part ${at}`,
      overview: at === 0,
      minutes: at + 1,
      read,
      read_at: null,
    }));
    return {
      made,
      topic: { slug: "topic", lesson: { parts, minutes: 1, read: false } },
      decks: [
        {
          topic: "topic",
          parts: made.map(({ cards }, at) => ({
            slug: `part-${at}`,
            title: `Part ${at}`,
            cards,
            known: 0,
            due: 0,
            new: cards,
            mastered: 0,
          })),
        },
      ],
      quizzes: made.flatMap(({ quiz }, at) => (quiz ? [{ part: `part-${at}` }] : [])),
    };
  });

test("a topic folds open when two parts have cards or a quiz of their own, into every part", () => {
  fc.assert(
    fc.property(lesson, ({ made, topic, decks, quizzes }) => {
      const rows = foldsInto(topic, decks, quizzes);
      const practised = made.filter(({ cards, quiz }) => cards > 0 || quiz).length;
      expect(rows !== null).toBe(practised >= 2);
      if (!rows) return;
      expect(rows.map(({ part }) => part)).toEqual(topic.lesson.parts);
      expect(rows.map(({ cards }) => cards?.cards ?? 0)).toEqual(made.map(({ cards }) => cards));
    }),
  );
});

test("another topic's deck, cards of no part of the lesson and a topic's quiz fold nothing", () => {
  const parts = ["a", "b"].map((slug) => ({
    slug,
    title: slug,
    overview: false,
    minutes: 1,
    read: false,
    read_at: null,
  }));
  const topic = { slug: "topic", lesson: { parts, minutes: 2, read: false } };
  const deckPart = (slug: string) => ({
    slug,
    title: slug,
    cards: 2,
    known: 0,
    due: 0,
    new: 2,
    mastered: 0,
  });
  const own = [deckPart("a"), deckPart("b")];
  expect(foldsInto(topic, [{ topic: "topic", parts: own }], [])).not.toBeNull();
  expect(foldsInto(topic, [{ topic: "other", parts: own }], [])).toBeNull();
  expect(
    foldsInto(topic, [{ topic: "topic", parts: [deckPart("a"), deckPart("gone")] }], []),
  ).toBeNull();
  expect(foldsInto(topic, [], [{ part: null }, { part: "a" }])).toBeNull();
});

test("Continue is on the first part not read of an open topic, and on the topic otherwise", () => {
  fc.assert(
    fc.property(lesson, fc.boolean(), ({ topic }, open) => {
      const rows = topic.lesson.parts.map((part) => ({ part, cards: undefined }));
      const at = continueIn(rows, open);
      const unread = topic.lesson.parts.filter((part) => !part.read);
      expect(at).toBe(open ? (unread[0]?.slug ?? null) : null);
    }),
  );
  expect(continueIn(null, true)).toBeNull();
});

test("the parts of every lesson are counted, and those read", () => {
  fc.assert(
    fc.property(fc.array(lesson, { maxLength: 5 }), (lessons) => {
      const made = lessons.flatMap((one) => one.made);
      expect(partsRead(lessons.map(({ topic }) => topic))).toEqual({
        read: made.filter(({ read }) => read).length,
        total: made.length,
      });
    }),
  );
});

test("a group's label repeats its topic only when it holds that one topic", () => {
  const [foundations, caching] = [{ name: "Foundations" }, { name: "Caching" }];
  expect(repeatsTopic("Foundations", [foundations])).toBe(true);
  expect(repeatsTopic("Foundations", [foundations, caching])).toBe(false);
  expect(repeatsTopic("Foundations", [caching])).toBe(false);
  expect(repeatsTopic(null, [caching])).toBe(false);
});
