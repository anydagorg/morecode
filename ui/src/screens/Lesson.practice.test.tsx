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

test("a part that is not the last has Practice this part, not the topic's, and no Study in its way on", async () => {
  await open("/sd/learn/caching/cache-eviction");
  const section = within(await main().findByRole("region", { name: "Practice this part" }));
  expect(section.getByText("Practice this part")).toBeTruthy();
  expect(main().queryByRole("region", { name: "Practice this topic" })).toBeNull();
  expect(main().queryByRole("link", { name: /^Study/ })).toBeNull();
});

test("Practice this part holds the part's flashcards, with their counts and the way to its session", async () => {
  await open("/sd/learn/caching/cache-eviction");
  const section = within(await main().findByRole("region", { name: "Practice this part" }));
  const deck = section.getByRole("link", { name: /Flashcards: Eviction/ });
  expect(deck.textContent).toContain("1 card · new");
  expect(deck.textContent).toContain("Study");
  // Opened from the part, its session holds the part's cards and comes back to it.
  expect(deck.getAttribute("href")).toBe(
    "/study/system-design/caching?part=cache-eviction&all=1&from=wiki&page=cache-eviction",
  );
});

test("Practice this part lists the quiz whose questions all link to the part, and no other", async () => {
  await open("/sd/learn/caching/cache-eviction");
  const section = within(await main().findByRole("region", { name: "Practice this part" }));
  const quiz = await section.findByRole("link", { name: /Quiz: When the cache is full/ });
  expect(quiz.textContent).toContain("2 questions · not taken");
  expect(quiz.getAttribute("href")).toBe(
    "/quiz/when-the-cache-is-full?from=wiki&page=cache-eviction",
  );
  // Choosing a cache links to two parts, so it is not this part's quiz.
  expect(section.queryByRole("link", { name: /Quiz: Choosing a cache/ })).toBeNull();
});

test("the last part shows Practice this part first, then Practice this topic", async () => {
  await open("/sd/learn/caching/cache-invalidation");
  const part = await main().findByRole("region", { name: "Practice this part" });
  const topic = main().getByRole("region", { name: "Practice this topic" });
  // The part's section comes first on the page.
  expect(part.compareDocumentPosition(topic) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  const section = within(part);
  const deck = section.getByRole("link", { name: /Flashcards: Invalidation/ });
  expect(deck.textContent).toContain("2 cards · 2 due");
  expect(deck.getAttribute("href")).toBe(
    "/study/system-design/caching?part=cache-invalidation&from=wiki&page=cache-invalidation",
  );
  // A quiz that belongs to no single part stays the topic's alone.
  expect(section.queryByRole("link", { name: /Quiz:/ })).toBeNull();
});

test("the topic's first part ends with its flashcards too", async () => {
  await open("/sd/learn/caching");
  const section = within(await main().findByRole("region", { name: "Practice this part" }));
  const deck = section.getByRole("link", { name: /Flashcards: Caching/ });
  expect(deck.textContent).toContain("1 card · 1 due");
  expect(deck.getAttribute("href")).toBe(
    "/study/system-design/caching?part=caching&from=wiki&page=caching",
  );
});

test("a topic with no deck and no quiz has no Practice section", async () => {
  const mock = createMockApi({ subjects: BOTH });
  const router = createMemoryRouter(routes, { initialEntries: ["/learn/arrays-and-hashing"] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await screen.findByRole("heading", { level: 1, name: "Arrays & Hashing" });
  // Algorithms' own: its problems, and no Flashcards row.
  expect(main().queryByRole("link", { name: /Flashcards/ })).toBeNull();
});
