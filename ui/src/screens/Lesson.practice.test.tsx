import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, json, type MockDecks } from "../api/mock";
import { routes } from "../routes";

/*
 * The end of a system design lesson: Practice this part on every part (P5), then on the last the
 * whole topic in two rows (C11), and its primary button studies the cards. Caching's parts in the sample pack are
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

async function open(
  path: string,
  cards: MockDecks = STUDIED,
  mock = createMockApi({ subjects: BOTH, cards }),
) {
  const title = TITLES[path.split("/").at(-1) ?? ""] ?? "Caching";
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await screen.findByRole("heading", { level: 1, name: title });
  return router;
}

const main = () => within(screen.getByRole("main"));
/** What a link's row says: its name and its facts. */
const said = (link: HTMLElement) => link.closest("li")?.textContent;
const whole = () => main().findByRole("region", { name: "The whole topic" });
const dot = (link: HTMLElement) =>
  link.closest("li")?.querySelector("[role=img]")?.getAttribute("aria-label");

test("the last part ends with the whole topic in two rows, and no quiz listed again (C11)", async () => {
  await open("/sd/learn/caching/cache-invalidation");
  const section = within(await whole());
  await section.findByRole("link", { name: /^Quizzes/ });
  const links = section.getAllByRole("link");
  expect(links.map(said)).toEqual([
    "Flashcards: Caching5 cards · 2 known · 3 due",
    "Quizzes0 of 2 passed",
  ]);
  expect(links.map((link) => link.getAttribute("aria-label"))).toEqual([
    "Flashcards: Caching, 5 cards · 2 known · 3 due, open in Cards & quizzes",
    "Quizzes, 0 of 2 passed, open in Cards & quizzes",
  ]);
  expect(links.map(dot)).toEqual(["In progress", "Not started"]);
  // The heading has no count of its own, as the rows say them.
  expect(section.getByRole("heading").parentElement?.textContent).toBe("The whole topic");
  expect(main().queryByRole("region", { name: "Practice this topic" })).toBeNull();
  expect(main().queryByRole("link", { name: /^Quiz: / })).toBeNull();
});

test.each([/^Flashcards: Caching/, /^Quizzes/])(
  "the whole topic's row %s opens Cards & quizzes with the topic open",
  async (name) => {
    const router = await open("/sd/learn/caching/cache-invalidation");
    const row = await within(await whole()).findByRole("link", { name });
    await act(async () => void fireEvent.click(row));
    await main().findByRole("heading", { level: 1, name: "Cards & quizzes" });
    await main().findByRole("button", { name: "Hide the parts of Caching" });
    const { pathname, search } = router.state.location;
    expect(`${pathname}${search}`).toBe("/cards?topic=caching");
  },
);

test("the Quizzes row's dot and count follow the quizzes passed", async () => {
  const mock = createMockApi({ subjects: BOTH, cards: STUDIED });
  const { client } = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  const take = async (slug: string, answers: number[]) => {
    const { data } = await client.POST("/api/quizzes/{slug}/attempts", {
      params: { path: { slug } },
      body: { answers },
    });
    return data;
  };
  const quizzes = async () => {
    await open("/sd/learn/caching/cache-invalidation", STUDIED, mock);
    const row = await within(await whole()).findByRole("link", { name: /^Quizzes/ });
    const seen = [said(row), dot(row)];
    cleanup();
    return seen;
  };
  // Taken and not passed is not passed: the ring stays empty.
  await take("choosing-a-cache", Array(10).fill(0));
  expect(await quizzes()).toEqual(["Quizzes0 of 2 passed", "Not started"]);
  await take("when-the-cache-is-full", [0, 2]);
  expect(await quizzes()).toEqual(["Quizzes1 of 2 passed", "In progress"]);
  const all = (await client.GET("/api/quizzes")).data ?? [];
  mock.on("GET /api/quizzes", () => json(all.map((quiz) => ({ ...quiz, passed: true }))));
  expect(await quizzes()).toEqual(["Quizzes2 of 2 passed", "Done"]);
});

test("a topic with no quiz has the flashcards row alone", async () => {
  const mock = createMockApi({ subjects: BOTH, cards: STUDIED });
  mock.on("GET /api/quizzes", () => json([]));
  await open("/sd/learn/caching/cache-invalidation", STUDIED, mock);
  await waitFor(() =>
    expect(mock.requests.some((one) => one.startsWith("GET /api/quizzes"))).toBe(true),
  );
  expect(
    within(await whole())
      .getAllByRole("link")
      .map(said),
  ).toEqual(["Flashcards: Caching5 cards · 2 known · 3 due"]);
});

test("an algorithms lesson still ends with its list of problems (C11)", async () => {
  const mock = createMockApi({ subjects: BOTH });
  const router = createMemoryRouter(routes, { initialEntries: ["/learn/arrays-and-hashing"] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  const section = within(await main().findByRole("region", { name: "Practice this topic" }));
  expect(section.getByText(/^\d+ of \d+ solved$/)).toBeTruthy();
  expect(section.getByRole("link", { name: /^Two Sum, solve/ }).getAttribute("href")).toBe(
    "/problems/two-sum?from=wiki&page=hash-map-lookup",
  );
  expect(main().queryByRole("region", { name: "The whole topic" })).toBeNull();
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
  const deck = within(await whole()).getByRole("link", { name: /^Flashcards/ });
  expect(said(deck)).toBe("Flashcards: Caching5 cards · 5 known");
  expect(dot(deck)).toBe("Done");
});

test("a part that is not the last has Practice this part, not the topic's, and no Study in its way on", async () => {
  await open("/sd/learn/caching/cache-eviction");
  const section = within(await main().findByRole("region", { name: "Practice this part" }));
  expect(section.getByText("Practice this part")).toBeTruthy();
  expect(main().queryByRole("region", { name: "The whole topic" })).toBeNull();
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

test("the last part shows Practice this part first, then The whole topic", async () => {
  await open("/sd/learn/caching/cache-invalidation");
  const part = await main().findByRole("region", { name: "Practice this part" });
  const topic = main().getByRole("region", { name: "The whole topic" });
  // The part's section comes first on the page.
  expect(part.compareDocumentPosition(topic) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  const section = within(part);
  const deck = section.getByRole("link", { name: /Flashcards: Invalidation/ });
  expect(said(deck)).toContain("2 cards · 2 due");
  expect(deck.getAttribute("href")).toBe(
    "/study/system-design/caching?part=cache-invalidation&from=wiki&page=cache-invalidation",
  );
  // A quiz that belongs to no single part is on Cards & quizzes alone.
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
