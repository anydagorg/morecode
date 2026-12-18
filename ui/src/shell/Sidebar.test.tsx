import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

test("the learning path: eight topics with their dots and numbers, the server's current one marked, and See all", async () => {
  open("/today");
  const path = within(await screen.findByRole("region", { name: "Learning path" }));
  const topics = path.getAllByRole("listitem");
  expect(topics).toHaveLength(8);
  // The path's order (`GET /api/path`): two lessons with no problem come first.
  expect(topics.map((one) => one.textContent)).toEqual([
    "1. Big-O",
    "2. Python for interviews",
    "3. Arrays & Hashing",
    "4. Two Pointers",
    "5. Sliding Window",
    "6. Stack",
    "7. Binary Search",
    "8. Linked List",
  ]);
  for (const topic of topics) {
    expect(
      within(topic).getByRole("img", { name: /^(Done|In progress|Not started)$/ }),
    ).toBeTruthy();
  }
  // One current topic, the server's: the first in progress, two topics after the window's start.
  const current = topics.filter((one) => one.querySelector("[data-current]"));
  expect(current.map((one) => one.textContent)).toEqual(["3. Arrays & Hashing"]);
  expect(
    within(current[0] as HTMLElement)
      .getByRole("img")
      .getAttribute("aria-label"),
  ).toBe("In progress");
  expect(topics[2]?.querySelector("a")?.getAttribute("href")).toBe("/learn/arrays-and-hashing");
  const all = path.getByRole("link", { name: /^See all \d+ topics$/ });
  expect(all.textContent).toBe("See all 20 topics");
  expect(all.getAttribute("href")).toBe("/learn");
});

test("a lesson read makes its topic done, and the path moves on past it", async () => {
  const { router, mock } = open("/today");
  await screen.findByRole("region", { name: "Learning path" });
  // Arrays & Hashing's only problem is solved; its lesson read, it is done.
  for (const page of mock.data.wiki) {
    if (page.topics[0] === "Arrays & Hashing") page.read_at = 1;
  }
  for (const problem of mock.data.problems) {
    if (problem.topics[0] === "Arrays & Hashing") problem.status = "solved";
  }
  await act(() => router.navigate("/review"));
  const path = within(screen.getByRole("region", { name: "Learning path" }));
  await waitFor(() =>
    expect(path.getByText("3. Arrays & Hashing").closest("a")?.hasAttribute("data-current")).toBe(
      false,
    ),
  );
  const done = path.getByText("3. Arrays & Hashing").closest("li") as HTMLElement;
  expect(within(done).getByRole("img").getAttribute("aria-label")).toBe("Done");
  expect(
    path.getAllByRole("listitem").find((one) => one.querySelector("[data-current]"))?.textContent,
  ).toBe("5. Sliding Window");
});

test("every item has its name as its tooltip, for the rail of icons", async () => {
  open("/today");
  await screen.findByRole("heading", { level: 1, name: "Today" });
  // The first place says Today, as its screen's title does; no item says Home.
  expect(sidebar().queryByRole("link", { name: /^Home/ })).toBeNull();
  for (const name of ["Today", "Review", "Problems", "Learn", "Settings"]) {
    expect(
      sidebar()
        .getByRole("link", { name: new RegExp(`^${name}`) })
        .getAttribute("title"),
    ).toBe(name);
  }
  expect(sidebar().getByRole("button", { name: "Search problems" }).getAttribute("title")).toBe(
    "Search problems",
  );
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

test("on a lesson only the open topic is lit; the current one keeps its bold", async () => {
  open("/learn/two-pointers");
  await screen.findByRole("heading", { level: 1, name: /Two Pointers/ });
  const path = within(await screen.findByRole("region", { name: "Learning path" }));
  const lit = path
    .getAllByRole("link")
    .filter((one) => one.getAttribute("aria-current") === "true");
  expect(lit.map((one) => one.textContent)).toEqual(["4. Two Pointers"]);
  // The path's current topic is another one: it has its mark, and is not the lit one.
  const current = path.getByText("3. Arrays & Hashing").closest("a");
  expect(current?.hasAttribute("data-current")).toBe(true);
  expect(current?.hasAttribute("aria-current")).toBe(false);
});
