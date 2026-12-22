import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { App } from "../App";
import { cardsAt } from "../addresses";
import { createApi, type Schemas } from "../api/client";
import { createMockApi, json, type MockDecks } from "../api/mock";
import { routes } from "../routes";

/*
 * Cards & quizzes (S9, C4) over the sample pack's mock: Requirements (4 cards), Load balancing (3),
 * Caching (5) and Partitioning data (5), and two quizzes on Caching: When the cache is full, which
 * belongs to its part Eviction, and Choosing a cache (10 questions), which belongs to no part.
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

async function open(cards: MockDecks = STUDIED, mock?: Mock, at = "/cards") {
  const api = mock ?? createMockApi({ subjects: BOTH, cards });
  const router = createMemoryRouter(routes, { initialEntries: [at] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: api.fetch })} router={router} />);
  await main().findByRole("table");
  await waitFor(() => expect(api.requests).toContain("GET /api/settings"));
  return { mock: api, router };
}

const main = () => within(screen.getByRole("main"));
/** The rows of the list, without its header. */
const rows = () => main().getAllByRole("row").slice(1);
/** The row whose name is `name`, the first of them. */
const row = (name: string) => {
  const found = rows().find((tr) => tr.querySelector(".mc-row-link")?.textContent === name);
  if (!found) throw new Error(`no row ${name}`);
  return found;
};
const cells = (tr: HTMLElement) =>
  [...tr.querySelectorAll("td")].map((cell) => cell.textContent ?? "");
/** The row's own link, and its Quiz cell's when it has one. */
const links = (tr: HTMLElement) =>
  within(tr)
    .getAllByRole("link")
    .map((one) => [one.getAttribute("aria-label"), one.getAttribute("href")]);
const dots = (tr: HTMLElement) =>
  [...tr.querySelectorAll("[role=img]")].map((one) => one.getAttribute("aria-label"));
const unfold = (name: string) =>
  act(async () => {
    fireEvent.click(await main().findByRole("button", { name: `Show the parts of ${name}` }));
  });

/** Has the mock answer `path` with what it says now, changed. */
async function change(
  mock: Mock,
  route: Parameters<Mock["on"]>[0],
  path: string,
  edit: (answer: unknown) => void,
) {
  const answer: unknown = await (await mock.fetch(new Request(`http://mock${path}`))).json();
  edit(answer);
  mock.on(route, () => json(answer));
}

/** Takes a quiz to its end with these answers, before the page is opened. */
async function take(mock: Mock, slug: string, answers: number[]) {
  const answer = await mock.fetch(
    new Request(`http://mock/api/quizzes/${slug}/attempts`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ answers }),
    }),
  );
  return ((await answer.json()) as Schemas["QuizResult"]).quiz;
}

test("one list, under its subject's tab: a row per topic in Learn's order, with its counts", async () => {
  await open();
  // The page's title is the subject, and the place is its tab, with what is due (C9).
  expect(main().getByRole("heading", { level: 1, name: "System design" })).toBeTruthy();
  expect(main().queryByRole("heading", { name: "Cards & quizzes" })).toBeNull();
  const tab = main().getByRole("tab", { selected: true });
  await waitFor(() => expect(tab.textContent).toBe("Cards & quizzes 5 due"));
  expect(
    main()
      .getAllByRole("columnheader")
      .map((one) => one.textContent),
  ).toEqual(["State", "Topic and part", "Cards known", "Quiz", "Due", "Open"]);
  // The words after "known" and before "passed" are for the two-line form (list.css).
  expect(rows().map(cells)).toEqual([
    ["", "Requirements2 parts", "4 of 4 known", "", "2 due", ""],
    ["", "Load balancing2 parts", "3 cards", "", "", ""],
    ["", "Caching3 parts", "2 of 5 known", "0 of 2 quizzes passed", "3 due", ""],
    ["", "Partitioning data4 parts", "5 cards", "", "", ""],
  ]);
  // Learn's bar, once something was studied.
  expect(rows().map((tr) => tr.querySelectorAll(".mc-share").length)).toEqual([1, 0, 1, 0]);
});

test("a topic folds open into its parts, each with its cards and its quiz on one row", async () => {
  await open();
  const chevron = main().getByRole("button", { name: "Show the parts of Caching" });
  expect(chevron.getAttribute("aria-expanded")).toBe("false");
  await unfold("Caching");
  expect(
    main().getByRole("button", { name: "Hide the parts of Caching" }).getAttribute("aria-expanded"),
  ).toBe("true");
  // The lesson's order, then the quiz that belongs to no part.
  const at = rows().indexOf(row("Caching"));
  const [part, eviction, invalidation, own, next] = rows().slice(at + 1) as HTMLElement[];
  if (!part || !eviction || !invalidation || !own || !next) throw new Error("rows are missing");
  expect(cells(part)).toEqual(["", "Caching", "1 of 1 known", "", "1 due", ""]);
  expect(cells(eviction)).toEqual(["", "Eviction", "1 card", "Quiz", "", ""]);
  expect(cells(invalidation)).toEqual(["", "Invalidation", "1 of 2 known", "", "2 due", ""]);
  expect(cells(own)).toEqual(["", "Choosing a cache", "", "Quiz", "", ""]);
  expect(cells(next)[1]).toBe("Partitioning data4 parts");

  // A row opens its cards: the due ones, or every card when none is due. Its quiz is a second link.
  expect(links(row("Caching"))).toEqual([
    ["Caching, flashcards, 3 due, study", "/study/system-design/caching?from=cards"],
  ]);
  expect(links(part)).toEqual([
    [
      "Caching, part of Caching, 1 due, study",
      "/study/system-design/caching?part=caching&from=cards",
    ],
  ]);
  expect(links(eviction)).toEqual([
    [
      "Eviction, part of Caching, new, start",
      "/study/system-design/caching?part=cache-eviction&all=1&from=cards",
    ],
    ["Quiz: When the cache is full, not taken", "/quiz/when-the-cache-is-full?from=cards"],
  ]);
  expect(links(own)).toEqual([
    ["Choosing a cache, quiz, not taken, take", "/quiz/choosing-a-cache?from=cards"],
  ]);
  // The first dot is over the cards; the quiz's ring is in its own column, once.
  expect(dots(part)).toEqual(["Done"]);
  expect(dots(eviction)).toEqual(["Not started", "Not taken"]);
  expect(dots(own)).toEqual(["Not taken"]);
});

test("a passed quiz is a tick and its score; one not passed yet, the empty ring and its score", async () => {
  const mock = createMockApi({ subjects: BOTH, cards: STUDIED });
  // Every answer the first choice: some right, the score is the server's.
  const failed = await take(mock, "choosing-a-cache", Array(10).fill(0));
  expect(failed.passed).toBe(false);
  await take(mock, "when-the-cache-is-full", [0, 2]);
  await open(STUDIED, mock);
  await unfold("Caching");
  expect(cells(row("Caching"))[3]).toBe("1 of 2 quizzes passed");
  expect(cells(row("Eviction"))[3]).toBe("Quiz2 of 2");
  expect(links(row("Eviction"))[1]?.[0]).toBe("Quiz: When the cache is full, best 2 of 2");
  expect(dots(row("Eviction"))).toEqual(["Not started", "Passed"]);
  expect(cells(row("Choosing a cache"))[3]).toBe(`Quiz${failed.best?.score} of 10`);
  expect(dots(row("Choosing a cache"))).toEqual(["Not passed yet"]);
  expect(links(row("Choosing a cache"))[0]?.[0]).toBe(
    `Choosing a cache, quiz, best ${failed.best?.score} of 10, take again`,
  );
  expect(document.querySelector(".mc-cards-line")?.textContent).toBe(
    "6 of 17 cards known · 1 of 2 quizzes passed",
  );
  // Said once: no pill and no word of it in the rows.
  expect(rows().some((tr) => /not taken|best /.test(tr.textContent ?? ""))).toBe(false);
});

test("a part with a quiz and no cards opens its quiz from the row", async () => {
  const mock = createMockApi({ subjects: BOTH, cards: STUDIED });
  await change(mock, "GET /api/decks", "/api/decks?subject=system-design", (decks) => {
    for (const deck of decks as Schemas["DeckState"][]) {
      deck.parts = deck.parts.filter((part) => part.slug !== "cache-eviction");
    }
  });
  await open(STUDIED, mock);
  await unfold("Caching");
  expect(cells(row("Eviction"))).toEqual(["", "Eviction", "", "Quiz", "", ""]);
  // One thing to open, so one link.
  expect(links(row("Eviction"))).toEqual([
    ["Eviction, part of Caching, quiz not taken, take", "/quiz/when-the-cache-is-full?from=cards"],
  ]);
});

test("a topic with fewer than two parts is one row with no fold, its quiz in its own cell", async () => {
  const mock = createMockApi({ subjects: BOTH, cards: STUDIED });
  await change(mock, "GET /api/decks", "/api/decks?subject=system-design", (decks) => {
    for (const deck of decks as Schemas["DeckState"][]) deck.parts = deck.parts.slice(0, 1);
  });
  await change(mock, "GET /api/quizzes", "/api/quizzes?subject=system-design", (quizzes) => {
    const list = quizzes as Schemas["QuizSummary"][];
    list.splice(0, list.length, ...list.filter((quiz) => quiz.part === null));
  });
  await open(STUDIED, mock);
  expect(main().queryByRole("button", { name: /^(Show|Hide)/ })).toBeNull();
  expect(cells(row("Requirements"))[1]).toBe("Requirements");
  expect(cells(row("Caching"))).toEqual(["", "Caching", "2 of 5 known", "Quiz", "3 due", ""]);
  expect(links(row("Caching"))).toEqual([
    ["Caching, flashcards, 3 due, study", "/study/system-design/caching?from=cards"],
    ["Quiz: Choosing a cache, not taken", "/quiz/choosing-a-cache?from=cards"],
  ]);
});

test("a topic with quizzes and no cards folds into them, and its own row opens nothing", async () => {
  const mock = createMockApi({ subjects: BOTH, cards: STUDIED });
  await change(mock, "GET /api/decks", "/api/decks?subject=system-design", (decks) => {
    for (const deck of decks as Schemas["DeckState"][]) {
      if (deck.topic === "caching") deck.parts = [];
    }
  });
  await change(mock, "GET /api/path", "/api/path?subject=system-design", (path) => {
    for (const topic of (path as Schemas["Path"]).topics) {
      if (topic.slug === "caching") Object.assign(topic, { cards: 0, known: 0, due: 0 });
    }
  });
  await open(STUDIED, mock);
  await act(async () => {
    fireEvent.click(main().getByRole("button", { name: "Show the quizzes of Caching" }));
  });
  const topic = main().getByText("Caching").closest("tr") as HTMLElement;
  expect(cells(topic)).toEqual(["", "Caching2 quizzes", "", "0 of 2 quizzes passed", "", ""]);
  expect(within(topic).queryByRole("link")).toBeNull();
  expect(topic.classList).not.toContain("mc-link-row");
  expect(row("Choosing a cache")).toBeTruthy();
  expect(row("When the cache is full")).toBeTruthy();
});

test("a part all whose cards are known is studied again", async () => {
  await open();
  await unfold("Requirements");
  expect(links(row("Estimates"))).toEqual([
    [
      "Estimates, part of Requirements, 2 of 2 known, study again",
      "/study/system-design/requirements?part=estimates&all=1&from=cards",
    ],
  ]);
});

test("which topics are open is a setting, kept across a restart", async () => {
  const mock = createMockApi({ subjects: BOTH, cards: STUDIED });
  await open(STUDIED, mock);
  await unfold("Caching");
  await waitFor(() => expect(mock.data.settings.open_decks).toEqual(["system-design/caching"]));
  expect(mock.requests).toContain("PATCH /api/settings");

  // A restart: another page on the same server.
  cleanup();
  await open(STUDIED, mock);
  const hide = await main().findByRole("button", { name: "Hide the parts of Caching" });
  expect(main().getByText("Invalidation")).toBeTruthy();

  // Folded again: the list follows.
  await act(async () => {
    fireEvent.click(hide);
  });
  await waitFor(() => expect(mock.data.settings.open_decks).toEqual([]));
  expect(main().queryByText("Invalidation")).toBeNull();
});

describe("opened at a topic (C4)", () => {
  const scrolled: string[] = [];
  beforeEach(() => {
    scrolled.length = 0;
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this.querySelector(".mc-list-name")?.textContent ?? "");
    };
  });
  afterEach(() => Reflect.deleteProperty(Element.prototype, "scrollIntoView"));

  test("its row is open and in view, and the others stay as they were", async () => {
    const mock = createMockApi({ subjects: BOTH, cards: STUDIED });
    mock.data.settings.open_decks = ["system-design/requirements"];
    const { router } = await open(STUDIED, mock, cardsAt("caching"));
    await main().findByRole("button", { name: "Hide the parts of Caching" });
    await main().findByRole("button", { name: "Hide the parts of Requirements" });
    // The last of its rows, then its own: all of them when they fit.
    expect(scrolled).toEqual(["Choosing a cache", "Caching3 parts"]);
    // It is remembered, as one opened by hand is.
    await waitFor(() =>
      expect(mock.data.settings.open_decks).toEqual([
        "system-design/requirements",
        "system-design/caching",
      ]),
    );

    // Folded, it stays so, until the link is followed again.
    await act(async () => {
      fireEvent.click(main().getByRole("button", { name: "Hide the parts of Caching" }));
    });
    expect(main().getByRole("button", { name: "Show the parts of Caching" })).toBeTruthy();
    await act(() => router.navigate(cardsAt("caching")));
    expect(main().getByRole("button", { name: "Hide the parts of Caching" })).toBeTruthy();
    expect(scrolled).toHaveLength(4);
  });

  test("a topic with no fold is only brought into view, and an unknown one changes nothing", async () => {
    const mock = createMockApi({ subjects: BOTH, cards: STUDIED });
    await change(mock, "GET /api/decks", "/api/decks?subject=system-design", (decks) => {
      for (const deck of decks as Schemas["DeckState"][]) deck.parts = [];
    });
    const { router } = await open(STUDIED, mock, cardsAt("requirements"));
    await waitFor(() => expect(scrolled).toEqual(["Requirements", "Requirements"]));
    await act(() => router.navigate(cardsAt("nowhere")));
    expect(scrolled).toHaveLength(2);
    expect(mock.data.settings.open_decks).toEqual([]);
  });
});

test("a row's dot says its state in words", async () => {
  await open();
  expect(dots(row("Requirements"))).toEqual(["Done"]);
  expect(dots(row("Caching"))).toEqual(["In progress"]);
  expect(dots(row("Load balancing"))).toEqual(["Not started"]);
});

test("the one primary button is Study the N due, one session of every due card", async () => {
  await open();
  const primary = () =>
    [...document.querySelectorAll(".mc-button-primary")].map((one) => one.textContent);
  expect(primary()).toEqual(["Study the 5 due"]);
  expect(main().getByRole("link", { name: "Study the 5 due" }).getAttribute("href")).toBe(
    "/study/system-design?from=cards",
  );
  cleanup();
  await open(new Map([["Requirements", { known: 4, due: 0 }]]));
  expect(primary()).toEqual([]);
  expect(links(row("Requirements"))).toEqual([
    [
      "Requirements, flashcards, 4 of 4 known, study again",
      "/study/system-design/requirements?all=1&from=cards",
    ],
  ]);
});

test("with nothing studied there is nothing due and every deck is new", async () => {
  await open(new Map());
  expect(main().queryByRole("link", { name: /^Study the/ })).toBeNull();
  expect(main().getAllByRole("link", { name: /, new, start$/ })).toHaveLength(4);
  expect(document.querySelector(".mc-cards-line")?.textContent).toBe(
    "0 of 17 cards known · 0 of 2 quizzes passed",
  );
});

test("without a system design pack the page says so rather than listing nothing", async () => {
  const mock = createMockApi();
  const router = createMemoryRouter(routes, { initialEntries: ["/cards"] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  expect(await screen.findByText(/no installed pack teaches/i)).toBeTruthy();
});
