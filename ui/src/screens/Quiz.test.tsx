import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { beforeEach, expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
import { routes } from "../routes";

/*
 * A quiz (S8, S10): one question at a time, each checked at once with why and a link to the lesson
 * part, and at the end the score, the best score and passed or not (8 of 10), with Try again. The
 * mock scores by the server's rules (`api/mockQuizzes.ts`).
 */

beforeEach(() => sessionStorage.clear());

const QUIZ = "/quiz/choosing-a-cache";
/** The right choice of each question of the sample quiz, from 0. */
const RIGHT = [0, 1, 2, 0, 1, 2, 1, 0, 2, 1];

async function open(
  entries: string[],
  mock = createMockApi({ subjects: ["algorithms", "system-design"] }),
) {
  const [first = "/", ...rest] = entries;
  const router = createMemoryRouter(routes, { initialEntries: [first] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await screen.findByRole("main");
  for (const next of rest) {
    await act(async () => {
      await router.navigate(next);
    });
  }
  return { router, mock };
}

const key = (name: string) => fireEvent.keyDown(document.body, { key: name });
const bar = () => within(screen.getByRole("banner"));
const count = () => document.querySelector(".mc-bar-count")?.textContent;
/** How far along the quiz is, which only the progress line says. */
const position = () => document.querySelector(".mc-session-position")?.textContent;
const at = (question: number, of = 10) =>
  screen.findByText(`${question} of ${of}`, { selector: ".mc-session-position" });
const letter = (choice: number) => "abcd"[choice] ?? "a";

/** Picks and checks the choice of question `at` (from 1) by the keyboard, and waits for the why. */
async function answer(choice: number) {
  key(letter(choice));
  key("Enter");
  await screen.findByText(/^(Right|Not quite)\.$/);
}

/** Answers every question, wrong ones for those in `wrongAt` (from 1), by keyboard alone. */
async function takeAll(wrongAt: readonly number[] = []) {
  for (const [index, right] of RIGHT.entries()) {
    await at(index + 1);
    await answer(wrongAt.includes(index + 1) ? (right + 1) % 3 : right);
    key("Enter");
  }
}

test("has the problem's bar with the quiz's name, and says the count once", async () => {
  await open([QUIZ]);
  await screen.findByRole("radiogroup", { name: "Choices" });
  expect(screen.queryByRole("navigation", { name: "Sidebar" })).toBeNull();
  expect(bar().getByText("Quiz: Choosing a cache")).toBeTruthy();
  // No pills, and no score before the first answer: the progress line alone says the count (C7).
  expect(document.querySelector(".mc-app-bar .mc-pill")).toBeNull();
  expect(count()).toBe("");
  expect(document.body.textContent?.match(/of 10/g)).toHaveLength(1);
  expect(position()).toBe("1 of 10");
  expect(screen.queryByText(/^Question 1/)).toBeNull();
  // A screen reader still has the card's number.
  expect(screen.getByRole("region", { name: "Question 1" })).toBeTruthy();
  expect(screen.getAllByRole("radio")).toHaveLength(4);
});

test("checks a choice at once: marks the right one, says why and links to the lesson part", async () => {
  await open([QUIZ]);
  await screen.findByRole("radiogroup", { name: "Choices" });
  // Enter checks nothing until a choice is picked.
  key("Enter");
  expect(screen.queryByText(/^(Right|Not quite)\.$/)).toBeNull();

  await answer(1);
  expect(screen.getByText("Not quite.")).toBeTruthy();
  expect(count()).toBe("0 right so far");
  expect(screen.getByText(/A cache holds copies/)).toBeTruthy();
  const choices = document.querySelectorAll(".mc-choice");
  expect(choices[0]?.classList.contains("mc-choice-right")).toBe(true);
  expect(choices[1]?.classList.contains("mc-choice-wrong")).toBe(true);
  // The choices are closed once checked.
  for (const radio of screen.getAllByRole("radio"))
    expect((radio as HTMLInputElement).disabled).toBe(true);
  expect(screen.getByRole("link", { name: "Reread Caching" }).getAttribute("href")).toBe(
    "/sd/learn/caching",
  );

  key("Enter");
  await at(2);
  expect(count()).toBe("0 right so far");
  await answer(1);
  expect(screen.getByText("Right.")).toBeTruthy();
  // A link to a section of a part keeps the section.
  expect(screen.getByRole("link", { name: "Reread Caching" }).getAttribute("href")).toBe(
    "/sd/learn/caching#when-it-helps",
  );
  expect(count()).toBe("1 right so far");
});

test("a key is shown once, on the button it presses, and no line names it", async () => {
  await open([QUIZ]);
  const check = await screen.findByRole("button", { name: "Check" });
  expect(check.querySelector("kbd")?.textContent).toBe("Enter");
  expect(check.querySelector("kbd")?.getAttribute("aria-hidden")).toBe("true");
  expect(check.getAttribute("aria-keyshortcuts")).toBe("Enter");
  expect(document.querySelector(".mc-session-hint")).toBeNull();
  // The choices keep their letters, and the only <kbd> is Check's.
  expect([...document.querySelectorAll(".mc-choice-letter")].map((l) => l.textContent)).toEqual([
    "A",
    "B",
    "C",
    "D",
  ]);
  expect([...document.querySelectorAll("kbd")].map((kbd) => kbd.textContent)).toEqual(["Enter"]);

  await answer(0);
  const next = screen.getByRole("button", { name: "Next question" });
  expect(next.querySelector("kbd")?.textContent).toBe("Enter");
  expect(next.getAttribute("aria-keyshortcuts")).toBe("Enter");
  expect(document.querySelector(".mc-session-hint")).toBeNull();
  expect([...document.querySelectorAll("kbd")].map((kbd) => kbd.textContent)).toEqual(["Enter"]);
});

test("the last question's button, See the score, shows Enter and Enter scores the quiz", async () => {
  await open([QUIZ]);
  for (const [index, right] of RIGHT.slice(0, 9).entries()) {
    await at(index + 1);
    await answer(right);
    key("Enter");
  }
  await at(10);
  await answer(RIGHT[9] ?? 0);
  const score = screen.getByRole("button", { name: "See the score" });
  expect(score.querySelector("kbd")?.textContent).toBe("Enter");
  expect(score.getAttribute("aria-keyshortcuts")).toBe("Enter");
  expect(document.querySelector(".mc-session-hint")).toBeNull();
  key("Enter");
  await screen.findByRole("heading", { name: "Passed" });
});

test("works by mouse: pick a choice, Check, Next question", async () => {
  await open([QUIZ]);
  const check = await screen.findByRole("button", { name: "Check" });
  expect((check as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getAllByRole("radio")[0] as HTMLElement);
  fireEvent.click(check);
  await screen.findByText("Right.");
  fireEvent.click(screen.getByRole("button", { name: /Next question/ }));
  await at(2);
});

test("ends with the score, the best score and passed, and Try again starts over", async () => {
  await open([QUIZ]);
  await takeAll();
  const title = await screen.findByRole("heading", { name: "Passed" });
  const numbers = within(title.closest("section") as HTMLElement);
  expect(numbers.getByText("Score").nextElementSibling?.textContent).toBe("10 of 10");
  expect(numbers.getByText("Best").nextElementSibling?.textContent).toBe("10 of 10");
  expect(numbers.getByText("To pass").nextElementSibling?.textContent).toBe("8 of 10");
  // The first attempt has no best to beat.
  expect(screen.queryByText(/A new best score/)).toBeNull();
  expect(count()).toBe("Finished · 10 of 10 right");

  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await at(1);
  expect(count()).toBe("");
});

test("7 of 10 does not pass, and the best score stays the better one", async () => {
  await open([QUIZ]);
  await takeAll([1, 2, 3]);
  const title = await screen.findByRole("heading", { name: "Not passed yet" });
  const numbers = within(title.closest("section") as HTMLElement);
  expect(numbers.getByText("Score").nextElementSibling?.textContent).toBe("7 of 10");
  expect(numbers.getByText("Best").nextElementSibling?.textContent).toBe("7 of 10");
  expect(screen.getByText(/80 % right passes: 8 of 10/)).toBeTruthy();
  // What was missed, each with the lesson part to read again.
  const missed = within(
    screen.getByRole("heading", { name: "What you missed" }).parentElement as HTMLElement,
  );
  expect(missed.getAllByRole("listitem")).toHaveLength(3);
  expect(missed.getAllByRole("link", { name: /^Reread / }).length).toBeGreaterThan(0);

  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await takeAll([1, 2, 3, 4, 5]);
  const again = await screen.findByRole("heading", { name: "Not passed yet" });
  const second = within(again.closest("section") as HTMLElement);
  expect(second.getByText("Score").nextElementSibling?.textContent).toBe("5 of 10");
  expect(second.getByText("Best").nextElementSibling?.textContent).toBe("7 of 10");
  expect(screen.queryByText(/A new best score/)).toBeNull();
});

test("says when an attempt beats the best", async () => {
  await open([QUIZ]);
  await takeAll([1, 2, 3, 4]);
  await screen.findByRole("heading", { name: "Not passed yet" });
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await takeAll([1]);
  await screen.findByRole("heading", { name: "Passed" });
  expect(screen.getByText(/A new best score/)).toBeTruthy();
  expect(screen.getByText("Best").nextElementSibling?.textContent).toBe("9 of 10");
});

test("goes to a lesson part and comes back to the same question, checked", async () => {
  const { router } = await open(["/cards", QUIZ]);
  await screen.findByRole("radiogroup", { name: "Choices" });
  await answer(0);
  key("Enter");
  await at(2);
  await answer(0);
  expect(screen.getByText("Not quite.")).toBeTruthy();

  fireEvent.click(screen.getByRole("link", { name: "Reread Caching" }));
  await screen.findByRole("heading", { level: 1, name: /Caching/ });
  await act(async () => {
    await router.navigate(-1);
  });
  await screen.findByText("Not quite.");
  expect(position()).toBe("2 of 10");
  expect(count()).toBe("1 right so far");
  // Still opened from where it was first: the lesson was a trip, not the way in.
  expect(bar().getByRole("link", { name: "Cards & quizzes" }).getAttribute("href")).toBe("/cards");
});

test("a quiz that does not exist says so", async () => {
  await open(["/quiz/nope"]);
  await screen.findByRole("heading", { name: "No such quiz" });
  expect(bar().getByRole("link", { name: "Cards & quizzes" })).toBeTruthy();
});

test("opened from Review or a lesson, the back is named after it and goes there", async () => {
  await open(["/review", QUIZ]);
  await screen.findByRole("radiogroup", { name: "Choices" });
  expect(bar().getByRole("link", { name: "Review" }).getAttribute("href")).toBe("/review");
  cleanup();
  await open(["/sd/learn/caching", QUIZ]);
  const back = await bar().findByRole("link", { name: /Caching.*lesson/ });
  expect(back.getAttribute("href")).toBe("/sd/learn/caching");
});

test("an address that says where it was opened from names the back and picks where it goes", async () => {
  await open(["/today", `${QUIZ}?from=cards`]);
  await screen.findByRole("radiogroup", { name: "Choices" });
  expect(bar().getByRole("link", { name: "Cards & quizzes" }).getAttribute("href")).toBe("/cards");
  cleanup();
  await open(["/cards", `${QUIZ}?from=review`]);
  await screen.findByRole("radiogroup", { name: "Choices" });
  expect(bar().getByRole("link", { name: "Review" }).getAttribute("href")).toBe("/review");
  cleanup();
  await open([`${QUIZ}?from=wiki&page=cache-eviction`]);
  const back = await bar().findByRole("link", { name: /^Caching.*lesson/ });
  expect(back.getAttribute("href")).toBe("/sd/learn/caching/cache-eviction");
});
