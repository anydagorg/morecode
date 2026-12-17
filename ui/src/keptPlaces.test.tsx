/*
 * Open where you left off (#364, docs/architecture/ui.md, "Where you left off"): the place the
 * Practice tab remembers, the List and the Roadmap both, is kept in `localStorage` while the
 * setting is on, the tab leads to it after a restart while the app itself opens on Home (#372), a
 * place that is gone leads to the list, and a place kept by version 1 (#382), one for each of the
 * Problems and Roadmap tabs, is converted when it is read.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import fc from "fast-check";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "./App";
import { createApi } from "./api/client";
import { createMockApi, json } from "./api/mock";
import { routes } from "./routes";
import { practicePlace } from "./screens/practice/place";
import { lastOpened } from "./screens/problems/lastOpened";
import { KEPT_KEY, readKept, restorePlaces } from "./shell/keptPlaces";

type Mock = ReturnType<typeof createMockApi>;

/** The app opening at `path`; a new one, as after a restart, has nothing but what is in storage. */
function start(path: string, mock: Mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  const at = () => router.state.location.pathname + router.state.location.search;
  return { api, router, at, mock };
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const nav = () => within(screen.getByRole("navigation", { name: "Main" }));
const press = (name: "Home" | "Practice" | "Wiki") => click(nav().getByRole("link", { name }));
const node = (name: string) =>
  screen.getByRole("link", { name: new RegExp(`^${name}, \\d+ of \\d+ solved$`) });
const panel = () => screen.getByRole("complementary", { name: "Topic" });
const problemLinks = () => within(panel()).queryAllByRole("link", { name: /(Easy|Medium|Hard)$/ });
const onRoadmap = () => screen.findByRole("heading", { level: 2 });
const onHome = () => screen.findByRole("heading", { level: 1, name: "Home" });
const onProblem = () => screen.findByRole("heading", { level: 1, hidden: true, name: /./ });
const kept = () => localStorage.getItem(KEPT_KEY);
const PRACTICE = /^Practice/;
const PLACE = "Open where you left off";
const ROADMAP = "/practice?view=roadmap";

/** What the app writes (version 2), as a place that is there in the mock's packs. */
const place = (over: Record<string, unknown> = {}, search = "") => ({
  v: 2,
  practice: {
    search,
    list: { key: "", scrollTop: 0 },
    graph: { scrollTop: 0, scrollLeft: 0 } as {
      id?: string;
      scrollTop: number;
      scrollLeft: number;
    },
  },
  ...over,
});
/** What version 1 wrote: the places of the Problems tab and of the Roadmap tab. */
const placeV1 = (over: Record<string, unknown> = {}) => ({
  v: 1,
  list: { pathname: "/problems", search: "", scrollTop: 0 },
  roadmap: { scrollTop: 0, scrollLeft: 0 },
  ...over,
});
const keep = (value: unknown) => localStorage.setItem(KEPT_KEY, JSON.stringify(value));

async function openFromTheRoadmap(mock?: Mock) {
  const app = start(ROADMAP, mock);
  await onRoadmap();
  await click(node("Sliding Window"));
  await click(problemLinks()[0] as Element);
  await onProblem();
  return app;
}

test("with the setting on, the app opens on Home, and Practice leads to the problem opened from the roadmap, then to the roadmap at its topic", async () => {
  const before = await openFromTheRoadmap();
  const opened = before.at();
  expect(opened).toMatch(/^\/practice\/[^/?]+\?.*from=roadmap/);

  // Quit: what is kept is in storage, and a new app has nothing else.
  cleanup();
  expect(JSON.parse(kept() ?? "null")).toMatchObject({
    v: 2,
    opened: { pathname: expect.stringMatching(/^\/practice\//) },
    practice: { search: "?view=roadmap&topic=Sliding+Window" },
  });
  const after = start("/");
  expect(lastOpened(after.api)).toBeUndefined();
  // The app opens on Home, with the place read back for the tab.
  await onHome();
  expect(after.at()).toBe("/home");
  expect(lastOpened(after.api)).toBeDefined();

  await press("Practice");
  await onProblem();
  expect(after.at()).toBe(opened);
  // From the problem it leads to the place: the view, its topic.
  await press("Practice");
  await onRoadmap();
  expect(after.at()).toBe("/practice?view=roadmap&topic=Sliding+Window");
  expect(node("Sliding Window").getAttribute("aria-current")).toBe("true");
});

test("a problem the reader went up from is kept as the open one, and Practice leads to the place after a restart", async () => {
  await openFromTheRoadmap();
  await press("Practice");
  await onRoadmap();
  cleanup();
  expect(JSON.parse(kept() ?? "null").opened.up).toBe(true);
  const after = start("/");
  await onHome();
  expect(lastOpened(after.api)?.up).toBe(true);
  await press("Practice");
  await onRoadmap();
  expect(after.at()).toBe("/practice?view=roadmap&topic=Sliding+Window");
  // Still the open problem: the roadmap marks it.
  expect(
    within(screen.getByRole("complementary", { name: "Topic" })).getAllByText("Open"),
  ).toHaveLength(1);
});

test("a reload of the browser at #/home restores the place behind Home", async () => {
  const before = await openFromTheRoadmap();
  const opened = before.at();
  cleanup();

  const after = start("/home");
  await onHome();
  await waitFor(() => expect(lastOpened(after.api)).toBeDefined());
  await press("Practice");
  await onProblem();
  expect(after.at()).toBe(opened);
});

test("the list's set and filters are kept, and the Practice tab leads to them", async () => {
  const before = start("/practice?set=blind-75&difficulty=medium");
  await screen.findByRole("table");
  cleanup();
  expect(JSON.parse(kept() ?? "null").practice.search).toBe("?set=blind-75&difficulty=medium");

  const after = start("/");
  await onHome();
  await press("Practice");
  await screen.findByRole("table");
  expect(after.at()).toBe("/practice?set=blind-75&difficulty=medium");
  expect(before.at()).toBe("/practice?set=blind-75&difficulty=medium");
});

test("with the setting off, nothing is written, and what was kept is cleared", async () => {
  const mock = createMockApi();
  mock.data.settings.remember_place = false;
  keep(place({ opened: { slug: "two-sum", pathname: "/practice/two-sum", search: "" } }));

  const app = start("/", mock);
  await onHome();
  expect(app.at()).toBe("/home");
  await waitFor(() => expect(kept()).toBeNull());
  expect(lastOpened(app.api)).toBeUndefined();

  await press("Practice");
  await screen.findByRole("table");
  await click(screen.getByRole("link", { name: "Roadmap" }));
  await onRoadmap();
  await click(node("Sliding Window"));
  await click(problemLinks()[0] as Element);
  await onProblem();
  cleanup();
  expect(kept()).toBeNull();
  expect(Object.keys(localStorage).filter((key) => key.includes("place"))).toEqual([]);

  const again = start("/", mock);
  await onHome();
  await press("Practice");
  await screen.findByRole("table");
  expect(again.at()).toBe("/practice");
});

test("the switch in Settings clears what was kept when it goes off, and keeps the place again when it goes on", async () => {
  const app = await openFromTheRoadmap();
  const opened = app.at();
  const settings = async () => {
    const button = screen.getByRole("button", { name: "Settings" });
    await click(button);
    await click(screen.getByRole("button", { name: "All settings" }));
    const menu = await screen.findByRole("navigation", { name: "Settings sections" });
    await click(within(menu).getByRole("button", { name: PRACTICE }));
    return screen.findByRole<HTMLInputElement>("switch", { name: PLACE });
  };
  await waitFor(() => expect(kept()).not.toBeNull());

  const control = await settings();
  expect(control.checked).toBe(true);
  expect(screen.getByText(/After a restart, Practice opens where you left it/)).toBeTruthy();
  await click(control);
  expect(control.checked).toBe(false);
  await waitFor(() => expect(app.mock.data.settings.remember_place).toBe(false));
  await waitFor(() => expect(kept()).toBeNull());

  // Off: moving about writes nothing.
  await click(screen.getByRole("button", { name: "Close settings" }));
  await press("Wiki");
  await press("Practice");
  await new Promise((done) => setTimeout(done, 400));
  expect(kept()).toBeNull();

  await click(await settings());
  await waitFor(() => expect(app.mock.data.settings.remember_place).toBe(true));
  await waitFor(() => expect(JSON.parse(kept() ?? "null")?.opened?.pathname).toBeTruthy());
  expect(
    JSON.parse(kept() ?? "null").opened.pathname + JSON.parse(kept() ?? "null").opened.search,
  ).toBe(opened);
});

test("the Settings pane says what it holds", async () => {
  start("/practice");
  await screen.findByRole("table");
  await click(screen.getByRole("button", { name: "Settings" }));
  await click(screen.getByRole("button", { name: "All settings" }));
  const menu = await screen.findByRole("navigation", { name: "Settings sections" });
  expect(within(menu).getByRole("button", { name: PRACTICE }).textContent).toContain(
    "Hidden topics, where you left off",
  );
});

/**
 * What the tab leads to when `value` was kept, in a mock whose packs hold `two-sum` and the
 * roadmap `neetcode`: the open problem, and Practice's place.
 */
async function leadsTo(value: unknown, mock = createMockApi()) {
  keep(value);
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  await restorePlaces(api, new AbortController().signal);
  const open = lastOpened(api);
  return { api, problem: open && open.pathname + open.search, place: practicePlace(api) };
}

const THERE = { slug: "two-sum", pathname: "/practice/two-sum" };

test.each([
  [
    "a problem that is in the packs",
    { opened: { ...THERE, search: "?set=blind-75" } },
    "/practice/two-sum?set=blind-75",
  ],
  [
    "a problem from a roadmap that is there",
    { opened: { ...THERE, search: "?from=roadmap&roadmap=neetcode&topic=Stack" } },
    "/practice/two-sum?from=roadmap&roadmap=neetcode&topic=Stack",
  ],
  [
    "a problem that is gone",
    { opened: { slug: "gone", pathname: "/practice/gone", search: "" } },
    undefined,
  ],
  [
    "a problem opened from the whole list",
    { opened: { ...THERE, search: "?set=" } },
    "/practice/two-sum?set=",
  ],
  ["a problem in a set that was removed", { opened: { ...THERE, search: "?set=my-9" } }, undefined],
  [
    "a problem from a roadmap that is gone",
    { opened: { ...THERE, search: "?from=roadmap&roadmap=old&topic=Stack" } },
    undefined,
  ],
])("%s", async (_, over, problem) => {
  const found = await leadsTo(place(over));
  expect(found.problem).toBe(problem);
});

test("the place of a set that was removed is the whole list, whichever view it was", async () => {
  const list = await leadsTo(place({}, "?set=my-9&difficulty=easy"));
  expect(list.place.search).toBe("");
  const roadmap = await leadsTo(place({}, "?set=my-9&view=roadmap&text=a&topic=Stack"));
  expect(roadmap.place.search).toBe("?view=roadmap");
});

test("a place with an empty set is kept", async () => {
  const found = await leadsTo(place({}, "?set=&difficulty=easy"));
  expect(found.place.search).toBe("?set=&difficulty=easy");
});

test("a roadmap that is gone is dropped with its topic and graph, and one that is there is kept", async () => {
  const was = place({}, "?view=roadmap&roadmap=old&topic=Stack");
  was.practice.graph = { id: "old", scrollTop: 3, scrollLeft: 4 };
  const gone = await leadsTo(was);
  expect(gone.place.search).toBe("?view=roadmap");
  expect(gone.place.graph).toEqual({ id: undefined, scrollTop: 0, scrollLeft: 0 });
  const there = await leadsTo(place({}, "?view=roadmap&roadmap=neetcode&topic=Stack"));
  expect(there.place.search).toBe("?view=roadmap&roadmap=neetcode&topic=Stack");
});

test("a roadmap view with no roadmap in any pack is the list", async () => {
  const mock = createMockApi();
  mock.on("GET /api/roadmaps", () => json([]));
  const found = await leadsTo(place({}, "?view=roadmap&topic=Stack"), mock);
  expect(found.place.search).toBe("");
});

test("a kept place that is not one leads nowhere", async () => {
  const found = await leadsTo({ v: 2 });
  expect(found.problem).toBeUndefined();
  expect(found.place.search).toBe("");
});

test.each([
  ["nothing but text", "not json {"],
  ["null", "null"],
  ["a list", "[1,2]"],
  ["a version that does not exist", JSON.stringify({ v: 3, practice: place().practice })],
])("storage holding %s opens Home, without an error", async (_, text) => {
  localStorage.setItem(KEPT_KEY, text);
  expect(readKept()).toBeNull();
  const app = start("/");
  await onHome();
  expect(app.at()).toBe("/home");
  expect(screen.queryByRole("alert")).toBeNull();
});

test("an app with a kept place that is gone opens Home, and Practice leads to the list, not an error", async () => {
  keep(place({ opened: { slug: "gone", pathname: "/practice/gone", search: "?set=blind-75" } }));
  const app = start("/");
  await onHome();
  expect(app.at()).toBe("/home");
  await press("Practice");
  await screen.findByRole("table");
  expect(app.at()).toBe("/practice");
  expect(screen.queryByRole("alert")).toBeNull();
});

/* Version 1 (0.5.0-nightly.20261216.2) kept a place for each of the Problems and Roadmap tabs. */

test("a version 1 place is read as version 2: the list's address and scroll, and the problem", () => {
  keep(
    placeV1({
      opened: {
        slug: "two-sum",
        pathname: "/problems/two-sum",
        search: "?set=blind-75",
        title: "Two Sum",
      },
      list: { pathname: "/problems", search: "?set=blind-75&difficulty=medium", scrollTop: 120 },
      roadmap: { id: "neetcode", topic: "Stack", scrollTop: 7, scrollLeft: 9 },
    }),
  );
  expect(readKept()).toEqual({
    v: 2,
    opened: {
      slug: "two-sum",
      pathname: "/practice/two-sum",
      search: "?set=blind-75",
      title: "Two Sum",
    },
    practice: {
      // The roadmap's id stays for when the Roadmap is opened; its topic was another thing.
      search: "?set=blind-75&roadmap=neetcode&difficulty=medium",
      list: { key: "set=blind-75&difficulty=medium", scrollTop: 120 },
      graph: { id: "neetcode", scrollTop: 7, scrollLeft: 9 },
    },
  });
});

test("a version 1 place whose list was never touched but whose roadmap was opens on the roadmap", () => {
  keep(placeV1({ roadmap: { id: "neetcode", topic: "Stack", scrollTop: 0, scrollLeft: 0 } }));
  expect(readKept()?.practice.search).toBe("?view=roadmap&roadmap=neetcode&topic=Stack");
  keep(placeV1({ roadmap: { topic: "Stack", scrollTop: 0, scrollLeft: 0 } }));
  expect(readKept()?.practice.search).toBe("?view=roadmap&topic=Stack");
  keep(placeV1({ roadmap: { scrollTop: 30, scrollLeft: 0 } }));
  expect(readKept()?.practice.search).toBe("?view=roadmap");
  // Nothing used at all is the list with no filters.
  keep(placeV1());
  expect(readKept()?.practice.search).toBe("");
});

test("a version 1 place is whole or none: a bad one is dropped", () => {
  for (const bad of [
    placeV1({ list: { pathname: "/practice", search: "", scrollTop: 0 } }),
    placeV1({ list: { pathname: "/problems", search: 4, scrollTop: 0 } }),
    placeV1({ roadmap: { scrollTop: -1, scrollLeft: 0 } }),
    placeV1({ roadmap: undefined }),
  ]) {
    keep(bad);
    expect(readKept()).toBeNull();
  }
});

test("a place kept by version 1 is restored after the update: Practice leads to the problem, then to the list as it was", async () => {
  keep(
    placeV1({
      opened: { slug: "two-sum", pathname: "/problems/two-sum", search: "?set=blind-75" },
      list: { pathname: "/problems", search: "?set=blind-75&difficulty=medium", scrollTop: 0 },
    }),
  );
  const app = start("/");
  await onHome();
  expect(app.at()).toBe("/home");
  await press("Practice");
  await onProblem();
  expect(app.at()).toBe("/practice/two-sum?set=blind-75");
  await press("Practice");
  await screen.findByRole("table");
  expect(app.at()).toBe("/practice?set=blind-75&difficulty=medium");
  // The next write is version 2, and the old key is overwritten in place.
  await waitFor(() => expect(JSON.parse(kept() ?? "null").v).toBe(2));
});

test("a version 1 roadmap place is restored on the roadmap view", async () => {
  keep(placeV1({ roadmap: { id: "neetcode", topic: "Stack", scrollTop: 0, scrollLeft: 0 } }));
  const app = start("/");
  await onHome();
  await press("Practice");
  await onRoadmap();
  expect(app.at()).toBe("/practice?view=roadmap&roadmap=neetcode&topic=Stack");
  expect(node("Stack").getAttribute("aria-current")).toBe("true");
});

test("a version 1 place whose set is gone leads to the whole list", async () => {
  keep(
    placeV1({ list: { pathname: "/problems", search: "?set=my-9&difficulty=easy", scrollTop: 4 } }),
  );
  const found = await leadsTo(JSON.parse(kept() ?? "null"));
  expect(found.place.search).toBe("");
});

test("whatever storage holds, reading it never fails, and a place it gives is whole", () => {
  fc.assert(
    fc.property(fc.jsonValue(), (value) => {
      keep(value);
      const found = readKept();
      if (found === null) return;
      expect(found.v).toBe(2);
      expect(typeof found.practice.search).toBe("string");
      expect(found.opened === undefined || found.opened.pathname.startsWith("/practice/")).toBe(
        true,
      );
    }),
    { numRuns: 300 },
  );
});

test("what the app writes, it reads back as it was", () => {
  const word = fc.stringMatching(/^[a-z0-9-]{1,12}$/);
  const scroll = fc.integer({ min: 0, max: 100_000 });
  fc.assert(
    fc.property(
      fc.record({
        v: fc.constant(2),
        opened: fc.option(
          word.map((slug) => ({
            slug,
            pathname: `/practice/${slug}`,
            search: "?set=x&from=wiki",
            title: "A title",
            up: true as const,
          })),
          { nil: undefined },
        ),
        practice: fc.record({
          search: fc.constantFrom(
            "",
            "?topic=Stack",
            "?set=blind-75&text=a+b",
            "?view=roadmap&roadmap=neetcode&topic=Stack",
          ),
          list: fc.record({ key: fc.constantFrom("", "topic=Stack"), scrollTop: scroll }),
          graph: fc.record({
            id: fc.option(word, { nil: undefined }),
            scrollTop: scroll,
            scrollLeft: scroll,
          }),
        }),
      }),
      (value) => {
        keep(value);
        expect(readKept()).toEqual(JSON.parse(JSON.stringify(value)));
      },
    ),
    { numRuns: 100 },
  );
});

test("whatever is kept, the tab leads to a screen that is there", async () => {
  const word = fc.constantFrom("two-sum", "gone", "longest-substring");
  const sets = fc.constantFrom(
    "",
    "?set=blind-75",
    "?set=my-9",
    "?from=roadmap&roadmap=old&topic=A",
  );
  const views = fc.constantFrom(
    "",
    "view=roadmap&",
    "view=roadmap&roadmap=old&",
    "roadmap=neetcode&",
  );
  await fc.assert(
    fc.asyncProperty(
      fc.option(word, { nil: undefined }),
      sets,
      views,
      async (slug, search, view) => {
        const found = await leadsTo(
          place(
            slug ? { opened: { slug, pathname: `/practice/${slug}`, search } } : {},
            `?${view}${search.startsWith("?set") ? search.slice(1) : ""}`.replace(/[?&]$/, ""),
          ),
        );
        if (found.problem !== undefined) {
          const problem = /^\/practice\/([^/?]+)/.exec(found.problem)?.[1];
          expect(["two-sum", "longest-substring"]).toContain(problem);
          const set = new URLSearchParams(found.problem.split("?")[1] ?? "").get("set");
          if (set !== null) expect(set).toBe("blind-75");
        }
        const params = new URLSearchParams(found.place.search);
        const list = params.get("set");
        if (list !== null && list !== "") expect(list).toBe("blind-75");
        const roadmap = params.get("roadmap");
        if (roadmap !== null) expect(roadmap).toBe("neetcode");
      },
    ),
    { numRuns: 40 },
  );
});
