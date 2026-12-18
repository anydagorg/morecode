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
  await screen.findByRole("heading", { level: 1, name: "Home" });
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
  expect(topics[2]?.querySelector("a")?.getAttribute("href")).toBe(
    "/problems?topic=Arrays+%26+Hashing",
  );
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
  await screen.findByRole("heading", { level: 1, name: "Home" });
  for (const name of ["Home", "Review", "Problems", "Learn"]) {
    expect(
      sidebar()
        .getByRole("link", { name: new RegExp(`^${name}`) })
        .getAttribute("title"),
    ).toBe(name);
  }
  expect(sidebar().getByRole("button", { name: "Search problems" }).getAttribute("title")).toBe(
    "Search problems",
  );
  expect(sidebar().getByRole("button", { name: "Settings" }).getAttribute("title")).toBe(
    "Settings",
  );
});

test("Settings opens the quick panel beside the sidebar, and All settings the page", async () => {
  open("/review");
  await screen.findByRole("heading", { level: 1, name: "Review" });
  await act(async () => fireEvent.click(sidebar().getByRole("button", { name: "Settings" })));
  const panel = await screen.findByRole("dialog", { name: /settings/i });
  expect(panel.style.left).not.toBe("");
  expect(panel.style.bottom).not.toBe("");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "All settings" })));
  expect(await screen.findByRole("heading", { level: 1, name: "Settings" })).toBeTruthy();
});
