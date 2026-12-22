import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, describe, expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
import { mockMastered, mockReview } from "../api/mockReviews";
import { routes } from "../routes";

/*
 * The lists' shared cells (C1; docs/architecture/ui.md, "Lists"). jsdom has no layout: that a name
 * is whole and a row stays in its list at every width is `desktop/e2e/layout.mjs`. Here is what the
 * styles count on, in every list, with long names.
 */

const PROBLEM = "Designing a rate limiter for a multi-tenant API gateway at global scale";
const DECK = "Consistency models, consensus and the trade-offs of replicated state machines";
const QUIZ = "Choosing a cache for a read-heavy service with a small and very hot working set";

afterEach(() => localStorage.clear());

function longNames() {
  const mock = createMockApi({
    subjects: ["algorithms", "system-design"],
    cards: new Map([["Caching", { known: 1, due: 3, due_days: -1 }]]),
  });
  for (const one of mock.data.problems) if (one.slug !== "two-sum") one.title = PROBLEM;
  mock.data.reviews.clear();
  mock.data.reviews.set("longest-substring", mockReview(0, { step: 1 }));
  mock.data.reviews.set("two-sum", mockReview(2, { step: 0 }));
  mock.data.reviews.set("merge-k-sorted-lists", mockMastered(3));
  // The topic and the quiz are named in several answers: they are renamed as they are read.
  const fetch: typeof mock.fetch = async (...asked) => {
    const answer = await mock.fetch(...asked);
    if (!answer.headers.get("content-type")?.includes("json")) return answer;
    const text = (await answer.text())
      .replaceAll('"name":"Caching"', `"name":"${DECK}"`)
      .replaceAll('"title":"Choosing a cache"', `"title":"${QUIZ}"`);
    return new Response(text, { status: answer.status, headers: answer.headers });
  };
  return fetch;
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const main = () => within(screen.getByRole("main"));
const tab = (name: RegExp) => async () => click(await main().findByRole("tab", { name }));

const startsWith = (name: string) => (said: string) => said.startsWith(name);

/** The list that has a row of this name: Review and Today have one per subject (C2, C12). */
const listOf = (name: string) =>
  main()
    .getAllByRole("link", { name: startsWith(name) })[0]
    ?.closest("table") as HTMLTableElement;

/** What a cell is to the list's styles. */
const kind = (cell: Element) =>
  [...cell.classList]
    .filter((name) => /^mc-list-(state|fact|due|end|leaves-\d)$/.test(name))
    .sort()
    .join(" ");
/** What of it hides the column, which its header has to share. */
const hides = (cell: Element) =>
  kind(cell).includes("leaves") ? kind(cell).replace(/mc-list-(state|due|end)/, "") : "";

describe.each([
  ["Today, the problems due", "/today", async () => {}, [PROBLEM], ["", "fact", "end"]],
  ["Today, the decks due", "/today", async () => {}, [DECK], ["", "end"]],
  [
    "Review, the problems due",
    "/review",
    async () => {},
    [PROBLEM],
    ["", "fact", "fact leaves-3", "fact", "leaves-2", "end"],
  ],
  [
    "Review, the decks due",
    "/review",
    async () => {},
    [DECK],
    ["", "fact", "fact", "leaves-4", "end"],
  ],
  [
    "Review, Upcoming",
    "/review",
    tab(/^Upcoming/),
    ["Two Sum"],
    ["", "fact", "fact leaves-3", "fact", "fact", "end"],
  ],
  [
    "Review, Mastered",
    "/review",
    tab(/^Mastered/),
    [PROBLEM],
    ["", "fact", "fact leaves-3", "fact", "end"],
  ],
  [
    "Problems",
    "/problems",
    async () => {},
    [PROBLEM],
    ["state", "", "fact leaves-4", "fact", "end"],
  ],
  [
    "Cards & quizzes",
    "/cards",
    async () => {
      for (const fold of await main().findAllByRole("button", { name: /^Show the parts of/ })) {
        await click(fold);
      }
    },
    [DECK, QUIZ],
    ["state", "", "fact", "fact", "due", "end"],
  ],
] as const)("%s", (_, path, opened, names, kinds) => {
  test("says what each cell is, has the whole name, and hides a header with its cells", async () => {
    const router = createMemoryRouter(routes, { initialEntries: [path] });
    const api = createApi({ baseUrl: "http://mock", fetch: longNames() });
    render(<App api={api} router={router} />);
    await waitFor(() => expect(main().getAllByRole("table").length).toBeGreaterThan(0));
    await opened();
    const table = listOf(names[0]);
    expect(table.className).toContain("mc-list-table");
    expect(table.parentElement?.className).toContain("mc-list");

    // A name is a row's one name cell, with nothing cut out of it and no tooltip in its place.
    for (const name of names) {
      const row = within(table)
        .getAllByRole("link", { name: startsWith(name) })[0]
        ?.closest("tr") as Element;
      expect(row.querySelectorAll(".mc-list-name")).toHaveLength(1);
      expect(row.querySelector(".mc-list-name")?.textContent).toContain(name);
    }

    const heads = [...table.querySelectorAll("thead th")];
    const rows = [...table.querySelectorAll("tbody tr:not(.mc-list-spacer)")];
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      const cells = [...row.querySelectorAll("td")];
      expect(cells.map((cell) => kind(cell).replaceAll("mc-list-", ""))).toEqual(kinds);
      // Else a screen reader would name a cell after the column beside it.
      expect(heads.map(hides)).toEqual(cells.map(hides));
    }
  });

  test("has rows that are their own link, with no button for it (C3)", async () => {
    const router = createMemoryRouter(routes, { initialEntries: [path] });
    const api = createApi({ baseUrl: "http://mock", fetch: longNames() });
    render(<App api={api} router={router} />);
    await waitFor(() => expect(main().getAllByRole("table").length).toBeGreaterThan(0));
    await opened();
    const rows = [...listOf(names[0]).querySelectorAll("tbody tr:not(.mc-list-spacer)")];
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      // A second link has a cell of its own, which lies over the row's, and another name (C4).
      const second = row.querySelectorAll("td.mc-row-second > a");
      expect(second.length).toBeLessThanOrEqual(1);
      for (const one of second) expect(one.getAttribute("aria-label")).toMatch(/^Quiz: /);
      expect(row.querySelectorAll("a")).toHaveLength(1 + second.length);
      expect(row.querySelector(".mc-button")).toBeNull();
      // Problems ends a row with its star, and is not one of these.
      if (path === "/problems") continue;
      expect(row.classList).toContain("mc-link-row");
      expect(row.querySelector(".mc-list-end > .mc-row-chevron")).toBeTruthy();
      const link = row.querySelector(".mc-list-name > .mc-row-link");
      // The name as it is seen, then what opening it does.
      expect(link?.getAttribute("aria-label")).toMatch(
        /, (review|open|start|study|study again|take)$/,
      );
      expect(link?.getAttribute("aria-label")?.startsWith(`${link.textContent}, `)).toBe(true);
      // The fold is the row's one other tab stop, and is beside the link.
      const buttons = [...row.querySelectorAll("button")];
      expect(buttons.every((one) => one.hasAttribute("aria-expanded"))).toBe(true);
      expect(link?.querySelector("button")).toBeNull();
    }
  });
});
