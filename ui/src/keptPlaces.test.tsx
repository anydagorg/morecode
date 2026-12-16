/*
 * Open where you left off (#364, docs/architecture/ui.md, "Where you left off"): the places the
 * Problems and Roadmap tabs remember are kept in `localStorage` while the setting is on, the app
 * opens on them, and a place that is gone opens the list.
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
import { KEPT_KEY, placeToOpen, readKept } from "./shell/keptPlaces";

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
const press = (name: "Problems" | "Roadmap" | "Wiki") => click(nav().getByRole("link", { name }));
const node = (name: string) =>
  screen.getByRole("link", { name: new RegExp(`^${name}, \\d+ of \\d+ solved$`) });
const panel = () => screen.getByRole("complementary", { name: "Topic" });
const problemLinks = () => within(panel()).queryAllByRole("link", { name: /(Easy|Medium|Hard)$/ });
const onRoadmap = () => screen.findByRole("heading", { level: 2 });
const onProblem = () => screen.findByRole("heading", { level: 1, hidden: true, name: /./ });
const kept = () => localStorage.getItem(KEPT_KEY);
const PRACTICE = /^Practice/;
const PLACE = "Open where you left off";

/** What the app writes, as a place that is there in the mock's packs. */
const place = (over: Record<string, unknown> = {}) => ({
  v: 1,
  tab: "problems",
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

test("with the setting on, the app opens on the problem opened from the roadmap, and Roadmap leads to its topic", async () => {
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
  await waitFor(() => expect(after.at()).toBe(opened));
  await onProblem();

  await press("Roadmap");
  await onRoadmap();
  expect(after.at()).toBe("/roadmap?topic=Sliding+Window");
  await press("Problems");
  await onProblem();
  expect(after.at()).toBe(opened);
});

test("the app opens on the tab it was left in, and the other tab still leads to its place", async () => {
  const before = await openFromTheRoadmap();
  const opened = before.at();
  await press("Roadmap");
  await onRoadmap();
  cleanup();

  const after = start("/");
  await waitFor(() => expect(after.at()).toBe("/roadmap?topic=Sliding+Window"));
  await onRoadmap();
  await press("Problems");
  await onProblem();
  expect(after.at()).toBe(opened);
});

test("the list's set and filters are kept, and the Problems tab opens on them", async () => {
  const before = start("/problems?set=blind-75&difficulty=medium");
  await screen.findByRole("table");
  cleanup();
  expect(JSON.parse(kept() ?? "null").list.search).toBe("?set=blind-75&difficulty=medium");

  const after = start("/");
  await waitFor(() => expect(after.at()).toBe("/problems?set=blind-75&difficulty=medium"));
  await screen.findByRole("table");
  expect(before.at()).toBe("/problems?set=blind-75&difficulty=medium");
});

test("with the setting off, nothing is written, and what was kept is cleared", async () => {
  const mock = createMockApi();
  mock.data.settings.remember_place = false;
  keep(place({ opened: { slug: "two-sum", pathname: "/problems/two-sum", search: "" } }));

  const app = start("/", mock);
  await screen.findByRole("table");
  expect(app.at()).toBe("/problems");
  await waitFor(() => expect(kept()).toBeNull());

  await press("Roadmap");
  await onRoadmap();
  await click(node("Sliding Window"));
  await click(problemLinks()[0] as Element);
  await onProblem();
  cleanup();
  expect(kept()).toBeNull();
  expect(Object.keys(localStorage).filter((key) => key.includes("place"))).toEqual([]);

  const again = start("/", mock);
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

/** Where the app opens with `value` kept, in a mock whose packs hold `two-sum` and the roadmap `neetcode`. */
async function opensAt(value: unknown, mock = createMockApi()) {
  forgetList();
  keep(value);
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  const address = await placeToOpen(api, new AbortController().signal);
  return { api, address };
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
    "/problems",
  ],
  [
    "a problem in a set that was removed",
    { opened: { ...THERE, search: "?set=my-9" } },
    "/problems",
  ],
  [
    "a problem from a roadmap that is gone",
    { opened: { ...THERE, search: "?from=roadmap&roadmap=old&topic=Stack" } },
    "/problems",
  ],
  [
    "a list of a set that was removed",
    { list: { pathname: "/problems", search: "?set=my-9&difficulty=easy", scrollTop: 4 } },
    "/problems",
  ],
  [
    "a roadmap that is gone",
    { tab: "roadmap", roadmap: { id: "old", topic: "Stack", scrollTop: 0, scrollLeft: 0 } },
    "/problems",
  ],
  [
    "a roadmap that is there",
    { tab: "roadmap", roadmap: { id: "neetcode", topic: "Stack", scrollTop: 0, scrollLeft: 0 } },
    "/roadmap/neetcode?topic=Stack",
  ],
  ["a kept place that is not one", { v: 2 }, "/problems"],
])("%s", async (_, over, address) => {
  const found = await opensAt(place(over));
  expect(found.address).toBe(address);
  if (address === "/problems") {
    expect(lastOpened(found.api)).toBeUndefined();
    if ("list" in over) expect(listView().search).toBe("");
  }
});

test.each([
  ["nothing but text", "not json {"],
  ["null", "null"],
  ["a list", "[1,2]"],
])("storage holding %s opens the list, without an error", async (_, text) => {
  localStorage.setItem(KEPT_KEY, text);
  expect(readKept()).toBeNull();
  const app = start("/");
  await screen.findByRole("table");
  expect(app.at()).toBe("/problems");
  expect(screen.queryByRole("alert")).toBeNull();
});

test("an app that opens on a place that is gone shows the list, not an error", async () => {
  keep(place({ opened: { slug: "gone", pathname: "/problems/gone", search: "?set=blind-75" } }));
  const app = start("/");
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
        tab: fc.constantFrom("problems", "roadmap"),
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

test("whatever is kept, the app opens on a screen that is there", async () => {
  const word = fc.constantFrom("two-sum", "gone", "longest-substring");
  const sets = fc.constantFrom(
    "",
    "?set=blind-75",
    "?set=my-9",
    "?from=roadmap&roadmap=old&topic=A",
  );
  await fc.assert(
    fc.asyncProperty(
      fc.constantFrom("problems", "roadmap"),
      fc.option(word, { nil: undefined }),
      sets,
      fc.option(fc.constantFrom("neetcode", "old"), { nil: undefined }),
      async (tab, slug, search, id) => {
        const found = await opensAt(
          place({
            tab,
            ...(slug && { opened: { slug, pathname: `/problems/${slug}`, search } }),
            list: {
              pathname: "/problems",
              search: search.startsWith("?set") ? search : "",
              scrollTop: 0,
            },
            roadmap: { id, scrollTop: 0, scrollLeft: 0 },
          }),
        );
        expect(found.address).toMatch(/^\/(problems|roadmap)/);
        const problem = /^\/problems\/([^/?]+)/.exec(found.address)?.[1];
        if (problem !== undefined) expect(["two-sum", "longest-substring"]).toContain(problem);
        const set = new URLSearchParams(found.address.split("?")[1] ?? "").get("set");
        if (set !== null) expect(set).toBe("blind-75");
      },
    ),
    { numRuns: 40 },
  );
});
