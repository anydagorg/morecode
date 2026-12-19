import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, type MockDecks } from "../api/mock";
import { routes } from "../routes";

/*
 * Cards & quizzes (S9) over the sample pack's mock: Requirements (4 cards), Load balancing (3),
 * Caching (5) and Partitioning data (5), and the quiz Choosing a cache (10 questions) on Caching.
 */

type Mock = ReturnType<typeof createMockApi>;

const BOTH = ["algorithms", "system-design"] as const;
/** Requirements: all 4 known, 2 back. Caching: 2 of 5 known, 3 due. */
const STUDIED: MockDecks = new Map([
  ["Requirements", { known: 4, due: 2 }],
  ["Caching", { known: 2, due: 3 }],
]);

afterEach(() => {
  cleanup();
  localStorage.clear();
});

async function open(cards: MockDecks = STUDIED, mock?: Mock) {
  const api = mock ?? createMockApi({ subjects: BOTH, cards });
  const router = createMemoryRouter(routes, { initialEntries: ["/cards"] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: api.fetch })} router={router} />);
  await screen.findByRole("tab", { name: /Flashcards/ });
  return { mock: api, router };
}

const main = () => within(screen.getByRole("main"));
const row = (name: string) => main().getByRole("link", { name }).closest("tr");
const cells = (tr: HTMLElement | null) =>
  [...(tr?.querySelectorAll("td") ?? [])].map((cell) => cell.textContent);

test("Flashcards lists a row per deck in Learn's order, with its group and its counts", async () => {
  await open();
  expect(main().getByRole("heading", { level: 1, name: "Cards & quizzes" })).toBeTruthy();
  // The section's name over the title (S4).
  expect(main().getByText("System design")).toBeTruthy();
  expect(main().getByRole("tab", { name: /Flashcards/ }).textContent).toBe("Flashcards 4");
  expect(main().getByRole("tab", { name: /Quizzes/ }).textContent).toBe("Quizzes 1");
  const decks = [...main().getAllByRole("row")].slice(1);
  expect(decks.map((tr) => tr.querySelector("td:nth-child(2)")?.textContent)).toEqual([
    "Requirements",
    "Load balancing",
    "Caching",
    "Partitioning data",
  ]);
  expect(cells(row("Requirements"))).toEqual([
    "",
    "Requirements",
    "Foundations",
    "4 cards",
    "4 of 4 known",
    "2 due",
    "Study",
  ]);
  expect(cells(row("Load balancing"))).toEqual([
    "",
    "Load balancing",
    "Building blocks",
    "3 cards",
    "new",
    "",
    "Start",
  ]);
  expect(cells(row("Caching"))[4]).toBe("2 of 5 known");
  expect(cells(row("Caching"))[5]).toBe("3 due");
});

test("a row's dot says its state in words", async () => {
  await open();
  const dot = (name: string) => row(name)?.querySelector("[role=img]")?.getAttribute("aria-label");
  expect(dot("Requirements")).toBe("Done");
  expect(dot("Caching")).toBe("In progress");
  expect(dot("Load balancing")).toBe("Not started");
});

test("the line under the title adds up the section", async () => {
  await open();
  // 17 cards; 6 known; 5 due; the one quiz is not passed.
  expect(
    main().getByText("17 cards · 6 known · 5 due · 0 of 1 quiz passed · by topic, easiest first"),
  ).toBeTruthy();
});

test("Study the N due counts every due card and opens the first deck with some due", async () => {
  await open();
  const study = main().getByRole("link", { name: "Study the 5 due" });
  expect(study.getAttribute("href")).toBe("/study/system-design/requirements?from=cards");
});

test("a row opens its deck's session: the due cards, or every card for a deck with none due", async () => {
  await open();
  expect(main().getByRole("link", { name: "Study Caching" }).getAttribute("href")).toBe(
    "/study/system-design/caching?from=cards",
  );
  expect(main().getByRole("link", { name: "Start Load balancing" }).getAttribute("href")).toBe(
    "/study/system-design/load-balancing?all=1&from=cards",
  );
  // The name opens it too.
  expect(row("Caching")?.querySelector("a.mc-rv-link")?.getAttribute("href")).toBe(
    "/study/system-design/caching?from=cards",
  );
});

test("a deck with a card due has the primary Study; one without has the plain one", async () => {
  await open(new Map([["Requirements", { known: 4, due: 0 }]]));
  expect(main().queryByRole("link", { name: /^Study the/ })).toBeNull();
  const study = main().getByRole("link", { name: "Study Requirements" });
  expect(study.classList.contains("mc-button-primary")).toBe(false);
  expect(study.getAttribute("href")).toBe("/study/system-design/requirements?all=1&from=cards");
});

test("with nothing studied there is nothing due and every deck is new", async () => {
  await open(new Map());
  expect(main().queryByRole("link", { name: /^Study the/ })).toBeNull();
  expect(main().getAllByRole("link", { name: /^Start / })).toHaveLength(4);
  expect(main().getByText(/^17 cards · 0 known · 0 due · 0 of 1 quiz passed/)).toBeTruthy();
});

test("Quizzes lists a row per quiz with its topic, questions and best score", async () => {
  await open();
  fireEvent.click(main().getByRole("tab", { name: /Quizzes/ }));
  expect(
    main()
      .getByRole("tab", { name: /Quizzes/ })
      .getAttribute("aria-selected"),
  ).toBe("true");
  expect(cells(row("Choosing a cache"))).toEqual([
    "",
    "Choosing a cache",
    "Caching",
    "Building blocks",
    "10 questions",
    "not taken",
    "Take",
  ]);
  const take = main().getByRole("link", { name: "Take Choosing a cache" });
  expect(take.getAttribute("href")).toBe("/quiz/choosing-a-cache?from=cards");
});

test("a quiz taken says its best score, and a retake is offered", async () => {
  const mock = createMockApi({ subjects: BOTH, cards: STUDIED });
  // Every answer the first choice: some right, the score is the server's.
  const answers = Array.from({ length: 10 }, () => 0);
  await act(async () => {
    await mock.fetch(
      new Request("http://mock/api/quizzes/choosing-a-cache/attempts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ answers }),
      }),
    );
  });
  await open(STUDIED, mock);
  fireEvent.click(main().getByRole("tab", { name: /Quizzes/ }));
  expect(cells(row("Choosing a cache"))[5]).toMatch(/^best \d+ of 10/);
  expect(main().getByRole("link", { name: "Retake Choosing a cache" })).toBeTruthy();
});

test("the tabs move with the arrow keys", async () => {
  await open();
  const flashcards = main().getByRole("tab", { name: /Flashcards/ });
  flashcards.focus();
  fireEvent.keyDown(flashcards, { key: "ArrowRight" });
  await waitFor(() =>
    expect(
      main()
        .getByRole("tab", { name: /Quizzes/ })
        .getAttribute("aria-selected"),
    ).toBe("true"),
  );
  expect(document.activeElement).toBe(main().getByRole("tab", { name: /Quizzes/ }));
});

test("without a system design pack the page says so rather than listing nothing", async () => {
  const mock = createMockApi();
  const router = createMemoryRouter(routes, { initialEntries: ["/cards"] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  expect(await screen.findByText(/no installed pack teaches/i)).toBeTruthy();
});
