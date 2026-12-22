import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
import { mockReview } from "../api/mockReviews";
import { routes } from "../routes";

type Mock = ReturnType<typeof createMockApi>;

afterEach(() => localStorage.clear());

function open(path: string, mock: Mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  return { mock, router };
}

const sidebar = () => within(screen.getByRole("navigation", { name: "Main" }));
const review = () => sidebar().getByRole("link", { name: /^Review/ });

test("Review has the number due today on a badge, and none at 0", async () => {
  const mock = createMockApi();
  mock.data.reviews.clear();
  open("/today", mock);
  await screen.findByRole("heading", { level: 1, name: "Today" });
  await act(async () => {});
  expect(review().querySelector(".mc-side-badge")).toBeNull();
  expect(review().textContent).toBe("Review");
});

test("the badge counts what is due, and is read again on a move", async () => {
  const mock = createMockApi();
  mock.data.reviews.clear();
  for (const problem of mock.data.problems.slice(0, 2)) {
    problem.status = "solved";
    mock.data.reviews.set(problem.slug, mockReview(0));
  }
  const { router } = open("/today", mock);
  await waitFor(() =>
    expect(review().querySelector(".mc-side-badge")?.textContent).toBe("2 due today"),
  );
  expect(review().textContent).toBe("Review2 due today");
  const [first] = mock.data.problems;
  if (first) mock.data.reviews.delete(first.slug);
  await act(() => router.navigate("/review"));
  await waitFor(() =>
    expect(review().querySelector(".mc-side-badge")?.textContent).toBe("1 due today"),
  );
});

test("every item has its name as its tooltip, for the rail of icons", async () => {
  open("/today");
  await screen.findByRole("heading", { level: 1, name: "Today" });
  // The first place says Today, as its screen's title does; no item says Home.
  expect(sidebar().queryByRole("link", { name: /^Home/ })).toBeNull();
  for (const name of ["Today", "Review", "Algorithms", "Settings"]) {
    expect(
      sidebar()
        .getByRole("link", { name: new RegExp(`^${name}`) })
        .getAttribute("title"),
    ).toBe(name);
  }
  expect(sidebar().getByRole("button", { name: "Search" }).getAttribute("title")).toBe("Search");
});

test("the brand is the mark alone, with no tile, and goes to Today", async () => {
  const { router } = open("/review");
  await screen.findByRole("heading", { level: 1, name: "Review" });
  const brand = sidebar().getByRole("link", { name: "MoreCode" });
  expect(brand.querySelector(".mc-brand-tile")).toBeNull();
  // The mark is a child of the link itself, not of a tile around it.
  expect(brand.querySelector(":scope > svg.mc-mark .mc-mark-dot")).not.toBeNull();
  await act(async () => fireEvent.click(brand));
  await waitFor(() => expect(router.state.location.pathname).toBe("/today"));
});

test("Settings is a link to the page, lit there, and opens no panel", async () => {
  const { router } = open("/review");
  await screen.findByRole("heading", { level: 1, name: "Review" });
  const settings = sidebar().getByRole("link", { name: "Settings" });
  expect(settings.getAttribute("aria-current")).toBeNull();
  await act(async () => fireEvent.click(settings));
  expect(await screen.findByRole("heading", { level: 1, name: "Settings" })).toBeTruthy();
  expect(router.state.location.pathname).toBe("/settings");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(sidebar().getByRole("link", { name: "Settings" }).getAttribute("aria-current")).toBe(
    "page",
  );
  // Nothing else is lit with it.
  expect(
    sidebar()
      .getByRole("link", { name: /^Review/ })
      .getAttribute("aria-current"),
  ).toBeNull();
});

const PLACES = ["Today", "Review", "Algorithms", "Settings"];

/** Every link of the sidebar but the brand's, in the order Tab reaches them. */
const links = () =>
  sidebar()
    .getAllByRole("link")
    .filter((one) => !one.classList.contains("mc-brand"));
const lit = () => links().filter((one) => one.getAttribute("aria-current"));

test("on a lesson, and on each of its parts, its subject is the only lit item", async () => {
  for (const [path, title] of [
    ["/learn/two-pointers", /Two Pointers/],
    ["/learn/sliding-window/fixed-window", /Fixed window/],
  ] as const) {
    open(path);
    await screen.findByRole("heading", { level: 1, name: title });
    expect(lit().map((one) => one.textContent)).toEqual(["Algorithms"]);
    expect(lit()[0]?.getAttribute("aria-current")).toBe("page");
    cleanup();
  }
});

test("the sidebar names places and lists no topic, on every screen, and lights at most one item", async () => {
  const addresses = [
    ["/today", "Today"],
    ["/review", "Review"],
    ["/problems", "Algorithms"],
    ["/learn", "Algorithms"],
    ["/learn/arrays-and-hashing", "Algorithms"],
    ["/wiki/interview-day", "Algorithms"],
    ["/settings", "Settings"],
  ] as const;
  for (const [path, place] of addresses) {
    open(path);
    await screen.findByRole("navigation", { name: "Main" });
    await act(async () => {});
    // The places only, in order; no "Learning path", no "See all", no link to a lesson.
    expect(links().map((one) => one.getAttribute("title"))).toEqual(PLACES);
    expect(sidebar().queryByRole("region")).toBeNull();
    expect(sidebar().queryByRole("heading")).toBeNull();
    expect(sidebar().queryByRole("list")).toBeNull();
    expect(sidebar().queryByText(/Learning path|See all/)).toBeNull();
    expect(links().filter((one) => /^\/learn\/./.test(one.getAttribute("href") ?? ""))).toEqual([]);
    expect(sidebar().queryByRole("img")).toBeNull();
    // One item at most is lit, and it is the place the address belongs to.
    expect(lit().map((one) => one.getAttribute("title"))).toEqual([place]);
    cleanup();
  }
});

test("the sidebar asks for the reviews for its badge and no longer for the path", async () => {
  const mock = createMockApi();
  open("/review", mock);
  await screen.findByRole("heading", { level: 1, name: "Review" });
  await act(async () => {});
  expect(mock.requests).toContain("GET /api/reviews");
  expect(mock.requests).not.toContain("GET /api/path");
});
