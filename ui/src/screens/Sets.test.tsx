import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, type MockSet, refuse } from "../api/mock";
import { routes } from "../routes";
import { thousand } from "../test/problems";

type Mock = ReturnType<typeof createMockApi>;

const TWO = "Two Sum";
const LONGEST = "Longest Substring Without Repeating Characters";
const MERGE = "Merge k Sorted Lists";

const SLUGS = ["two-sum", "longest-substring", "merge-k-sorted-lists"];

function show(path: string, mock: Mock) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  return () => router.state.location.pathname + router.state.location.search;
}

async function open(path = "/practice", mock = createMockApi()) {
  const location = show(path, mock);
  await screen.findByRole("table");
  return { mock, location };
}

/** The page again from nothing, at the same address, against the same server. */
async function reload(path: string, mock: Mock) {
  cleanup();
  return open(path, mock);
}

const mine = (problems: string[], id = "my-9", title = "Friday"): MockSet => ({
  id,
  pack: null,
  title,
  description: "",
  sections: [{ title: null, problems }],
});

/** A mock server that already has a list of the user's. */
function withList(problems = [...SLUGS]) {
  const mock = createMockApi();
  mock.data.sets.push(mine(problems));
  return mock;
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
const title = (name: string) => screen.getByRole("link", { name });
const row = (name: string) => title(name).closest("tr") as HTMLElement;
const held = (mock: Mock, id = "my-9") =>
  mock.data.sets.find((set) => set.id === id)?.sections[0]?.problems;
const name = (value: string) =>
  act(async () =>
    fireEvent.change(screen.getByRole("textbox", { name: "Problem set name" }), {
      target: { value },
    }),
  );
const dialog = () => screen.getByRole("dialog");
const box = (list: string) =>
  within(dialog()).getByRole<HTMLInputElement>("checkbox", { name: list });

test("the picker's menu offers all problems, the built-in sets, then yours with progress", async () => {
  await open("/practice", withList());
  expect(picker().textContent).toBe("All problems");
  await openPicker();
  expect(
    within(menu())
      .getAllByRole("menuitemradio")
      .map((item) => item.getAttribute("aria-label")),
  ).toEqual(["All problems", "Blind 75, 1 of 3", "Friday, 1 of 3"]);
  expect(within(menu()).getByRole("group", { name: "Built in" })).toBeTruthy();
  expect(within(menu()).getByRole("group", { name: "Yours" })).toBeTruthy();
  expect(within(menu()).getByRole("menuitem", { name: "New problem set" })).toBeTruthy();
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
  expect(location()).toBe("/practice?set=blind-75");
  expect(picker().textContent).toBe("Blind 75");

  await reload(location(), mock);
  await waitFor(() => expect(lines()).toEqual(expected));
  expect(picker().textContent).toBe("Blind 75");
});

test("the other filters apply inside a set, and clearing them keeps it", async () => {
  const { location } = await open("/practice?set=blind-75&status=todo");
  await waitFor(() => expect(lines()).toEqual(["Linked List", MERGE]));
  expect(screen.getByText("1 of 3 problems")).toBeTruthy();
  // The progress is the set's, whatever is filtered.
  expect(screen.getByText("1 of 3 solved")).toBeTruthy();

  await click(button("Easy"));
  expect(titles()).toEqual([]);
  await click(button("Clear filters"));
  expect(titles()).toEqual([TWO, MERGE, LONGEST]);
  expect(location()).toBe("/practice?set=blind-75");
});

test("the arrows go down a set past its section titles", async () => {
  await open("/practice?set=blind-75");
  await screen.findByRole("region", { name: "Blind 75" });
  const press = (key: string) =>
    act(async () => fireEvent.keyDown(document.activeElement ?? document.body, { key }));
  await press("ArrowDown");
  await press("ArrowDown");
  expect(document.activeElement?.textContent).toBe(MERGE);
});

test("a bundled set offers no edit controls", async () => {
  await open("/practice?set=blind-75");
  await screen.findByRole("region", { name: "Blind 75" });
  expect(noButton("Rename")).toBeNull();
  expect(noButton("Delete")).toBeNull();
  expect(noButton(/^Move /)).toBeNull();
  for (const one of document.querySelectorAll(".mc-row")) {
    expect(one.getAttribute("draggable")).toBe("false");
  }
  // Its problems can still go into a list of yours.
  expect(button(`Save ${TWO} to a problem set`)).toBeTruthy();
});

test("reorders a list by keyboard, keeping the focus, and the order survives a reload", async () => {
  const { mock } = await open("/practice?set=my-9", withList());
  await waitFor(() => expect(titles()).toEqual([TWO, LONGEST, MERGE]));

  title(TWO).focus();
  const alt = (key: string) =>
    act(async () => fireEvent.keyDown(document.activeElement as Element, { key, altKey: true }));
  await alt("ArrowDown");
  expect(titles()).toEqual([LONGEST, TWO, MERGE]);
  expect(document.activeElement).toBe(title(TWO));
  await alt("ArrowDown");
  expect(titles()).toEqual([LONGEST, MERGE, TWO]);
  // At the end there is nowhere further to go.
  await alt("ArrowDown");
  expect(titles()).toEqual([LONGEST, MERGE, TWO]);

  // The buttons do the same, and one that has reached the end keeps the focus.
  const up = button(`Move ${MERGE} up`);
  up.focus();
  await click(up);
  expect(titles()).toEqual([MERGE, LONGEST, TWO]);
  expect(document.activeElement).toBe(button(`Move ${MERGE} up`));
  expect(up.getAttribute("aria-disabled")).toBe("true");

  const order = ["merge-k-sorted-lists", "longest-substring", "two-sum"];
  await waitFor(() => expect(held(mock)).toEqual(order));
  await reload("/practice?set=my-9", mock);
  await waitFor(() => expect(titles()).toEqual([MERGE, LONGEST, TWO]));
});

test("a move in a filtered list goes past the next problem shown", async () => {
  const mock = withList();
  await open("/practice?set=my-9&difficulty=easy&difficulty=hard", mock);
  await waitFor(() => expect(titles()).toEqual([TWO, MERGE]));
  await click(button(`Move ${TWO} down`));
  expect(titles()).toEqual([MERGE, TWO]);
  await waitFor(() =>
    expect(held(mock)).toEqual(["longest-substring", "merge-k-sorted-lists", "two-sum"]),
  );
});

test("reorders a list by dragging, and takes nothing else dropped on it", async () => {
  const mock = withList();
  await open("/practice?set=my-9", mock);
  await waitFor(() => expect(titles()).toEqual([TWO, LONGEST, MERGE]));
  const carried = new Map<string, string>();
  const dataTransfer = {
    setData: (type: string, value: string) => carried.set(type, value),
    getData: (type: string) => carried.get(type) ?? "",
    get types() {
      return [...carried.keys()];
    },
  };

  // Text dragged from elsewhere is not a row: the drag is not taken.
  expect(fireEvent.dragOver(row(TWO), { dataTransfer })).toBe(true);

  await act(async () => fireEvent.dragStart(row(MERGE), { dataTransfer }));
  await act(async () => fireEvent.dragOver(row(TWO), { dataTransfer }));
  expect(row(TWO).classList.contains("mc-drop-above")).toBe(true);
  await act(async () => fireEvent.drop(row(TWO), { dataTransfer }));
  expect(titles()).toEqual([MERGE, TWO, LONGEST]);
  expect(document.querySelector(".mc-drop-above, .mc-drop-below")).toBeNull();
  await waitFor(() =>
    expect(held(mock)).toEqual(["merge-k-sorted-lists", "two-sum", "longest-substring"]),
  );
});

test("a long list draws only the rows in view, and a moved row stays drawn and focused", async () => {
  const mock = createMockApi();
  mock.data.problems = thousand().slice(0, 100);
  mock.data.sets.push(mine(mock.data.problems.map((problem) => problem.slug)));
  await open("/practice?set=my-9", mock);
  await screen.findByRole("region", { name: "Friday" });
  const press = (key: string, altKey = false) =>
    act(async () => fireEvent.keyDown(document.activeElement ?? document.body, { key, altKey }));
  const focused = () => document.activeElement?.getAttribute("href");
  for (let i = 0; i < 40; i += 1) await press("ArrowDown");
  expect(focused()).toBe("/practice/problem-39?set=my-9");
  for (let i = 0; i < 15; i += 1) await press("ArrowDown", true);
  expect(focused()).toBe("/practice/problem-39?set=my-9");
  expect(document.querySelectorAll(".mc-row").length).toBeLessThan(60);
  await waitFor(() => expect(held(mock)?.indexOf("problem-39")).toBe(54));
}, 20_000);

test("goes back to the server's order when it refuses a move", async () => {
  const mock = withList();
  mock.on("PATCH /api/sets/{id}/problems/{slug}", () =>
    refuse(500, "internal_error", "the disk is full"),
  );
  await open("/practice?set=my-9", mock);
  await waitFor(() => expect(titles()).toEqual([TWO, LONGEST, MERGE]));
  await click(button(`Move ${TWO} down`));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Could not move the problem: the disk is full",
  );
  await waitFor(() => expect(titles()).toEqual([TWO, LONGEST, MERGE]));
});

test("makes a set, renames it, and deletes it only when asked twice", async () => {
  const { mock, location } = await open();
  await openPicker();
  await click(within(menu()).getByRole("menuitem", { name: "New problem set" }));
  expect(within(menu()).getByRole("textbox", { name: "Problem set name" })).toBeTruthy();
  // None of yours yet, so no empty group; and Tab goes through the form without closing the menu.
  expect(within(menu()).queryByText("Yours")).toBeNull();
  const left = await act(async () => fireEvent.keyDown(button("Create"), { key: "Tab" }));
  expect(left).toBe(true);
  expect(menu()).toBeTruthy();
  await name("  Redo on Friday ");
  await click(button("Create"));
  await screen.findByRole("region", { name: "Redo on Friday" });
  expect(location()).toBe("/practice?set=my-1");
  expect(screen.getByText(/This set is empty/)).toBeTruthy();
  expect(document.activeElement).toBe(picker());
  expect(picker().textContent).toBe("Redo on Friday");

  await click(button("Rename"));
  await name("Got wrong twice");
  await click(button("Save"));
  await screen.findByRole("region", { name: "Got wrong twice" });
  await waitFor(() => {
    expect(picker().textContent).toBe("Got wrong twice");
  });
  expect(document.activeElement).toBe(button("Rename"));
  await openPicker();
  expect(option(/^Got wrong twice/)).toBeTruthy();
  await act(async () => fireEvent.keyDown(option(/^Got wrong twice/), { key: "Escape" }));
  expect(document.activeElement).toBe(picker());

  await click(button("Delete"));
  expect(document.activeElement).toBe(button("Cancel"));
  await click(button("Cancel"));
  expect(document.activeElement).toBe(button("Delete"));
  expect(mock.data.sets).toHaveLength(2);

  await click(button("Delete"));
  await click(button("Delete set"));
  await waitFor(() => expect(location()).toBe("/practice"));
  expect(mock.data.sets.map((set) => set.id)).toEqual(["blind-75"]);
  await openPicker();
  expect(within(menu()).queryByRole("menuitemradio", { name: /Got wrong twice/ })).toBeNull();
  expect(titles()).toHaveLength(3);
});

test("Escape leaves the name as it was", async () => {
  const mock = withList();
  await open("/practice?set=my-9", mock);
  await screen.findByRole("region", { name: "Friday" });
  await click(button("Rename"));
  await name("Monday");
  await act(async () =>
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Problem set name" }), { key: "Escape" }),
  );
  expect(screen.queryByRole("textbox", { name: "Problem set name" })).toBeNull();
  expect(mock.data.sets[1]?.title).toBe("Friday");
});

test("lists what no pack has now, to take out", async () => {
  const mock = withList(["two-sum", "gone-problem"]);
  await open("/practice?set=my-9", mock);
  await click(await screen.findByRole("button", { name: "Remove gone-problem from the set" }));
  await waitFor(() => expect(held(mock)).toEqual(["two-sum"]));
  await waitFor(() => expect(screen.queryByText("gone-problem")).toBeNull());
});

test("a set that is not there says so and offers all problems", async () => {
  const location = show("/practice?set=my-404", createMockApi());
  expect((await screen.findByRole("alert")).textContent).toContain("there is no set `my-404`");
  await click(button("Show all problems"));
  expect(titles()).toHaveLength(3);
  expect(location()).toBe("/practice");
});

test("a row puts its problem into lists and takes it out", async () => {
  const mock = withList(["two-sum"]);
  await open("/practice?set=my-9", mock);
  await waitFor(() => expect(titles()).toEqual([TWO]));
  const opener = button(`Save ${TWO} to a problem set`);
  opener.focus();
  await click(opener);
  await waitFor(() => expect(box("Friday").checked).toBe(true));
  // The focus is inside, and the list's keys leave it there.
  expect(document.activeElement).toBe(box("Friday"));
  await act(async () => fireEvent.keyDown(box("Friday"), { key: "ArrowDown" }));
  expect(document.activeElement).toBe(box("Friday"));

  await click(box("Friday"));
  await waitFor(() => expect(held(mock)).toEqual([]));
  await waitFor(() => expect(titles()).toEqual([]));

  await click(box("Friday"));
  await waitFor(() => expect(titles()).toEqual([TWO]));

  await act(async () => fireEvent.keyDown(box("Friday"), { key: "Escape" }));
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("the popover closes at a click elsewhere, and at Tab past its end", async () => {
  await open();
  const opener = button(`Save ${TWO} to a problem set`);
  await click(opener);
  await act(async () => fireEvent.pointerDown(document.body));
  expect(screen.queryByRole("dialog")).toBeNull();

  await click(opener);
  const create = await within(dialog()).findByRole("button", { name: "New problem set" });
  await act(async () => fireEvent.keyDown(create, { key: "Tab" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(opener);
});

test("takes a refused tick back and says why", async () => {
  const mock = withList([]);
  mock.on("PUT /api/sets/{id}/problems/{slug}", () =>
    refuse(500, "internal_error", "the disk is full"),
  );
  await open("/practice", mock);
  await click(button(`Save ${TWO} to a problem set`));
  await click(await screen.findByRole("checkbox", { name: "Friday" }));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Could not add it to Friday: the disk is full",
  );
  expect(box("Friday").checked).toBe(false);
});

test("from a problem, one added to a new list is in that list", async () => {
  const mock = createMockApi();
  show("/practice/longest-substring", mock);
  await click(await screen.findByRole("button", { name: "Save to a problem set" }));
  await click(await screen.findByRole("button", { name: "New problem set" }));
  await name("Redo on Friday");
  await click(button("Create"));
  await waitFor(() => expect(box("Redo on Friday").checked).toBe(true));
  await waitFor(() => expect(held(mock, "my-1")).toEqual(["longest-substring"]));

  await reload("/practice?set=my-1", mock);
  await waitFor(() => expect(titles()).toEqual([LONGEST]));
  expect(screen.getByRole("region", { name: "Redo on Friday" })).toBeTruthy();
});

test("the menu opens on the picked set and moves with the keyboard; the table's keys are off while it is open", async () => {
  const { location } = await open("/practice?set=blind-75", withList());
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
  expect(document.activeElement).toBe(option(/^Friday/));
  await press("ArrowUp");
  expect(document.activeElement).toBe(option(/^Blind 75/));
  await press("End");
  expect(document.activeElement).toBe(
    within(menu()).getByRole("menuitem", { name: "New problem set" }),
  );
  await press("Home");
  expect(document.activeElement).toBe(option("All problems"));
  await press("f");
  expect(document.activeElement).toBe(option(/^Friday/));
  await press("b");
  expect(document.activeElement).toBe(option(/^Blind 75/));

  // The table's keys do nothing while the menu is open.
  await press("/");
  expect(document.activeElement).toBe(option(/^Blind 75/));
  expect(document.activeElement).not.toBe(
    screen.getByRole("searchbox", { name: "Search problems" }),
  );
  await press("ArrowUp");
  expect(document.activeElement).toBe(option("All problems"));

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
  expect(document.activeElement).toBe(option(/^Friday/));
  await press("Enter");
  expect(screen.queryByRole("menu")).toBeNull();
  expect(location()).toBe("/practice?set=my-9");
  expect(document.activeElement).toBe(trigger);
  expect(trigger.textContent).toBe("Friday");
});

test("Save is in the header with its word, and in a row as an icon; only your sets are offered", async () => {
  const mock = withList([]);
  await open("/practice", mock);
  const rowSave = button(`Save ${TWO} to a problem set`);
  expect(rowSave.textContent).toBe("");
  expect(rowSave.getAttribute("title")).toBe("Save to a problem set");
  await click(rowSave);
  let dialog = await screen.findByRole("dialog", { name: "Save to a problem set" });
  expect(
    within(dialog).getByRole("heading", { level: 2, name: "Save to a problem set" }),
  ).toBeTruthy();
  expect(within(dialog).queryByRole("checkbox", { name: "Blind 75" })).toBeNull();
  expect(within(dialog).queryByText("Blind 75")).toBeNull();
  await click(within(dialog).getByRole("checkbox", { name: "Friday" }));
  await waitFor(() => expect(held(mock)).toEqual(["two-sum"]));
  await act(async () => void fireEvent.keyDown(dialog, { key: "Escape" }));
  expect(screen.queryByRole("dialog")).toBeNull();

  cleanup();
  const problem = withList([]);
  show("/practice/two-sum", problem);
  const headerSave = await screen.findByRole("button", { name: "Save to a problem set" });
  expect(headerSave.textContent).toBe("Save");
  expect(headerSave.getAttribute("title")).toBe("Save to a problem set");
  await click(headerSave);
  dialog = await screen.findByRole("dialog", { name: "Save to a problem set" });
  expect(
    within(dialog).getByRole("heading", { level: 2, name: "Save to a problem set" }),
  ).toBeTruthy();
  expect(within(dialog).queryByRole("checkbox", { name: "Blind 75" })).toBeNull();
  await click(within(dialog).getByRole("checkbox", { name: "Friday" }));
  await waitFor(() => expect(held(problem)).toEqual(["two-sum"]));
});

test("no text a user can read calls a problem set a list", async () => {
  const mock = withList(["two-sum"]);
  await open("/practice?set=my-9", mock);
  await screen.findByRole("region", { name: "Friday" });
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
  await act(async () => void fireEvent.keyDown(option(/^Friday/), { key: "Escape" }));

  await click(button("Delete"));
  noList(document.body);
  await click(button("Cancel"));

  await click(screen.getByRole("link", { name: TWO }));
  const save = await screen.findByRole("button", { name: "Save to a problem set" });
  noList(document.body);
  attrs();
  await click(save);
  const dialog = await screen.findByRole("dialog", { name: "Save to a problem set" });
  noList(dialog);
  attrs();
});
