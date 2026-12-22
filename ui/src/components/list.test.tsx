import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Play } from "lucide-react";
import { createMemoryRouter, MemoryRouter } from "react-router";
import { afterEach, describe, expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
import { mockMastered, mockReview } from "../api/mockReviews";
import { routes } from "../routes";
import { ListAction } from "./ListAction";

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
  ["Today", "/today", async () => {}, [PROBLEM, DECK], ["", "fact", "end"]],
  [
    "Review, Due today",
    "/review",
    async () => {},
    [PROBLEM, DECK],
    ["", "fact", "fact leaves-3", "fact", "leaves-2", "leaves-1", "end"],
  ],
  [
    "Review, Upcoming",
    "/review",
    tab(/^Upcoming/),
    ["Two Sum"],
    ["", "fact", "fact leaves-3", "fact", "fact"],
  ],
  [
    "Review, Mastered",
    "/review",
    tab(/^Mastered/),
    [PROBLEM],
    ["", "fact", "fact leaves-3", "fact"],
  ],
  [
    "Problems",
    "/problems",
    async () => {},
    [PROBLEM],
    ["state", "", "fact leaves-4", "fact", "end"],
  ],
  [
    "Cards & quizzes, Flashcards",
    "/cards",
    async () => {},
    [DECK],
    ["state", "", "leaves-2", "leaves-3", "fact", "due", "end"],
  ],
  [
    "Cards & quizzes, Quizzes",
    "/cards",
    tab(/^Quizzes/),
    [QUIZ],
    ["state", "", "fact leaves-3", "leaves-1", "leaves-2", "fact", "end"],
  ],
] as const)("%s", (_, path, opened, names, kinds) => {
  test("says what each cell is, has the whole name, and hides a header with its cells", async () => {
    const router = createMemoryRouter(routes, { initialEntries: [path] });
    const api = createApi({ baseUrl: "http://mock", fetch: longNames() });
    render(<App api={api} router={router} />);
    await waitFor(() => expect(main().getByRole("table")).toBeTruthy());
    await opened();
    const table = main().getByRole("table");
    expect(table.className).toContain("mc-list-table");
    expect(table.parentElement?.className).toContain("mc-list");

    // A name is a row's one name cell, with nothing cut out of it and no tooltip in its place.
    for (const name of names) {
      const row = within(table).getAllByRole("link", { name })[0]?.closest("tr") as Element;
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
});

describe("a row's action", () => {
  const show = (action: React.ReactNode) => render(<MemoryRouter>{action}</MemoryRouter>);

  test("is named after the row, with its word as the icon's tooltip", () => {
    show(<ListAction to="/review" word="Review" name="Two Sum" icon={Play} />);
    const link = screen.getByRole("link", { name: "Review Two Sum" });
    expect(link.textContent).toBe("Review");
    expect(link.querySelector(".mc-list-action-icon")?.getAttribute("title")).toBe("Review");
    expect(link.className).not.toContain("mc-button-primary");
  });

  test("keeps its word when it has no icon", () => {
    show(<ListAction to="/cards" word="Study" name="Caching" primary />);
    const link = screen.getByRole("link", { name: "Study Caching" });
    expect(link.querySelector(".mc-list-action-icon")).toBeNull();
    expect(link.className).toContain("mc-button-primary");
  });
});
