import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
import { mockReview } from "../api/mockReviews";
import { routes } from "../routes";

/*
 * Today, Review, the badge and Ctrl K with both subjects (S11, S12, S13, S15): a deck with cards due
 * is one row of the queue among the problems, the badge counts it once, Pick up has a card per
 * section, and Ctrl K finds System design's lessons, decks and quizzes, each labelled with its
 * section. With only Algorithms installed, as a release build has, each is as it was.
 */

type Mock = ReturnType<typeof createMockApi>;

const BOTH = ["algorithms", "system-design"] as const;

afterEach(() => localStorage.clear());

/**
 * Both subjects; Caching has three cards due since yesterday, Requirements two due today, and one
 * Caching part is read. Two Sum is two days late and Group Anagrams due today.
 */
function withDecks(subjects: readonly ("algorithms" | "system-design")[] = BOTH): Mock {
  const mock = createMockApi({
    subjects,
    cards: new Map([
      ["Caching", { known: 1, due: 3, due_days: -1, answered_at: Date.UTC(2026, 10, 30) }],
      ["Requirements", { known: 2, due: 2, due_days: 0, answered_at: Date.UTC(2026, 10, 28) }],
    ]),
  });
  mock.data.reviews.set("two-sum", mockReview(-2, { step: 0 }));
  mock.data.reviews.set("longest-substring", mockReview(0, { step: 1 }));
  const part = mock.data.wiki.find((page) => page.slug === "cache-eviction");
  if (part) part.read_at = Date.UTC(2026, 10, 30, 12);
  return mock;
}

function open(path: string, mock: Mock) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  return {
    mock,
    router,
    where: () => router.state.location.pathname + router.state.location.search,
  };
}

const main = () => within(screen.getByRole("main"));
const sidebar = () => within(screen.getByRole("navigation", { name: "Main" }));
const click = (element: Element) => act(async () => fireEvent.click(element));
/** The option of `list` whose text starts with `start`, once it is there. */
const option = (list: HTMLElement, start: string) =>
  waitFor(() => {
    const found = within(list)
      .getAllByRole("option")
      .find((one) => one.textContent?.startsWith(start));
    if (!found) throw new Error(`no option ${start}`);
    return found;
  });
const rowNames = (table: HTMLElement) =>
  within(table)
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0]?.textContent);

/** The badge on Review, once the queue is read. */
const badge = () =>
  waitFor(() => {
    const found = sidebar()
      .getByRole("link", { name: /^Review/ })
      .querySelector(".mc-side-badge");
    if (!found) throw new Error("no badge yet");
    return found.textContent;
  });

const headsOf = (table: HTMLElement) =>
  within(table)
    .getAllByRole("columnheader")
    .map((head) => head.textContent);

test("Review: a group per subject with its own columns, and the badge counts a deck once", async () => {
  const { where } = open("/review", withDecks());
  // The sidebar's order of subjects, though a deck is second in the queue.
  await waitFor(() =>
    expect(
      main()
        .getAllByRole("heading", { level: 2 })
        .map((label) => label.textContent),
    ).toEqual(["Algorithms · 2 problems", "System design · 2 decks"]),
  );
  const problems = within(
    main().getByRole("region", { name: "Algorithms · 2 problems" }),
  ).getByRole("table");
  expect(rowNames(problems)).toEqual(["Two Sum", "Longest Substring Without Repeating Characters"]);
  expect(headsOf(problems)).toEqual([
    "Problem",
    "Topic",
    "Difficulty",
    "Step",
    "Last solved",
    "Open",
  ]);
  const decks = within(main().getByRole("region", { name: "System design · 2 decks" })).getByRole(
    "table",
  );
  expect(rowNames(decks)).toEqual(["Caching", "Requirements"]);
  expect(headsOf(decks)).toEqual(["Deck", "Due", "Known", "Last studied", "Open"]);
  const caching = within(decks).getAllByRole("row")[1] as HTMLElement;
  // "due" and "known" are in two lines only, where no header says them (components/list.css).
  expect([...caching.querySelectorAll(".mc-list-word")].map((word) => word.textContent)).toEqual([
    " due",
    " known",
  ]);
  for (const word of caching.querySelectorAll(".mc-list-word")) word.textContent = "";
  expect(
    within(caching)
      .getAllByRole("cell")
      .map((cell) => cell.textContent),
  ).toEqual(["Caching", "3 cards", "1 of 5", expect.stringMatching(/ago$|day$/), ""]);
  expect(caching.querySelector<HTMLElement>(".mc-share > span")?.style.width).toBe("20%");
  // A pill is a topic: none names a subject.
  const pills = [...document.querySelectorAll(".mc-rv-topic")].map((pill) => pill.textContent);
  expect(pills).toEqual(["Arrays & Hashing", "Sliding Window"]);
  expect(main().getByRole("tab", { name: /^Due today/ }).textContent).toBe("Due today 4");
  expect(main().getByRole("link", { name: /^Start review/ }).textContent).toContain("4");
  // Two problems and two decks: four rows, each deck once however many cards it has due.
  expect(await badge()).toContain("4");
  await click(main().getByRole("button", { name: "How it works" }));
  expect(main().getByText(/go through each due card again/)).toBeTruthy();

  await click(main().getByRole("link", { name: "Caching, flashcards, 3 due, review" }));
  expect(where()).toBe("/study/system-design/caching?from=review");
});

test("Today: the queue in a group per subject, each deck with its cards due and no pill, Pick up has a card per section, and the cards known are counted", async () => {
  const { where } = open("/today", withDecks());
  const algorithms = await main().findByRole("region", { name: "Algorithms · 2 problems" });
  expect(
    main()
      .getAllByRole("heading", { level: 3 })
      .map((label) => label.textContent),
  ).toEqual(["Algorithms · 2 problems", "System design · 2 decks"]);
  const problems = within(algorithms).getByRole("table");
  expect(rowNames(problems)).toEqual(["Two Sum", "Longest Substring Without Repeating Characters"]);
  expect(headsOf(problems)).toEqual(["Problem", "Topic", "Open"]);
  const decks = within(main().getByRole("region", { name: "System design · 2 decks" })).getByRole(
    "table",
  );
  expect(headsOf(decks)).toEqual(["Deck", "Open"]);
  expect(
    [...decks.querySelectorAll(".mc-list-name")].map((cell) =>
      [...cell.children].map((part) => part.textContent),
    ),
  ).toEqual([
    ["Caching", "3 cards due"],
    ["Requirements", "2 cards due"],
  ]);
  // A pill is a topic: none names a subject.
  const pills = [...document.querySelectorAll(".mc-today-topic")].map((pill) => pill.textContent);
  expect(pills).toEqual(["Arrays & Hashing", "Sliding Window"]);
  const numbers = await main().findByRole("list", { name: "Your numbers" });
  await waitFor(() => expect(numbers.textContent).toContain("3 of 17 cards known"));
  expect(numbers.textContent).toMatch(/4 due(?! today)/);
  expect(main().getByRole("link", { name: "Start review · 4" })).toBeTruthy();

  const pick = await main().findByRole("region", { name: "Pick up where you left off" });
  const design = await within(pick).findByText("Continue Caching");
  const card = design.closest(".mc-today-pick") as HTMLElement;
  expect(
    within(card).getByText(/^System design · 1 of 3 lesson parts read · 1 of 5 cards known$/),
  ).toBeTruthy();
  expect(within(card).getByRole("link", { name: "Open lesson" }).getAttribute("href")).toBe(
    "/sd/learn/caching",
  );
  // Foundations' kin have no drawing, so System design's card has no tile (P2).
  expect(card.querySelector(".mc-today-tile")).toBeNull();
  expect(card.firstElementChild?.classList).toContain("mc-today-pick-text");
  // Start review is the one primary: System design's Study is an ordinary button.
  const study = within(card).getByRole("link", { name: "Study 3 cards" });
  expect(study.classList.contains("mc-button-primary")).toBe(false);
  expect(pick.querySelectorAll(".mc-today-pick")).toHaveLength(2);

  await click(main().getByRole("link", { name: /^Start review/ }));
  expect(where()).toBe("/problems/two-sum?from=review");
});

test("Today: with one subject due the list has no label, though both are installed", async () => {
  const mock = createMockApi({ subjects: BOTH });
  mock.data.reviews.clear();
  mock.data.reviews.set("two-sum", mockReview(0, { step: 0 }));
  open("/today", mock);
  await sidebar().findByRole("group", { name: "System design" });
  await waitFor(() => expect(rowNames(main().getByRole("table"))).toEqual(["Two Sum"]));
  expect(main().queryByRole("heading", { level: 3 })).toBeNull();
});

test("Ctrl K finds System design's lesson, deck and quiz, each labelled with its section", async () => {
  const { where, router } = open("/today", withDecks());
  await sidebar().findByRole("group", { name: "System design" });
  await click(sidebar().getByRole("button", { name: "Search" }));
  const input = screen.getByRole("combobox", { name: "Search" });
  await act(async () => fireEvent.change(input, { target: { value: "cach" } }));
  const list = screen.getByRole("listbox");
  const practice = await within(list).findByRole("group", { name: "Cards & quizzes" });
  const lessons = within(list).getByRole("group", { name: "Lessons" });
  const lesson = await option(lessons, "Caching");
  expect(lesson.textContent).toContain("System design · lesson");
  const options = within(practice)
    .getAllByRole("option")
    .map((option) => option.textContent);
  expect(options).toEqual([
    "CachingSystem design · flashcards · 3 due",
    "Choosing a cacheSystem design · quiz · not taken",
    "When the cache is fullSystem design · quiz · not taken",
  ]);
  await click(await option(practice, "Choosing a cache"));
  expect(where()).toBe("/quiz/choosing-a-cache");

  // An Algorithms lesson says its section too (the quiz is full screen: back to a screen with the sidebar).
  await act(async () => {
    await router.navigate("/today");
  });
  await sidebar().findByRole("group", { name: "System design" });
  await click(sidebar().getByRole("button", { name: "Search" }));
  const again = screen.getByRole("combobox", { name: "Search" });
  await act(async () => fireEvent.change(again, { target: { value: "sliding window" } }));
  const found = await option(screen.getByRole("listbox"), "Sliding Window");
  expect(found.textContent).toContain("Algorithms · lesson");
});

test("a link to another section's lesson opens it there", async () => {
  const { where } = open("/wiki/cache-eviction", withDecks());
  await waitFor(() => expect(where()).toBe("/sd/learn/caching/cache-eviction"));
});

test("with only Algorithms installed, Today, Review and Ctrl K are as they were", async () => {
  // The decks are there, but no pack teaches System design: nothing of them shows.
  const mock = withDecks(["algorithms"]);
  const { router } = open("/today", mock);
  const table = await main().findByRole("table");
  await waitFor(() => expect(rowNames(table)).toHaveLength(2));
  expect(rowNames(table)).toEqual(["Two Sum", "Longest Substring Without Repeating Characters"]);
  const numbers = await main().findByRole("list", { name: "Your numbers" });
  await waitFor(() => expect(numbers.textContent).toMatch(/2 due(?! today)/));
  expect(numbers.textContent).not.toContain("cards known");
  expect(main().queryByText(/^Continue Caching/)).toBeNull();
  expect(await badge()).toContain("2");

  await act(async () => router.navigate("/review"));
  const queue = await main().findByRole("table");
  expect(headsOf(queue).slice(0, 5)).toEqual([
    "Problem",
    "Topic",
    "Difficulty",
    "Step",
    "Last solved",
  ]);
  expect(main().queryByRole("heading", { level: 2 })).toBeNull();
  await click(main().getByRole("button", { name: "How it works" }));
  expect(main().getByText(/Your old code stays hidden until you submit/)).toBeTruthy();

  await click(sidebar().getByRole("button", { name: "Search" }));
  const input = screen.getByRole("combobox", { name: "Search" });
  expect(input.getAttribute("placeholder")).toBe("Type a lesson or problem name");
  await act(async () => fireEvent.change(input, { target: { value: "sliding" } }));
  const list = screen.getByRole("listbox");
  const lesson = await option(list, "Sliding Window");
  expect(lesson.textContent).not.toContain("Algorithms");
  expect(within(list).queryByRole("group", { name: "Cards & quizzes" })).toBeNull();
});

test("a System design lesson has no icon over its title (P2)", async () => {
  open("/sd/learn/caching", withDecks());
  const title = await screen.findByRole("heading", { level: 1, name: "Caching", hidden: true });
  const head = title.closest(".mc-lesson-head") as HTMLElement;
  expect(head.firstElementChild).toBe(title);
  expect(head.querySelector(".mc-topic-icon")).toBeNull();
  expect(document.querySelector(".mc-lesson-tile")).toBeNull();
});
