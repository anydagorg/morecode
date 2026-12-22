import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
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

/** A part's page is titled with the part, the overview with the topic (C5). */
const TITLES: Record<string, string> = {
  "cache-eviction": "Eviction",
  "cache-invalidation": "Invalidation",
};

async function open(path: string, cards: MockDecks = STUDIED) {
  const title = TITLES[path.split("/").at(-1) ?? ""] ?? "Caching";
  const mock = createMockApi({ subjects: BOTH, cards });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await screen.findByRole("heading", { level: 1, name: title });
}

const main = () => within(screen.getByRole("main"));
/** What a link's row says: its name and its facts. */
const said = (link: HTMLElement) => link.closest("li")?.textContent;
const practice = () => main().findByRole("region", { name: "Practice this topic" });

test("the last part ends with the topic's deck and its quiz, each a row that opens it", async () => {
  await open("/sd/learn/caching/cache-invalidation");
  const section = within(await practice());
  expect(section.getByText("2 of 5 cards known")).toBeTruthy();
  const deck = section.getByRole("link", { name: /Flashcards/ });
  expect(said(deck)).toContain("5 cards · 3 due");
  // Opened from the part, so the session's back comes to it.
  expect(deck.getAttribute("href")).toBe(
    "/study/system-design/caching?from=wiki&page=cache-invalidation",
  );
  const quiz = await section.findByRole("link", { name: /Quiz: Choosing a cache/ });
  expect(said(quiz)).toContain("not taken");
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
  expect(said(deck)).toContain("5 cards");
  expect(said(deck)).not.toContain("due");
  expect(deck.closest("li")?.querySelector("[role=img]")?.getAttribute("aria-label")).toBe("Done");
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
  expect(said(deck)).toContain("1 card · new");
  expect(deck.getAttribute("aria-label")).toBe("Flashcards: Eviction, new, start");
  // Opened from the part, its session holds the part's cards and comes back to it.
  expect(deck.getAttribute("href")).toBe(
    "/study/system-design/caching?part=cache-eviction&all=1&from=wiki&page=cache-eviction",
  );
});

test("Practice this part lists the quiz whose questions all link to the part, and no other", async () => {
  await open("/sd/learn/caching/cache-eviction");
  const section = within(await main().findByRole("region", { name: "Practice this part" }));
  const quiz = await section.findByRole("link", { name: /Quiz: When the cache is full/ });
  expect(quiz.getAttribute("aria-label")).toBe("Quiz: When the cache is full, not taken, take");
  expect(said(quiz)).toContain("2 questions · not taken");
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
  expect(said(deck)).toContain("2 cards · 2 due");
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
  expect(said(deck)).toContain("1 card · 1 due");
  expect(deck.getAttribute("href")).toBe(
    "/study/system-design/caching?part=caching&from=wiki&page=caching",
  );
});

const facts = () => document.querySelector(".mc-lesson-facts")?.textContent;

test("a part's facts are its place, its minutes and its own cards, as the deck's part has them (C5)", async () => {
  await open("/sd/learn/caching/cache-invalidation");
  await waitFor(() =>
    expect(facts()).toMatch(/^Part 3 of 3 · \d+ min read · \d of 2 cards known$/),
  );
  const mock = createMockApi({ subjects: BOTH, cards: STUDIED });
  const { data } = await createApi({ baseUrl: "http://mock", fetch: mock.fetch }).client.GET(
    "/api/decks/{subject}/{topic}",
    { params: { path: { subject: "system-design", topic: "caching" } } },
  );
  const own = data?.deck.parts.find((one) => one.slug === "cache-invalidation");
  expect(facts()).toContain(`${own?.known} of ${own?.cards} cards known`);
  const crumbs = within(main().getByRole("navigation", { name: "Breadcrumb" }));
  expect(crumbs.getByRole("link", { name: "Caching" }).getAttribute("href")).toBe(
    "/sd/learn/caching",
  );
});

test("the overview keeps the topic's title and totals (C5)", async () => {
  await open("/sd/learn/caching");
  expect(facts()).toMatch(/ min read · .*2 of 5 cards known$/);
  expect(facts()).not.toContain("Part ");
});

test("a part with no cards says nothing of them (C5)", async () => {
  const mock = createMockApi({ subjects: BOTH, cards: STUDIED });
  const { data } = await createApi({ baseUrl: "http://mock", fetch: mock.fetch }).client.GET(
    "/api/decks/{subject}/{topic}",
    { params: { path: { subject: "system-design", topic: "caching" } } },
  );
  if (!data) throw new Error("no deck");
  const parts = data.deck.parts.filter((one) => one.slug !== "cache-eviction");
  mock.on("GET /api/decks/{subject}/{topic}", () =>
    Response.json({ ...data, deck: { ...data.deck, parts } }),
  );
  const router = createMemoryRouter(routes, {
    initialEntries: ["/sd/learn/caching/cache-eviction"],
  });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  // Its quiz is read as the deck is, so the deck has answered once Practice is there.
  await main().findByRole("region", { name: "Practice this part" });
  await waitFor(() => expect(mock.requests).toContain("GET /api/decks/system-design/caching"));
  expect(facts()).toMatch(/^Part 2 of 3 · \d+ min read$/);
});

test("a topic with no deck and no quiz has no Practice section", async () => {
  const mock = createMockApi({ subjects: BOTH });
  const router = createMemoryRouter(routes, { initialEntries: ["/learn/arrays-and-hashing"] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await screen.findByRole("heading", { level: 1, name: "Arrays & Hashing" });
  // Algorithms' own: its problems, and no Flashcards row.
  expect(main().queryByRole("link", { name: /Flashcards/ })).toBeNull();
});
