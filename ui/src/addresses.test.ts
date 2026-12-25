import fc from "fast-check";
import { expect, test } from "vitest";
import {
  cardsAt,
  cardsPath,
  hasProblems,
  isSessionPath,
  learnPath,
  lessonPath,
  quizAddress,
  readSubjectAddress,
  type SubjectId,
  studyAddress,
} from "./addresses";

test("a card session is /study/<subject>/<topic>, with ?all=1 for every card", () => {
  expect(studyAddress("system-design", "caching")).toBe("/study/system-design/caching");
  expect(studyAddress("system-design", "caching", { all: true })).toBe(
    "/study/system-design/caching?all=1",
  );
  expect(studyAddress("system-design", "caching", { all: false })).toBe(
    "/study/system-design/caching",
  );
});

test("a quiz is /quiz/<slug>", () => {
  expect(quizAddress("choosing-a-cache")).toBe("/quiz/choosing-a-cache");
});

test("Cards & quizzes opens at a topic", () => {
  expect(cardsAt("caching")).toBe("/cards?topic=caching");
});

test("what is not a slug is escaped", () => {
  expect(quizAddress("a b/c")).toBe("/quiz/a%20b%2Fc");
  expect(studyAddress("system-design", "a/b")).toBe("/study/system-design/a%2Fb");
});

test("the screens with a bar of their own are the card session and the quiz", () => {
  expect(isSessionPath("/study/system-design/caching")).toBe(true);
  expect(isSessionPath("/quiz/choosing-a-cache")).toBe(true);
  expect(isSessionPath("/quiz")).toBe(false);
  expect(isSessionPath("/cards")).toBe(false);
  expect(isSessionPath("/study/system-design")).toBe(true);
  expect(isSessionPath("/study")).toBe(false);
  expect(isSessionPath("/study/system-design/caching/x")).toBe(false);
});

test("Algorithms' and System design's addresses are the ones they always were", () => {
  expect(learnPath("algorithms")).toBe("/learn");
  expect(learnPath("system-design")).toBe("/sd/learn");
  expect(cardsPath("system-design")).toBe("/cards");
  expect(lessonPath("stack", "monotonic")).toBe("/learn/stack/monotonic");
  expect(lessonPath("caching", "cache-eviction", "system-design")).toBe(
    "/sd/learn/caching/cache-eviction",
  );
  expect(cardsAt("caching", "system-design")).toBe("/cards?topic=caching");
  expect(readSubjectAddress("/cards")).toEqual({ subject: "system-design", place: "cards" });
  expect(readSubjectAddress("/learn/")).toEqual({ subject: "algorithms", place: "learn" });
  expect(readSubjectAddress("/sd/learn/caching")).toEqual({
    subject: "system-design",
    place: "learn",
    topic: "caching",
  });
});

test("any other subject's are under /subjects/<id>", () => {
  expect(learnPath("data-engineering")).toBe("/subjects/data-engineering/learn");
  expect(cardsAt("foundations", "data-engineering")).toBe(
    "/subjects/data-engineering/cards?topic=foundations",
  );
  expect(readSubjectAddress("/subjects/data-engineering/learn/foundations/de-columns")).toEqual({
    subject: "data-engineering",
    place: "learn",
    topic: "foundations",
    part: "de-columns",
  });
});

test("an address that is no subject's place or lesson names none", () => {
  for (const path of [
    "/",
    "/today",
    "/problems",
    "/study/data-engineering/foundations",
    "/subjects/data-engineering",
    "/subjects/data-engineering/problems",
    "/cards/more",
    "/learn/a/b/c",
  ]) {
    expect(readSubjectAddress(path)).toBeNull();
  }
});

test("only Algorithms has problems", () => {
  expect(hasProblems("algorithms")).toBe(true);
  expect(hasProblems("system-design")).toBe(false);
  expect(hasProblems("data-engineering")).toBe(false);
});

test("a lesson's address is read back as it was made, whatever the subject and the names", () => {
  const subject = fc
    .oneof(
      fc.constantFrom("algorithms", "system-design", "data-engineering", "machine-learning"),
      fc.string({ minLength: 1 }),
    )
    .map((id) => id as SubjectId);
  const name = fc.string({ minLength: 1 }).filter((one) => one !== "." && one !== "..");
  fc.assert(
    fc.property(subject, name, fc.option(name, { nil: undefined }), (of, topic, part) => {
      expect(readSubjectAddress(lessonPath(topic, part, of))).toEqual({
        subject: of,
        place: "learn",
        topic,
        ...(part === undefined ? {} : { part }),
      });
      expect(readSubjectAddress(learnPath(of))).toEqual({ subject: of, place: "learn" });
      expect(readSubjectAddress(cardsPath(of))).toEqual({ subject: of, place: "cards" });
    }),
  );
});
