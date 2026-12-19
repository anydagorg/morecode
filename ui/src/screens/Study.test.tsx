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
  await screen.findByText(/1 wrong/);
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

test("a session of the due cards says so when none is due, and offers every card", async () => {
  await open(["/study/system-design/caching"]);
  await screen.findByRole("heading", { name: "No card is due here" });
  expect(screen.getByRole("link", { name: "Study every card" }).getAttribute("href")).toBe(
    "/study/system-design/caching?all=1",
  );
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
