import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test } from "vitest";
import { App } from "../App";
import { createApi, type Schemas } from "../api/client";
import { createMockApi, refuse } from "../api/mock";
import { mockReview } from "../api/mockReviews";
import { routes } from "../routes";

type Mock = ReturnType<typeof createMockApi>;

const TWO = "Two Sum";
const LONGEST = "Longest Substring Without Repeating Characters";
const MERGE = "Merge k Sorted Lists";
/** Code the mock judge accepts. */
const RIGHT = "class Solution:\n    def solve(self, s):\n        return len(s)\n";
const TYPED = "class Solution:\n    # an idea, never run\n    pass\n";

afterEach(() => localStorage.clear());

/** A mock where these problems are solved and come back in so many days (0 or less: due). */
function withReviews(days: Record<string, number>, mock = createMockApi()) {
  mock.data.reviews.clear();
  for (const [slug, back] of Object.entries(days)) {
    const problem = mock.data.problems.find((one) => one.slug === slug);
    if (problem) problem.status = "solved";
    mock.data.reviews.set(slug, mockReview(back));
  }
  return mock;
}

function show(path: string, mock: Mock, fetch: typeof mock.fetch = mock.fetch) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch })} router={router} />);
  const go = (to: string) => act(async () => void router.navigate(to));
  return { mock, router, go };
}

const editor = () => {
  const element = document.querySelector<HTMLElement>(".cm-editor");
  const view = element && EditorView.findFromDOM(element);
  if (!view) throw new Error("There is no editor");
  return view;
};
const code = () => editor().state.doc.toString();
/** The problem's starter code, as the server gives it. */
async function starter(mock: Mock, slug: string): Promise<string> {
  const response = await mock.fetch(new Request(`http://mock/api/problems/${slug}`));
  return ((await response.json()) as { starter: string }).starter;
}
const write = (text: string) =>
  act(async () =>
    editor().dispatch({
      changes: { from: 0, to: editor().state.doc.length, insert: text },
      userEvent: "input.type",
    }),
  );

/** The problem's page, read and with its editor. */
const page = (title: string) =>
  waitFor(() => {
    screen.getByRole("heading", { level: 1, name: title });
    editor();
  });
const list = () => screen.findByRole("table");

const click = (element: Element) => act(async () => fireEvent.click(element));
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const start = (title: string) => screen.queryByRole("button", { name: `Start: ${title}` });
const step = (title: string) => start(title)?.closest("li") ?? null;
const home = () => screen.findByRole("heading", { level: 2, name: "Algorithms" });
const bar = () => document.querySelector(".mc-review-bar")?.textContent ?? null;
const console = () => screen.getByRole("region", { name: "Console" });
const said = (text: string) => waitFor(() => expect(console().textContent).toContain(text));
const dateLine = () => document.querySelector(".mc-review-date-text")?.textContent ?? null;
const submissions = () => screen.getByRole("tabpanel", { name: "Submissions" });
const problemSide = () => within(screen.getByRole("region", { name: "Problem" }));
/** The select that says when it comes back, and picks a new date. */
const when = () =>
  screen.getByRole("combobox", { name: "When it comes back" }) as HTMLSelectElement;
const choose = (value: string) =>
  act(async () => void fireEvent.change(when(), { target: { value } }));

async function submit(right = RIGHT) {
  await write(right);
  await click(button("Submit"));
  await said("Accepted");
  await waitFor(() => expect(dateLine()).not.toBeNull());
}

async function openSubmissions() {
  await click(screen.getByRole("tab", { name: "Submissions" }));
  await waitFor(() => within(submissions()).getByRole("table"));
}

test("three due: Home's first step names them in order, Start opens the first, and Accepted leads on", async () => {
  const mock = withReviews({ "merge-k-sorted-lists": 0, "longest-substring": 0, "two-sum": -1 });
  const { go } = show("/today", mock);
  await home();
  const found = await waitFor(() => step(TWO) ?? Promise.reject(new Error("no review step")));
  expect(found.textContent).toContain("Review 3 problems");
  expect(found.textContent).toContain(`${TWO}, ${LONGEST}, ${MERGE}`);

  await click(within(found).getByRole("button", { name: `Start: ${TWO}` }));
  await page(TWO);
  // Opened as a review: the way back to the Review screen, and the due problems to go along.
  await waitFor(() =>
    expect(document.querySelector(".mc-ws-set-count")?.textContent).toBe("1 of 3"),
  );
  expect(document.querySelector(".mc-ws-set")?.textContent).toContain("Review");
  expect(code()).toBe(await starter(mock, "two-sum"));
  expect(bar()).toMatch(/^Review\. Solved (\d+ days ago|yesterday)\.$/);
  await submit();
  expect(dateLine()).toMatch(
    /^Comes back for review in 7 days, [A-Z][a-z]+ \d+ [A-Z][a-z]+\. Then on day 30\.$/,
  );
  await said("2 more to review today");

  await click(button(`Next: ${LONGEST}`));
  await page(LONGEST);
  expect(code()).toBe(await starter(mock, "longest-substring"));
  await submit();
  await said("1 more to review today");
  // In the place of the set's Next, which an address without a set does not have anyway.
  await click(button(`Next: ${MERGE}`));
  await page(MERGE);
  await submit();
  await said("No more reviews today.");
  expect(within(console()).queryByRole("button", { name: /^Next: / })).toBeNull();

  await go("/today");
  await home();
  expect(start(TWO)).toBeNull();
  expect(screen.queryByText(/^Review \d+ problems?$/)).toBeNull();
  // Nor does the list show a card for them, as it did before Home.
  await go("/problems");
  await list();
  expect(document.querySelector(".mc-review-card")).toBeNull();
});

test("from the Review screen, the arrows go along what is still due as each review is accepted", async () => {
  const mock = withReviews({ "merge-k-sorted-lists": 0, "longest-substring": 0, "two-sum": -1 });
  // How often the queue was read, so that each check below follows the read after an Accepted.
  let reads = 0;
  const fetch: typeof mock.fetch = (request) => {
    if (new URL(request.url).pathname === "/api/reviews") reads += 1;
    return mock.fetch(request);
  };
  show("/review", mock, fetch);
  const readAgain = async (action: () => Promise<void>) => {
    const was = reads;
    await action();
    await waitFor(() => expect(reads).toBeGreaterThan(was));
  };
  await click(await screen.findByRole("link", { name: `Review ${LONGEST}` }));
  await page(LONGEST);
  const setCount = () => document.querySelector(".mc-ws-set-count")?.textContent;
  const arrow = (which: string) =>
    document.querySelector<HTMLButtonElement>(`.mc-ws-set-steps button[aria-label^="${which}"]`);
  await waitFor(() => expect(setCount()).toBe("2 of 3"));
  await readAgain(submit);
  // Read again, the list no longer has it: it keeps its place, between the two still due.
  await waitFor(() => expect(setCount()).toBe("2 of 3"));
  expect(arrow("Previous")?.getAttribute("aria-label")).toBe(`Previous: ${TWO} (Alt+P)`);
  expect(arrow("Next")?.getAttribute("aria-label")).toBe(`Next: ${MERGE} (Alt+N)`);

  await click(arrow("Next") as HTMLButtonElement);
  await page(MERGE);
  // What was done is gone: Previous leads to Two Sum, still due, not back to the one just passed.
  await waitFor(() => expect(setCount()).toBe("2 of 2"));
  expect(arrow("Previous")?.getAttribute("aria-label")).toBe(`Previous: ${TWO} (Alt+P)`);
  await readAgain(submit);
  await waitFor(() => expect(setCount()).toBe("2 of 2"));
  await click(arrow("Previous") as HTMLButtonElement);
  await page(TWO);
  await waitFor(() => expect(setCount()).toBe("1 of 1"));
  await readAgain(submit);
  // The last one: alone on the list, with no neighbour, and still the way back.
  await waitFor(() => expect(setCount()).toBe("1 of 1"));
  expect(arrow("Next")?.getAttribute("aria-disabled")).toBe("true");
  expect(document.querySelector(".mc-ws-set")?.textContent).toContain("Review");
});

test("with nothing due Home has no review step, and a failed read of the reviews leaves the list as it is", async () => {
  show("/today", withReviews({ "two-sum": 4 }));
  await home();
  expect(start(TWO)).toBeNull();
  expect(screen.queryByText(/^Review \d+ problems?$/)).toBeNull();

  document.body.innerHTML = "";
  const mock = withReviews({ "two-sum": 0 });
  mock.on("GET /api/reviews", () => refuse(500, "internal_error", "no"));
  show("/problems", mock);
  await list();
  expect(document.querySelector(".mc-review-card")).toBeNull();
  expect(screen.getAllByRole("link", { name: TWO })).toHaveLength(1);
});

test("a due problem opens empty from each way in, and only once for each review", async () => {
  const mock = withReviews({ "two-sum": 0, "longest-substring": -2 });
  mock.data.drafts.set("longest-substring", { code: RIGHT, saved_at: 1 });
  mock.data.drafts.set("two-sum", { code: RIGHT, saved_at: 1 });
  // A row of the list.
  const { go } = show("/problems", mock);
  await list();
  await click(screen.getByRole("link", { name: LONGEST }));
  await page(LONGEST);
  expect(code()).toBe(await starter(mock, "longest-substring"));
  // Typed in the review, then left and opened again: it is there, and nothing is emptied.
  await write(TYPED);
  await go("/roadmap");
  await go("/problems/longest-substring");
  await page(LONGEST);
  expect(code()).toBe(TYPED);
  expect(bar()).toContain("Review.");

  // An arrow of a set: the Blind 75 has both, in its own order.
  await go("/problems/merge-k-sorted-lists?set=blind-75");
  await page(MERGE);
  await act(async () => void fireEvent.keyDown(document.body, { key: "p", altKey: true }));
  await act(async () => void fireEvent.keyDown(document.body, { key: "p", altKey: true }));
  await page(TWO);
  expect(code()).toBe(await starter(mock, "two-sum"));
  // The drafts never run were kept once each, when their review started, and not again.
  expect(mock.data.notRun.map((one) => one.slug).sort()).toEqual(["longest-substring", "two-sum"]);
  const starts = mock.requests.filter((r) => r.startsWith("POST /api/reviews/"));
  expect(starts).toEqual([
    "POST /api/reviews/longest-substring/start",
    "POST /api/reviews/two-sum/start",
  ]);
});

test("an address opens a due problem empty, and code never run is under Not run unchanged", async () => {
  const mock = withReviews({ "two-sum": 0 });
  mock.data.drafts.set("two-sum", { code: TYPED, saved_at: 1 });
  show("/problems/two-sum", mock);
  await page(TWO);
  expect(code()).toBe(await starter(mock, "two-sum"));
  await openSubmissions();
  const row = within(submissions()).getByRole("button", { name: /^Open code that was not run/ });
  await click(row);
  await waitFor(() => within(submissions()).getByText("Kept from the editor", { exact: false }));
  expect(mock.data.notRun.map((one) => one.code)).toEqual([TYPED]);
  expect(submissions().textContent).toContain("an idea, never run");
});

test("code typed under 500 ms before is sent first, then kept", async () => {
  const mock = withReviews({ "two-sum": 3 });
  const { go } = show("/problems/two-sum", mock);
  await page(TWO);
  await write(TYPED);
  // Its day comes while the window is open: nothing starts until the problem is opened again.
  mock.data.reviews.set("two-sum", mockReview(0));
  await go("/problems");
  await go("/problems/two-sum");
  await page(TWO);
  await waitFor(async () => expect(code()).toBe(await starter(mock, "two-sum")));
  expect(mock.data.notRun.map((one) => one.code)).toEqual([TYPED]);
  const order = mock.requests.filter((r) => /^(PUT|POST) /.test(r));
  expect(order).toEqual(["PUT /api/drafts/two-sum", "POST /api/reviews/two-sum/start"]);
});

test("code only localStorage had is sent first, then kept", async () => {
  const mock = withReviews({ "two-sum": 0 });
  mock.data.drafts.set("two-sum", { code: RIGHT, saved_at: 7 });
  // A window closed before it could send this, typed over the server's draft.
  localStorage.setItem(
    "morecode.draft.two-sum",
    JSON.stringify({ code: TYPED, base: 7, sent: null }),
  );
  show("/problems/two-sum", mock);
  await page(TWO);
  await waitFor(async () => expect(code()).toBe(await starter(mock, "two-sum")));
  expect(mock.data.notRun.map((one) => one.code)).toEqual([TYPED]);
  expect(localStorage.getItem("morecode.draft.two-sum")).toBeNull();
});

test("when the server cannot take the waiting code, nothing starts and the draft opens as it is", async () => {
  const mock = withReviews({ "two-sum": 3 });
  let down = true;
  const fetch: typeof mock.fetch = (request) =>
    down && request.method === "PUT"
      ? Promise.resolve(refuse(503, "server_unreachable", "down"))
      : mock.fetch(request);
  const { go } = show("/problems/two-sum", mock, fetch);
  await page(TWO);
  await write(TYPED);
  mock.data.reviews.set("two-sum", mockReview(0));
  await go("/problems");
  await go("/problems/two-sum");
  await page(TWO);
  expect(code()).toBe(TYPED);
  expect(bar()).toBeNull();
  expect(mock.requests).not.toContain("POST /api/reviews/two-sum/start");

  down = false;
  await go("/problems");
  await go("/problems/two-sum");
  await page(TWO);
  await waitFor(async () => expect(code()).toBe(await starter(mock, "two-sum")));
  expect(mock.data.notRun.map((one) => one.code)).toEqual([TYPED]);
});

test("a hint, the solution or older code opened before Accepted sends it back to day 1", async () => {
  for (const [open, why] of [
    ["hint", "a hint was opened"],
    ["solution", "the solution was opened"],
    ["older", "older code was opened"],
  ] as const) {
    document.body.innerHTML = "";
    const mock = withReviews({ "two-sum": 0 });
    mock.data.submissions.unshift(submission(1, "two-sum", mockReview(0).solved_at ?? 0));
    show("/problems/two-sum", mock);
    await page(TWO);
    if (open === "hint") {
      await click(screen.getByRole("tab", { name: "Hints" }));
      await click(screen.getByText("Hint 1"));
    } else if (open === "solution") {
      await click(screen.getByRole("tab", { name: "Hints" }));
      await click(problemSide().getByText("Solution"));
    } else {
      await openSubmissions();
      within(submissions()).getByRole("note");
      expect(within(submissions()).getByRole("note").textContent).toBe(
        "Opening older code now sends this problem back to day 1.",
      );
      await click(within(submissions()).getByRole("button", { name: /^Open Submit 1/ }));
    }
    await waitFor(() => expect(mock.requests).toContain("POST /api/reviews/two-sum/opened"));
    await submit();
    expect(dateLine()).toMatch(
      new RegExp(
        `^Comes back for review tomorrow, [A-Z][a-z]+ \\d+ [A-Z][a-z]+, because ${why}\\.`,
      ),
    );
  }
});

test("after Accepted, opening a hint or the solution changes nothing and is not even noted", async () => {
  const mock = withReviews({ "two-sum": 0 });
  show("/problems/two-sum", mock);
  await page(TWO);
  await submit();
  expect(dateLine()).toMatch(/^Comes back for review in 7 days/);
  await click(screen.getByRole("tab", { name: "Hints" }));
  await click(problemSide().getByText("Solution"));
  await click(screen.getByText("Hint 1"));
  expect(mock.requests).not.toContain("POST /api/reviews/two-sum/opened");
  expect(mock.data.reviews.get("two-sum")?.struggles).toEqual([]);
});

test("a first solve notes a hint too, and says when the problem comes back", async () => {
  const mock = withReviews({});
  show("/problems/longest-substring", mock);
  await page(LONGEST);
  expect(bar()).toBeNull();
  await click(screen.getByRole("tab", { name: "Hints" }));
  await click(screen.getByText("Hint 1"));
  await waitFor(() =>
    expect(mock.requests).toContain("POST /api/reviews/longest-substring/opened"),
  );
  await submit();
  expect(dateLine()).toMatch(
    /^Comes back for review tomorrow, [A-Z][a-z]+ \d+ [A-Z][a-z]+, because a hint was opened\./,
  );
});

test("the select sets each of its dates, and To review shows the new one", async () => {
  const mock = withReviews({ "two-sum": 0 });
  const { go } = show("/problems/two-sum", mock);
  await page(TWO);
  await submit();
  // The app's own date is the one the select shows, named when it is none of the three.
  expect(when().selectedOptions[0]?.textContent).toBe("In 7 days");
  expect([...when().options].map((option) => option.textContent)).toEqual([
    "In 7 days",
    "Tomorrow",
    "In 3 days",
    "Don't review",
  ]);
  const expected = [
    [
      "1d",
      "Tomorrow",
      /^Comes back for review tomorrow, [A-Z][a-z]+ \d+ [A-Z][a-z]+\.$/,
      "Tomorrow",
    ],
    ["3d", "In 3 days", /^Comes back for review in 3 days, /, null],
    [
      "never",
      "Don't review",
      /^It does not come back for review: you chose Don't review\.$/,
      undefined,
    ],
    ["auto", "In 7 days", /^Comes back for review in 7 days, .* Then on day 30\.$/, null],
  ] as const;
  for (const [value, label, line, listed] of expected) {
    await choose(value);
    await waitFor(() => expect(dateLine()).toMatch(line));
    if (value !== "auto") expect(when().selectedOptions[0]?.textContent).toBe(label);
    const review = mock.data.reviews.get("two-sum");
    expect(review?.by_hand).toBe(value !== "auto");
    await go("/problems?status=review");
    await list();
    const row = screen.queryByRole("link", { name: TWO })?.closest("tr");
    if (listed === undefined) {
      expect(row ?? null).toBeNull();
      expect(screen.getByText(/^Nothing to review yet\./)).toBeTruthy();
    } else {
      expect(row?.querySelector(".mc-when")?.textContent).toBe(
        listed ?? expectedLabel(review?.days ?? 0, review?.day ?? ""),
      );
    }
    await go("/problems/two-sum");
    await page(TWO);
  }
});

test("a problem passed at the last step is mastered, and says so", async () => {
  const mock = withReviews({ "two-sum": 0 });
  mock.data.reviews.set("two-sum", { ...mockReview(0), step: 3 });
  show("/problems/two-sum", mock);
  await page(TWO);
  await submit();
  expect(dateLine()).toBe("Mastered. It does not come back for review.");
  expect(when().selectedOptions[0]?.textContent).toBe("Mastered");
});

test("a refused date goes back, with why", async () => {
  const mock = withReviews({ "two-sum": 0 });
  show("/problems/two-sum", mock);
  await page(TWO);
  await submit();
  const before = dateLine();
  let answer: (response: Response) => void = () => {};
  mock.on("PUT /api/reviews/{slug}", () => new Promise((resolve) => (answer = resolve)));
  await choose("3d");
  // At once, before the server answers.
  expect(dateLine()).toMatch(/^Comes back for review in 3 days/);
  await act(async () => answer(refuse(422, "invalid_review_date", "not that day")));
  await waitFor(() => expect(dateLine()).toBe(before));
  expect(screen.getByRole("alert").textContent).toBe("Could not change the date: not that day");
});

test("restoring old code over a draft never run leaves that draft under Not run", async () => {
  const mock = withReviews({ "two-sum": 5 });
  mock.data.drafts.set("two-sum", { code: TYPED, saved_at: 1 });
  mock.data.submissions.unshift({ ...submission(1, "two-sum", 0), code: RIGHT });
  show("/problems/two-sum", mock);
  await page(TWO);
  await openSubmissions();
  await click(within(submissions()).getByRole("button", { name: /^Open Submit 1/ }));
  await click(
    await within(submissions()).findByRole("button", { name: "Put this code in the editor" }),
  );
  expect(code()).toBe(RIGHT);
  await waitFor(() => expect(mock.data.notRun.map((one) => one.code)).toEqual([TYPED]));
  // Undo, then back to the list: the draft is found there once Undo is gone.
  await click(button("All submissions"));
  await waitFor(() =>
    within(submissions()).getByRole("button", { name: /^Open code that was not run/ }),
  );
});

test("with topics hidden, a due problem hides its topics again, and shows them once solved", async () => {
  const mock = withReviews({ "two-sum": 0, "longest-substring": 4 });
  mock.data.settings.blind = true;
  const { go } = show("/problems", mock);
  await list();
  const topics = (title: string) =>
    screen.getByRole("link", { name: title }).closest("tr")?.querySelector(".mc-topics")
      ?.textContent;
  expect(topics(TWO)).toBe("");
  expect(topics(LONGEST)).toBe("Sliding Window");
  await go("/problems/two-sum");
  await page(TWO);
  expect(screen.getByRole("banner").textContent).toContain("Topic hidden");
  await submit();
  await waitFor(() => expect(screen.getByRole("banner").textContent).toContain("Arrays & Hashing"));
  await go("/problems");
  await list();
  await waitFor(() => expect(topics(TWO)).toBe("Arrays & Hashing"));
});

test("the review step, the notice and the date select are named", async () => {
  const mock = withReviews({ "two-sum": 0 });
  mock.data.submissions.unshift(submission(1, "two-sum", 0));
  show("/today", mock);
  const begin = await screen.findByRole("button", { name: `Start: ${TWO}` });
  expect(begin.getAttribute("aria-describedby")).toBeTruthy();
  begin.focus();
  await act(async () => void fireEvent.keyDown(begin, { key: "Enter" }));
  await click(begin);
  await page(TWO);
  await openSubmissions();
  expect(within(submissions()).getByRole("note").textContent).toContain("day 1");
  await submit();
  // A native select: the keyboard and the screen reader have it as they have every select.
  expect(when().tagName).toBe("SELECT");
  expect(when().labels?.length ?? 0).toBe(0);
  // The sentence is a status region, read out when it changes.
  expect(document.querySelector(".mc-review-date-text")?.getAttribute("role")).toBe("status");
});

function submission(id: number, slug: string, created_at: number): Schemas["SubmissionDetail"] {
  return {
    id,
    slug,
    language: "python",
    mode: "submit",
    code: "class Solution:\n    pass\n",
    verdict: "accepted",
    passed: 3,
    total: 3,
    runtime_ns: 1_000_000,
    memory_kb: 1000,
    ref_ratio: 1,
    error: null,
    solve_time_seconds: 600,
    created_at,
    cases: [],
  };
}

/** What To review says of a day, as `dayLabel` writes it. */
function expectedLabel(days: number, day: string): string {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  const local = new Date(year, month - 1, date);
  if (days === 1) return "Tomorrow";
  if (days < 7) return new Intl.DateTimeFormat("en-GB", { weekday: "long" }).format(local);
  const now = new Date();
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    ...(local.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  }).format(local);
}
