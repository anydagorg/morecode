import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
import { routes } from "../routes";
import { thousand } from "../test/problems";

type Mock = ReturnType<typeof createMockApi>;

const TWO = "Two Sum";
const LONGEST = "Longest Substring Without Repeating Characters";
const MERGE = "Merge k Sorted Lists";

function show(path: string, mock: Mock) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  return () => router.state.location.pathname + router.state.location.search;
}

async function open(path = "/problems", mock = createMockApi()) {
  const location = show(path, mock);
  await screen.findByRole("table");
  return { mock, location };
}

/** The page again from nothing, at the same address, against the same server. */
async function reload(path: string, mock: Mock) {
  cleanup();
  return open(path, mock);
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const button = (name: string) => screen.getByRole("button", { name });
const noButton = (name: string | RegExp) => screen.queryByRole("button", { name });
const setSelect = () => screen.getByRole<HTMLSelectElement>("combobox", { name: "Set" });
const chooseSet = (id: string) =>
  act(async () => fireEvent.change(setSelect(), { target: { value: id } }));
const titles = () =>
  Array.from(document.querySelectorAll(".mc-row .mc-title"), (link) => link.textContent);

test("the Set filter offers All and the packs' sets", async () => {
  await open("/problems");
  expect(
    Array.from(setSelect().querySelectorAll("option"), (one) => [one.value, one.textContent]),
  ).toEqual([
    ["", "All"],
    ["blind-75", "Blind 75"],
  ]);
  expect(setSelect().value).toBe("");
});

test("a picked set shows its problems in the path's order, and survives a reload", async () => {
  const mock = createMockApi();
  // The set lists the Linked List problem before the Sliding Window one; the path does not.
  const set = mock.data.sets[0];
  if (!set) throw new Error("The mock has no set");
  const { location } = await open("/problems", mock);
  await chooseSet("blind-75");
  await waitFor(() => expect(titles()).toEqual([TWO, LONGEST, MERGE]));
  expect(set.sections.flatMap((section) => section.problems)).toEqual([
    "two-sum",
    "merge-k-sorted-lists",
    "longest-substring",
  ]);
  expect(location()).toBe("/problems?set=blind-75");
  expect(setSelect().value).toBe("blind-75");
  // No section titles: the list is one list.
  expect(document.querySelector(".mc-section")).toBeNull();

  const again = await reload(location(), mock);
  await waitFor(() => expect(titles()).toEqual([TWO, LONGEST, MERGE]));
  expect(setSelect().value).toBe("blind-75");
  expect(again.location()).toBe("/problems?set=blind-75");
});

test("a set holds only its own problems", async () => {
  const mock = createMockApi();
  const set = mock.data.sets[0];
  if (!set) throw new Error("The mock has no set");
  set.sections = [{ title: null, problems: ["merge-k-sorted-lists", "two-sum"] }];
  await open("/problems?set=blind-75", mock);
  await waitFor(() => expect(titles()).toEqual([TWO, MERGE]));
  expect(screen.getByRole("status").textContent).toBe(
    "2 problems · 1 solved · by topic, easiest first",
  );
});

test("the other filters apply inside a set, and clearing them clears the set too", async () => {
  const { location } = await open("/problems?set=blind-75&status=unsolved");
  await waitFor(() => expect(titles()).toEqual([LONGEST, MERGE]));
  expect(screen.getByText("2 of 3 problems · 1 solved · by topic, easiest first")).toBeTruthy();

  await act(async () =>
    fireEvent.change(screen.getByRole("combobox", { name: "Difficulty" }), {
      target: { value: "easy" },
    }),
  );
  expect(titles()).toEqual([]);
  await click(button("Clear filters"));
  expect(titles()).toEqual([TWO, LONGEST, MERGE]);
  expect(location()).toBe("/problems");
  expect(setSelect().value).toBe("");
});

test("the arrows go down a set", async () => {
  await open("/problems?set=blind-75");
  await waitFor(() => expect(titles()).toHaveLength(3));
  const press = (key: string) =>
    act(async () => fireEvent.keyDown(document.activeElement ?? document.body, { key }));
  await press("ArrowDown");
  await press("ArrowDown");
  expect(document.activeElement?.textContent).toBe(LONGEST);
});

test("a pack's set offers no edit controls", async () => {
  await open("/problems?set=blind-75");
  await waitFor(() => expect(titles()).toHaveLength(3));
  expect(noButton("Rename")).toBeNull();
  expect(noButton("Delete")).toBeNull();
  expect(noButton(/^Move /)).toBeNull();
  expect(noButton("Save")).toBeNull();
  expect(noButton(/Save .* to a problem set/)).toBeNull();
  expect(screen.queryByRole("menu")).toBeNull();
  for (const one of document.querySelectorAll(".mc-row")) {
    expect(one.getAttribute("draggable")).toBeNull();
  }
});

test("a long set draws only the rows in view", async () => {
  const mock = createMockApi();
  mock.data.problems = thousand().slice(0, 100);
  mock.data.sets.push({
    id: "big",
    pack: "starter",
    title: "Big set",
    description: "",
    sections: [{ title: null, problems: mock.data.problems.map((problem) => problem.slug) }],
  });
  await open("/problems?set=big", mock);
  await waitFor(() => expect(titles().length).toBeGreaterThan(0));
  const press = (key: string) =>
    act(async () => fireEvent.keyDown(document.activeElement ?? document.body, { key }));
  const focused = () => document.activeElement?.getAttribute("href");
  for (let i = 0; i < 40; i += 1) await press("ArrowDown");
  expect(focused()).toBe("/problems/problem-39?set=big");
  expect(document.querySelectorAll(".mc-row").length).toBeLessThan(60);
}, 20_000);

test("a set that is not there says so and offers all problems", async () => {
  const location = show("/problems?set=ghost", createMockApi());
  expect((await screen.findByRole("alert")).textContent).toContain("there is no set `ghost`");
  await click(button("Show all problems"));
  expect(titles()).toHaveLength(3);
  expect(location()).toBe("/problems");
});

test("no text a user can read calls a problem set a list", async () => {
  const mock = createMockApi();
  mock.data.sets.push({
    id: "quiet",
    pack: "starter",
    title: "Quiet",
    description: "",
    sections: [{ title: "Arrays & Hashing", problems: ["two-sum"] }],
  });
  await open("/problems?set=quiet", mock);
  await waitFor(() => expect(titles()).toEqual([TWO]));
  const noList = (root: ParentNode) => {
    expect(root.textContent ?? "").not.toMatch(/\blists?\b/i);
  };
  const attrs = () => {
    for (const element of document.querySelectorAll("[aria-label], [title], [placeholder]")) {
      for (const attr of ["aria-label", "title", "placeholder"]) {
        const value = element.getAttribute(attr);
        if (value) expect(value, `${attr} of ${element.tagName}`).not.toMatch(/\blists?\b/i);
      }
    }
  };
  noList(document.querySelector(".mc-filters") ?? document.body);
  attrs();

  await click(screen.getByRole("link", { name: TWO }));
  await screen.findByRole("heading", { level: 1, name: TWO });
  noList(document.body);
  attrs();
});
