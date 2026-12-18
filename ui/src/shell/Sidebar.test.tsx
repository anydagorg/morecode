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

test("the learning path: eight topics with their dots and numbers, the current one marked, and See all", async () => {
  open("/today");
  const path = within(await screen.findByRole("region", { name: "Learning path" }));
  const topics = path.getAllByRole("listitem");
  expect(topics).toHaveLength(8);
  expect(topics[0]?.textContent).toBe("1. Arrays & Hashing");
  for (const topic of topics) {
    expect(
      within(topic).getByRole("img", { name: /^(Done|In progress|Not started)$/ }),
    ).toBeTruthy();
  }
  // One current topic, the first that is not done.
  const current = topics.findIndex((one) => one.querySelector("[data-current]"));
  expect(topics.filter((one) => one.querySelector("[data-current]"))).toHaveLength(1);
  for (const done of topics.slice(0, current)) {
    expect(within(done).getByRole("img").getAttribute("aria-label")).toBe("Done");
  }
  expect(
    within(topics[current] as HTMLElement)
      .getByRole("img")
      .getAttribute("aria-label"),
  ).not.toBe("Done");
  expect(topics[0]?.querySelector("a")?.getAttribute("href")).toBe(
    "/problems?topic=Arrays+%26+Hashing",
  );
  const all = path.getByRole("link", { name: /^See all \d+ topics$/ });
  expect(all.getAttribute("href")).toBe("/learn");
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

test("Settings opens the quick panel beside the sidebar, and All settings the dialog", async () => {
  open("/review");
  await screen.findByRole("heading", { level: 1, name: "Review" });
  await act(async () => fireEvent.click(sidebar().getByRole("button", { name: "Settings" })));
  const panel = await screen.findByRole("dialog", { name: /settings/i });
  expect(panel.style.left).not.toBe("");
  expect(panel.style.bottom).not.toBe("");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "All settings" })));
  expect(await screen.findByRole("dialog", { name: "Settings" })).toBeTruthy();
});
