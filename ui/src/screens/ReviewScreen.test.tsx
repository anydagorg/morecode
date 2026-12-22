import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test } from "vitest";
import { App } from "../App";
import { createApi, type Schemas } from "../api/client";
import { createMockApi, json, refuse } from "../api/mock";
import { mockReview } from "../api/mockReviews";
import { routes } from "../routes";

afterEach(() => localStorage.clear());

const TWO = "Two Sum";
const LONGEST = "Longest Substring Without Repeating Characters";
const MERGE = "Merge k Sorted Lists";
const DAY = 86_400_000;

type Mock = ReturnType<typeof createMockApi>;
type Reviews = Record<string, Parameters<typeof mockReview>>;

/** A mock where these problems are solved, with their days (0 or less: due) and what else is true. */
function withReviews(reviews: Reviews) {
  const mock = createMockApi();
  mock.data.reviews.clear();
  for (const [slug, [days, more]] of Object.entries(reviews)) {
    const problem = mock.data.problems.find((one) => one.slug === slug);
    if (problem) problem.status = "solved";
    mock.data.reviews.set(slug, mockReview(days, more));
  }
  return mock;
}

function show(mock: Mock, path = "/review", fetch: Mock["fetch"] = mock.fetch) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch })} router={router} />);
  const at = () => router.state.location.pathname + router.state.location.search;
  return { router, at };
}

const main = () => within(screen.getByRole("main"));
const ready = () => main().findByRole("tablist", { name: "Reviews" });
const click = (element: Element) => act(async () => fireEvent.click(element));
const tab = (name: RegExp) => main().getByRole("tab", { name });
const panel = () => within(main().getByRole("tabpanel"));
const rowOf = (title: string) => {
  const row = panel()
    .getByRole("link", { name: (said) => said.startsWith(`${title}, `) })
    .closest("tr");
  if (!row) throw new Error(`no row for ${title}`);
  return row;
};
/** The tooltip of the row's step, which its link is described by; null with none. */
const tipOf = (row: HTMLElement) => {
  const id = within(row).getByRole("link").getAttribute("aria-describedby");
  return id === null ? null : document.getElementById(id);
};
const cells = (row: HTMLElement) =>
  [...row.querySelectorAll("td")].map((cell) => cell.textContent?.trim() ?? "");

/** Two Sum due at Day 3, Longest coming back tomorrow, Merge mastered. */
function queue(): Mock {
  const mock = withReviews({
    "two-sum": [0, { step: 1, solved_at: Date.now() - 3 * DAY }],
    "longest-substring": [1, { step: 0 }],
    "merge-k-sorted-lists": [0, { step: 3 }],
  });
  mock.data.reviews.set("merge-k-sorted-lists", {
    ...mockReview(0, { step: null }),
    state: "finished",
    day: null,
    days: null,
    mastered_on: "2026-11-20",
  });
  return mock;
}

const INTRO = /^Solve each problem again without looking at your old code\./;
const how = () => main().getByRole("button", { name: "How it works" });

test("a first visit has the rule and the steps open, behind How it works", async () => {
  // Solved and waiting for the first review: Day 1, nothing passed yet.
  show(withReviews({ "two-sum": [0, { step: 0 }], "longest-substring": [1, { step: 0 }] }));
  await ready();
  const start = main().getByRole("link", { name: "Start review · 1" });
  expect(start.getAttribute("href")).toBe("/problems/two-sum?from=review");
  expect(how().getAttribute("aria-expanded")).toBe("true");
  expect(main().getByText(INTRO)).toBeTruthy();
  expect(main().getByText(/Your old code stays hidden until you submit\.$/)).toBeTruthy();
  expect(
    within(main().getByRole("list", { name: "The steps" }))
      .getAllByRole("listitem")
      .map((item) => item.textContent?.replace("→", "").trim()),
  ).toEqual(["Solved", "Day 1", "Day 3", "Day 7", "Day 30", "Mastered"]);
  // It can be folded, and opened again.
  await click(how());
  expect(how().getAttribute("aria-expanded")).toBe("false");
  expect(main().queryByText(INTRO)).toBeNull();
  expect(main().queryByRole("list", { name: "The steps" })).toBeNull();
  await click(how());
  expect(main().getByText(INTRO)).toBeTruthy();
});

test("once a first review is done How it works is folded, and opens when asked", async () => {
  // Two Sum is at Day 3: it passed its first review.
  show(queue());
  await ready();
  expect(how().getAttribute("aria-expanded")).toBe("false");
  expect(main().queryByText(INTRO)).toBeNull();
  expect(main().queryByRole("list", { name: "The steps" })).toBeNull();
  // The title, Start review and the tabs are still there.
  expect(main().getByRole("heading", { level: 1, name: "Review" })).toBeTruthy();
  expect(main().getByRole("link", { name: "Start review · 1" })).toBeTruthy();
  await click(how());
  expect(main().getByText(INTRO)).toBeTruthy();
  expect(main().getByRole("list", { name: "The steps" })).toBeTruthy();
});

test("a mastered problem also counts as a first review done", async () => {
  const mock = withReviews({ "two-sum": [0, { step: 0 }], "merge-k-sorted-lists": [0, {}] });
  mock.data.reviews.set("merge-k-sorted-lists", {
    ...mockReview(0, { step: null }),
    state: "finished",
    day: null,
    days: null,
    mastered_on: "2026-11-20",
  });
  show(mock);
  await ready();
  expect(how().getAttribute("aria-expanded")).toBe("false");
});

test("Review has no Coming up, whatever comes back", async () => {
  show(
    withReviews({
      "two-sum": [1, { step: 1 }],
      "longest-substring": [1, { step: 0 }],
      "merge-k-sorted-lists": [9, { step: 2 }],
    }),
  );
  await ready();
  expect(main().queryByRole("heading", { name: "Coming up" })).toBeNull();
  expect(main().queryByText("Tomorrow")).toBeNull();
});

test("the tabs count what they list and move with the arrow keys, which the panel follows", async () => {
  show(queue());
  await ready();
  expect(
    main()
      .getAllByRole("tab")
      .map((one) => one.textContent),
  ).toEqual(["Due today 1", "Upcoming 1", "Mastered 1"]);
  expect(main().getByRole("tablist", { name: "Reviews" })).toBeTruthy();
  const due = tab(/^Due today/);
  expect(due.getAttribute("aria-selected")).toBe("true");
  expect(due.getAttribute("aria-controls")).toBe(main().getByRole("tabpanel").id);
  expect(main().getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(due.id);
  due.focus();
  await act(async () => void fireEvent.keyDown(due, { key: "ArrowRight" }));
  expect(tab(/^Upcoming/).getAttribute("aria-selected")).toBe("true");
  expect(document.activeElement).toBe(tab(/^Upcoming/));
  expect(tab(/^Upcoming/).tabIndex).toBe(0);
  expect(due.tabIndex).toBe(-1);
  await act(async () => void fireEvent.keyDown(document.activeElement as Element, { key: "End" }));
  expect(tab(/^Mastered/).getAttribute("aria-selected")).toBe("true");
  await act(
    async () => void fireEvent.keyDown(document.activeElement as Element, { key: "ArrowRight" }),
  );
  expect(tab(/^Due today/).getAttribute("aria-selected")).toBe("true");
  await act(
    async () => void fireEvent.keyDown(document.activeElement as Element, { key: "ArrowLeft" }),
  );
  expect(tab(/^Mastered/).getAttribute("aria-selected")).toBe("true");
  await act(async () => void fireEvent.keyDown(document.activeElement as Element, { key: "Home" }));
  expect(tab(/^Due today/).getAttribute("aria-selected")).toBe("true");
  expect(document.activeElement).toBe(tab(/^Due today/));
  // Any other key is the page's: Enter does not move the tab.
  await act(
    async () => void fireEvent.keyDown(document.activeElement as Element, { key: "Enter" }),
  );
  expect(tab(/^Due today/).getAttribute("aria-selected")).toBe("true");
  await click(tab(/^Upcoming/));
  expect(main().getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(tab(/^Upcoming/).id);
});

test("Due today: the problem, its topic and difficulty, the step and when it was solved", async () => {
  show(queue());
  await ready();
  expect(
    panel()
      .getAllByRole("columnheader")
      .map((head) => head.textContent),
  ).toEqual(["Problem", "Topic", "Difficulty", "Step", "Last solved", "Open"]);
  const row = rowOf(TWO);
  expect(cells(row).filter((_, at) => at !== 3)).toEqual([
    TWO,
    "Arrays & Hashing",
    "Easy",
    "3 days ago",
    "",
  ]);
  expect(row.querySelector(".mc-step")?.textContent).toBe("Day 3");
  // Algorithms alone has no label (rule 7), and nothing of the queue is a region of its own.
  expect(panel().queryByRole("heading")).toBeNull();
  expect(panel().queryByRole("region")).toBeNull();
  // What passing gives is the step's tooltip, which the keyboard's focus on the row shows.
  expect(tipOf(row)?.textContent).toBe("Pass and it comes back in 7 days");
  expect(within(row).queryByRole("tooltip")).toBeNull();
  await act(async () => within(row).getByRole("link").focus());
  expect(within(row).getByRole("tooltip")).toBe(tipOf(row));
  // The step has its accessible name, counted from 1.
  expect(within(row).getByRole("img", { name: "Day 3 review, step 2 of 4" })).toBeTruthy();
  const review = within(row).getByRole("link", { name: `${TWO}, review` });
  expect(review.getAttribute("href")).toBe("/problems/two-sum?from=review");
});

test("Upcoming says when each comes back, and Mastered when it was mastered, with no step", async () => {
  show(queue());
  await ready();
  await click(tab(/^Upcoming/));
  expect(
    panel()
      .getAllByRole("columnheader")
      .map((head) => head.textContent),
  ).toEqual(["Problem", "Topic", "Difficulty", "Step", "Comes back", "Open"]);
  const row = rowOf(LONGEST);
  expect(cells(row)[3]).toBe("Day 1");
  expect(cells(row)[4]).toBe("Tomorrow");
  expect(within(row).getByRole("img", { name: "Day 1 review, step 1 of 4" })).toBeTruthy();
  expect(tipOf(row)).toBeNull();
  // Not due: the row opens the problem, and is no review.
  expect(within(row).getByRole("link").getAttribute("aria-label")).toBe(`${LONGEST}, open`);

  await click(tab(/^Mastered/));
  expect(
    panel()
      .getAllByRole("columnheader")
      .map((head) => head.textContent),
  ).toEqual(["Problem", "Topic", "Difficulty", "Mastered on", "Open"]);
  const mastered = rowOf(MERGE);
  expect(cells(mastered)[3]).toBe("20 November");
  expect(within(mastered).queryByRole("img")).toBeNull();
});

test("a mastered problem with a date set by hand draws no step, and so no tooltip", async () => {
  const mock = withReviews({ "two-sum": [0, { step: null, by_hand: true }] });
  show(mock);
  await ready();
  const row = rowOf(TWO);
  expect(cells(row)[3]).toBe("");
  expect(tipOf(row)).toBeNull();
  expect(within(row).queryByRole("img")).toBeNull();
});

test("the last step's tooltip says that it is mastered", async () => {
  show(withReviews({ "two-sum": [0, { step: 3 }] }));
  await ready();
  const row = rowOf(TWO);
  expect(row.querySelector(".mc-step")?.textContent).toBe("Day 30");
  expect(tipOf(row)?.textContent).toBe("Pass and it is mastered");
});

test("with nothing due there is no Start review, and Due today says so and leads to the problems", async () => {
  const { at } = show(withReviews({ "two-sum": [4, {}] }));
  await ready();
  expect(main().queryByRole("link", { name: /^Start review/ })).toBeNull();
  expect(
    main().getByText("Nothing to review today. Solve a new problem and it comes back tomorrow."),
  ).toBeTruthy();
  expect(tab(/^Due today/).textContent).toBe("Due today 0");
  await click(main().getByRole("link", { name: "Find a problem" }));
  expect(at()).toBe("/problems");
});

test("Upcoming and Mastered say what an empty tab is", async () => {
  show(withReviews({ "two-sum": [0, {}] }));
  await ready();
  await click(tab(/^Upcoming/));
  expect(panel().getByText(/^Nothing is waiting for a later day/)).toBeTruthy();
  await click(tab(/^Mastered/));
  expect(panel().getByText(/^No problem is mastered yet/)).toBeTruthy();
  expect(main().queryByRole("region", { name: "Coming up" })).toBeNull();
});

test("topics hidden until solved show no topic pill", async () => {
  const mock = withReviews({ "two-sum": [0, {}] });
  // A due problem keeps its topic hidden, as the setting says.
  mock.data.settings.blind = true;
  show(mock);
  await ready();
  expect(cells(rowOf(TWO))[1]).toBe("");
});

test("Hide topics on the Settings page hides them in every tab, and showing them brings them back", async () => {
  const mock = queue();
  // The server says which topics are hidden: have every row's chip follow the switch.
  const initial = (await (
    await mock.fetch(new Request("http://mock/api/reviews"))
  ).json()) as Schemas["Reviews"];
  const withHidden = (reviews: readonly Schemas["Review"][], hidden: boolean) =>
    reviews.map((review) => ({
      ...review,
      problem: { ...review.problem, topics_hidden: hidden },
    }));
  mock.on("GET /api/reviews", () =>
    json({
      queue: withHidden(initial.today, mock.data.settings.blind).map((one) => ({
        kind: "problem" as const,
        ...one,
      })),
      due: initial.today.length,
      today: withHidden(initial.today, mock.data.settings.blind),
      coming: withHidden(initial.coming, mock.data.settings.blind),
      mastered: withHidden(initial.mastered, mock.data.settings.blind),
    } satisfies Schemas["Reviews"]),
  );

  show(mock);
  await ready();
  const topic = (title: string) => cells(rowOf(title))[1];
  expect(topic(TWO)).toBe("Arrays & Hashing");
  await click(tab(/^Upcoming/));
  expect(topic(LONGEST)).toBe("Sliding Window");
  await click(tab(/^Mastered/));
  expect(topic(MERGE)).toBe("Linked List");

  // The switch is on the Settings page; Review is opened again after it, on its first tab.
  const nav = () => within(screen.getByRole("navigation", { name: "Main" }));
  const flip = async () => {
    await click(nav().getByRole("link", { name: "Settings" }));
    const control = await waitFor(() => {
      const found = screen.getByRole<HTMLInputElement>("switch", {
        name: "Hide topics until solved",
      });
      expect(found.disabled).toBe(false);
      return found;
    });
    await click(control);
    await click(nav().getByRole("link", { name: /^Review/ }));
    await ready();
  };

  await flip();
  await waitFor(() => expect(topic(TWO)).toBe(""));
  await click(tab(/^Upcoming/));
  await waitFor(() => expect(topic(LONGEST)).toBe(""));
  await click(tab(/^Mastered/));
  await waitFor(() => expect(topic(MERGE)).toBe(""));

  await flip();
  await waitFor(() => expect(topic(TWO)).toBe("Arrays & Hashing"));
  await click(tab(/^Upcoming/));
  await waitFor(() => expect(topic(LONGEST)).toBe("Sliding Window"));
  await click(tab(/^Mastered/));
  await waitFor(() => expect(topic(MERGE)).toBe("Linked List"));
});

test("Start review opens the first due problem with the others to go along, and a row its own", async () => {
  const mock = withReviews({
    "two-sum": [-1, {}],
    "longest-substring": [0, { step: 2 }],
    "merge-k-sorted-lists": [0, { step: 0 }],
  });
  const { at } = show(mock);
  await ready();
  await click(main().getByRole("link", { name: "Start review · 3" }));
  await screen.findByRole("heading", { level: 1, name: TWO });
  expect(at()).toBe("/problems/two-sum?from=review");
  await waitFor(() =>
    expect(document.querySelector(".mc-ws-set-count")?.textContent).toBe("1 of 3"),
  );
  await click(screen.getByRole("button", { name: new RegExp(`^Next: ${LONGEST}`) }));
  await screen.findByRole("heading", { level: 1, name: LONGEST });
  expect(document.querySelector(".mc-ws-set-count")?.textContent).toBe("2 of 3");
  // The row is the order; the way back to Review is the bar's one back.
  expect(document.querySelector(".mc-app-bar-up")?.textContent).toBe("Review");
  await click(document.querySelector(".mc-app-bar-up") as Element);
  await ready();
  await click(main().getByRole("link", { name: `${MERGE}, review` }));
  await screen.findByRole("heading", { level: 1, name: MERGE });
  expect(at()).toBe("/problems/merge-k-sorted-lists?from=review");
});

test("a queue that cannot be read says so, and Try again reads it again", async () => {
  const mock = queue();
  let failing = true;
  const fetch = async (request: Request) =>
    failing && new URL(request.url).pathname === "/api/reviews"
      ? refuse(500, "internal_error", "no queue")
      : mock.fetch(request);
  show(mock, "/review", fetch);
  await main().findByRole("heading", { name: "Could not read the review queue" });
  failing = false;
  await click(main().getByRole("button", { name: "Try again" }));
  await ready();
  expect(rowOf(TWO)).toBeTruthy();
});
