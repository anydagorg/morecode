import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { expect, test, vi } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, refuse } from "../api/mock";
import { routes } from "../routes";

function open(path = "/learn", mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  const at = () => router.state.location.pathname + router.state.location.search;
  return { mock, router, at };
}

const two = () => createMockApi({ subjects: "two" });
const click = (element: Element) => act(async () => fireEvent.click(element));
const title = () => screen.getByRole("heading", { level: 1 }).textContent;
const table = () => screen.findByRole("table");
/** Each row as it reads: number, name, kind and, when measured, the problems solved. */
const rows = async () =>
  within(await table())
    .getAllByRole("row")
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole("cell")
        .map((cell) => cell.querySelector(".mc-sr-only")?.textContent ?? cell.textContent),
    );
const card = (name: RegExp) =>
  within(screen.getByRole("group", { name: "Subjects" })).getByRole("button", { name });
const view = (name: "List" | "Roadmap") => screen.getByRole("button", { name });

test("with one subject there are no cards: it is the heading, and its topics show at once", async () => {
  open();
  const shown = await rows();
  expect(title()).toBe("Algorithms");
  expect(screen.getByText("18 topics · 3 problems · 1 solved")).toBeTruthy();
  expect(screen.queryByRole("group", { name: "Subjects" })).toBeNull();
  expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Topics, in roadmap order");
  expect(
    within(await table())
      .getAllByRole("columnheader")
      .map((one) => one.textContent),
  ).toEqual(["#", "Lesson", "Kind", "Problems solved"]);
  // The pages about no topic first, then the roadmap's topics in the order to read them.
  expect(shown.slice(0, 3)).toEqual([
    ["01", "Basics", "Topic", ""],
    ["02", "Arrays & Hashing", "Topic", "1 of 1"],
    ["03", "Two Pointers", "Topic", "0 of 0"],
  ]);
  expect(shown).toHaveLength(19);
});

test("a topic opens its overview, and one without a page opens it on the roadmap", async () => {
  const { at } = open();
  await click(within(await table()).getByRole("link", { name: "Sliding Window" }));
  expect(at()).toBe("/learn/sliding-window");
  expect(await screen.findByRole("heading", { level: 1, name: "Sliding window" })).toBeTruthy();

  cleanup();
  const { at: again } = open();
  await click(within(await table()).getByRole("link", { name: "Trees" }));
  expect(again()).toBe("/learn?subject=algorithms&view=roadmap&roadmap=neetcode&topic=Trees");
  const panel = await screen.findByRole("complementary", { name: "Topic" });
  expect(within(panel).getByRole("heading", { level: 2 }).textContent).toBe("Trees");
});

test("with two subjects a card chooses one, and its lessons show without a measure", async () => {
  const { at } = open("/learn", two());
  await table();
  expect(title()).toBe("Learn");
  expect(screen.getByText("Two subjects. Pick one to see its lessons.")).toBeTruthy();
  expect(card(/Algorithms/).getAttribute("aria-pressed")).toBe("true");
  expect(card(/Algorithms/).textContent).toContain("1 of 3 problems solved");
  expect(card(/System design/).getAttribute("aria-pressed")).toBe("false");
  expect(card(/System design/).textContent).toContain("2 lessons");

  await click(card(/System design/));
  expect(at()).toBe("/learn?subject=system-design");
  await waitFor(() =>
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Foundations"),
  );
  expect(card(/System design/).getAttribute("aria-pressed")).toBe("true");
  expect(await rows()).toEqual([
    ["01", "Requirements", "Lesson"],
    ["02", "Caching", "Lesson"],
  ]);

  await click(screen.getByRole("link", { name: "Caching" }));
  expect(at()).toBe("/learn/caching");
  expect(await screen.findByRole("heading", { level: 1, name: "Caching" })).toBeTruthy();
});

test("List and Roadmap switch the view, and another subject keeps it", async () => {
  const { at } = open("/learn", two());
  await table();
  expect(view("List").getAttribute("aria-pressed")).toBe("true");
  await click(view("Roadmap"));
  expect(at()).toBe("/learn?subject=algorithms&view=roadmap");
  expect(await screen.findByRole("complementary", { name: "Topic" })).toBeTruthy();
  expect(screen.queryByRole("table")).toBeNull();

  // The subject's own roadmap, from its first topic; the topic chosen before is the old subject's.
  await click(screen.getByRole("link", { name: /^Sliding Window, / }));
  await click(card(/System design/));
  expect(at()).toBe("/learn?subject=system-design&view=roadmap");
  expect(await screen.findByRole("link", { name: /^Requirements, / })).toBeTruthy();
  expect(screen.getByRole("link", { name: /^Caching, / })).toBeTruthy();

  await click(view("List"));
  expect(at()).toBe("/learn?subject=system-design");
  expect(await rows()).toHaveLength(2);
});

test("Up and Down move from row to row", async () => {
  open("/learn?subject=system-design", two());
  await rows();
  const [first, second] = within(await table()).getAllByRole("link");
  first?.focus();
  fireEvent.keyDown(first as Element, { key: "ArrowDown" });
  expect(document.activeElement).toBe(second);
  fireEvent.keyDown(second as Element, { key: "ArrowDown" });
  expect(document.activeElement).toBe(second);
  fireEvent.keyDown(second as Element, { key: "ArrowUp" });
  expect(document.activeElement).toBe(first);
});

test("a subject no pack teaches shows the first, and a roadmap names its subject", async () => {
  open("/learn?subject=cooking", two());
  await table();
  expect(card(/Algorithms/).getAttribute("aria-pressed")).toBe("true");

  cleanup();
  open("/learn?view=roadmap&roadmap=foundations", two());
  expect(await screen.findByRole("link", { name: /^Requirements, / })).toBeTruthy();
  expect(card(/System design/).getAttribute("aria-pressed")).toBe("true");
});

test("says so when there is no pack, and offers to try again when the server fails", async () => {
  const none = createMockApi();
  none.data.subjects = [];
  open("/learn", none);
  expect(await screen.findByText("No problem pack is installed.")).toBeTruthy();

  cleanup();
  const mock = createMockApi();
  const broken = vi.fn(() => refuse(500, "broken", "no subjects"));
  mock.on("GET /api/subjects", broken);
  open("/learn", mock);
  expect((await screen.findByRole("alert")).textContent).toContain("no subjects");
  await click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(broken).toHaveBeenCalledTimes(2));
});
