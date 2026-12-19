import { cleanup, render, screen, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, type MockDecks } from "../api/mock";
import { routes } from "../routes";

/*
 * A lesson's Practice section (S9): the last part of a system design lesson ends with its deck and
 * its quizzes, and its primary button studies the cards. Caching's parts in the sample pack are
 * Overview, Eviction and Invalidation, in that order.
 */

const BOTH = ["algorithms", "system-design"] as const;
const STUDIED: MockDecks = new Map([["Caching", { known: 2, due: 3 }]]);

afterEach(() => {
  cleanup();
  localStorage.clear();
});

async function open(path: string, cards: MockDecks = STUDIED) {
  const mock = createMockApi({ subjects: BOTH, cards });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await screen.findByRole("heading", { level: 1, name: "Caching" });
}

const main = () => within(screen.getByRole("main"));
const practice = () => main().findByRole("region", { name: "Practice this topic" });

test("the last part ends with the topic's deck and its quiz, each a row that opens it", async () => {
  await open("/sd/learn/caching/cache-invalidation");
  const section = within(await practice());
  expect(section.getByText("2 of 5 cards known")).toBeTruthy();
  const deck = section.getByRole("link", { name: /Flashcards/ });
  expect(deck.textContent).toContain("5 cards · 3 due");
  // Opened from the part, so the session's back comes to it.
  expect(deck.getAttribute("href")).toBe(
    "/study/system-design/caching?from=wiki&page=cache-invalidation",
  );
  const quiz = await section.findByRole("link", { name: /Quiz: Choosing a cache/ });
  expect(quiz.textContent).toContain("not taken");
  expect(quiz.getAttribute("href")).toBe(
    "/quiz/choosing-a-cache?from=wiki&page=cache-invalidation",
  );
});

test("the primary button studies the cards that are due", async () => {
  await open("/sd/learn/caching/cache-invalidation");
  const study = main().getByRole("link", { name: "Study 3 cards" });
  expect(study.classList.contains("mc-button-primary")).toBe(true);
  expect(study.getAttribute("href")).toBe(
    "/study/system-design/caching?from=wiki&page=cache-invalidation",
  );
});

test("with no card due it says Study cards and takes every card", async () => {
  await open("/sd/learn/caching/cache-invalidation", new Map([["Caching", { known: 5, due: 0 }]]));
  const study = main().getByRole("link", { name: "Study cards" });
  expect(study.getAttribute("href")).toBe(
    "/study/system-design/caching?all=1&from=wiki&page=cache-invalidation",
  );
  const deck = within(await practice()).getByRole("link", { name: /Flashcards/ });
  expect(deck.textContent).toContain("5 cards");
  expect(deck.textContent).not.toContain("due");
  expect(deck.querySelector("[role=img]")?.getAttribute("aria-label")).toBe("Done");
});

test("a part that is not the last has no Practice section and no Study button", async () => {
  await open("/sd/learn/caching/cache-eviction");
  expect(main().queryByRole("region", { name: "Practice this topic" })).toBeNull();
  expect(main().queryByRole("link", { name: /^Study/ })).toBeNull();
});

test("a topic with no deck and no quiz has no Practice section", async () => {
  const mock = createMockApi({ subjects: BOTH });
  const router = createMemoryRouter(routes, { initialEntries: ["/learn/arrays-and-hashing"] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await screen.findByRole("heading", { level: 1, name: "Arrays & Hashing" });
  // Algorithms' own: its problems, and no Flashcards row.
  expect(main().queryByRole("link", { name: /Flashcards/ })).toBeNull();
});
