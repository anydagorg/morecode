/*
 * Open where you left off (#364, docs/architecture/ui.md, "Where you left off"): the places the
 * Problems and Roadmap tabs remember are kept in `localStorage` while the setting is on, each tab
 * leads to its place after a restart while the app itself opens on Home (#372), and a place that
 * is gone leads to the list.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import fc from "fast-check";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "./App";
import { createApi } from "./api/client";
import { createMockApi } from "./api/mock";
import { routes } from "./routes";
import { lastOpened } from "./screens/problems/lastOpened";
import { forgetList, listView } from "./screens/problems/listView";
import { roadmapPlace } from "./screens/roadmap/lastView";
import { KEPT_KEY, readKept, restorePlaces } from "./shell/keptPlaces";

type Mock = ReturnType<typeof createMockApi>;

/** The app opening at `path`; a new one, as after a restart, has nothing but what is in storage. */
function start(path: string, mock: Mock = createMockApi()) {
  forgetList();
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  const at = () => router.state.location.pathname + router.state.location.search;
  return { api, router, at, mock };
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const nav = () => within(screen.getByRole("navigation", { name: "Main" }));
const press = (name: "Home" | "Problems" | "Roadmap" | "Wiki") =>
  click(nav().getByRole("link", { name }));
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

/** What the app writes, as a place that is there in the mock's packs. */
const place = (over: Record<string, unknown> = {}) => ({
  v: 1,
  list: { pathname: "/problems", search: "", scrollTop: 0 },
  roadmap: { scrollTop: 0, scrollLeft: 0 },
  ...over,
});
const keep = (value: unknown) => localStorage.setItem(KEPT_KEY, JSON.stringify(value));

async function openFromTheRoadmap(mock?: Mock) {
  const app = start("/roadmap", mock);
  await onRoadmap();
  await click(node("Sliding Window"));
  await click(problemLinks()[0] as Element);
  await onProblem();
  return app;
}

test("with the setting on, the app opens on Home, Problems leads to the problem opened from the roadmap, and Roadmap to its topic", async () => {
  const before = await openFromTheRoadmap();
  const opened = before.at();
  expect(opened).toMatch(/^\/problems\/[^/?]+\?.*from=roadmap/);

  // Quit: what is kept is in storage, and a new app has nothing else.
  cleanup();
  expect(JSON.parse(kept() ?? "null")).toMatchObject({
    v: 1,
    opened: { pathname: expect.stringMatching(/^\/problems\//) },
    roadmap: { topic: "Sliding Window" },
  });
  const after = start("/");
  expect(lastOpened(after.api)).toBeUndefined();
  // The app opens on Home, with the places read back for the tabs.
  await onHome();
  expect(after.at()).toBe("/home");
  expect(lastOpened(after.api)).toBeDefined();

  await press("Roadmap");
  await onRoadmap();
  expect(after.at()).toBe("/roadmap?topic=Sliding+Window");
  await press("Problems");
  await onProblem();
  expect(after.at()).toBe(opened);
});

test("whichever tab was left last, the app opens on Home and both tabs still lead to their places", async () => {
  const before = await openFromTheRoadmap();
  const opened = before.at();
  await press("Roadmap");
  await onRoadmap();
  cleanup();

  const after = start("/");
  await onHome();
  expect(after.at()).toBe("/home");
  await press("Roadmap");
  await onRoadmap();
  expect(after.at()).toBe("/roadmap?topic=Sliding+Window");
  await press("Problems");
  await onProblem();
  expect(after.at()).toBe(opened);
});

test("a reload of the browser at #/home restores the places behind Home", async () => {
  const before = await openFromTheRoadmap();
  const opened = before.at();
  cleanup();

  const after = start("/home");
  await onHome();
  await waitFor(() => expect(lastOpened(after.api)).toBeDefined());
  await press("Problems");
  await onProblem();
  expect(after.at()).toBe(opened);
});

test("the list's set and filters are kept, and the Problems tab leads to them", async () => {
  const before = start("/problems?set=blind-75&difficulty=medium");
  await screen.findByRole("table");
  cleanup();
  expect(JSON.parse(kept() ?? "null").list.search).toBe("?set=blind-75&difficulty=medium");

  const after = start("/");
  await onHome();
  await press("Problems");
  await screen.findByRole("table");
  expect(after.at()).toBe("/problems?set=blind-75&difficulty=medium");
  expect(before.at()).toBe("/problems?set=blind-75&difficulty=medium");
});

test("with the setting off, nothing is written, and what was kept is cleared", async () => {
  const mock = createMockApi();
  mock.data.settings.remember_place = false;
  keep(place({ opened: { slug: "two-sum", pathname: "/problems/two-sum", search: "" } }));

  const app = start("/", mock);
  await onHome();
  expect(app.at()).toBe("/home");
  await waitFor(() => expect(kept()).toBeNull());
  expect(lastOpened(app.api)).toBeUndefined();

  await press("Roadmap");
  await onRoadmap();
  await click(node("Sliding Window"));
  await click(problemLinks()[0] as Element);
  await onProblem();
  cleanup();
  expect(kept()).toBeNull();
  expect(Object.keys(localStorage).filter((key) => key.includes("place"))).toEqual([]);

  const again = start("/", mock);
  await onHome();
  await press("Problems");
  await screen.findByRole("table");
  expect(again.at()).toBe("/problems");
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
  expect(screen.getByText(/After a restart, each tab opens where you left it/)).toBeTruthy();
  await click(control);
  expect(control.checked).toBe(false);
  await waitFor(() => expect(app.mock.data.settings.remember_place).toBe(false));
  await waitFor(() => expect(kept()).toBeNull());

  // Off: moving about writes nothing.
  await click(screen.getByRole("button", { name: "Close settings" }));
  await press("Roadmap");
  await onRoadmap();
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
  start("/problems");
  await screen.findByRole("table");
  await click(screen.getByRole("button", { name: "Settings" }));
  await click(screen.getByRole("button", { name: "All settings" }));
  const menu = await screen.findByRole("navigation", { name: "Settings sections" });
  expect(within(menu).getByRole("button", { name: PRACTICE }).textContent).toContain(
    "Hidden topics, where you left off",
  );
});

/**
 * What each tab leads to when `value` was kept, in a mock whose packs hold `two-sum` and the
 * roadmap `neetcode`: the open problem, the list's address and the roadmap's place.
 */
async function leadsTo(value: unknown, mock = createMockApi()) {
  forgetList();
  keep(value);
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  await restorePlaces(api, new AbortController().signal);
  const open = lastOpened(api);
  return {
    api,
    problem: open && open.pathname + open.search,
    list: listView().search,
    roadmap: roadmapPlace(api),
  };
}

const THERE = { slug: "two-sum", pathname: "/problems/two-sum" };

test.each([
  [
    "a problem that is in the packs",
    { opened: { ...THERE, search: "?set=blind-75" } },
    "/problems/two-sum?set=blind-75",
  ],
  [
    "a problem from a roadmap that is there",
    { opened: { ...THERE, search: "?from=roadmap&roadmap=neetcode&topic=Stack" } },
    "/problems/two-sum?from=roadmap&roadmap=neetcode&topic=Stack",
  ],
  [
    "a problem that is gone",
    { opened: { slug: "gone", pathname: "/problems/gone", search: "" } },
    undefined,
  ],
  [
    "a problem opened from the whole list",
    { opened: { ...THERE, search: "?set=" } },
    "/problems/two-sum?set=",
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

test("a list of a set that was removed leads to the whole list", async () => {
  const found = await leadsTo(
    place({ list: { pathname: "/problems", search: "?set=my-9&difficulty=easy", scrollTop: 4 } }),
  );
  expect(found.list).toBe("");
});

test("a list with an empty set is kept", async () => {
  const found = await leadsTo(
    place({ list: { pathname: "/problems", search: "?set=&difficulty=easy", scrollTop: 4 } }),
  );
  expect(found.list).toBe("?set=&difficulty=easy");
});

test("a roadmap that is gone is dropped, and one that is there is kept", async () => {
  const gone = await leadsTo(
    place({ roadmap: { id: "old", topic: "Stack", scrollTop: 0, scrollLeft: 0 } }),
  );
  expect(gone.roadmap.topic).toBeUndefined();
  const there = await leadsTo(
    place({ roadmap: { id: "neetcode", topic: "Stack", scrollTop: 0, scrollLeft: 0 } }),
  );
  expect(there.roadmap).toMatchObject({ id: "neetcode", topic: "Stack" });
});

test("a kept place that is not one leads nowhere", async () => {
  const found = await leadsTo({ v: 2 });
  expect(found.problem).toBeUndefined();
  expect(found.list).toBe("");
});

test.each([
  ["nothing but text", "not json {"],
  ["null", "null"],
  ["a list", "[1,2]"],
])("storage holding %s opens Home, without an error", async (_, text) => {
  localStorage.setItem(KEPT_KEY, text);
  expect(readKept()).toBeNull();
  const app = start("/");
  await onHome();
  expect(app.at()).toBe("/home");
  expect(screen.queryByRole("alert")).toBeNull();
});

test("an app with a kept place that is gone opens Home, and Problems leads to the list, not an error", async () => {
  keep(place({ opened: { slug: "gone", pathname: "/problems/gone", search: "?set=blind-75" } }));
  const app = start("/");
  await onHome();
  expect(app.at()).toBe("/home");
  await press("Problems");
  await screen.findByRole("table");
  expect(app.at()).toBe("/problems");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(roadmapPlace(app.api).topic).toBeUndefined();
});

test("whatever storage holds, reading it never fails, and a place it gives is whole", () => {
  fc.assert(
    fc.property(fc.jsonValue(), (value) => {
      keep(value);
      const found = readKept();
      if (found === null) return;
      expect(found.v).toBe(1);
      expect(found.list.pathname).toBe("/problems");
      expect(found.opened === undefined || found.opened.pathname.startsWith("/problems/")).toBe(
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
        v: fc.constant(1),
        opened: fc.option(
          word.map((slug) => ({
            slug,
            pathname: `/problems/${slug}`,
            search: "?set=x&from=wiki",
            title: "A title",
          })),
          { nil: undefined },
        ),
        list: fc.record({
          pathname: fc.constant("/problems"),
          search: fc.constantFrom("", "?topic=Stack", "?set=blind-75&text=a+b"),
          scrollTop: scroll,
        }),
        roadmap: fc.record({
          id: fc.option(word, { nil: undefined }),
          topic: fc.option(word, { nil: undefined }),
          scrollTop: scroll,
          scrollLeft: scroll,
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

test("whatever is kept, each tab leads to a screen that is there", async () => {
  const word = fc.constantFrom("two-sum", "gone", "longest-substring");
  const sets = fc.constantFrom(
    "",
    "?set=blind-75",
    "?set=my-9",
    "?from=roadmap&roadmap=old&topic=A",
  );
  await fc.assert(
    fc.asyncProperty(
      fc.option(word, { nil: undefined }),
      sets,
      fc.option(fc.constantFrom("neetcode", "old"), { nil: undefined }),
      async (slug, search, id) => {
        const found = await leadsTo(
          place({
            ...(slug && { opened: { slug, pathname: `/problems/${slug}`, search } }),
            list: {
              pathname: "/problems",
              search: search.startsWith("?set") ? search : "",
              scrollTop: 0,
            },
            roadmap: { id, scrollTop: 0, scrollLeft: 0 },
          }),
        );
        if (found.problem !== undefined) {
          const problem = /^\/problems\/([^/?]+)/.exec(found.problem)?.[1];
          expect(["two-sum", "longest-substring"]).toContain(problem);
          const set = new URLSearchParams(found.problem.split("?")[1] ?? "").get("set");
          if (set !== null) expect(set).toBe("blind-75");
        }
        const list = new URLSearchParams(found.list).get("set");
        if (list !== null) expect(list).toBe("blind-75");
        if (found.roadmap.id !== undefined) expect(found.roadmap.id).toBe("neetcode");
      },
    ),
    { numRuns: 40 },
  );
});
