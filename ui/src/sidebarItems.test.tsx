/*
 * Each item of the sidebar always opens its own screen (B1, C9; docs/architecture/ui.md, "The
 * sidebar" and "Problems"): a subject's row opens the tab last open in it, and Problems opens the
 * list as it was left, its set, filters and scroll kept, from every screen and from the bar of a
 * problem opened from nowhere, and does nothing on the list. The problem left half done is found without it (B2): the Open mark on the list, first
 * in Ctrl K, Continue on Today.
 */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import fc from "fast-check";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "./App";
import { createApi } from "./api/client";
import { createMockApi } from "./api/mock";
import { routes } from "./routes";
import { forgetPractice, practicePlace, rememberPractice } from "./screens/practice/place";
import {
  forgetOpened,
  isHalfDone,
  lastOpened,
  rememberOpened,
} from "./screens/problems/lastOpened";

type Mock = ReturnType<typeof createMockApi>;

function start(path: string, mock: Mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  const at = () => router.state.location.pathname + router.state.location.search;
  const go = (to: string) => act(async () => void (await router.navigate(to)));
  return { api, router, at, go, mock };
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const nav = () => within(screen.getByRole("navigation", { name: "Main" }));
/** The sidebar's items, by the screens each one is for: a subject's row has the tabs of its page. */
const ITEMS = [
  { name: /^Today$/, screens: ["/today"] },
  { name: /^Review/, screens: ["/review"] },
  { name: /^Algorithms$/, screens: ["/learn", "/problems"] },
] as const;
const item = (name: RegExp) => nav().getByRole<HTMLAnchorElement>("link", { name });
const algorithms = () => item(/^Algorithms$/);
const placeTab = (name: RegExp) => screen.getByRole<HTMLAnchorElement>("tab", { name });
const barUp = () =>
  within(screen.getByRole("banner")).getByRole<HTMLAnchorElement>("link", { name: "Problems" });
const onProblem = () => screen.findByRole("heading", { level: 1, hidden: true, name: /./ });
/** A screen is drawn: its title is there (a problem's is on a tab that may be hidden). */
const onScreen = () => screen.findAllByRole("heading", { level: 1, hidden: true });
const onList = () => screen.findByRole("table");
const LONGEST = "Longest Substring Without Repeating Characters";
const tableView = () => document.querySelector(".mc-table-view") as Element;
const scroll = (element: Element, top: number) =>
  act(async () => {
    element.scrollTop = top;
    fireEvent.scroll(element);
  });
/** A link's address as the memory router writes it: the path and the query. */
const href = (link: HTMLAnchorElement) => link.getAttribute("href") ?? "";

test("from Today, Review, a lesson and a problem, Algorithms opens the list as it was left, as its tab does from Learn", async () => {
  const list = "/problems?set=blind-75&difficulty=medium";
  const { at, go } = start(list);
  await screen.findByRole("link", { name: LONGEST });
  await scroll(tableView(), 36);
  await click(screen.getByRole("link", { name: LONGEST }));
  await onProblem();

  // A problem's bar: the list, not the problem's topic.
  expect(href(barUp())).toBe(list);
  await click(barUp());
  await screen.findByRole("link", { name: LONGEST });
  expect(at()).toBe(list);
  expect(tableView().scrollTop).toBe(36);

  for (const away of ["/today", "/review", "/learn/sliding-window", "/learn"]) {
    await go(`/problems/longest-substring?set=blind-75`);
    await onProblem();
    await go(away);
    await onScreen();
    // Never back to the problem, and never "Up to" anything.
    const way = away === "/learn" ? placeTab(/^Problems/) : algorithms();
    expect(href(way)).toBe(list);
    expect(algorithms().getAttribute("title")).toBe("Algorithms");
    await click(way);
    await screen.findByRole("link", { name: LONGEST });
    expect(at(), `from ${away}`).toBe(list);
    expect(tableView().scrollTop).toBe(36);
  }
});

test("on the list, Algorithms and Problems do nothing: the topic, the search and the scroll stay", async () => {
  const list = "/problems?set=blind-75&text=long&topic=Sliding+Window";
  const { router, at } = start(list);
  await screen.findByRole("link", { name: LONGEST });
  await scroll(tableView(), 12);
  const entries = router.state.historyAction;
  const key = router.state.location.key;
  expect(algorithms().getAttribute("aria-current")).toBe("page");
  await click(algorithms());
  await click(placeTab(/^Problems/));
  expect(at()).toBe(list);
  // No move at all, not even to the same address.
  expect(router.state.location.key).toBe(key);
  expect(router.state.historyAction).toBe(entries);
  expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("long");
  expect(tableView().scrollTop).toBe(12);
});

/*
 * Whatever was done before (lists left at any filters, problems opened from the list or from
 * elsewhere, any screen visited), each item of the sidebar leads to its own screen, and Algorithms to
 * the tab of it that was open last: the list as it was last left, or Learn.
 */
type Step =
  | { readonly kind: "list"; readonly query: string }
  | { readonly kind: "problem"; readonly slug: string; readonly from: string }
  | { readonly kind: "screen"; readonly path: string }
  | { readonly kind: "press"; readonly item: number };

const QUERIES = [
  "",
  "set=blind-75",
  "set=blind-75&topic=Sliding+Window",
  "difficulty=hard",
  "text=two&status=unsolved",
  "starred=true",
];
const SLUGS = ["two-sum", "longest-substring", "merge-k-sorted-lists"];
const FROMS = ["", "?set=", "?set=blind-75", "?from=review", "?from=wiki&page=sliding-window"];
const SCREENS = ["/today", "/review", "/learn", "/learn/sliding-window", "/settings"];

const step: fc.Arbitrary<Step> = fc.oneof(
  fc.constantFrom(...QUERIES).map((query) => ({ kind: "list" as const, query })),
  fc
    .tuple(fc.constantFrom(...SLUGS), fc.constantFrom(...FROMS))
    .map(([slug, from]) => ({ kind: "problem" as const, slug, from })),
  fc.constantFrom(...SCREENS).map((path) => ({ kind: "screen" as const, path })),
  fc.nat(ITEMS.length - 1).map((at) => ({ kind: "press" as const, item: at })),
);

test("a sidebar item never navigates anywhere but its own screen", async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 7 }), async (steps) => {
      // Each run is a first start: no place kept by the one before.
      localStorage.clear();
      const { at, go, router } = start("/today");
      await onScreen();
      /** The list's address as it was last left: where Problems leads. */
      let left = "/problems";
      /** The tab of Algorithms open last, where its row leads: Learn the first time. */
      let tab: "/learn" | "/problems" = "/learn";
      /** What the problem on screen was opened from: its bar's back is the list only with none. */
      let origin = "";
      const log: string[] = [];
      try {
        for (const one of steps) {
          log.push(JSON.stringify(one));
          if (one.kind === "list") {
            await go(`/problems${one.query ? `?${one.query}` : ""}`);
            await onList();
          } else if (one.kind === "problem") {
            await go(`/problems/${one.slug}${one.from}`);
            await onProblem();
            origin = one.from;
          } else if (one.kind === "screen") {
            await go(one.path);
            await onScreen();
          } else {
            // A problem has no sidebar: its bar's "‹ Problems" is the item there. Its back to where
            // the problem was opened from is #433's (`Origins.test.tsx`), not a sidebar item.
            const onAProblem = /^\/problems\/./.test(router.state.location.pathname);
            if (onAProblem && origin !== "") continue;
            const pressed = ITEMS[one.item];
            if (!pressed) throw new Error("no such item");
            const [only] = pressed.screens;
            const to = onAProblem ? "/problems" : only === "/learn" ? tab : only;
            await click(onAProblem ? barUp() : item(pressed.name));
            // The list says where it is once it is drawn.
            if (to === "/problems") await onList();
            else await onScreen();
            expect(router.state.location.pathname, log.join(" > ")).toBe(to);
            if (to === "/problems") expect(at(), log.join(" > ")).toBe(left);
          }
          const { pathname } = router.state.location;
          if (pathname === "/problems") left = at();
          if (pathname === "/problems" || pathname === "/learn") tab = pathname;
          // Wherever the app is, every item leads to its own screen, and Algorithms to its last tab.
          const onAProblem = /^\/problems\/./.test(router.state.location.pathname);
          if (onAProblem) {
            if (origin === "") expect(href(barUp()), log.join(" > ")).toBe(left);
          } else {
            for (const { name, screens } of ITEMS) {
              expect(screens, log.join(" > ")).toContain(href(item(name)).split("?")[0]);
            }
            expect(href(algorithms()), log.join(" > ")).toBe(tab === "/learn" ? tab : left);
          }
        }
      } finally {
        cleanup();
      }
    }),
    { numRuns: 15 },
  );
}, 120_000);

test("the problem left half done has the Open mark on the list, until it is solved", async () => {
  const mock = createMockApi();
  const { go } = start("/problems", mock);
  await onList();
  expect(screen.queryByText("Open")).toBeNull();
  await go("/problems/merge-k-sorted-lists");
  await onProblem();
  await click(barUp());
  await onList();
  const row = screen.getByRole("link", { name: "Merge k Sorted Lists" }).closest("tr");
  expect(within(row as HTMLElement).getByText("Open")).toBeTruthy();
  expect(row?.classList.contains("mc-row-open")).toBe(true);
  expect(screen.getAllByText("Open")).toHaveLength(1);

  // Opened, but solved: nothing is half done.
  const merge = mock.data.problems.find((one) => one.slug === "merge-k-sorted-lists");
  if (merge) merge.status = "solved";
  await go("/today");
  await go("/problems");
  await onList();
  expect(screen.queryByText("Open")).toBeNull();
});

test("a solved problem opened again is not half done", async () => {
  const { go } = start("/problems");
  await onList();
  await go("/problems/two-sum");
  await onProblem();
  await go("/problems");
  await onList();
  expect(screen.queryByText("Open")).toBeNull();
});

test("the memories are plain data to read, write and clear, and half done is not solved", () => {
  const { api } = start("/problems");
  expect(lastOpened(api)).toBeUndefined();
  const problem = { slug: "two-sum", pathname: "/problems/two-sum", search: "?set=x" };
  rememberOpened(api, problem);
  expect(lastOpened(api)).toEqual(problem);
  // What is kept can be written as JSON and read back unchanged.
  expect(JSON.parse(JSON.stringify(lastOpened(api)))).toEqual(problem);
  expect(isHalfDone(lastOpened(api), { slug: "two-sum", status: "attempted" })).toBe(true);
  expect(isHalfDone(lastOpened(api), { slug: "two-sum", status: "todo" })).toBe(true);
  expect(isHalfDone(lastOpened(api), { slug: "two-sum", status: "solved" })).toBe(false);
  expect(isHalfDone(lastOpened(api), { slug: "3sum", status: "todo" })).toBe(false);
  forgetOpened(api);
  expect(lastOpened(api)).toBeUndefined();
  expect(isHalfDone(undefined, { slug: "two-sum", status: "todo" })).toBe(false);

  const kept = { search: "?topic=Stack", list: { key: "topic=Stack", scrollTop: 3 } };
  rememberPractice(api, kept);
  expect(practicePlace(api)).toEqual(kept);
  // A part of it changes alone.
  rememberPractice(api, { list: { key: "topic=Stack", scrollTop: 6 } });
  expect(practicePlace(api).search).toBe(kept.search);
  forgetPractice(api);
  expect(practicePlace(api)).toEqual({ search: "", list: { key: "", scrollTop: 0 } });
});
