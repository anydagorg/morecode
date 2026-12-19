import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { beforeEach, expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
import { routes } from "../routes";

/*
 * A card session (S7, S10): full screen under the problem's bar, kept to the keyboard (Space, 1, 2)
 * and the mouse, a wrong card coming back before the end, and a back named after where it was
 * opened from. The mock follows the server's rules (`api/mockCards.ts`).
 */

beforeEach(() => sessionStorage.clear());

const STUDY = "/study/system-design/caching?all=1";

/** Opens each of `entries` in turn, from the first, as a user who moved from one to the next. */
async function open(
  entries: string[],
  mock = createMockApi({ subjects: ["algorithms", "system-design"] }),
) {
  const [first = "/", ...rest] = entries;
  const router = createMemoryRouter(routes, { initialEntries: [first] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await screen.findByRole("main");
  for (const next of rest) {
    await act(async () => {
      await router.navigate(next);
    });
  }
  return { router, mock };
}

const key = (name: string) => fireEvent.keyDown(document.body, { key: name });
const bar = () => within(screen.getByRole("banner"));
const question = () => document.querySelector(".mc-card-question")?.textContent;
const count = () => document.querySelector(".mc-bar-count")?.textContent;

test("has the problem's bar and no sidebar, with the counter where Run and Submit are", async () => {
  await open([STUDY]);
  await screen.findByRole("button", { name: /Show answer/ });
  expect(screen.queryByRole("navigation", { name: "Sidebar" })).toBeNull();
  expect(bar().getByText("Flashcards")).toBeTruthy();
  expect(bar().getByText("System design")).toBeTruthy();
  expect(bar().getByText("Caching")).toBeTruthy();
  expect(count()).toBe("Card 1 of 5");
  expect(screen.getByRole("progressbar", { name: "Cards in this session" })).toBeTruthy();
});

test("works by keyboard only: Space shows the answer, 1 and 2 answer", async () => {
  await open([STUDY]);
  await screen.findByRole("button", { name: /Show answer/ });
  const first = question();
  // 1 and 2 do nothing before the answer is shown.
  key("2");
  expect(question()).toBe(first);
  expect(screen.queryByRole("button", { name: /I got it right/ })).toBeNull();

  key(" ");
  expect(screen.getByRole("button", { name: /I got it wrong/ })).toBeTruthy();
  expect(screen.getByRole("button", { name: /I got it right/ })).toBeTruthy();
  key("2");
  await screen.findByText("Card 2 of 5", { selector: ".mc-bar-count" });
  expect(question()).not.toBe(first);
  // The answer is hidden again for the next card.
  expect(screen.getByRole("button", { name: /Show answer/ })).toBeTruthy();
});

/** The `<kbd>` of a button, which is the screen's one mention of its key. */
const keyOf = (button: HTMLElement) => button.querySelector("kbd")?.textContent;

test("a key is shown once, on the button it presses, and no line under the card names it", async () => {
  await open([STUDY]);
  const show = await screen.findByRole("button", { name: "Show answer" });
  expect(keyOf(show)).toBe("Space");
  expect(show.getAttribute("aria-keyshortcuts")).toBe("Space");
  expect(show.querySelector("kbd")?.getAttribute("aria-hidden")).toBe("true");
  expect(document.querySelector(".mc-session-hint")).toBeNull();
  // The keys on the page are that one.
  expect([...document.querySelectorAll("kbd")].map((kbd) => kbd.textContent)).toEqual(["Space"]);

  fireEvent.click(show);
  const wrong = screen.getByRole("button", { name: /I got it wrong/ });
  const right = screen.getByRole("button", { name: /I got it right/ });
  expect(keyOf(wrong)).toBe("1");
  expect(keyOf(right)).toBe("2");
  expect(wrong.getAttribute("aria-keyshortcuts")).toBe("1");
  expect(right.getAttribute("aria-keyshortcuts")).toBe("2");
  // The key follows the name on its line, and the line under it says what comes of the answer.
  expect(wrong.querySelector(".mc-card-grade-name kbd")).not.toBeNull();
  expect(right.querySelector(".mc-card-grade-name kbd")).not.toBeNull();
  // The name is read once: the keys are hidden from a screen reader.
  expect(wrong.textContent).toMatch(/^\s*I got it wrong\s*1again before you finish$/);
  expect(screen.getByRole("button", { name: /^I got it wrong\s*again before you finish$/ })).toBe(
    wrong,
  );
  expect([...document.querySelectorAll("kbd")].map((kbd) => kbd.textContent)).toEqual(["1", "2"]);
  expect(document.querySelector(".mc-session-hint")).toBeNull();
});

test("works by mouse: Show answer, then the two buttons say what comes of them", async () => {
  await open([STUDY]);
  fireEvent.click(await screen.findByRole("button", { name: /Show answer/ }));
  expect(
    screen.getByRole("button", { name: /I got it wrong.*again before you finish/ }),
  ).toBeTruthy();
  const right = screen.getByRole("button", { name: /I got it right.*back tomorrow/ });
  fireEvent.click(right);
  await screen.findByText("Card 2 of 5", { selector: ".mc-bar-count" });
});

test("a wrong card comes back before the end, and the session ends with its summary", async () => {
  await open([STUDY]);
  await screen.findByRole("button", { name: /Show answer/ });
  const wrong = question();
  key(" ");
  key("1");
  // The wrong count is the bar's.
  await screen.findByText("Card 1 of 5 · 1 due · 1 wrong so far", { selector: ".mc-bar-count" });
  // Everything else first.
  const seen: (string | undefined)[] = [];
  for (let at = 0; at < 4; at += 1) {
    await screen.findByRole("button", { name: /Show answer/ });
    seen.push(question());
    key(" ");
    key("2");
    await screen.findByText(at < 3 ? new RegExp(`^Card ${at + 2} of 5`) : /./, {
      selector: ".mc-bar-count",
    });
  }
  expect(seen).not.toContain(wrong);
  // The wrong one, last, and it answered right ends the session.
  await screen.findByRole("button", { name: /Show answer/ });
  expect(question()).toBe(wrong);
  key(" ");
  key("2");

  const summary = await screen.findByRole("heading", { name: "Session complete" });
  const numbers = within(summary.closest("section") as HTMLElement);
  expect(numbers.getByText("Right").nextElementSibling?.textContent).toBe("5");
  expect(numbers.getByText("Wrong answers").nextElementSibling?.textContent).toBe("1");
  expect(numbers.getByText("Next due").nextElementSibling?.textContent).toBe("Tomorrow");
  expect(count()).toBe("Session complete");
  expect(screen.getByRole("link", { name: "Back to Cards & quizzes" })).toBeTruthy();
});

test("a part's session holds only that part's cards, the bar names it, and its summary studies it again", async () => {
  const mock = createMockApi({
    subjects: ["algorithms", "system-design"],
    cards: new Map([["Caching", { known: 2, due: 3 }]]),
  });
  await open(["/study/system-design/caching?part=cache-invalidation"], mock);
  await screen.findByRole("button", { name: /Show answer/ });
  expect(count()).toBe("Card 1 of 2 · 2 due");
  // The bar: the part as a third pill after the topic's (P5).
  expect([...document.querySelectorAll(".mc-bar-pill")].map((pill) => pill.textContent)).toEqual([
    "System design",
    "Caching",
    "Invalidation",
  ]);
  // Only the part's cards, in the deck's order.
  expect(question()).toBe("What are the two ways to keep a cached copy fresh?");
  for (let at = 1; at <= 2; at += 1) {
    await screen.findByRole("button", { name: /Show answer/ });
    key(" ");
    key("2");
    await screen.findByText(at < 2 ? new RegExp(`^Card ${at + 1} of 2`) : "Session complete", {
      selector: ".mc-bar-count",
    });
  }
  // Again studies the same part, every card of it.
  fireEvent.click(screen.getByRole("button", { name: "Study every card again" }));
  await screen.findByText("Card 1 of 2", { selector: ".mc-bar-count" });
  expect([...document.querySelectorAll(".mc-bar-pill")].map((pill) => pill.textContent)).toEqual([
    "System design",
    "Caching",
    "Invalidation",
  ]);
});

test("a part with nothing due says so, and offers its every card", async () => {
  await open(
    ["/study/system-design/caching?part=cache-eviction"],
    createMockApi({
      subjects: ["algorithms", "system-design"],
      cards: new Map([["Caching", { known: 2, due: 3 }]]),
    }),
  );
  await screen.findByRole("heading", { name: "No card is due here" });
  expect(screen.getByText("Every card of this part has its day still to come.")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Study every card" }).getAttribute("href")).toBe(
    "/study/system-design/caching?part=cache-eviction&all=1",
  );
});

test("a session of the due cards says so when none is due, and offers every card", async () => {
  await open(["/study/system-design/caching"]);
  await screen.findByRole("heading", { name: "No card is due here" });
  expect(screen.getByRole("link", { name: "Study every card" }).getAttribute("href")).toBe(
    "/study/system-design/caching?all=1",
  );
});

test("Study the N due opens one session of every due card of the section, each with its topic", async () => {
  // 2 cards due in Load balancing and 3 in Caching.
  const mock = createMockApi({
    subjects: ["algorithms", "system-design"],
    cards: new Map([
      ["Load balancing", { known: 0, due: 2 }],
      ["Caching", { known: 0, due: 3 }],
    ]),
  });
  await open(["/cards"], mock);
  fireEvent.click(await screen.findByRole("link", { name: "Study the 5 due" }));
  await screen.findByRole("button", { name: /Show answer/ });
  expect(count()).toBe("Card 1 of 5 · 5 due");
  expect(bar().getByText("Flashcards")).toBeTruthy();
  expect(bar().getByText("System design")).toBeTruthy();
  expect(document.querySelectorAll(".mc-bar-pill")).toHaveLength(1);
  expect(bar().getByRole("link", { name: /Cards & quizzes/ })).toBeTruthy();
  // Deck by deck in the path's order; each card says its topic and its part.
  const part = () => document.querySelector(".mc-card-part")?.textContent;
  expect(part()).toBe("Load balancing");
  expect(question()).toBe("What does a load balancer do?");
  const parts: (string | null | undefined)[] = [];
  for (let at = 1; at <= 5; at += 1) {
    await screen.findByRole("button", { name: /Show answer/ });
    parts.push(part());
    key(" ");
    key("2");
    await screen.findByText(at < 5 ? new RegExp(`^Card ${at + 1} of 5`) : "Session complete", {
      selector: ".mc-bar-count",
    });
  }
  expect(parts).toEqual([
    "Load balancing",
    "Load balancing",
    "Caching",
    "Caching · Invalidation",
    "Caching · Invalidation",
  ]);
  const summary = await screen.findByRole("heading", { name: "Session complete" });
  const numbers = within(summary.closest("section") as HTMLElement);
  expect(numbers.getByText("Right").nextElementSibling?.textContent).toBe("5");
  expect(numbers.getByText("System design")).toBeTruthy();
  // A section's session has no "every card" to study again.
  expect(screen.queryByRole("button", { name: "Study every card again" })).toBeNull();
  expect(screen.getByRole("link", { name: "Back to Cards & quizzes" })).toBeTruthy();
});

test("the section's session with nothing due says so, with the way back only", async () => {
  await open(["/study/system-design?from=cards"]);
  await screen.findByRole("heading", { name: "No card is due here" });
  expect(screen.getByText("Every card of System design has its day still to come.")).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Study every card" })).toBeNull();
  expect(screen.getByRole("link", { name: "Back to Cards & quizzes" })).toBeTruthy();
});

test("a subject or deck that does not exist is said so, with the bar's back to Cards & quizzes", async () => {
  await open(["/study/chemistry/caching"]);
  await screen.findByRole("heading", { name: "No such deck" });
  expect(bar().getByRole("link", { name: /Cards & quizzes/ })).toBeTruthy();
  cleanup();
  await open(["/study/system-design/nope?all=1"]);
  await screen.findByText(/there is no deck/);
});

test.each([
  ["/cards", "Cards & quizzes", "/cards"],
  ["/review", "Review", "/review"],
  ["/today", "Today", "/today"],
])("opened from %s, the back says %s and goes there", async (from, name, href) => {
  await open([from, STUDY]);
  await screen.findByRole("button", { name: /Show answer/ });
  const back = bar().getByRole("link", { name: new RegExp(`^${name}$`) });
  expect(back.getAttribute("href")).toBe(href);
});

test("opened from a lesson, the back names its part and goes back to it", async () => {
  await open(["/sd/learn/caching/cache-eviction", STUDY]);
  await screen.findByRole("button", { name: /Show answer/ });
  const back = await bar().findByRole("link", { name: /^Caching.*lesson/ });
  expect(back.getAttribute("href")).toBe("/sd/learn/caching/cache-eviction");
});

test.each([
  ["?all=1&from=cards", "Cards & quizzes", "/cards"],
  ["?all=1&from=review", "Review", "/review"],
  ["?from=cards&all=1", "Cards & quizzes", "/cards"],
])("an address that says %s names its back %s, whatever came before", async (query, name, href) => {
  await open(["/today", `/study/system-design/caching${query}`]);
  await screen.findByRole("button", { name: /Show answer/ });
  const back = bar().getByRole("link", { name: new RegExp(`^${name}$`) });
  expect(back.getAttribute("href")).toBe(href);
});

test("an address from a lesson's part names the topic and goes to that part, at the end too", async () => {
  await open([`${STUDY}&from=wiki&page=cache-invalidation`]);
  await screen.findByRole("button", { name: /Show answer/ });
  const back = await bar().findByRole("link", { name: /^Caching.*lesson/ });
  expect(back.textContent).toContain("Caching");
  expect(back.textContent).not.toContain("Invalidation");
  expect(back.getAttribute("href")).toBe("/sd/learn/caching/cache-invalidation");
  for (let card = 0; card < 5; card += 1) {
    await screen.findByRole("button", { name: /Show answer/ });
    key(" ");
    key("2");
  }
  const end = await screen.findByRole("link", { name: /^Back to Caching.*lesson/ });
  expect(end.textContent).not.toContain("Invalidation");
  expect(end.getAttribute("href")).toBe("/sd/learn/caching/cache-invalidation");
});

test("an address with an origin it does not know, or a part it lacks, is as if it had none", async () => {
  await open(["/review", "/study/system-design/caching?all=1&from=nowhere"]);
  await screen.findByRole("button", { name: /Show answer/ });
  expect(bar().getByRole("link", { name: "Review" }).getAttribute("href")).toBe("/review");
  cleanup();
  await open(["/study/system-design/caching?all=1&from=wiki"]);
  await screen.findByRole("button", { name: /Show answer/ });
  expect(bar().getByRole("link", { name: "Cards & quizzes" }).getAttribute("href")).toBe("/cards");
});

test("with nowhere it came from, the back is Cards & quizzes", async () => {
  await open([STUDY]);
  await screen.findByRole("button", { name: /Show answer/ });
  expect(bar().getByRole("link", { name: "Cards & quizzes" }).getAttribute("href")).toBe("/cards");
});

test("a reload carries on with the session, not a new one", async () => {
  const mock = createMockApi({ subjects: ["algorithms", "system-design"] });
  const { router } = await open([STUDY], mock);
  await screen.findByRole("button", { name: /Show answer/ });
  key(" ");
  key("2");
  await screen.findByText("Card 2 of 5", { selector: ".mc-bar-count" });
  cleanup();
  // The same entry, drawn again: the tab kept the session's id.
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await screen.findByText("Card 2 of 5", { selector: ".mc-bar-count" });
});
