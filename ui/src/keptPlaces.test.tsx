/*
 * Open where you left off (#364, docs/architecture/ui.md, "Where you left off"): the list's place
 * and the open problem are kept in `localStorage` while the setting is on, Problems in the sidebar
 * leads to them after a restart while the app itself opens on Today, a place that is gone leads to
 * the list, and a place kept by version 1 (#382, one for each of the Problems and Roadmap tabs) or
 * version 2 (Practice's two views under `#/practice`, #390) is converted when it is read.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import fc from "fast-check";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "./App";
import { createApi } from "./api/client";
import { createMockApi } from "./api/mock";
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
const press = (name: "Home" | "Problems" | "Learn") => click(nav().getByRole("link", { name }));
const onToday = () => screen.findByRole("heading", { level: 1, name: "Today" });
const onList = () => screen.findByRole("table");
const onProblem = () => screen.findByRole("heading", { level: 1, hidden: true, name: /./ });
const kept = () => localStorage.getItem(KEPT_KEY);
const PRACTICE = /^Practice/;
const PLACE = "Open where you left off";
const LIST = "/problems?set=blind-75&difficulty=medium";

/** What the app writes (version 3), as a place that is there in the mock's packs. */
const place = (over: Record<string, unknown> = {}, search = "") => ({
  v: 3,
  practice: { search, list: { key: "", scrollTop: 0 } },
  ...over,
});
/** What version 2 wrote: Practice's place, under `#/practice`, with the graph's scroll. */
const placeV2 = (over: Record<string, unknown> = {}, search = "") => ({
  v: 2,
  practice: {
    search,
    list: { key: new URLSearchParams(search).toString(), scrollTop: 0 },
    graph: { scrollTop: 0, scrollLeft: 0 },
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

/** The list of Blind 75 at Medium, and its first problem opened from it. */
async function openFromTheList(mock?: Mock) {
  const app = start(LIST, mock);
  await onList();
  const [first] = screen
    .getAllByRole("link", { name: /\S/ })
    .filter((link) => link.classList.contains("mc-title"));
  await click(first as Element);
  await onProblem();
  return app;
}

test("with the setting on, the app opens on Today, and Problems leads to the open problem, then to the list as it was", async () => {
  const before = await openFromTheList();
  const opened = before.at();
  expect(opened).toMatch(/^\/problems\/[^/?]+\?set=blind-75$/);

  // Quit: what is kept is in storage, and a new app has nothing else.
  cleanup();
  expect(JSON.parse(kept() ?? "null")).toMatchObject({
    v: 3,
    opened: { pathname: expect.stringMatching(/^\/problems\//) },
    practice: { search: "?set=blind-75&difficulty=medium" },
  });
  const after = start("/");
  expect(lastOpened(after.api)).toBeUndefined();
  await onToday();
  expect(after.at()).toBe("/today");
  expect(lastOpened(after.api)).toBeDefined();

  await press("Problems");
  await onProblem();
  expect(after.at()).toBe(opened);
  // From the problem its bar leads up to the place: the set and the filters.
  await press("Problems");
  await onList();
  expect(after.at()).toBe(LIST);
});

test("a problem the reader went up from is kept as the open one, and Problems leads to the place after a restart", async () => {
  await openFromTheList();
  await press("Problems");
  await onList();
  cleanup();
  expect(JSON.parse(kept() ?? "null").opened.up).toBe(true);
  const after = start("/");
  await onToday();
  expect(lastOpened(after.api)?.up).toBe(true);
  await press("Problems");
  await onList();
  expect(after.at()).toBe(LIST);
  // Still the open problem, though the list has no mark for it.
  expect(screen.queryByText("Open")).toBeNull();
});

test("a reload of the browser at #/today restores the place behind Today", async () => {
  const before = await openFromTheList();
  const opened = before.at();
  cleanup();

  const after = start("/today");
  await onToday();
  await waitFor(() => expect(lastOpened(after.api)).toBeDefined());
  await press("Problems");
  await onProblem();
  expect(after.at()).toBe(opened);
});

/* Version 2 opened on `#/home`, where a reload of the browser leaves a tab after the update. */
test.each(["/home", "/progress"])(
  "a reload at %s, which leads to Today, restores the place kept by version 2 and keeps it",
  async (path) => {
    const v2 = placeV2(
      { opened: { slug: "two-sum", pathname: "/practice/two-sum", search: "?set=blind-75" } },
      "?set=blind-75&difficulty=medium",
    );
    keep(v2);
    const app = start(path);
    await onToday();
    expect(app.at()).toBe("/today");
    await waitFor(() => expect(lastOpened(app.api)).toBeDefined());
    // What was kept is not written over by the empty place of a page that has not restored it.
    await act(() => new Promise((done) => setTimeout(done, 400)));
    expect(JSON.parse(kept() ?? "null")).toMatchObject({
      opened: { pathname: "/problems/two-sum" },
      practice: { search: "?set=blind-75&difficulty=medium" },
    });
    await press("Problems");
    await onProblem();
    expect(app.at()).toBe("/problems/two-sum?set=blind-75");
  },
);

test("the list's set and filters are kept, and Problems leads to them", async () => {
  const before = start(LIST);
  await onList();
  cleanup();
  expect(JSON.parse(kept() ?? "null").practice.search).toBe("?set=blind-75&difficulty=medium");

  const after = start("/");
  await onToday();
  await press("Problems");
  await onList();
  expect(after.at()).toBe(LIST);
  expect(before.at()).toBe(LIST);
});

test("with the setting off, nothing is written, and what was kept is cleared", async () => {
  const mock = createMockApi();
  mock.data.settings.remember_place = false;
  keep(place({ opened: { slug: "two-sum", pathname: "/problems/two-sum", search: "" } }));

  const app = start("/", mock);
  await onToday();
  expect(app.at()).toBe("/today");
  await waitFor(() => expect(kept()).toBeNull());
  expect(lastOpened(app.api)).toBeUndefined();

  cleanup();
  await openFromTheList(mock);
  cleanup();
  expect(kept()).toBeNull();
  expect(Object.keys(localStorage).filter((key) => key.includes("place"))).toEqual([]);

  const again = start("/", mock);
  await onToday();
  await press("Problems");
  await onList();
  expect(again.at()).toBe("/problems");
});

test("the switch in Settings clears what was kept when it goes off, and keeps the place again when it goes on", async () => {
  const app = await openFromTheList();
  const opened = app.at();
  await press("Problems");
  await onList();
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
  await click(control);
  expect(control.checked).toBe(false);
  await waitFor(() => expect(app.mock.data.settings.remember_place).toBe(false));
  await waitFor(() => expect(kept()).toBeNull());

  // Off: moving about writes nothing.
  await click(screen.getByRole("button", { name: "Close settings" }));
  await press("Learn");
  await press("Problems");
  await new Promise((done) => setTimeout(done, 400));
  expect(kept()).toBeNull();

  await click(await settings());
  await waitFor(() => expect(app.mock.data.settings.remember_place).toBe(true));
  await waitFor(() => expect(JSON.parse(kept() ?? "null")?.opened?.pathname).toBeTruthy());
  const written = JSON.parse(kept() ?? "null");
  expect(written.opened.pathname + written.opened.search).toBe(opened);
});

test("the Settings pane says what it holds", async () => {
  start("/problems");
  await onList();
  await click(screen.getByRole("button", { name: "Settings" }));
  await click(screen.getByRole("button", { name: "All settings" }));
  const menu = await screen.findByRole("navigation", { name: "Settings sections" });
  expect(within(menu).getByRole("button", { name: PRACTICE }).textContent).toContain(
    "Hidden topics, where you left off",
  );
});

/**
 * What the sidebar leads to when `value` was kept, in a mock whose packs hold `two-sum` and the
 * roadmap `neetcode`: the open problem, and the list's place.
 */
async function leadsTo(value: unknown, mock = createMockApi()) {
  keep(value);
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  await restorePlaces(api, new AbortController().signal);
  const open = lastOpened(api);
  return { api, problem: open && open.pathname + open.search, place: practicePlace(api) };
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

test("the place of a set that was removed is the whole list, at the top", async () => {
  const was = place({}, "?set=my-9&difficulty=easy");
  was.practice.list = { key: "set=my-9&difficulty=easy", scrollTop: 30 };
  const found = await leadsTo(was);
  expect(found.place).toEqual({ search: "", list: { key: "", scrollTop: 0 } });
});

test("a place with an empty set is kept", async () => {
  const found = await leadsTo(place({}, "?set=&difficulty=easy"));
  expect(found.place.search).toBe("?set=&difficulty=easy");
});

test("a kept place that is not one leads nowhere", async () => {
  const found = await leadsTo({ v: 3 });
  expect(found.problem).toBeUndefined();
  expect(found.place.search).toBe("");
});

test.each([
  ["nothing but text", "not json {"],
  ["null", "null"],
  ["a list", "[1,2]"],
  ["a version that does not exist", JSON.stringify({ v: 4, practice: place().practice })],
])("storage holding %s opens Today, without an error", async (_, text) => {
  localStorage.setItem(KEPT_KEY, text);
  expect(readKept()).toBeNull();
  const app = start("/");
  await onToday();
  expect(app.at()).toBe("/today");
  expect(screen.queryByRole("alert")).toBeNull();
});

test("an app with a kept place that is gone opens Today, and Problems leads to the list, not an error", async () => {
  keep(place({ opened: { slug: "gone", pathname: "/problems/gone", search: "?set=blind-75" } }));
  const app = start("/");
  await onToday();
  expect(app.at()).toBe("/today");
  await press("Problems");
  await onList();
  expect(app.at()).toBe("/problems");
  expect(screen.queryByRole("alert")).toBeNull();
});

/* Version 2 (0.5.0 nightlies up to #390) kept Practice's place, both views, under `#/practice`. */

test("a version 2 place is read as version 3: the query without the view, and the problem under /problems", () => {
  keep(
    placeV2(
      {
        opened: {
          slug: "two-sum",
          pathname: "/practice/two-sum",
          search: "?set=blind-75",
          title: "Two Sum",
          up: true,
        },
      },
      "?set=blind-75&difficulty=medium",
    ),
  );
  const list = JSON.parse(kept() ?? "null");
  list.practice.list.scrollTop = 120;
  keep(list);
  expect(readKept()).toEqual({
    v: 3,
    opened: {
      slug: "two-sum",
      pathname: "/problems/two-sum",
      search: "?set=blind-75",
      title: "Two Sum",
      up: true,
    },
    practice: {
      search: "?set=blind-75&difficulty=medium",
      list: { key: "set=blind-75&difficulty=medium", scrollTop: 120 },
    },
  });
});

test("a version 2 place on the Roadmap view is the list at its topic, from the top", () => {
  const was = placeV2({}, "?set=blind-75&view=roadmap&roadmap=neetcode&topic=Stack");
  was.practice.list = { key: "set=blind-75&topic=Stack", scrollTop: 50 };
  keep(was);
  expect(readKept()?.practice).toEqual({
    search: "?set=blind-75&topic=Stack",
    list: { key: "set=blind-75&topic=Stack", scrollTop: 0 },
  });
});

test("a version 2 place is whole or none: a bad one is dropped", () => {
  for (const bad of [
    { v: 2 },
    { v: 2, practice: { search: 4, list: { key: "", scrollTop: 0 } } },
    { v: 2, practice: { search: "", list: { key: "", scrollTop: -1 } } },
  ]) {
    keep(bad);
    expect(readKept()).toBeNull();
  }
});

test("a place kept by version 2 is restored after the update: Problems leads to the problem, then to the list as it was", async () => {
  keep(
    placeV2(
      { opened: { slug: "two-sum", pathname: "/practice/two-sum", search: "?set=blind-75" } },
      "?set=blind-75&difficulty=medium",
    ),
  );
  const app = start("/");
  await onToday();
  await press("Problems");
  await onProblem();
  expect(app.at()).toBe("/problems/two-sum?set=blind-75");
  await press("Problems");
  await onList();
  expect(app.at()).toBe(LIST);
  // The next write is version 3, and the old key is overwritten in place.
  await waitFor(() => expect(JSON.parse(kept() ?? "null").v).toBe(3));
});

/* Version 1 (0.5.0-nightly.20261216.2) kept a place for each of the Problems and Roadmap tabs. */

test("a version 1 place is read as version 3: the list's address and scroll, and the problem", () => {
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
    v: 3,
    opened: {
      slug: "two-sum",
      pathname: "/problems/two-sum",
      search: "?set=blind-75",
      title: "Two Sum",
    },
    practice: {
      search: "?set=blind-75&difficulty=medium",
      list: { key: "set=blind-75&difficulty=medium", scrollTop: 120 },
    },
  });
});

test("a version 1 place whose list was never touched but whose roadmap was opens the list at its topic", () => {
  keep(placeV1({ roadmap: { id: "neetcode", topic: "Stack", scrollTop: 0, scrollLeft: 0 } }));
  expect(readKept()?.practice.search).toBe("?topic=Stack");
  // Nothing used at all is the list with no filters.
  keep(placeV1({ roadmap: { scrollTop: 30, scrollLeft: 0 } }));
  expect(readKept()?.practice.search).toBe("");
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

test("a place kept by version 1 is restored after the update: Problems leads to the problem, then to the list as it was", async () => {
  keep(
    placeV1({
      opened: { slug: "two-sum", pathname: "/problems/two-sum", search: "?set=blind-75" },
      list: { pathname: "/problems", search: "?set=blind-75&difficulty=medium", scrollTop: 0 },
    }),
  );
  const app = start("/");
  await onToday();
  expect(app.at()).toBe("/today");
  await press("Problems");
  await onProblem();
  expect(app.at()).toBe("/problems/two-sum?set=blind-75");
  await press("Problems");
  await onList();
  expect(app.at()).toBe(LIST);
  await waitFor(() => expect(JSON.parse(kept() ?? "null").v).toBe(3));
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
      expect(found.v).toBe(3);
      expect(typeof found.practice.search).toBe("string");
      expect(new URLSearchParams(found.practice.search).has("view")).toBe(false);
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
        v: fc.constant(3),
        opened: fc.option(
          word.map((slug) => ({
            slug,
            pathname: `/problems/${slug}`,
            search: "?set=x&from=wiki",
            title: "A title",
            up: true as const,
          })),
          { nil: undefined },
        ),
        practice: fc.record({
          search: fc.constantFrom("", "?topic=Stack", "?set=blind-75&text=a+b"),
          list: fc.record({ key: fc.constantFrom("", "topic=Stack"), scrollTop: scroll }),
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

test("whatever is kept, Problems leads to a screen that is there", async () => {
  const word = fc.constantFrom("two-sum", "gone", "longest-substring");
  const origins = fc.constantFrom(
    "",
    "?set=blind-75",
    "?set=my-9",
    "?from=roadmap&roadmap=old&topic=A",
  );
  const versions = fc.constantFrom(2, 3);
  await fc.assert(
    fc.asyncProperty(
      fc.option(word, { nil: undefined }),
      origins,
      versions,
      async (slug, search, version) => {
        const where = version === 2 ? "practice" : "problems";
        const query = search.startsWith("?set") ? search : "";
        const kept =
          version === 2
            ? placeV2(
                slug ? { opened: { slug, pathname: `/${where}/${slug}`, search } } : {},
                query ? `${query}&view=roadmap` : "?view=roadmap",
              )
            : place(slug ? { opened: { slug, pathname: `/${where}/${slug}`, search } } : {}, query);
        const found = await leadsTo(kept);
        if (found.problem !== undefined) {
          const problem = /^\/problems\/([^/?]+)/.exec(found.problem)?.[1];
          expect(["two-sum", "longest-substring"]).toContain(problem);
          const set = new URLSearchParams(found.problem.split("?")[1] ?? "").get("set");
          if (set !== null) expect(set).toBe("blind-75");
        }
        const params = new URLSearchParams(found.place.search);
        const list = params.get("set");
        if (list !== null && list !== "") expect(list).toBe("blind-75");
        expect(params.has("view")).toBe(false);
      },
    ),
    { numRuns: 40 },
  );
});
