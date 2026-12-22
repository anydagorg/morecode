import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, json, refuse } from "../api/mock";
import { mockReview } from "../api/mockReviews";
import { routes } from "../routes";
import { placeAt, placesOf, subjectAt } from "./places";

/*
 * A row in the sidebar per subject, and the subject's page with its places as tabs (C9), and System
 * design's Learn and lessons (S3, S5): the same screens as Algorithms', fed the subject's path. The
 * mock has only Algorithms unless it is asked for both, as a release build has.
 */

type Mock = ReturnType<typeof createMockApi>;

const BOTH = ["algorithms", "system-design"] as const;

afterEach(() => localStorage.clear());

function open(path: string, mock: Mock = createMockApi({ subjects: BOTH }), fetch = mock.fetch) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch })} router={router} />);
  const at = () => router.state.location.pathname + router.state.location.search;
  const go = (to: string) => act(async () => void (await router.navigate(to)));
  return { mock, router, at, go };
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const press = (key: string) =>
  act(async () => {
    fireEvent.keyDown(document.activeElement as Element, { key });
  });
const sidebar = () => within(screen.getByRole("navigation", { name: "Main" }));
const main = () => within(screen.getByRole("main"));
const row = (name: string) => sidebar().getByRole("link", { name });
/** The sidebar once the subjects have been read. */
const ready = (name = "System design") => sidebar().findByRole("link", { name });
const names = () =>
  sidebar()
    .getAllByRole("link")
    .slice(1)
    .map((one) => one.getAttribute("title"));
const lit = () =>
  sidebar()
    .getAllByRole("link")
    .filter((one) => one.getAttribute("aria-current"))
    .map((one) => one.getAttribute("title"));
const tabs = () => main().getAllByRole("tab");
const tab = (name: string) => main().getByRole("tab", { name: new RegExp(`^${name}`) });
const chosen = () => main().getByRole("tab", { selected: true }).textContent;
const titles = () =>
  main()
    .getAllByRole("heading", { level: 1 })
    .map((one) => one.textContent);

/**
 * A server with a third subject, as a new pack makes it: System design's content under another id and
 * name. Nothing in the UI is told of it but by the server's answers.
 */
function withThird(id: string, name: string): { mock: Mock; fetch: Mock["fetch"] } {
  const mock = createMockApi({
    subjects: BOTH,
    cards: new Map([["Caching", { known: 1, due: 3, due_days: 0, answered_at: 1 }]]),
  });
  const fetch: Mock["fetch"] = async (request) => {
    const url = new URL(request.url);
    if (url.pathname === "/api/subjects") {
      const answer = await (await mock.fetch(request)).json();
      return json([...answer, { ...answer[1], id, name, packs: [id] }]);
    }
    if (url.searchParams.get("subject") !== id) return mock.fetch(request);
    url.searchParams.set("subject", "system-design");
    const answer = await mock.fetch(new Request(url, { method: request.method }));
    return json(JSON.parse((await answer.text()).replaceAll('"system-design"', `"${id}"`)));
  };
  return { mock, fetch };
}

test("the sidebar has a row per subject, in the server's order, between Review and Settings", async () => {
  open("/today");
  await ready();
  expect(names()).toEqual(["Today", "Review", "Algorithms", "System design", "Settings"]);
  // The icon is the row's only picture, and neither row says a count.
  for (const [name, icon] of [
    ["Algorithms", ".lucide-code"],
    ["System design", ".lucide-network"],
  ] as const) {
    expect(row(name).textContent).toBe(name);
    expect(row(name).querySelector(icon), name).not.toBeNull();
  }
  // No section, no label, nothing that folds.
  expect(sidebar().queryByRole("group")).toBeNull();
  expect(sidebar().getAllByRole("button")).toHaveLength(1);
  expect(document.querySelector("[aria-expanded]")).toBeNull();
});

test("a subject's row has no count, though its cards and problems are due", async () => {
  const mock = createMockApi({
    subjects: BOTH,
    cards: new Map([["Caching", { known: 1, due: 3, due_days: 0, answered_at: 1 }]]),
  });
  mock.data.reviews.clear();
  for (const problem of mock.data.problems.slice(0, 2)) {
    problem.status = "solved";
    mock.data.reviews.set(problem.slug, mockReview(0));
  }
  open("/today", mock);
  await ready();
  await waitFor(() =>
    expect(sidebar().getByRole("link", { name: /^Review/ }).textContent).toMatch(/due today$/),
  );
  expect(row("Algorithms").textContent).toBe("Algorithms");
  expect(row("System design").textContent).toBe("System design");
});

test("one row is lit: the subject of the place or the lesson that is open", async () => {
  const { go } = open("/sd/learn");
  await ready();
  expect(lit()).toEqual(["System design"]);
  for (const [path, item] of [
    ["/sd/learn/caching", "System design"],
    ["/sd/learn/caching/cache-eviction", "System design"],
    ["/learn", "Algorithms"],
    ["/learn/two-pointers", "Algorithms"],
    ["/cards", "System design"],
    ["/problems", "Algorithms"],
    ["/review", "Review"],
    ["/today", "Today"],
  ] as const) {
    await go(path);
    await main().findByRole("heading", { level: 1 });
    expect(lit(), path).toEqual([item]);
  }
});

test("a subject's page has the subject as its only title, and its places as tabs", async () => {
  const mock = createMockApi({
    subjects: BOTH,
    cards: new Map([["Caching", { known: 1, due: 3, due_days: 0, answered_at: 1 }]]),
  });
  const { go } = open("/learn", mock);
  await ready();
  const count = mock.data.problems.length;
  for (const [path, title, places, open_] of [
    ["/learn", "Algorithms", ["Learn", `Problems ${count}`], "Learn"],
    ["/problems", "Algorithms", ["Learn", `Problems ${count}`], `Problems ${count}`],
    ["/sd/learn", "System design", ["Learn", "Cards & quizzes 3 due"], "Learn"],
    ["/cards", "System design", ["Learn", "Cards & quizzes 3 due"], "Cards & quizzes 3 due"],
  ] as const) {
    await go(path);
    await waitFor(() =>
      expect(
        tabs().map((one) => one.textContent),
        path,
      ).toEqual(places),
    );
    expect(titles(), path).toEqual([title]);
    expect(chosen(), path).toBe(open_);
    // The tab is a link to the place, and what is under the tabs is its panel.
    expect(tabs().map((one) => one.tagName)).toEqual(["A", "A"]);
    const panel = main().getByRole("tabpanel");
    expect(panel.getAttribute("aria-labelledby")).toBe(
      main().getByRole("tab", { selected: true }).id,
    );
    expect(panel.querySelector("h1")).toBeNull();
  }
});

test("a tab opens its place at the place's own address, and Back returns", async () => {
  const { router, at } = open("/sd/learn");
  await ready();
  const title = main().getByRole("heading", { level: 1 });
  await click(tab("Cards & quizzes"));
  await main().findByRole("table");
  expect(at()).toBe("/cards");
  // The same page: its title and its tabs are not drawn again.
  expect(main().getByRole("heading", { level: 1 })).toBe(title);
  // The tab that is open does nothing.
  const { key } = router.state.location;
  await click(tab("Cards & quizzes"));
  expect(router.state.location.key).toBe(key);
  await act(async () => void (await router.navigate(-1)));
  expect(at()).toBe("/sd/learn");
  expect(chosen()).toBe("Learn");
  await act(async () => void (await router.navigate(1)));
  expect(at()).toBe("/cards");
});

test("by the keyboard the tabs are one stop, and the arrows, Home and End open another", async () => {
  const { at } = open("/learn");
  await ready();
  expect(tabs().map((one) => one.tabIndex)).toEqual([0, -1]);
  tab("Learn").focus();
  for (const [key, path] of [
    ["ArrowRight", "/problems"],
    ["ArrowRight", "/learn"],
    ["ArrowLeft", "/problems"],
    ["Home", "/learn"],
    ["End", "/problems"],
    ["End", "/problems"],
  ] as const) {
    await press(key);
    expect(at(), key).toBe(path);
    expect(document.activeElement, key).toBe(main().getByRole("tab", { selected: true }));
  }
  expect(tabs().map((one) => one.tabIndex)).toEqual([-1, 0]);
});

test("a subject's row opens Learn the first time, then the tab last open in it", async () => {
  const { at, go } = open("/today");
  await ready();
  await click(row("System design"));
  expect(at()).toBe("/sd/learn");
  await click(tab("Cards & quizzes"));
  await click(row("Algorithms"));
  // Each subject has its own.
  expect(at()).toBe("/learn");
  await click(row("System design"));
  expect(at()).toBe("/cards");
  // From a lesson of it too: the row is lit there, but it is not the page.
  await go("/sd/learn/caching");
  await main().findByRole("heading", { level: 1, name: "Caching" });
  await click(row("System design"));
  expect(at()).toBe("/cards");
});

test("after a restart a subject's row opens the tab last open in it, and Problems as it was left", async () => {
  const mock = createMockApi({ subjects: BOTH });
  const { go } = open("/cards", mock);
  await ready();
  await go("/problems?difficulty=medium");
  await main().findByRole("table");
  await go("/today");

  cleanup();
  const { at } = open("/today", mock);
  await ready();
  await waitFor(() => expect(row("System design").getAttribute("href")).toBe("/cards"));
  await waitFor(() =>
    expect(row("Algorithms").getAttribute("href")).toBe("/problems?difficulty=medium"),
  );
  await click(row("Algorithms"));
  await main().findByRole("table");
  expect(at()).toBe("/problems?difficulty=medium");
});

test("with one subject the sidebar has its row, and its page its tabs", async () => {
  const { go } = open("/today", createMockApi());
  await act(async () => {});
  expect(names()).toEqual(["Today", "Review", "Algorithms", "Settings"]);
  await go("/problems");
  await main().findByRole("table");
  expect(titles()).toEqual(["Algorithms"]);
});

test("a server that cannot say its subjects leaves the way to Algorithms", async () => {
  const mock = createMockApi();
  mock.on("GET /api/subjects", () => refuse(500, "broken", "no"));
  open("/today", mock);
  await act(async () => {});
  expect(names()).toEqual(["Today", "Review", "Algorithms", "Settings"]);
});

test.each([
  ["data-engineering", "Data engineering", ".lucide-database"],
  ["machine-learning", "Machine learning", ".lucide-chart-line"],
  // One the UI has never heard of: the default icon, and the server's name.
  ["game-theory", "Game theory", ".lucide-book-open"],
])(
  "a third subject, %s, has a row and a page as soon as a pack teaches it",
  async (id, name, icon) => {
    const { mock, fetch } = withThird(id, name);
    const { at } = open("/today", mock, fetch);
    const link = await ready(name);
    expect(names()).toEqual(["Today", "Review", "Algorithms", "System design", name, "Settings"]);
    expect(link.querySelector(icon)).not.toBeNull();

    await click(link);
    expect(at()).toBe(`/subjects/${id}/learn`);
    expect(lit()).toEqual([name]);
    expect(titles()).toEqual([name]);
    await waitFor(() =>
      expect(tabs().map((one) => one.textContent)).toEqual(["Learn", "Cards & quizzes 3 due"]),
    );
    const topic = await main().findByRole("link", { name: "Caching" });
    expect(topic.getAttribute("href")).toBe(`/subjects/${id}/learn/caching`);

    await click(tab("Cards & quizzes"));
    expect(at()).toBe(`/subjects/${id}/cards`);
    expect(await main().findByRole("table")).toBeTruthy();
    expect(lit()).toEqual([name]);

    // Its row opens that tab next time; its lessons light it, and lead back to its Learn.
    await click(row("Today"));
    await click(row(name));
    expect(at()).toBe(`/subjects/${id}/cards`);
    await click(tab("Learn"));
    await click(await main().findByRole("link", { name: "Caching" }));
    await main().findByRole("heading", { level: 1, name: "Caching" });
    expect(lit()).toEqual([name]);
    const crumbs = within(main().getByRole("navigation", { name: "Breadcrumb" }));
    expect(crumbs.getByRole("link", { name }).getAttribute("href")).toBe(`/subjects/${id}/learn`);
  },
);

test("a subject no pack teaches is no screen", async () => {
  open("/subjects/game-theory/learn");
  expect(await main().findByRole("heading", { level: 1, name: "No such screen" })).toBeTruthy();
  expect(lit()).toEqual([]);
});

test("a place that cannot be read, or has nothing, keeps the page's title and tabs", async () => {
  const mock = createMockApi({ subjects: BOTH });
  for (const route of ["GET /api/path", "GET /api/problems", "GET /api/decks"] as const) {
    mock.on(route, () => refuse(500, "broken", "no"));
  }
  const { go } = open("/today", mock);
  await ready();
  for (const [path, title] of [
    ["/learn", "Algorithms"],
    ["/problems", "Algorithms"],
    ["/sd/learn", "System design"],
    ["/cards", "System design"],
  ] as const) {
    await go(path);
    expect(await main().findByRole("alert"), path).toBeTruthy();
    expect(titles(), path).toEqual([title]);
    expect(tabs(), path).toHaveLength(2);
  }
});

test("an address belongs to one subject at most, and is one of its places or none", () => {
  for (const subject of BOTH) {
    for (const place of placesOf(subject)) {
      expect(subjectAt(place.to)).toBe(subject);
      expect(placeAt(subject, place.to)).toEqual(place);
      expect(placeAt(subject, `${place.to}/`)).toEqual(place);
      expect(placeAt(subject, `${place.to}/two-sum`)).toBeUndefined();
    }
  }
  for (const other of ["/today", "/review", "/settings", "/learning", "/study/system-design"]) {
    expect(subjectAt(other), other).toBeNull();
  }
});

test("System design's Learn is Learn's screen, with what is known where problems were solved", async () => {
  open("/sd/learn");
  // Its topics fold open into their parts (C6; Learn.folds.test.tsx), so it counts parts.
  await screen.findByText(
    /^4 topics in \d+ parts, easiest first\. Start with any one: read a part, then study its cards\.$/,
  );
  // Groups, in the path's order.
  expect(
    main()
      .getAllByRole("heading", { level: 2 })
      .map((one) => one.textContent),
  ).toEqual(["Foundations", "Building blocks"]);
  const rows = [...document.querySelectorAll<HTMLElement>(".mc-learn-folding")];
  expect(rows.map((one) => one.querySelector(".mc-learn-name")?.textContent)).toEqual([
    "Requirements",
    "Load balancing",
    "Caching",
    "Partitioning data",
  ]);
  // Cards known: none of Caching's five is answered.
  const caching = rows[2];
  expect(caching?.querySelector(".mc-learn-solved")?.textContent).toBe("0 of 5 known");
  expect(caching?.querySelector("a")?.getAttribute("href")).toBe("/sd/learn/caching");
  expect(main().queryByText(/solved/)).toBeNull();
  // Continue is in the first topic not started (B14), open on its first part.
  const pill = main().getByText("Continue");
  expect(rows[0]?.parentElement?.contains(pill)).toBe(true);
});

test("a part read starts a topic, but only its cards are known", async () => {
  const mock = createMockApi({ subjects: BOTH });
  open("/sd/learn/caching", mock);
  await screen.findByRole("heading", { level: 1, name: "Caching" });
  expect(main().getByText(/^Building blocks/).textContent).toMatch(/0 of 5 cards known$/);
  await act(async () => {
    await mock.fetch(new Request("http://mock/api/wiki/caching/read", { method: "PUT" }));
    await mock.fetch(new Request("http://mock/api/wiki/cache-eviction/read", { method: "PUT" }));
  });
  cleanup();
  open("/sd/learn", mock);
  const name = await main().findByRole("link", { name: "Caching" });
  const row = name.closest("li") as HTMLElement;
  expect(row.querySelector(".mc-learn-solved")?.textContent).toBe("0 of 5 known");
  // Worked on last, so the one to continue, at its next part.
  const next = main().getByRole("link", { current: "step" });
  expect(row.contains(next)).toBe(true);
  expect(next.getAttribute("href")).toBe("/sd/learn/caching/cache-invalidation");
});

test("a System design lesson names its subject, and every address stays in it", async () => {
  const { router } = open("/sd/learn/caching");
  await screen.findByRole("heading", { level: 1, name: "Caching" });
  const crumbs = main().getByRole("navigation", { name: "Breadcrumb" });
  expect(crumbs.textContent).toBe("System design / Caching");
  expect(within(crumbs).getByRole("link", { name: "System design" }).getAttribute("href")).toBe(
    "/sd/learn",
  );
  // The lesson's facts: its group, read time and what it builds on, and what is known.
  const facts = main().getByText(/^Building blocks/);
  expect(facts.textContent).toMatch(/builds on Requirements.*0 of 5 cards known$/);
  expect(within(facts).getByRole("link", { name: "Requirements" }).getAttribute("href")).toBe(
    "/sd/learn/requirements",
  );
  // Its parts, the way on, and the link in its text to another page of the subject.
  const parts = main().getByRole("navigation", { name: "Parts" });
  expect(
    within(parts)
      .getAllByRole("link")
      .map((one) => one.getAttribute("href")),
  ).toEqual([
    "/sd/learn/caching",
    "/sd/learn/caching/cache-eviction",
    "/sd/learn/caching/cache-invalidation",
  ]);
  expect((await main().findByRole("link", { name: "the requirements" })).getAttribute("href")).toBe(
    "/sd/learn/requirements",
  );
  const next = main().getByRole("link", { name: /^Next: Eviction/ });
  expect(next.getAttribute("href")).toBe("/sd/learn/caching/cache-eviction");
  await act(async () => fireEvent.click(next));
  await main().findByRole("link", { name: /^Next: Invalidation/ });
  await act(async () => fireEvent.click(main().getByRole("link", { name: /^Next: Invalidation/ })));
  // The last part: Read, and the next topic on the path, with no problem to solve but the cards.
  const next_topic = await main().findByRole("link", { name: /^Next topic: Partitioning data/ });
  expect(next_topic.getAttribute("href")).toBe("/sd/learn/partitioning-data");
  expect(main().queryByRole("link", { name: /^Solve/ })).toBeNull();
  // Its Practice section is its deck and quiz (S9): none of the cards is answered yet. The last
  // part's own Practice this part (P5) comes first, with the part's flashcards.
  expect(main().getByRole("link", { name: "Study cards" }).getAttribute("href")).toBe(
    "/study/system-design/caching?all=1&from=wiki&page=cache-invalidation",
  );
  const part = within(await main().findByRole("region", { name: "Practice this part" }));
  expect(part.getByRole("link", { name: /Flashcards: Invalidation/ })).toBeTruthy();
  const topic = within(main().getByRole("region", { name: "Practice this topic" }));
  expect(topic.getByRole("link", { name: /Flashcards/ })).toBeTruthy();
  expect(router.state.location.pathname).toBe("/sd/learn/caching/cache-invalidation");
});

test("a topic System design does not have says so, with the way back to its Learn", async () => {
  open("/sd/learn/two-pointers");
  await screen.findByText("No such topic");
  expect(main().getByRole("link", { name: "See them all" }).getAttribute("href")).toBe("/sd/learn");
});

test("a part of another lesson goes to its own, in its subject", async () => {
  const { router } = open("/sd/learn/requirements/cache-eviction");
  await waitFor(() =>
    expect(router.state.location.pathname).toBe("/sd/learn/caching/cache-eviction"),
  );
});

test("a system design page opened by its wiki address is under System design", async () => {
  open("/wiki/consistent-hashing");
  const crumbs = await screen.findByRole("navigation", { name: "Breadcrumb" });
  await waitFor(() => expect(crumbs.textContent).toMatch(/^System design \/ /));
  expect(within(crumbs).getByRole("link", { name: "System design" }).getAttribute("href")).toBe(
    "/sd/learn",
  );
});

test("the server refuses a subject no pack teaches, as System design without its pack", async () => {
  const mock = createMockApi();
  const answer = await mock.fetch(new Request("http://mock/api/path?subject=system-design"));
  expect(answer.status).toBe(404);
  expect(((await answer.json()) as { code: string }).code).toBe("unknown_subject");
  const subjects = (await (await mock.fetch(new Request("http://mock/api/subjects"))).json()) as {
    id: string;
  }[];
  expect(subjects.map((one) => one.id)).toEqual(["algorithms"]);
});
