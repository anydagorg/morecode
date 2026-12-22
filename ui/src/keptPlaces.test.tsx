/*
 * Open where you left off (#364, docs/architecture/ui.md, "Where you left off"): the list's place
 * and the problem last opened are kept in `localStorage` while the setting is on; after a restart
 * the app opens on Today, which offers to continue the problem left half done, a subject's row in the
 * sidebar opens the tab last open in it (C9), and Problems opens the list as it was. A place that is gone leads to the list, and a place kept by an
 * older version (1 or 2, which only nightlies wrote) is dropped, not converted.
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
/** Goes to a place: a subject's are the tabs of its page, and a problem's bar has Problems itself. */
async function press(name: "Today" | "Problems" | "Learn") {
  const link = nav().queryByRole("link", { name });
  if (link) return click(link);
  await click(nav().getByRole("link", { name: "Algorithms" }));
  const tab = screen.getByRole("tab", { name: new RegExp(`^${name}`) });
  if (tab.getAttribute("aria-selected") !== "true") await click(tab);
}
const onToday = () => screen.findByRole("heading", { level: 1, name: "Today" });
const onList = () => screen.findByRole("table");
const onProblem = () => screen.findByRole("heading", { level: 1, hidden: true, name: /./ });
/** Today's Pick up: Continue, to the problem left half done. */
const continueIt = async () => click(await screen.findByRole("link", { name: /^Continue / }));
const kept = () => localStorage.getItem(KEPT_KEY);
const PLACE = "Open where you left off";
const LIST = "/problems?set=blind-75&difficulty=medium";

/** What the app writes (version 3), as a place that is there in the mock's packs. */
const place = (over: Record<string, unknown> = {}, search = "") => ({
  v: 3,
  practice: { search, list: { key: "", scrollTop: 0 } },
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

test("with the setting on, the app opens on Today, Continue leads to the open problem, and Problems to the list as it was", async () => {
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

  // Problems opens the list, with the set and the filters, and marks the problem Open.
  await press("Problems");
  await onList();
  expect(after.at()).toBe(LIST);
  expect(screen.getByText("Open")).toBeTruthy();
  await press("Today");
  await continueIt();
  await onProblem();
  expect(after.at()).toBe(opened);
  // From the problem its bar leads to the list as it was too.
  await press("Problems");
  await onList();
  expect(after.at()).toBe(LIST);
});

test("the `up` a nightly kept beside its problem is not read: the problem is the half-done one", async () => {
  keep(
    place(
      {
        opened: {
          slug: "longest-substring",
          pathname: "/problems/longest-substring",
          search: "",
          up: true,
        },
      },
      "?difficulty=medium",
    ),
  );
  const app = start("/");
  await onToday();
  await waitFor(() => expect(lastOpened(app.api)).toBeDefined());
  expect(lastOpened(app.api)).toEqual({
    slug: "longest-substring",
    pathname: "/problems/longest-substring",
    search: "",
  });
  await continueIt();
  await onProblem();
  expect(app.at()).toBe("/problems/longest-substring");
});

test("a reload of the browser at #/today restores the place behind Today", async () => {
  const before = await openFromTheList();
  const opened = before.at();
  cleanup();

  const after = start("/today");
  await onToday();
  await waitFor(() => expect(lastOpened(after.api)).toBeDefined());
  await continueIt();
  await onProblem();
  expect(after.at()).toBe(opened);
});

/* 0.4.0 had `#/progress`, where a reload of the browser leaves a tab after the update. */
test("a reload at /progress, which leads to Today, restores the kept place and keeps it", async () => {
  keep(
    place(
      {
        opened: {
          slug: "longest-substring",
          pathname: "/problems/longest-substring",
          search: "?set=blind-75",
        },
      },
      "?set=blind-75&difficulty=medium",
    ),
  );
  const app = start("/progress");
  await onToday();
  expect(app.at()).toBe("/today");
  await waitFor(() => expect(lastOpened(app.api)).toBeDefined());
  // What was kept is not written over by the empty place of a page that has not restored it.
  await act(() => new Promise((done) => setTimeout(done, 400)));
  expect(JSON.parse(kept() ?? "null")).toMatchObject({
    opened: { pathname: "/problems/longest-substring" },
    practice: { search: "?set=blind-75&difficulty=medium" },
  });
  await press("Problems");
  await onList();
  expect(app.at()).toBe("/problems?set=blind-75&difficulty=medium");
});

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
  /** Settings is a page, with this switch under Advanced: the sidebar's Settings goes to it. */
  const settings = async () => {
    const bar = screen.queryByRole("button", { name: "Settings" });
    if (bar) {
      await click(bar);
      await click(screen.getByRole("button", { name: "All settings" }));
    } else {
      await click(screen.getByRole("link", { name: "Settings" }));
    }
    if (!screen.queryByRole("switch", { name: PLACE })) {
      await click(await screen.findByText("Show advanced settings"));
    }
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

test("the tab last open in a subject is kept, and only a place is read as one", async () => {
  start("/problems");
  await onList();
  cleanup();
  expect(JSON.parse(kept() ?? "null").tabs).toEqual({ algorithms: "problems" });
  expect(readKept()?.tabs).toEqual({ algorithms: "problems" });

  // Kept before a subject had a page: read as it is, with no tab.
  keep(place());
  expect(readKept()).toEqual(place());
  keep(place({ tabs: { algorithms: "problems", "system-design": "roadmap", other: 3 } }));
  expect(readKept()?.tabs).toEqual({ algorithms: "problems" });
  for (const junk of [null, [], "learn", { algorithms: null }]) {
    keep(place({ tabs: junk }));
    expect(readKept()).toEqual(place());
  }
});

test("with the setting off, a subject's row opens Learn after a restart", async () => {
  const mock = createMockApi();
  mock.data.settings.remember_place = false;
  start("/problems", mock);
  await onList();
  // In the page's life the tab is still the one left.
  await press("Today");
  await click(nav().getByRole("link", { name: "Algorithms" }));
  await onList();
  cleanup();
  expect(kept()).toBeNull();
  const app = start("/", mock);
  await onToday();
  await click(nav().getByRole("link", { name: "Algorithms" }));
  expect(app.at()).toBe("/learn");
});

test("the switch says what it does, in the words of Problems", async () => {
  start("/settings?section=practice");
  expect(await screen.findByRole("switch", { name: PLACE })).toBeTruthy();
  expect(
    screen.getByText(/After a restart, Problems opens where you left it: its filters and scroll/),
  ).toBeTruthy();
});

/**
 * What the sidebar leads to when `value` was kept, in a mock whose packs hold `two-sum`: the open
 * problem, and the list's place.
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
    // The Roadmap is gone; the address an older version kept opens the problem all the same.
    "a problem from an older version's Roadmap topic",
    { opened: { ...THERE, search: "?from=roadmap&roadmap=old&topic=Stack" } },
    "/problems/two-sum?from=roadmap&roadmap=old&topic=Stack",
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

/* Versions 1 and 2 were written by the nightlies of 16 and 17 December only. */
test.each([
  [
    "version 1",
    {
      v: 1,
      list: { pathname: "/problems", search: "?set=blind-75", scrollTop: 0 },
      roadmap: { scrollTop: 0, scrollLeft: 0 },
      opened: { slug: "two-sum", pathname: "/problems/two-sum", search: "" },
    },
  ],
  [
    "version 2",
    {
      v: 2,
      practice: {
        search: "?set=blind-75&view=roadmap",
        list: { key: "set=blind-75&view=roadmap", scrollTop: 0 },
        graph: { scrollTop: 0, scrollLeft: 0 },
      },
      opened: { slug: "two-sum", pathname: "/practice/two-sum", search: "" },
    },
  ],
])("a place kept by %s is dropped: Today, and Problems opens the whole list", async (_, value) => {
  keep(value);
  expect(readKept()).toBeNull();
  const app = start("/");
  await onToday();
  expect(lastOpened(app.api)).toBeUndefined();
  await press("Problems");
  await onList();
  expect(app.at()).toBe("/problems");
});

test("whatever storage holds, reading it never fails, and a place it gives is whole", () => {
  fc.assert(
    fc.property(fc.jsonValue(), (value) => {
      keep(value);
      const found = readKept();
      if (found === null) return;
      expect(found.v).toBe(3);
      expect(typeof found.practice.search).toBe("string");
      expect(Object.keys(found.opened ?? {})).not.toContain("up");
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
          })),
          { nil: undefined },
        ),
        practice: fc.record({
          search: fc.constantFrom("", "?topic=Stack", "?set=blind-75&text=a+b"),
          list: fc.record({ key: fc.constantFrom("", "topic=Stack"), scrollTop: scroll }),
        }),
        tabs: fc.constantFrom(undefined, { algorithms: "problems" }, { "system-design": "cards" }),
      }),
      (value) => {
        keep(value);
        expect(readKept()).toEqual(JSON.parse(JSON.stringify(value)));
      },
    ),
    { numRuns: 100 },
  );
});

test("whatever is kept, what it leads to is a screen that is there", async () => {
  const word = fc.constantFrom("two-sum", "gone", "longest-substring");
  const origins = fc.constantFrom(
    "",
    "?set=blind-75",
    "?set=my-9",
    "?from=roadmap&roadmap=old&topic=A",
  );
  await fc.assert(
    fc.asyncProperty(fc.option(word, { nil: undefined }), origins, async (slug, search) => {
      const query = search.startsWith("?set") ? search : "";
      const kept = place(
        slug ? { opened: { slug, pathname: `/problems/${slug}`, search } } : {},
        query,
      );
      const found = await leadsTo(kept);
      if (found.problem !== undefined) {
        const problem = /^\/problems\/([^/?]+)/.exec(found.problem)?.[1];
        expect(["two-sum", "longest-substring"]).toContain(problem);
        const set = new URLSearchParams(found.problem.split("?")[1] ?? "").get("set");
        if (set !== null) expect(set).toBe("blind-75");
      }
      const list = new URLSearchParams(found.place.search).get("set");
      if (list !== null && list !== "") expect(list).toBe("blind-75");
    }),
    { numRuns: 40 },
  );
});
