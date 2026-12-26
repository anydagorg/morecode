import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, test } from "vitest";
import { App } from "../App";
import type { SubjectId } from "../addresses";
import { createApi } from "../api/client";
import { createMockApi, json } from "../api/mock";
import { deckName } from "../api/mockPacks";
import { routes } from "../routes";

/*
 * A third subject on the screens outside its page (#521): the back of a card session and a quiz,
 * the sessions themselves, a lesson's facts and end, `/wiki/<slug>`, the sidebar, Today and Review.
 * System design and Data engineering both have topics called Foundations and Case studies, as the
 * packs of `testdata/same-topics/` have, so nothing may be found by a topic's name alone.
 */

type Mock = ReturnType<typeof createMockApi>;

const THREE = ["algorithms", "system-design", "data-engineering"] as const;
const DE = "/subjects/data-engineering";

beforeEach(() => sessionStorage.clear());
afterEach(() => localStorage.clear());

/** Both Foundations decks studied in part, two cards due in each. */
const threeSubjects = (subjects: readonly SubjectId[] = THREE) =>
  createMockApi({
    subjects,
    sameTopics: true,
    cards: new Map([
      [deckName("system-design", "Foundations"), { known: 0, due: 2, due_days: 0 }],
      [deckName("data-engineering", "Foundations"), { known: 1, due: 2, due_days: 0 }],
    ]),
  });

/** Opens each of `entries` in turn, as a user who moved from one to the next. */
async function open(entries: string[], mock: Mock = threeSubjects()) {
  const [first = "/", ...rest] = entries;
  const router = createMemoryRouter(routes, { initialEntries: [first] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await screen.findByRole("main");
  const go = (to: string) => act(async () => void (await router.navigate(to)));
  for (const next of rest) await go(next);
  const where = () => router.state.location.pathname + router.state.location.search;
  return { mock, router, go, where };
}

const main = () => within(screen.getByRole("main"));
const bar = () => within(screen.getByRole("banner"));
const sidebar = () => within(screen.getByRole("navigation", { name: "Main" }));
const click = (element: Element) => act(async () => fireEvent.click(element));
const href = (element: HTMLElement) => element.getAttribute("href");
/** The bar's one back, by what it says. */
const back = async (name: RegExp) => href(await bar().findByRole("link", { name }));
const lit = () =>
  sidebar()
    .getAllByRole("link")
    .filter((one) => one.getAttribute("aria-current"))
    .map((one) => one.getAttribute("title"));
const text = (selector: string) => document.querySelector(selector)?.textContent;
const shown = () => screen.findByRole("button", { name: /Show answer/ });

test.each([
  ["a deck of Data engineering", "/study/data-engineering/foundations", `${DE}/cards`],
  ["its subject's due cards", "/study/data-engineering", `${DE}/cards`],
  ["its quiz", "/quiz/de-basics", `${DE}/cards`],
  ["a deck of System design", "/study/system-design/foundations", "/cards"],
  ["its quiz of the same topic", "/quiz/sd-basics", "/cards"],
])("opened from Cards & quizzes, %s goes back to its own subject's", async (_, address, to) => {
  await open([`${address}?from=cards`]);
  await waitFor(async () => expect(await back(/^Cards & quizzes$/)).toBe(to));
  // And with no origin at all: the first screen of the window.
  cleanup();
  sessionStorage.clear();
  await open([address]);
  await waitFor(async () => expect(await back(/^Cards & quizzes$/)).toBe(to));
});

test("a session of Algorithms keeps the back it had, `/cards`", async () => {
  await open(["/study/algorithms?from=cards"]);
  await screen.findByRole("heading", { name: "No card is due here" });
  expect(await back(/^Cards & quizzes$/)).toBe("/cards");
});

test("a session says its subject, and its cards are its own topic's", async () => {
  await open(["/study/data-engineering/foundations"]);
  await shown();
  expect(text(".mc-card-question")).toContain("Where does a pipeline start?");
  cleanup();
  sessionStorage.clear();
  await open(["/study/data-engineering?from=cards"]);
  await shown();
  expect(text(".mc-card-part")).toBe("Foundations · Data engineering foundations");
});

test("a session with nothing due names Data engineering", async () => {
  await open(["/study/data-engineering"], createMockApi({ subjects: THREE }));
  await screen.findByText("Every card of Data engineering has its day still to come.");
  expect(await back(/^Cards & quizzes$/)).toBe(`${DE}/cards`);
});

test.each([
  [`${DE}/cards`, "Cards & quizzes"],
  [`${DE}/cards?topic=foundations`, "Cards & quizzes"],
  [`${DE}/learn`, "Learn"],
])("opened from %s, the back says %s and goes there", async (from, name) => {
  await open([from, "/study/data-engineering/foundations?all=1"]);
  await shown();
  expect(await back(new RegExp(`^${name}$`))).toBe(from);
});

test.each([
  [`${DE}/learn/foundations`, `${DE}/learn/foundations`],
  [`${DE}/learn/foundations/de-columns`, `${DE}/learn/foundations/de-columns`],
])("opened from the lesson at %s, the back is that lesson", async (from, to) => {
  await open([from, "/study/data-engineering/foundations?all=1"]);
  await shown();
  await waitFor(async () => expect(await back(/^Foundations· lesson$/)).toBe(to));
});

test.each([
  ["/quiz/de-basics", "de-columns", `${DE}/learn/foundations/de-columns`],
  ["/study/data-engineering/foundations", "de-foundations", `${DE}/learn/foundations`],
  ["/quiz/sd-basics", "sd-estimates", "/sd/learn/foundations/sd-estimates"],
  ["/study/system-design/foundations", "sd-foundations", "/sd/learn/foundations"],
])("%s from the part %s goes back to it on its own subject's path", async (address, page, to) => {
  await open([`${address}?from=wiki&page=${page}`]);
  await waitFor(async () => expect(await back(/^Foundations· lesson$/)).toBe(to));
});

test("a lesson of Data engineering says the cards known, never problems", async () => {
  const { go } = await open([`${DE}/learn/foundations`]);
  await waitFor(() => expect(text(".mc-lesson-facts")).toContain("1 of 3 cards known"));
  expect(text(".mc-lesson-facts")).not.toContain("problems");
  expect(text(".mc-lesson-facts")).not.toContain("solved");
  await go(`${DE}/learn/foundations/de-columns`);
  await waitFor(() => expect(text(".mc-lesson-facts")).toMatch(/Part 2 of 2.*0 of 2 cards known/));
});

test("the last part of its lesson ends with the whole topic, which opens its own cards", async () => {
  await open([`${DE}/learn/foundations/de-columns`]);
  const heading = await main().findByRole("heading", { name: "The whole topic" });
  const whole = within(heading.closest("section") as HTMLElement);
  expect(main().queryByRole("heading", { name: "Practice this topic" })).toBeNull();
  const to = `${DE}/cards?topic=foundations`;
  expect(href(whole.getByRole("link", { name: /^Flashcards/ }))).toBe(to);
  expect(href(await whole.findByRole("link", { name: /^Quizzes/ }))).toBe(to);
});

test("System design's lesson of the same name still opens `/cards`", async () => {
  await open(["/sd/learn/foundations/sd-estimates"]);
  const heading = await main().findByRole("heading", { name: "The whole topic" });
  const whole = within(heading.closest("section") as HTMLElement);
  expect(href(whole.getByRole("link", { name: /^Flashcards/ }))).toBe("/cards?topic=foundations");
});

test.each([
  ["/wiki/de-columns", `${DE}/learn/foundations/de-columns`, "Data engineering"],
  ["/wiki/de-case-studies", `${DE}/learn/case-studies`, "Data engineering"],
  ["/wiki/sd-estimates", "/sd/learn/foundations/sd-estimates", "System design"],
  ["/wiki/sd-case-studies", "/sd/learn/case-studies", "System design"],
])("%s goes to %s, under %s", async (from, to, subject) => {
  const { router } = await open([`${from}#here`]);
  await waitFor(() => expect(router.state.location.pathname).toBe(to));
  expect(router.state.location.hash).toBe("#here");
  expect(router.state.historyAction).toBe("REPLACE");
  await waitFor(() => expect(lit()).toEqual([subject]));
});

test.each([
  ["data-engineering", "Data engineering", `${DE}/learn`],
  ["system-design", "System design", "/sd/learn"],
])("a page of %s in no lesson lights its subject", async (subject, name, learn) => {
  const mock = threeSubjects();
  mock.on("GET /api/wiki/{slug}", () =>
    json({
      slug: "loose",
      pack: subject,
      subject,
      title: "A loose page",
      topics: [],
      overview: null,
      read: false,
      read_at: null,
      markdown: "In no lesson.",
      images: {},
      visuals: {},
      problems: [],
      backlinks: [],
      previous: null,
      next: null,
    }),
  );
  const { where } = await open(["/wiki/loose"], mock);
  const crumbs = await main().findByRole("navigation", { name: "Breadcrumb" });
  await waitFor(() => expect(crumbs.textContent).toBe(`${name} / A loose page`));
  expect(href(within(crumbs).getByRole("link", { name }))).toBe(learn);
  expect(where()).toBe("/wiki/loose");
  await waitFor(() => expect(lit()).toEqual([name]));
});

test("Today has a Pick up card for each subject whose topic is half done, at its own addresses", async () => {
  await open(["/today"]);
  const names = await main().findAllByText("Continue Foundations");
  const cards = names.map((name) => name.closest(".mc-today-pick") as HTMLElement);
  expect(cards.map((card) => card.querySelector(".mc-today-pick-line")?.textContent)).toEqual([
    "System design · lesson not read · 0 of 2 cards known",
    "Data engineering · lesson not read · 1 of 3 cards known",
  ]);
  const links = cards.map((card) =>
    within(card)
      .getAllByRole("link")
      .map((link) => [link.textContent, href(link)]),
  );
  expect(links).toEqual([
    [
      ["Open lesson", "/sd/learn/foundations"],
      ["Study 2 cards", "/study/system-design/foundations"],
    ],
    [
      ["Open lesson", `${DE}/learn/foundations`],
      ["Study 2 cards", "/study/data-engineering/foundations"],
    ],
  ]);
  // Start review is the screen's one primary while something is due.
  expect(document.querySelectorAll(".mc-today-pick .mc-button-primary")).toHaveLength(0);
});

test("Today's due decks of the same name are each under their subject", async () => {
  await open(["/today"]);
  const groups = await main().findAllByRole("heading", { level: 3 });
  expect(groups.map((group) => group.textContent)).toEqual([
    "System design · 1 deck",
    "Data engineering · 1 deck",
  ]);
});

test("Review's How it works says what a card does, with Data engineering alone beside Algorithms", async () => {
  await open(["/review"], threeSubjects(["algorithms", "data-engineering"]));
  await screen.findByRole("heading", { level: 1, name: "Review" });
  const how = await main().findByRole("button", { name: /How it works/ });
  if (how.getAttribute("aria-expanded") === "false") await click(how);
  await waitFor(() => expect(main().getByText(/each card keeps its own day/)).toBeTruthy());
});

test("Learn keeps a topic folded open under its own subject, the same name or not", async () => {
  const { mock } = await open([`${DE}/learn`]);
  const toggle = () => main().getByRole("button", { name: /Foundations/ });
  await main().findByRole("button", { name: /Foundations/ });
  await click(toggle());
  await click(toggle());
  await waitFor(() =>
    expect(mock.data.settings.open_topics).toEqual(["data-engineering/foundations"]),
  );
  expect(toggle().getAttribute("aria-expanded")).toBe("true");
});
