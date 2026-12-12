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
const choose = (name: string, value: string) =>
  act(async () => fireEvent.change(screen.getByRole("combobox", { name }), { target: { value } }));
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
    fireEvent.change(screen.getByRole("textbox", { name: "List name" }), { target: { value } }),
  );
const dialog = () => screen.getByRole("dialog");
const box = (list: string) =>
  within(dialog()).getByRole<HTMLInputElement>("checkbox", { name: list });

test("the picker offers all problems, the bundled sets, then your lists", async () => {
  await open("/problems", withList());
  const picker = screen.getByRole("combobox", { name: "Problem set" });
  expect(Array.from(picker.querySelectorAll("option"), (option) => option.textContent)).toEqual([
    "All problems",
    "Blind 75",
    "Friday",
  ]);
  expect(Array.from(picker.querySelectorAll("optgroup"), (group) => group.label)).toEqual([
    "Bundled sets",
    "Your lists",
  ]);
});

test("a picked set shows its order, sections and progress, and survives a reload", async () => {
  const { mock, location } = await open();
  await choose("Problem set", "blind-75");
  const expected = ["Arrays & Hashing", TWO, "Linked List", MERGE, "Sliding Window", LONGEST];
  await waitFor(() => expect(lines()).toEqual(expected));
  const summary = screen.getByRole("region", { name: "Blind 75" });
  for (const text of ["1 of 3 solved", "Easy 1 of 1", "Medium 0 of 1", "Hard 0 of 1"]) {
    expect(within(summary).getByText(text)).toBeTruthy();
  }
  expect(location()).toBe("/problems?set=blind-75");

  await reload(location(), mock);
  await waitFor(() => expect(lines()).toEqual(expected));
  expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Problem set" }).value).toBe(
    "blind-75",
  );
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

test("a bundled set offers no edit controls", async () => {
  await open("/problems?set=blind-75");
  await screen.findByRole("region", { name: "Blind 75" });
  expect(noButton("Rename")).toBeNull();
  expect(noButton("Delete")).toBeNull();
  expect(noButton(/^Move /)).toBeNull();
  for (const one of document.querySelectorAll(".mc-row")) {
    expect(one.getAttribute("draggable")).toBe("false");
  }
  // Its problems can still go into a list of yours.
  expect(button(`Add ${TWO} to a list`)).toBeTruthy();
});

test("reorders a list by keyboard, keeping the focus, and the order survives a reload", async () => {
  const { mock } = await open("/problems?set=my-9", withList());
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
  await reload("/problems?set=my-9", mock);
  await waitFor(() => expect(titles()).toEqual([MERGE, LONGEST, TWO]));
});

test("a move in a filtered list goes past the next problem shown", async () => {
  const mock = withList();
  await open("/problems?set=my-9&difficulty=easy&difficulty=hard", mock);
  await waitFor(() => expect(titles()).toEqual([TWO, MERGE]));
  await click(button(`Move ${TWO} down`));
  expect(titles()).toEqual([MERGE, TWO]);
  await waitFor(() =>
    expect(held(mock)).toEqual(["longest-substring", "merge-k-sorted-lists", "two-sum"]),
  );
});

test("reorders a list by dragging, and takes nothing else dropped on it", async () => {
  const mock = withList();
  await open("/problems?set=my-9", mock);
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
  await open("/problems?set=my-9", mock);
  await screen.findByRole("region", { name: "Friday" });
  const press = (key: string, altKey = false) =>
    act(async () => fireEvent.keyDown(document.activeElement ?? document.body, { key, altKey }));
  const focused = () => document.activeElement?.getAttribute("href");
  for (let i = 0; i < 40; i += 1) await press("ArrowDown");
  expect(focused()).toBe("/workspace/problem-39");
  for (let i = 0; i < 15; i += 1) await press("ArrowDown", true);
  expect(focused()).toBe("/workspace/problem-39");
  expect(document.querySelectorAll(".mc-row").length).toBeLessThan(60);
  await waitFor(() => expect(held(mock)?.indexOf("problem-39")).toBe(54));
}, 20_000);

test("goes back to the server's order when it refuses a move", async () => {
  const mock = withList();
  mock.on("PATCH /api/sets/{id}/problems/{slug}", () =>
    refuse(500, "internal_error", "the disk is full"),
  );
  await open("/problems?set=my-9", mock);
  await waitFor(() => expect(titles()).toEqual([TWO, LONGEST, MERGE]));
  await click(button(`Move ${TWO} down`));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Could not move the problem: the disk is full",
  );
  await waitFor(() => expect(titles()).toEqual([TWO, LONGEST, MERGE]));
});

test("makes a list, renames it, and deletes it only when asked twice", async () => {
  const { mock, location } = await open();
  await click(button("New list"));
  await name("  Redo on Friday ");
  await click(button("Create"));
  await screen.findByRole("region", { name: "Redo on Friday" });
  expect(location()).toBe("/problems?set=my-1");
  expect(screen.getByText(/This list is empty/)).toBeTruthy();

  await click(button("Rename"));
  await name("Got wrong twice");
  await click(button("Save"));
  await screen.findByRole("region", { name: "Got wrong twice" });
  await waitFor(() => expect(screen.getByRole("option", { name: "Got wrong twice" })).toBeTruthy());
  expect(document.activeElement).toBe(button("Rename"));

  await click(button("Delete"));
  expect(document.activeElement).toBe(button("Cancel"));
  await click(button("Cancel"));
  expect(document.activeElement).toBe(button("Delete"));
  expect(mock.data.sets).toHaveLength(2);

  await click(button("Delete"));
  await click(button("Delete list"));
  await waitFor(() => expect(location()).toBe("/problems"));
  expect(mock.data.sets.map((set) => set.id)).toEqual(["blind-75"]);
  expect(screen.queryByRole("option", { name: "Got wrong twice" })).toBeNull();
  expect(titles()).toHaveLength(3);
});

test("Escape leaves the name as it was", async () => {
  const mock = withList();
  await open("/problems?set=my-9", mock);
  await screen.findByRole("region", { name: "Friday" });
  await click(button("Rename"));
  await name("Monday");
  await act(async () =>
    fireEvent.keyDown(screen.getByRole("textbox", { name: "List name" }), { key: "Escape" }),
  );
  expect(screen.queryByRole("textbox", { name: "List name" })).toBeNull();
  expect(mock.data.sets[1]?.title).toBe("Friday");
});

test("lists what no pack has now, to take out", async () => {
  const mock = withList(["two-sum", "gone-problem"]);
  await open("/problems?set=my-9", mock);
  await click(await screen.findByRole("button", { name: "Remove gone-problem from the list" }));
  await waitFor(() => expect(held(mock)).toEqual(["two-sum"]));
  await waitFor(() => expect(screen.queryByText("gone-problem")).toBeNull());
});

test("a set that is not there says so and offers all problems", async () => {
  const location = show("/problems?set=my-404", createMockApi());
  expect((await screen.findByRole("alert")).textContent).toContain("there is no set `my-404`");
  await click(button("Show all problems"));
  expect(titles()).toHaveLength(3);
  expect(location()).toBe("/problems");
});

test("a row puts its problem into lists and takes it out", async () => {
  const mock = withList(["two-sum"]);
  await open("/problems?set=my-9", mock);
  await waitFor(() => expect(titles()).toEqual([TWO]));
  const opener = button(`Add ${TWO} to a list`);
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
  const opener = button(`Add ${TWO} to a list`);
  await click(opener);
  await act(async () => fireEvent.pointerDown(document.body));
  expect(screen.queryByRole("dialog")).toBeNull();

  await click(opener);
  const create = await within(dialog()).findByRole("button", { name: "New list…" });
  await act(async () => fireEvent.keyDown(create, { key: "Tab" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(opener);
});

test("takes a refused tick back and says why", async () => {
  const mock = withList([]);
  mock.on("PUT /api/sets/{id}/problems/{slug}", () =>
    refuse(500, "internal_error", "the disk is full"),
  );
  await open("/problems", mock);
  await click(button(`Add ${TWO} to a list`));
  await click(await screen.findByRole("checkbox", { name: "Friday" }));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Could not add it to Friday: the disk is full",
  );
  expect(box("Friday").checked).toBe(false);
});

test("from the workspace, a problem added to a new list is in that list", async () => {
  const mock = createMockApi();
  show("/workspace/longest-substring", mock);
  await click(await screen.findByRole("button", { name: "Add to list" }));
  await click(await screen.findByRole("button", { name: "New list…" }));
  await name("Redo on Friday");
  await click(button("Create"));
  await waitFor(() => expect(box("Redo on Friday").checked).toBe(true));
  await waitFor(() => expect(held(mock, "my-1")).toEqual(["longest-substring"]));

  await reload("/problems?set=my-1", mock);
  await waitFor(() => expect(titles()).toEqual([LONGEST]));
  expect(screen.getByRole("region", { name: "Redo on Friday" })).toBeTruthy();
});
