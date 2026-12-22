import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, refuse } from "../api/mock";
import { routes } from "../routes";
import { formatReadOn } from "./wiki/ReadMark";

/*
 * A wiki page as a whole: beside a problem, in its panel, and on its own for a page that no lesson
 * shows. The lessons are Lesson.test.tsx's.
 */

const LONGEST = "Longest Substring Without Repeating Characters";

// jsdom has none; the test of sections puts one in.
afterEach(() => Reflect.deleteProperty(Element.prototype, "scrollIntoView"));

function open(path: string, mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  const at = () => `${router.state.location.pathname}${router.state.location.hash}`;
  return { mock, router, at };
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const heading = (name: string) => screen.findByRole("heading", { level: 1, name });
const article = () => within(screen.getByRole("article"));

test("a page that no lesson shows opens by itself, under the learning path", async () => {
  const { at } = open("/wiki/interview-day");
  await heading("On the day");
  expect(at()).toBe("/wiki/interview-day");
  const crumbs = within(screen.getByRole("navigation", { name: "Breadcrumb" }));
  expect(crumbs.getByRole("link", { name: "Algorithms" }).getAttribute("href")).toBe("/learn");
  // Its subject is lit in the sidebar: the page is the learning path's.
  const subject = within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", {
    name: "Algorithms",
  });
  expect(subject.getAttribute("aria-current")).toBe("page");
});

test("says when there is no such page, or no answer", async () => {
  open("/wiki/nothing");
  expect(await heading("No such page")).toBeTruthy();

  const other = createMockApi();
  other.on("GET /api/wiki/{slug}", () => refuse(500, "broken", "no page"));
  document.body.replaceChildren();
  open("/wiki/interview-day", other);
  await waitFor(() => expect(document.body.textContent).toContain("Could not open the page"));
});

test("a problem shows its main topic first, in its topics and in the page Stuck names", async () => {
  const mock = createMockApi();
  for (const problem of mock.data.problems) {
    if (problem.slug === "two-sum") problem.topics = ["Two Pointers", "Arrays & Hashing"];
  }
  open("/workspace/two-sum", mock);
  const stuck = await screen.findByRole("button", { name: /^Stuck\? Reread/ });
  expect(stuck.textContent).toContain("Two pointers");
  const pills = Array.from(document.querySelectorAll(".mc-bar-pills .mc-pill"));
  expect(pills.map((pill) => pill.textContent)).toEqual([
    "Easy",
    "Two Pointers",
    "Arrays & Hashing",
  ]);
  // The main topic, `topics[0]`, is the one with the accent; the others keep the quiet pill.
  expect(pills[1]?.classList).toContain("mc-pill-main");
  expect(pills[2]?.classList).not.toContain("mc-pill-main");
  for (const pill of pills.slice(1)) {
    expect(pill.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  }
});

test("a topic with no drawing has a pill with no icon, and the pill still reads as one", async () => {
  const mock = createMockApi();
  for (const problem of mock.data.problems) {
    if (problem.slug === "two-sum") problem.topics = ["Trees", "A user's own topic"];
  }
  open("/workspace/two-sum", mock);
  await screen.findByRole("button", { name: /^Stuck\? Reread/ });
  const pills = Array.from(document.querySelectorAll(".mc-bar-pills .mc-pill"));
  expect(pills.map((pill) => pill.textContent)).toEqual(["Easy", "Trees", "A user's own topic"]);
  expect(pills[1]?.querySelector("svg.mc-topic-icon")).not.toBeNull();
  expect(pills[2]?.querySelector("svg")).toBeNull();
  expect(pills[2]?.children).toHaveLength(0);
});

test("a problem with no topic has only its difficulty pill", async () => {
  const mock = createMockApi();
  for (const problem of mock.data.problems) {
    if (problem.slug === "two-sum") problem.topics = [];
  }
  open("/workspace/two-sum", mock);
  await heading("Two Sum");
  const pills = Array.from(document.querySelectorAll(".mc-bar-pills .mc-pill"));
  expect(pills.map((pill) => pill.textContent)).toEqual(["Easy"]);
});

test("a problem opens a page of its topics beside it, and the full page is the lesson", async () => {
  const { at } = open("/problems/two-sum");
  // The statement names no page, so Alt+W opens the problem's first.
  await screen.findByRole("tablist", { name: "Problem" });
  await act(async () => fireEvent.keyDown(document.body, { key: "w", code: "KeyW", altKey: true }));
  expect(at()).toBe("/problems/two-sum");
  const panel = within(await screen.findByRole("region", { name: "Reading" }));
  expect(await panel.findByRole("heading", { level: 1, name: "Hash map lookup" })).toBeTruthy();
  // The page's own links lead to the lessons, not to the wiki.
  await click(panel.getByRole("link", { name: "two pointers" }));
  expect(await panel.findByRole("heading", { level: 1, name: "Two pointers" })).toBeTruthy();

  // The full page is the topic's lesson.
  await click(screen.getByRole("button", { name: "Open the lesson" }));
  await waitFor(() => expect(at()).toBe("/learn/two-pointers"));
  expect(await heading("Two Pointers")).toBeTruthy();
});

test("a problem without a page has no Stuck and no related reading", async () => {
  open("/problems/merge-k-sorted-lists");
  await heading("Merge k Sorted Lists");
  expect(screen.queryByRole("button", { name: /^Stuck\?/ })).toBeNull();
  expect(screen.queryByRole("navigation", { name: "Related reading" })).toBeNull();
});

test.each(["Question", "Hints", "Solution"])(
  "a wiki link in the %s opens the page beside the problem",
  async (tab) => {
    const mock = createMockApi();
    const { at, router } = open("/problems", mock);
    const detail = await createApi({ baseUrl: "http://mock", fetch: mock.fetch }).client.GET(
      "/api/problems/{slug}",
      { params: { path: { slug: "longest-substring" } } },
    );
    const link = "See [the window](wiki:sliding-window).";
    mock.on("GET /api/problems/{slug}", () =>
      Response.json({
        ...detail.data,
        wiki: [],
        statement: tab === "Question" ? link : "",
        hints: tab === "Hints" ? [link] : [],
        solution: tab === "Solution" ? link : "",
      }),
    );
    await act(() => router.navigate("/problems/longest-substring"));
    await heading(LONGEST);
    // The solution is the last fold of the Hints tab.
    await click(screen.getByRole("tab", { name: tab === "Solution" ? "Hints" : tab }));
    const left = within(screen.getByRole("region", { name: "Problem" }));
    if (tab === "Hints") await click(left.getByText("Hint 1"));
    if (tab === "Solution") await click(left.getByText("Solution"));
    await click(left.getByRole("link", { name: "the window" }));
    expect(at()).toBe("/problems/longest-substring");
    const panel = within(await screen.findByRole("region", { name: "Reading" }));
    expect(await panel.findByRole("heading", { level: 1, name: "Sliding window" })).toBeTruthy();

    await click(screen.getByRole("button", { name: "Open the lesson" }));
    await waitFor(() => expect(at()).toBe("/learn/sliding-window"));
    expect(await heading("Sliding Window")).toBeTruthy();
  },
);

const readButton = () => article().getByRole("button", { name: /^(Mark as read|Read on )/ });

test("a page ends with Mark as read, and a second press takes the mark away", async () => {
  const { mock, router } = open("/wiki/interview-day");
  await heading("On the day");
  expect(readButton().textContent).toBe("Mark as read");
  expect(article().getByRole("contentinfo", { hidden: true })).toBeTruthy();

  await click(readButton());
  await waitFor(() => expect(readButton().textContent).toMatch(/^Read on \d{1,2} \w+$/));
  expect(mock.requests).toContain("PUT /api/wiki/interview-day/read");

  // The mark is the server's: the page says so when it is opened again.
  await act(() => router.navigate("/learn"));
  await act(() => router.navigate("/wiki/interview-day"));
  await heading("On the day");
  await waitFor(() => expect(readButton().textContent).toMatch(/^Read on /));

  await click(readButton());
  await waitFor(() => expect(readButton().textContent).toBe("Mark as read"));
  expect(mock.requests).toContain("DELETE /api/wiki/interview-day/read");
});

test("a page that was read before says the day it was read", async () => {
  const mock = createMockApi();
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  await api.client.PUT("/api/wiki/{slug}/read", { params: { path: { slug: "interview-day" } } });
  open("/wiki/interview-day", mock);
  await heading("On the day");
  expect(readButton().textContent).toMatch(/^Read on \d{1,2} \w+$/);
});

test("a refused mark says so and leaves the button as it was", async () => {
  const mock = createMockApi();
  mock.on("PUT /api/wiki/{slug}/read", () => refuse(500, "internal", "the disk is full"));
  open("/wiki/interview-day", mock);
  await heading("On the day");
  await click(readButton());
  expect((await screen.findByRole("alert")).textContent).toContain("the disk is full");
  expect(readButton().textContent).toBe("Mark as read");
  expect(readButton().hasAttribute("disabled")).toBe(false);
});

test("the day a page was read has the year only when it is not this one", () => {
  const now = new Date(2026, 11, 16, 20, 0);
  expect(formatReadOn(new Date(2026, 11, 16, 9, 5).getTime(), now)).toBe("16 December");
  expect(formatReadOn(new Date(2026, 0, 3, 23, 59).getTime(), now)).toBe("3 January");
  expect(formatReadOn(new Date(2025, 11, 31, 12, 0).getTime(), now)).toBe("31 December 2025");
});
