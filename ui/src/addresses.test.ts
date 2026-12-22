import { expect, test } from "vitest";
import { cardsAt, isSessionPath, quizAddress, studyAddress } from "./addresses";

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
