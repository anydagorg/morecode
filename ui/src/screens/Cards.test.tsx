import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, json, type MockDecks } from "../api/mock";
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
/** The row of a deck or a quiz: its link's name starts with the row's (a part's says "part of"). */
const row = (name: string) =>
  main()
    .getByRole("link", { name: new RegExp(`^${name}, (flashcards|quiz), `) })
    .closest("tr");
const cells = (tr: HTMLElement | null) =>
  [...(tr?.querySelectorAll("td") ?? [])].map((cell) => cell.textContent);

test("Flashcards lists a row per deck in Learn's order, with its group and its counts", async () => {
  await open();
  expect(main().getByRole("heading", { level: 1, name: "Cards & quizzes" })).toBeTruthy();
  // The section's name over the title (S4).
  expect(main().getByText("System design")).toBeTruthy();
  expect(main().getByRole("tab", { name: /Flashcards/ }).textContent).toBe("Flashcards 4");
  expect(main().getByRole("tab", { name: /Quizzes/ }).textContent).toBe("Quizzes 2");
  const decks = [...main().getAllByRole("row")].slice(1);
  expect(decks.map((tr) => tr.querySelector("td:nth-child(2)")?.textContent)).toEqual([
    "Requirements2 parts",
    "Load balancing2 parts",
    "Caching3 parts",
    "Partitioning data4 parts",
  ]);
  expect(cells(row("Requirements"))).toEqual([
    "",
    "Requirements2 parts",
    "Foundations",
    "4 cards",
    "4 of 4 known",
    "2 due",
    "",
  ]);
  expect(cells(row("Load balancing"))).toEqual([
    "",
    "Load balancing2 parts",
    "Building blocks",
    "3 cards",
    "new",
    "",
    "",
  ]);
  expect(cells(row("Caching"))[4]).toBe("2 of 5 known");
  expect(cells(row("Caching"))[5]).toBe("3 due");
});

test("a deck of one part is a row as before, with no chevron and no parts' count", async () => {
  const mock = createMockApi({ subjects: BOTH, cards: STUDIED });
  // The deck's parts as the server gives them: one only.
  mock.on("GET /api/decks", () =>
    json([
      {
        subject: "system-design",
        topic: "requirements",
        name: "Requirements",
        group: "Foundations",
        cards: 4,
        known: 1,
        due: 0,
        new: 3,
        mastered: 0,
        answered_at: null,
        due_day: null,
        due_days: null,
        parts: [
          {
            slug: "requirements",
            title: "Requirements",
            cards: 4,
            known: 1,
            due: 0,
            new: 3,
            mastered: 0,
          },
        ],
      },
    ]),
  );
  await open(STUDIED, mock);
  expect(main().queryByRole("button", { name: /the parts of/ })).toBeNull();
  expect(cells(row("Requirements"))[1]).toBe("Requirements");
});

test("a deck folds open into its parts, in the lesson's order, each with its counts and session", async () => {
  await open();
  const chevron = () => main().getByRole("button", { name: "Show the parts of Caching" });
  expect(chevron().getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(chevron());
  expect(
    main().getByRole("button", { name: "Hide the parts of Caching" }).getAttribute("aria-expanded"),
  ).toBe("true");
  // The lesson's order: Caching, Eviction, Invalidation; each over its own cards.
  const rows = [...main().getAllByRole("row")].slice(1);
  const at = rows.findIndex((tr) =>
    tr.querySelector("td:nth-child(2)")?.textContent?.startsWith("Caching3"),
  );
  expect(cells(rows[at + 1] ?? null)).toEqual([
    "",
    "Caching",
    "",
    "1 card",
    "1 of 1 known",
    "1 due",
    "",
  ]);
  expect(cells(rows[at + 2] ?? null)).toEqual(["", "Eviction", "", "1 card", "new", "", ""]);
  expect(cells(rows[at + 3] ?? null)).toEqual([
    "",
    "Invalidation",
    "",
    "2 cards",
    "1 of 2 known",
    "2 due",
    "",
  ]);
  // A part's row opens the part's session: its due cards, or every card when none is due.
  expect(
    within(rows[at + 1] as HTMLElement)
      .getByRole("link", { name: "Caching, part of Caching, 1 due, study" })
      .getAttribute("href"),
  ).toBe("/study/system-design/caching?part=caching&from=cards");
  expect(
    within(rows[at + 2] as HTMLElement)
      .getByRole("link", { name: "Eviction, part of Caching, new, start" })
      .getAttribute("href"),
  ).toBe("/study/system-design/caching?part=cache-eviction&all=1&from=cards");
  // A part's dot is over its cards.
  expect(rows[at + 1]?.querySelector("[role=img]")?.getAttribute("aria-label")).toBe("Done");
  expect(rows[at + 2]?.querySelector("[role=img]")?.getAttribute("aria-label")).toBe("Not started");
  // The deck's own row still opens the deck's session.
  expect(
    within(rows[at] as HTMLElement)
      .getByRole("link", { name: "Caching, flashcards, 3 due, study" })
      .getAttribute("href"),
  ).toBe("/study/system-design/caching?from=cards");
});

test("a part all whose cards are known is studied again", async () => {
  await open();
  fireEvent.click(main().getByRole("button", { name: "Show the parts of Requirements" }));
  const again = main().getByRole("link", {
    name: "Estimates, part of Requirements, 2 of 2 known, study again",
  });
  expect(again.getAttribute("href")).toBe(
    "/study/system-design/requirements?part=estimates&all=1&from=cards",
  );
});

test("which decks are open is a setting, kept across a restart", async () => {
  const mock = createMockApi({ subjects: BOTH, cards: STUDIED });
  const router = createMemoryRouter(routes, { initialEntries: ["/cards"] });
  const draw = () =>
    render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  draw();
  await screen.findByRole("tab", { name: /Flashcards/ });
  await act(async () => {
    fireEvent.click(main().getByRole("button", { name: "Show the parts of Caching" }));
  });
  await waitFor(() => expect(mock.data.settings.open_decks).toEqual(["system-design/caching"]));
  expect(mock.requests).toContain("PATCH /api/settings");

  // A restart: another page on the same server.
  cleanup();
  draw();
  await waitFor(() =>
    expect(
      main()
        .getByRole("button", { name: "Hide the parts of Caching" })
        .getAttribute("aria-expanded"),
    ).toBe("true"),
  );
  expect(main().getByText("Invalidation")).toBeTruthy();

  // Folded again: the list follows.
  await act(async () => {
    fireEvent.click(main().getByRole("button", { name: "Hide the parts of Caching" }));
  });
  await waitFor(() => expect(mock.data.settings.open_decks).toEqual([]));
  expect(main().queryByText("Invalidation")).toBeNull();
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
  // 17 cards; 6 known; 5 due; the two quizzes are not passed.
  expect(
    main().getByText(
      "17 cards · 6 known · 5 due · 0 of 2 quizzes passed · by topic, easiest first",
    ),
  ).toBeTruthy();
});

test("Study the N due counts every due card and opens one session of the section", async () => {
  await open();
  const study = main().getByRole("link", { name: "Study the 5 due" });
  expect(study.getAttribute("href")).toBe("/study/system-design?from=cards");
});

test("a row opens its deck's session: the due cards, or every card for a deck with none due", async () => {
  await open();
  expect(
    main().getByRole("link", { name: "Caching, flashcards, 3 due, study" }).getAttribute("href"),
  ).toBe("/study/system-design/caching?from=cards");
  expect(
    main()
      .getByRole("link", { name: "Load balancing, flashcards, new, start" })
      .getAttribute("href"),
  ).toBe("/study/system-design/load-balancing?all=1&from=cards");
});

test("the one primary button is Study the N due, and a deck with none due opens every card", async () => {
  await open();
  const primary = () =>
    [...document.querySelectorAll(".mc-button-primary")].map((one) => one.textContent);
  expect(primary()).toEqual(["Study the 5 due"]);
  cleanup();
  await open(new Map([["Requirements", { known: 4, due: 0 }]]));
  expect(primary()).toEqual([]);
  expect(main().queryByRole("link", { name: /^Study the/ })).toBeNull();
  const study = main().getByRole("link", {
    name: "Requirements, flashcards, 4 of 4 known, study again",
  });
  expect(study.getAttribute("href")).toBe("/study/system-design/requirements?all=1&from=cards");
});

test("with nothing studied there is nothing due and every deck is new", async () => {
  await open(new Map());
  expect(main().queryByRole("link", { name: /^Study the/ })).toBeNull();
  expect(main().getAllByRole("link", { name: /, new, start$/ })).toHaveLength(4);
  expect(main().getByText(/^17 cards · 0 known · 0 due · 0 of 2 quizzes passed/)).toBeTruthy();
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
    "",
  ]);
  const take = main().getByRole("link", { name: "Choosing a cache, quiz, not taken, take" });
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
  expect(
    main()
      .getByRole("link", { name: /^Choosing a cache, quiz, best \d+ of 10, take again$/ })
      .getAttribute("href"),
  ).toBe("/quiz/choosing-a-cache?from=cards");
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
