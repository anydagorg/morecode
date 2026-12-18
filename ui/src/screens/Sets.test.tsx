import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
const picker = () => screen.getByRole("button", { name: /^Problem set: / });
const openPicker = () => click(picker());
const menu = () => screen.getByRole("menu", { name: "Problem set" });
const option = (name: string | RegExp) => within(menu()).getByRole("menuitemradio", { name });
const chooseSet = async (name: string | RegExp) => {
  await openPicker();
  await click(option(name));
};
const titles = () =>
  Array.from(document.querySelectorAll(".mc-row .mc-title"), (link) => link.textContent);
/** Section titles and problems, as they are drawn. */
const lines = () =>
  Array.from(
    document.querySelectorAll(".mc-row .mc-title, .mc-section th"),
    (cell) => cell.textContent,
  );

test("the picker's menu offers all problems and the packs' sets with progress", async () => {
  await open("/problems");
  expect(picker().textContent).toBe("All problems");
  await openPicker();
  expect(
    within(menu())
      .getAllByRole("menuitemradio")
      .map((item) => item.getAttribute("aria-label")),
  ).toEqual(["All problems", "Blind 75, 1 of 3"]);
  expect(within(menu()).getByRole("group", { name: "Built in" })).toBeTruthy();
  expect(within(menu()).queryByRole("group", { name: "Yours" })).toBeNull();
  expect(within(menu()).queryByRole("menuitem", { name: "New problem set" })).toBeNull();
  await act(async () => fireEvent.keyDown(option(/^Blind 75/), { key: "Escape" }));
  expect(screen.queryByRole("menu")).toBeNull();
  expect(document.activeElement).toBe(picker());
});

test("a picked set shows its order, sections and progress, and survives a reload", async () => {
  const { mock, location } = await open();
  await chooseSet(/^Blind 75/);
  const expected = ["Arrays & Hashing", TWO, "Linked List", MERGE, "Sliding Window", LONGEST];
  await waitFor(() => expect(lines()).toEqual(expected));
  const summary = screen.getByRole("region", { name: "Blind 75" });
  for (const text of ["1 of 3 solved", "Easy 1 of 1", "Medium 0 of 1", "Hard 0 of 1"]) {
    expect(within(summary).getByText(text)).toBeTruthy();
  }
  expect(location()).toBe("/problems?set=blind-75");
  expect(picker().textContent).toBe("Blind 75");

  await reload(location(), mock);
  await waitFor(() => expect(lines()).toEqual(expected));
  expect(picker().textContent).toBe("Blind 75");
});

test("the other filters apply inside a set, and clearing them keeps it", async () => {
  const { location } = await open("/problems?set=blind-75&status=todo");
  await waitFor(() => expect(lines()).toEqual(["Linked List", MERGE]));
  expect(screen.getByText("1 of 3 problems")).toBeTruthy();
  // The progress is the set's, whatever is filtered.
  expect(screen.getByText("1 of 3 solved")).toBeTruthy();

  await click(button("Easy"));
  expect(titles()).toEqual([]);
  await click(button("Clear filters"));
  expect(titles()).toEqual([TWO, MERGE, LONGEST]);
  expect(location()).toBe("/problems?set=blind-75");
});

test("the arrows go down a set past its section titles", async () => {
  await open("/problems?set=blind-75");
  await screen.findByRole("region", { name: "Blind 75" });
  const press = (key: string) =>
    act(async () => fireEvent.keyDown(document.activeElement ?? document.body, { key }));
  await press("ArrowDown");
  await press("ArrowDown");
  expect(document.activeElement?.textContent).toBe(MERGE);
});

test("a pack's set offers no edit controls", async () => {
  await open("/problems?set=blind-75");
  await screen.findByRole("region", { name: "Blind 75" });
  expect(noButton("Rename")).toBeNull();
  expect(noButton("Delete")).toBeNull();
  expect(noButton(/^Move /)).toBeNull();
  expect(noButton("Save")).toBeNull();
  expect(noButton(/Save .* to a problem set/)).toBeNull();
  for (const one of document.querySelectorAll(".mc-row")) {
    expect(one.getAttribute("draggable")).toBeNull();
  }
});

test("a long list draws only the rows in view", async () => {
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
  await screen.findByRole("region", { name: "Big set" });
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

test("the menu opens on the picked set and moves with the keyboard; the table's keys are off while it is open", async () => {
  const { location } = await open("/problems?set=blind-75");
  await screen.findByRole("region", { name: "Blind 75" });
  const trigger = picker();
  expect(trigger.textContent).toBe("Blind 75");
  const press = (key: string, on: Element = document.activeElement as Element) =>
    act(async () => void fireEvent.keyDown(on, { key }));

  trigger.focus();
  await press("Enter", trigger);
  expect(menu()).toBeTruthy();
  expect(document.activeElement).toBe(option(/^Blind 75/));
  expect(option(/^Blind 75/).getAttribute("aria-checked")).toBe("true");

  await press("ArrowDown");
  expect(document.activeElement).toBe(option("All problems"));
  await press("ArrowUp");
  expect(document.activeElement).toBe(option(/^Blind 75/));
  await press("End");
  expect(document.activeElement).toBe(option(/^Blind 75/));
  await press("Home");
  expect(document.activeElement).toBe(option("All problems"));
  await press("b");
  expect(document.activeElement).toBe(option(/^Blind 75/));
  await press("a");
  expect(document.activeElement).toBe(option("All problems"));

  // The table's keys do nothing while the menu is open.
  await press("/");
  expect(document.activeElement).toBe(option("All problems"));
  expect(document.activeElement).not.toBe(
    screen.getByRole("searchbox", { name: "Search problems" }),
  );
  await press("ArrowDown");
  expect(document.activeElement).toBe(option(/^Blind 75/));

  await press("Escape");
  expect(screen.queryByRole("menu")).toBeNull();
  expect(document.activeElement).toBe(trigger);

  // Space and Down open it on the picked set too.
  for (const key of [" ", "ArrowDown"]) {
    await press(key, trigger);
    expect(document.activeElement).toBe(option(/^Blind 75/));
    await press("Escape");
    expect(document.activeElement).toBe(trigger);
  }

  await press("ArrowDown", trigger);
  await press("ArrowDown");
  expect(document.activeElement).toBe(option("All problems"));
  await press("Enter");
  expect(screen.queryByRole("menu")).toBeNull();
  expect(location()).toBe("/problems");
  expect(document.activeElement).toBe(trigger);
  expect(trigger.textContent).toBe("All problems");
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
  await screen.findByRole("region", { name: "Quiet" });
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
  noList(document.body);
  attrs();

  await openPicker();
  noList(menu());
  attrs();
  await act(async () => void fireEvent.keyDown(option(/^Blind 75/), { key: "Escape" }));

  await click(screen.getByRole("link", { name: TWO }));
  await screen.findByRole("heading", { level: 1, name: TWO });
  noList(document.body);
  attrs();
});
