import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { createApi, type Schemas } from "../api/client";
import { createMockApi, refuse } from "../api/mock";
import { routes } from "../routes";

/*
 * Learn and a lesson (M8, M9, M10): the mock's path is the pack's, with its seven groups. Two Sum
 * (Arrays & Hashing) is solved, Longest Substring (Sliding Window) attempted, and nothing is read.
 */

type Mock = ReturnType<typeof createMockApi>;

const LONGEST = "Longest Substring Without Repeating Characters";

// jsdom has none; the test of sections puts one in.
afterEach(() => Reflect.deleteProperty(Element.prototype, "scrollIntoView"));

function open(path: string, mock: Mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  const at = () => `${router.state.location.pathname}${router.state.location.hash}`;
  return { mock, router, at };
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const main = () => within(screen.getByRole("main"));
/** Learn is drawn: the first tab of its subject's page, whose title is the subject (C9). */
const onLearn = () => screen.findByText(/^\d+ of \d+ topics done$/);
const heading = (name: string) => screen.findByRole("heading", { level: 1, name });
/** Learn's row of a topic, by its name. */
const row = (name: string) => {
  const link = main()
    .getAllByRole("link")
    .find((one) => one.querySelector(".mc-learn-name")?.textContent?.endsWith(name));
  if (!link) throw new Error(`no row for ${name}`);
  return link;
};
/** The state a row's dot says; the row has no chip to say it again. */
const state = (name: string) => within(row(name)).getByRole("img").getAttribute("aria-label");
const readButton = () => screen.getByRole("button", { name: "Read" });

test("Learn lists every topic of the path under its group, each row to its lesson", async () => {
  open("/learn");
  await onLearn();
  expect(
    main().getByText(
      "20 topics, easiest first. Start with any one: read its lesson, then solve its problems.",
    ),
  ).toBeTruthy();
  expect(main().getByText("0 of 20 topics done")).toBeTruthy();
  expect(
    main()
      .getAllByRole("heading", { level: 2 })
      .map((one) => one.textContent),
  ).toEqual([
    "Foundations",
    "Core patterns",
    "Data structures",
    "Search and graphs",
    "Ranges and choices",
    "Dynamic programming",
    "Extras",
  ]);
  const foundations = within(main().getByRole("region", { name: "Foundations" }));
  expect(foundations.getAllByRole("listitem")).toHaveLength(3);
  expect(main().getAllByRole("listitem")).toHaveLength(20);

  // Big-O is a lesson to read, with no problem; Sliding Window has its read time and its count.
  expect(row("Big-O").getAttribute("href")).toBe("/learn/big-o");
  expect(row("Big-O").textContent).toContain("1 min read");
  expect(row("Big-O").textContent).toContain("No problems");
  expect(row("Sliding Window").textContent).toContain("0 of 1 solved");
  expect(row("Heap / Priority Queue").getAttribute("href")).toBe("/learn/heap-priority-queue");
  // Topics have no number (B13): the dot is the plain one, and the name is the name alone, for the
  // eye and for a screen reader. The order is the list's, as a suggestion.
  expect(row("Two Pointers").querySelector(".mc-dot-number")).toBeNull();
  expect(row("Two Pointers").querySelector(".mc-learn-name")?.textContent).toBe("Two Pointers");
  for (const link of main().getAllByRole("link")) {
    expect(link.textContent).not.toMatch(/^\s*\d+\.\s/);
    expect(link.querySelector(".mc-dot")?.textContent).toBe("");
  }
  expect(document.body.textContent).not.toMatch(/\b\d+ of 20\b(?! topics done)/);

  // The server's current topic is the first in progress (M10).
  expect(state("Arrays & Hashing")).toBe("In progress");
  expect(row("Arrays & Hashing").getAttribute("aria-current")).toBe("step");
  expect(state("Big-O")).toBe("Not started");
  // The dot says the state once: no chip repeats it in words.
  expect(document.querySelector(".mc-learn-chip")).toBeNull();
  expect(row("Big-O").textContent).not.toMatch(/Not started|In progress|Done/);
  expect(main().getAllByRole("link", { current: "step" })).toHaveLength(1);
});

test("a lesson has its breadcrumb, its facts, its parts, its problems and the way on", async () => {
  const { at } = open("/learn/sliding-window");
  await heading("Sliding Window");
  const crumbs = within(main().getByRole("navigation", { name: "Breadcrumb" }));
  expect(crumbs.getByRole("link", { name: "Algorithms" }).getAttribute("href")).toBe("/learn");
  expect(crumbs.queryByRole("link", { name: "Learning path" })).toBeNull();

  // The facts are one line under the title, the topic before it a link.
  const facts = document.querySelector(".mc-lesson-facts") as HTMLElement;
  expect(facts.tagName).toBe("P");
  expect(facts.textContent).toMatch(
    /^Core patterns · \d+ min read · builds on Two Pointers · 0 of 1 solved$/,
  );
  // No place on the path, in the facts or anywhere on the page (B13).
  expect(document.body.textContent).not.toMatch(/\b\d+ of 20\b/);
  expect(within(facts).getByRole("link", { name: "Two Pointers" }).getAttribute("href")).toBe(
    "/learn/two-pointers",
  );
  // Nothing over the title (P2): the header is the title, the facts and the parts, with no icon.
  const head = document.querySelector(".mc-lesson-head") as HTMLElement;
  expect(head.firstElementChild?.tagName).toBe("H1");
  expect(head.querySelector(".mc-topic-icon")).toBeNull();
  expect(document.querySelector(".mc-lesson-tile")).toBeNull();

  // The parts: the overview first, then the pattern pages; the open one is the page.
  const parts = () => within(main().getByRole("navigation", { name: "Parts" }));
  expect(
    parts()
      .getAllByRole("link")
      .map((one) => one.textContent),
  ).toEqual(["Overview", "Variable window", "Fixed window"]);
  expect(parts().getByRole("link", { current: "page" }).textContent).toBe("Overview");
  expect(await main().findByText("Keep a window over the input and slide it.")).toBeTruthy();
  // The wiki's visual stands where the page has it.
  expect(document.querySelector(".mc-lesson-body .mc-visual")).toBeTruthy();

  // Only the last part ends with the topic's problems; the others end with the next part.
  expect(main().queryByRole("region", { name: "Practice this topic" })).toBeNull();

  await click(parts().getByRole("link", { name: "Fixed window" }));
  expect(at()).toBe("/learn/sliding-window/fixed-window");
  expect(await main().findByText("Move a window of one width along the row.")).toBeTruthy();
  expect(parts().getByRole("link", { current: "page" }).textContent).toBe("Fixed window");

  const practice = within(main().getByRole("region", { name: "Practice this topic" }));
  expect(practice.getByText("0 of 1 solved")).toBeTruthy();
  const problem = practice.getByRole("link", { name: new RegExp(LONGEST) });
  expect(problem.getAttribute("aria-label")).toBe(`${LONGEST}, solve`);
  const row = problem.closest("li") as HTMLElement;
  expect(row.textContent).toContain("Medium");
  expect(within(row).getByRole("img").getAttribute("aria-label")).toBe("In progress");
  // Opened from here, a problem leads back to the part it was opened from.
  expect(problem.getAttribute("href")).toBe(
    "/problems/longest-substring?from=wiki&page=fixed-window",
  );

  // The last part ends with the part before it, Read, the next topic and the problem to solve.
  const end = within(main().getByRole("navigation", { name: "Lesson" }));
  expect(end.getByRole("link", { name: "Variable window" }).getAttribute("href")).toBe(
    "/learn/sliding-window/variable-window",
  );
  expect(end.getByRole("link", { name: "Next topic: Stack" }).getAttribute("href")).toBe(
    "/learn/stack",
  );
  const solve = end.getByRole("link", { name: `Solve ${LONGEST}` });
  expect(solve.classList).toContain("mc-button-primary");
  expect(end.getByRole("button", { name: "Read" }).getAttribute("aria-pressed")).toBe("false");
  expect(end.getAllByRole("link").map((one) => one.textContent)).toEqual([
    "←Variable window",
    "Next topic: Stack→",
    `Solve ${LONGEST}`,
  ]);
});

test("a part that is not the last ends with the next part, at its top, and offers no Read", async () => {
  const { at } = open("/learn/sliding-window");
  await heading("Sliding Window");
  await main().findByText("Keep a window over the input and slide it.");
  const end = () => within(main().getByRole("navigation", { name: "Lesson" }));
  // The first part has no part before it, and Read marks the whole lesson: it waits for the last.
  expect(document.querySelector('.mc-lesson-end [rel="prev"]')).toBeNull();
  expect(end().queryByRole("button", { name: "Read" })).toBeNull();
  expect(end().queryByRole("link", { name: /^Next topic/ })).toBeNull();
  expect(end().queryByRole("link", { name: /^Solve / })).toBeNull();
  expect(main().queryByRole("region", { name: "Practice this topic" })).toBeNull();
  const next = end().getByRole("link", { name: "Next: Variable window" });
  expect(next.classList).toContain("mc-button-primary");
  expect(next.getAttribute("href")).toBe("/learn/sliding-window/variable-window");

  await click(next);
  expect(at()).toBe("/learn/sliding-window/variable-window");
  expect(await main().findByText(/Grow the window on the right/)).toBeTruthy();
  expect(end().getByRole("link", { name: "Overview" }).getAttribute("href")).toBe(
    "/learn/sliding-window",
  );
  expect(end().queryByRole("button", { name: "Read" })).toBeNull();
  await click(end().getByRole("link", { name: "Next: Fixed window" }));
  expect(at()).toBe("/learn/sliding-window/fixed-window");
  expect(await main().findByText("Move a window of one width along the row.")).toBeTruthy();
  expect(end().queryByRole("link", { name: /^Next: / })).toBeNull();
  expect(end().getByRole("button", { name: "Read" })).toBeTruthy();
});

test("the last topic of the path has no next topic, and one with no lesson has nothing to mark Read", async () => {
  open("/learn/math-and-geometry");
  await heading("Math & Geometry");
  const end = within(main().getByRole("navigation", { name: "Lesson" }));
  expect(end.queryByRole("link", { name: /^Next topic/ })).toBeNull();
  expect(main().getByText("This topic has no lesson to read yet.")).toBeTruthy();
  expect(end.queryByRole("button", { name: "Read" })).toBeNull();
  // Nothing to link: no part before it, no topic after it, no problem to solve.
  expect(end.queryByRole("link")).toBeNull();
});

test("Read marks every part of the lesson, and the topic's state follows on Learn", async () => {
  const { mock, router } = open("/learn/arrays-and-hashing");
  await heading("Arrays & Hashing");
  // Its one problem is solved: once its lesson is read too, it is done (M10).
  await click(readButton());
  await waitFor(() => expect(readButton().getAttribute("aria-pressed")).toBe("true"));
  expect(mock.requests).toContain("PUT /api/wiki/hash-map-lookup/read");
  expect(readButton().querySelector("svg")).toBeTruthy();
  expect(readButton().getAttribute("title")).toMatch(
    /^Read on \d{1,2} \w+\. Press to mark it unread\.$/,
  );
  // With no problem left, the lesson offers none to solve.
  expect(main().queryByRole("link", { name: /^Solve / })).toBeNull();

  await act(() => router.navigate("/learn"));
  await onLearn();
  expect(state("Arrays & Hashing")).toBe("Done");
  expect(main().getByText("1 of 20 topics done")).toBeTruthy();

  // Pressed again, it takes the marks away.
  await act(() => router.navigate("/learn/arrays-and-hashing"));
  await heading("Arrays & Hashing");
  await click(readButton());
  await waitFor(() => expect(readButton().getAttribute("aria-pressed")).toBe("false"));
  expect(mock.requests).toContain("DELETE /api/wiki/hash-map-lookup/read");
  await act(() => router.navigate("/learn"));
  await onLearn();
  expect(state("Arrays & Hashing")).toBe("In progress");
});

test("Read marks each part of a lesson of several, and only those not read yet", async () => {
  const mock = createMockApi();
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  await api.client.PUT("/api/wiki/{slug}/read", { params: { path: { slug: "fixed-window" } } });
  const { router } = open("/learn/sliding-window/fixed-window", mock);
  await heading("Fixed window");
  const before = mock.requests.length;
  await click(readButton());
  await waitFor(() => expect(readButton().getAttribute("aria-pressed")).toBe("true"));
  const marked = mock.requests.slice(before).filter((one) => one.startsWith("PUT "));
  expect(marked.sort()).toEqual([
    "PUT /api/wiki/sliding-window/read",
    "PUT /api/wiki/variable-window/read",
  ]);
  // Read, with a problem not solved: in progress, not done.
  await act(() => router.navigate("/learn"));
  await onLearn();
  expect(state("Sliding Window")).toBe("In progress");
});

test("a lesson with no problem is done once it is read", async () => {
  const { router } = open("/learn/big-o");
  await heading("Big-O");
  expect(main().queryByRole("region", { name: "Practice this topic" })).toBeNull();
  // The first topic has none before it.
  expect(document.querySelector('.mc-lesson-end [rel="prev"]')).toBeNull();
  await click(readButton());
  await waitFor(() => expect(readButton().getAttribute("aria-pressed")).toBe("true"));
  await act(() => router.navigate("/learn"));
  await onLearn();
  expect(state("Big-O")).toBe("Done");
});

test("a refused mark says so and leaves the lesson as it was", async () => {
  const mock = createMockApi();
  mock.on("PUT /api/wiki/{slug}/read", () => refuse(500, "internal", "the disk is full"));
  open("/learn/two-pointers", mock);
  await heading("Two Pointers");
  await click(readButton());
  expect((await screen.findByRole("alert")).textContent).toContain("the disk is full");
  expect(readButton().getAttribute("aria-pressed")).toBe("false");
  expect(readButton().hasAttribute("disabled")).toBe(false);
});

test("a refused unmark of one part says so, though the lesson is no longer read", async () => {
  const mock = createMockApi();
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  for (const slug of ["sliding-window", "fixed-window", "variable-window"]) {
    await api.client.PUT("/api/wiki/{slug}/read", { params: { path: { slug } } });
  }
  mock.on("DELETE /api/wiki/{slug}/read", (_request, { slug = "" }) => {
    if (slug === "variable-window") return refuse(500, "internal", "the disk is full");
    const page = mock.data.wiki.find((one) => one.slug === slug);
    if (page) page.read_at = null;
    return Response.json({ slug, read: false, read_at: null });
  });
  open("/learn/sliding-window/fixed-window", mock);
  await heading("Fixed window");
  expect(readButton().getAttribute("aria-pressed")).toBe("true");
  await click(readButton());
  // Two parts are unmarked, so the lesson is not read; the third's refusal is still said.
  await waitFor(() => expect(readButton().getAttribute("aria-pressed")).toBe("false"));
  expect(screen.getByRole("alert").textContent).toContain("the disk is full");
  expect(readButton().hasAttribute("disabled")).toBe(false);
});

test("Read stays busy until the path is read again", async () => {
  const mock = createMockApi();
  let hold: Promise<void> | null = null;
  let release = () => {};
  const fetch: typeof mock.fetch = async (request) => {
    if (hold && request.method === "GET" && new URL(request.url).pathname === "/api/path") {
      await hold;
    }
    return mock.fetch(request);
  };
  open("/learn/big-o", { ...mock, fetch });
  await heading("Big-O");
  hold = new Promise<void>((done) => {
    release = done;
  });
  await click(readButton());
  await waitFor(() => expect(mock.requests).toContain("PUT /api/wiki/big-o/read"));
  // The mark is made, but what the path says of it is not known yet: no second press.
  expect(readButton().hasAttribute("disabled")).toBe(true);
  expect(readButton().getAttribute("aria-pressed")).toBe("false");
  hold = null;
  await act(async () => release());
  await waitFor(() => expect(readButton().getAttribute("aria-pressed")).toBe("true"));
  expect(readButton().hasAttribute("disabled")).toBe(false);
});

test("a paragraph that starts with Key idea is a callout", async () => {
  open("/learn/two-pointers");
  const idea = await screen.findByText("Each step rules out one end for good.", { exact: false });
  const callout = idea.closest(".mc-key-idea");
  expect(callout).toBeTruthy();
  expect(callout?.querySelector("strong")?.textContent).toBe("Key idea.");
  expect(callout?.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
});

test("a link to another page goes to its lesson, at its section", async () => {
  const scrolled: string[] = [];
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolled.push(this.textContent ?? "");
  };
  const { at } = open("/learn/arrays-and-hashing");
  await heading("Arrays & Hashing");
  const link = await main().findByRole("link", { name: "two pointers" });
  // Straight to the lesson: the path is known here.
  expect(link.getAttribute("href")).toBe("/learn/two-pointers#traps");
  await click(link);
  expect(at()).toBe("/learn/two-pointers#traps");
  await heading("Two Pointers");
  await waitFor(() => expect(scrolled).toEqual(["Traps"]));
  expect(document.activeElement?.textContent).toBe("Traps");
});

test.each([
  [
    "the overview at a part's address",
    "/learn/sliding-window/sliding-window",
    "/learn/sliding-window",
  ],
  [
    "a part of another lesson",
    "/learn/two-pointers/fixed-window",
    "/learn/sliding-window/fixed-window",
  ],
  ["a page that is no part", "/learn/sliding-window/nothing", "/learn/sliding-window"],
])("%s goes to where it is shown", async (_name, from, to) => {
  const { router } = open(from);
  await waitFor(() => expect(router.state.location.pathname).toBe(to));
  expect(router.state.historyAction).toBe("REPLACE");
});

test("says when there is no such topic, no path at all, or no answer", async () => {
  open("/learn/nothing");
  expect(await heading("No such topic")).toBeTruthy();

  document.body.replaceChildren();
  const empty = createMockApi();
  empty.on("GET /api/path", () =>
    Response.json({
      subject: "algorithms",
      topics: [],
      current: null,
      done: 0,
      total: 0,
    } satisfies Schemas["Path"]),
  );
  open("/learn", empty);
  expect(await screen.findByText("No Algorithms pack has a learning path to show.")).toBeTruthy();

  document.body.replaceChildren();
  const broken = createMockApi();
  const failing = vi.fn(() => refuse(500, "broken", "no path"));
  broken.on("GET /api/path", failing);
  open("/learn/two-pointers", broken);
  expect((await screen.findByRole("alert")).textContent).toContain("no path");
  const asked = failing.mock.calls.length;
  await click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(failing.mock.calls.length).toBe(asked + 1));
});

test("while topics are hidden, the lesson names no problem that is not solved", async () => {
  const mock = createMockApi();
  mock.data.settings.blind = true;
  open("/learn/arrays-and-hashing", mock);
  await heading("Arrays & Hashing");
  // Two Sum is solved, so it may be named under its topic.
  expect(main().getByRole("link", { name: /Two Sum/ })).toBeTruthy();

  document.body.replaceChildren();
  open("/learn/sliding-window/fixed-window", mock);
  await heading("Fixed window");
  expect(main().queryByText(LONGEST)).toBeNull();
  expect(main().getByText("1 more is not listed while topics are hidden.")).toBeTruthy();
  expect(main().queryByRole("link", { name: /^Solve / })).toBeNull();
});

test("a problem's Lesson tab shows its topic's lesson, with its parts and Read", async () => {
  const { mock } = open("/problems/longest-substring");
  await heading(LONGEST);
  // The path is read once for the problem: its links write lesson addresses, and the tab shows it.
  await waitFor(() => expect(mock.requests).toContain("GET /api/path"));
  await click(screen.getByRole("tab", { name: "Lesson" }));
  const panel = within(screen.getByRole("tabpanel"));
  expect(await panel.findByRole("heading", { level: 2, name: "Sliding Window" })).toBeTruthy();
  expect(panel.getByRole("link", { name: "Open the lesson" }).getAttribute("href")).toBe(
    "/learn/sliding-window",
  );
  expect(await panel.findByText("Keep a window over the input and slide it.")).toBeTruthy();
  await click(panel.getByRole("button", { name: /^In this lesson/ }));
  const parts = within(panel.getByRole("group", { name: "Parts" }));
  await click(parts.getByRole("button", { name: "Fixed window" }));
  expect(await panel.findByText("Move a window of one width along the row.")).toBeTruthy();
  expect(panel.getByRole("link", { name: "Open the lesson" }).getAttribute("href")).toBe(
    "/learn/sliding-window/fixed-window",
  );
  await click(panel.getByRole("button", { name: "Read" }));
  await waitFor(() =>
    expect(panel.getByRole("button", { name: "Read" }).getAttribute("aria-pressed")).toBe("true"),
  );
});

test("a part after the overview is titled with the part, its topic in the breadcrumb and its own facts (C5)", async () => {
  const { at } = open("/learn/sliding-window/fixed-window");
  await heading("Fixed window");
  expect(main().getAllByRole("heading", { level: 1 })).toHaveLength(1);
  // The topic is in the header once: the breadcrumb's link to the overview.
  const crumbs = () => within(main().getByRole("navigation", { name: "Breadcrumb" }));
  const topic = crumbs().getByRole("link", { name: "Sliding Window" });
  expect(topic.getAttribute("href")).toBe("/learn/sliding-window");
  expect(document.querySelector(".mc-lesson-head")?.textContent).not.toContain("Sliding Window");
  // An algorithms part has no cards to count.
  expect(document.querySelector(".mc-lesson-facts")?.textContent).toMatch(
    /^Part 3 of 3 · \d+ min read$/,
  );

  await click(topic);
  expect(at()).toBe("/learn/sliding-window");
  await heading("Sliding Window");
  expect(crumbs().queryByRole("link", { name: "Sliding Window" })).toBeNull();
});

test("the overview leaves out a group that has the topic's own name (C5)", async () => {
  const mock = createMockApi();
  const real = await createApi({ baseUrl: "http://mock", fetch: mock.fetch }).client.GET(
    "/api/path",
    {},
  );
  const path = real.data as Schemas["Path"];
  mock.on("GET /api/path", () =>
    Response.json({
      ...path,
      topics: path.topics.map((one) =>
        one.slug === "sliding-window" ? { ...one, group: one.name } : one,
      ),
    } satisfies Schemas["Path"]),
  );
  open("/learn/sliding-window", mock);
  await heading("Sliding Window");
  expect(document.querySelector(".mc-lesson-facts")?.textContent).toMatch(
    /^\d+ min read · builds on Two Pointers · 0 of 1 solved$/,
  );
});

test("the Lesson tab has the part's title and facts too, its topic over them as the way back (C5)", async () => {
  open("/problems/longest-substring");
  await heading(LONGEST);
  await click(screen.getByRole("tab", { name: "Lesson" }));
  const panel = within(screen.getByRole("tabpanel"));
  const title = (name: string) => panel.findByRole("heading", { level: 2, name });
  const facts = () => document.querySelector(".mc-ws-lesson .mc-lesson-facts")?.textContent;
  await title("Sliding Window");
  expect(facts()).toMatch(
    /^Core patterns · \d+ min read · builds on Two Pointers · 0 of 1 solved$/,
  );
  // On the overview the topic is the title, and nothing is over it.
  expect(panel.queryByRole("button", { name: "Sliding Window" })).toBeNull();

  await click(panel.getByRole("button", { name: /^In this lesson/ }));
  await click(panel.getByRole("button", { name: "Fixed window" }));
  await title("Fixed window");
  expect(panel.queryByRole("heading", { name: "Sliding Window" })).toBeNull();
  expect(facts()).toMatch(/^Part 3 of 3 · \d+ min read$/);

  await click(panel.getByRole("button", { name: "Sliding Window" }));
  expect(document.activeElement).toBe(await title("Sliding Window"));
  expect(await panel.findByText("Keep a window over the input and slide it.")).toBeTruthy();
});

test("with topics hidden, the Lesson tab names none until Show", async () => {
  const mock = createMockApi();
  mock.data.settings.blind = true;
  open("/problems/longest-substring", mock);
  await heading(LONGEST);
  await click(screen.getByRole("tab", { name: "Lesson" }));
  const panel = within(screen.getByRole("tabpanel"));
  expect(panel.getByText("The lesson would say what this problem is about.")).toBeTruthy();
  expect(panel.queryByText("Sliding Window")).toBeNull();
  await click(panel.getByRole("button", { name: "Show" }));
  expect(await panel.findByRole("heading", { level: 2, name: "Sliding Window" })).toBeTruthy();
});

test("another part or topic starts at its top", async () => {
  open("/learn/sliding-window");
  await heading("Sliding Window");
  const page = () => document.querySelector(".mc-page") as HTMLElement;
  const end = () => within(main().getByRole("navigation", { name: "Lesson" }));
  page().scrollTop = 500;
  // The Next at the foot of a part opens the next one at its top, not where the foot was.
  await click(end().getByRole("link", { name: "Next: Variable window" }));
  await main().findByText(/Grow the window on the right/);
  expect(page().scrollTop).toBe(0);
  await click(end().getByRole("link", { name: "Next: Fixed window" }));
  await main().findByText("Move a window of one width along the row.");
  page().scrollTop = 500;
  await click(end().getByRole("link", { name: "Next topic: Stack" }));
  await heading("Stack");
  expect(page().scrollTop).toBe(0);
});

/** The window is as wide as asked: a test's jsdom has no `matchMedia`, and so is narrow. */
const windowIs = (wide: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: wide && query === "(min-width: 1000px)",
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
afterEach(() => vi.unstubAllGlobals());

/** A mock where the lesson's second part, Variable window, is read already. */
async function withOneRead() {
  const mock = createMockApi();
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  await api.client.PUT("/api/wiki/{slug}/read", { params: { path: { slug: "variable-window" } } });
  return mock;
}

test("from 1000 px a lesson's parts are a contents list beside the text, with ticks and the count (S14)", async () => {
  windowIs(true);
  const { at } = open("/learn/sliding-window/fixed-window", await withOneRead());
  await heading("Fixed window");
  // A part is its own page, so the list is drawn again after a link is followed.
  const contents = () => within(main().getByRole("navigation", { name: "Parts" }));
  expect(contents().getByText("In this lesson")).toBeTruthy();
  // Beside the text, in a column of its own, and not the folded line under the facts.
  expect(document.querySelector(".mc-lesson-aside .mc-lesson-contents")).toBeTruthy();
  expect(document.querySelector(".mc-lesson-folded")).toBeNull();
  expect(document.querySelector(".mc-lesson-inner-beside")).toBeTruthy();
  expect(
    contents()
      .getAllByRole("link")
      .map((one) => one.textContent),
  ).toEqual(["Overview", "Variable window, read", "Fixed window"]);
  // A tick on the part read, none on the others; the open part is marked as the page.
  expect(document.querySelectorAll(".mc-lesson-contents .mc-lesson-part-tick")).toHaveLength(1);
  expect(contents().getByRole("link", { current: "page" }).textContent).toBe("Fixed window");
  expect(contents().getByText("1 of 3 read")).toBeTruthy();

  // A part is opened as the tabs open it: it is the address that changes.
  await click(contents().getByRole("link", { name: "Overview" }));
  expect(at()).toBe("/learn/sliding-window");
  expect(await main().findByText("Keep a window over the input and slide it.")).toBeTruthy();
  expect(contents().getByRole("link", { current: "page" }).textContent).toBe("Overview");

  // Read marks every part: the count and the ticks follow.
  await click(main().getByRole("link", { name: "Next: Variable window" }));
  await click(main().getByRole("link", { name: "Next: Fixed window" }));
  await click(readButton());
  await waitFor(() => expect(contents().getByText("3 of 3 read")).toBeTruthy());
  expect(document.querySelectorAll(".mc-lesson-contents .mc-lesson-part-tick")).toHaveLength(3);
});

test("in a narrow window a lesson's parts are folded to one line that names the open part and the count (P1)", async () => {
  windowIs(false);
  open("/learn/sliding-window/variable-window", await withOneRead());
  await heading("Variable window");
  const bar = main().getByRole("button", { name: /^In this lesson/ });
  expect(bar.textContent).toBe("In this lesson2. Variable window1 of 3 read");
  expect(bar.getAttribute("aria-expanded")).toBe("false");
  // Folded, no part is listed, and no row of tabs is drawn anywhere.
  expect(main().queryByRole("navigation", { name: "Parts" })).toBeNull();
  expect(document.querySelector(".mc-lesson-parts, .mc-lesson-tab")).toBeNull();
  expect(document.querySelector(".mc-lesson-aside")).toBeNull();
  expect(document.querySelector(".mc-lesson-inner-beside")).toBeNull();
});

test("the folded line opens the list: every part in order, the open one marked, the read one ticked", async () => {
  windowIs(false);
  open("/learn/sliding-window/fixed-window", await withOneRead());
  await heading("Fixed window");
  const bar = main().getByRole("button", { name: /^In this lesson/ });
  await click(bar);
  expect(bar.getAttribute("aria-expanded")).toBe("true");
  const list = within(main().getByRole("navigation", { name: "Parts" }));
  expect(bar.getAttribute("aria-controls")).toBe(
    list.getByRole("link", { name: "Overview" }).closest("nav")?.id,
  );
  const links = list.getAllByRole("link");
  expect(links.map((one) => one.textContent)).toEqual([
    "1Overview",
    "2Variable window, read",
    "3Fixed window",
  ]);
  expect(list.getByRole("link", { current: "page" }).textContent).toBe("3Fixed window");
  expect(document.querySelectorAll(".mc-lesson-folded .mc-lesson-part-tick")).toHaveLength(1);
  // Open again, the line folds it.
  await click(bar);
  expect(bar.getAttribute("aria-expanded")).toBe("false");
  expect(main().queryByRole("navigation", { name: "Parts" })).toBeNull();
});

test("picking a part goes to it and the list is folded again there", async () => {
  windowIs(false);
  const { at } = open("/learn/sliding-window/fixed-window", await withOneRead());
  await heading("Fixed window");
  await click(main().getByRole("button", { name: /^In this lesson/ }));
  await click(
    within(main().getByRole("navigation", { name: "Parts" })).getByRole("link", {
      name: "Overview",
    }),
  );
  expect(at()).toBe("/learn/sliding-window");
  expect(await main().findByText("Keep a window over the input and slide it.")).toBeTruthy();
  const bar = main().getByRole("button", { name: /^In this lesson/ });
  expect(bar.textContent).toBe("In this lesson1. Overview1 of 3 read");
  expect(bar.getAttribute("aria-expanded")).toBe("false");
  expect(main().queryByRole("navigation", { name: "Parts" })).toBeNull();
});

test("Escape folds the list, with focus back on the button", async () => {
  windowIs(false);
  open("/learn/sliding-window");
  await heading("Sliding Window");
  const bar = main().getByRole("button", { name: /^In this lesson/ });
  await click(bar);
  const overview = within(main().getByRole("navigation", { name: "Parts" })).getByRole("link", {
    name: "Overview",
  });
  overview.focus();
  await act(async () => {
    fireEvent.keyDown(overview, { key: "Escape" });
  });
  expect(bar.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(bar);
  // Pressed on the button itself, Escape folds it too.
  await click(bar);
  await act(async () => {
    fireEvent.keyDown(bar, { key: "Escape" });
  });
  expect(bar.getAttribute("aria-expanded")).toBe("false");
});

test("a problem's Lesson tab has the folded contents, never tabs, whatever the width of the window", async () => {
  windowIs(true);
  open("/problems/longest-substring", await withOneRead());
  await heading(LONGEST);
  await click(screen.getByRole("tab", { name: "Lesson" }));
  const panel = within(screen.getByRole("tabpanel"));
  const bar = await panel.findByRole("button", { name: /^In this lesson/ });
  expect(bar.textContent).toBe("In this lesson1. Overview1 of 3 read");
  expect(document.querySelector(".mc-lesson-parts, .mc-lesson-tab")).toBeNull();
  expect(panel.queryByRole("group", { name: "Parts" })).toBeNull();
  await click(bar);
  const list = within(panel.getByRole("group", { name: "Parts" }));
  expect(list.getAllByRole("button").map((one) => one.textContent)).toEqual([
    "1Overview",
    "2Variable window, read",
    "3Fixed window",
  ]);
  expect(list.getByRole("button", { name: "Overview" }).getAttribute("aria-pressed")).toBe("true");
  expect(document.querySelectorAll(".mc-lesson-folded .mc-lesson-part-tick")).toHaveLength(1);
  // Picking a part shows it, with no change of address, and folds the list.
  await click(list.getByRole("button", { name: "Fixed window" }));
  expect(await panel.findByText("Move a window of one width along the row.")).toBeTruthy();
  expect(bar.textContent).toBe("In this lesson3. Fixed window1 of 3 read");
  expect(bar.getAttribute("aria-expanded")).toBe("false");
  expect(panel.queryByRole("group", { name: "Parts" })).toBeNull();
});

test.each([
  ["wide", true],
  ["narrow", false],
])(
  "a lesson of one part has no contents and no folded line in a %s window",
  async (_name, wide) => {
    windowIs(wide);
    open("/learn/big-o");
    await heading("Big-O");
    expect(await main().findByRole("navigation", { name: "Lesson" })).toBeTruthy();
    expect(main().queryByRole("navigation", { name: "Parts" })).toBeNull();
    expect(main().queryByText("In this lesson")).toBeNull();
    expect(document.querySelector(".mc-lesson-aside")).toBeNull();
    expect(document.querySelector(".mc-lesson-inner-beside")).toBeNull();
  },
);
