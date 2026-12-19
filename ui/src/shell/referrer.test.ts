import { expect, test } from "vitest";
import { Referrer } from "./referrer";

const at = (pathname: string, search = "") => ({ pathname, search });
const QUIZ = "/quiz/choosing-a-cache";
const STUDY = "/study/system-design/caching";

test("a session screen was opened from the place that came before it", () => {
  const referrer = new Referrer();
  referrer.see("1", at("/cards"));
  referrer.see("2", at(STUDY, "?all=1"));
  expect(referrer.openedFrom(STUDY)).toEqual(at("/cards"));
  // Another screen has no origin of its own to give.
  expect(referrer.openedFrom(QUIZ)).toBeNull();
});

test("the first screen of a window has no origin: a reload leaves the back to Cards & quizzes", () => {
  const referrer = new Referrer();
  referrer.see("default", at(QUIZ));
  expect(referrer.openedFrom(QUIZ)).toBeNull();
});

test("the same location seen again changes nothing", () => {
  const referrer = new Referrer();
  referrer.see("1", at("/review"));
  referrer.see("2", at(QUIZ));
  referrer.see("2", at(QUIZ));
  expect(referrer.openedFrom(QUIZ)).toEqual(at("/review"));
});

test("a screen that comes back from where it went keeps its origin", () => {
  const referrer = new Referrer();
  referrer.see("1", at("/cards"));
  referrer.see("2", at(QUIZ));
  // The link to a lesson part, and Back from it.
  referrer.see("3", at("/sd/learn/caching"));
  referrer.see("4", at(QUIZ));
  expect(referrer.openedFrom(QUIZ)).toEqual(at("/cards"));
});

test("a screen opened again from somewhere else has a new origin", () => {
  const referrer = new Referrer();
  referrer.see("1", at("/cards"));
  referrer.see("2", at(QUIZ));
  referrer.see("3", at("/cards"));
  referrer.see("4", at("/sd/learn/caching"));
  referrer.see("5", at(QUIZ));
  expect(referrer.openedFrom(QUIZ)).toEqual(at("/sd/learn/caching"));
});

test("going from one session screen to another leaves the first's origin to the second", () => {
  const referrer = new Referrer();
  referrer.see("1", at("/review"));
  referrer.see("2", at(STUDY));
  referrer.see("3", at(QUIZ));
  expect(referrer.openedFrom(QUIZ)).toEqual(at("/review"));
});

test("the same screen at another address (every card) keeps where it was opened from", () => {
  const referrer = new Referrer();
  referrer.see("1", at("/today"));
  referrer.see("2", at(STUDY));
  referrer.see("3", at(STUDY, "?all=1"));
  expect(referrer.openedFrom(STUDY)).toEqual(at("/today"));
});
