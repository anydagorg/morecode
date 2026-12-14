import { EditorView } from "@codemirror/view";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "../App";
import { createApi, type Schemas } from "../api/client";
import { createMockApi, json, type MockSet } from "../api/mock";
import { routes } from "../routes";
import { thousand } from "../test/problems";

type Mock = ReturnType<typeof createMockApi>;

const TWO = "Two Sum";
const LONGEST = "Longest Substring Without Repeating Characters";
const MERGE = "Merge k Sorted Lists";
const SOLUTION =
  "class Solution:\n    def longestSubstring(self, s: str) -> int:\n        return len(s)\n";

function start(path: string, mock: Mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  const at = () => router.state.location.pathname + router.state.location.search;
  return { mock, router, api, at };
}

const view = () => {
  const editor = document.querySelector<HTMLElement>(".cm-editor");
  const found = editor && EditorView.findFromDOM(editor);
  if (!found) throw new Error("There is no editor");
  return found;
};

async function opened(hasRow = true) {
  await screen.findByRole("tablist");
  await waitFor(() => view());
  if (hasRow) await waitFor(() => expect(document.querySelector(".mc-ws-set")).toBeTruthy());
}

async function openProblem(path: string, mock: Mock = createMockApi(), hasRow = true) {
  const started = start(path, mock);
  await opened(hasRow);
  return started;
}

async function arrived(name: string, hasRow = true) {
  await screen.findByRole("heading", { level: 1, name });
  await waitFor(() => view());
  if (hasRow) await waitFor(() => expect(document.querySelector(".mc-ws-set")).toBeTruthy());
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const write = (text: string) =>
  act(async () =>
    view().dispatch({
      changes: { from: 0, to: view().state.doc.length, insert: text },
      userEvent: "input.type",
    }),
  );
const code = () => view().state.doc.toString();
const row = () => document.querySelector<HTMLElement>(".mc-ws-set") as HTMLElement;
const count = () => row().querySelector(".mc-ws-set-count")?.textContent;
const arrow = (which: "Next" | "Previous") =>
  screen.getByRole("button", { name: new RegExp(`^${which}: `) });
const altKey = async (key: "n" | "p") => {
  view().focus();
  await act(
    async () =>
      void fireEvent.keyDown(view().contentDOM, {
        key,
        code: key === "n" ? "KeyN" : "KeyP",
        altKey: true,
      }),
  );
};

/** A stream the test writes to as it goes, as a run that takes its time. */
function liveStream() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start: (made) => {
      controller = made;
    },
  });
  return {
    response: () => new Response(body, { headers: { "content-type": "text/event-stream" } }),
    send: (event: Schemas["RunEvent"]) =>
      act(async () => {
        const text = `event: ${event.event}\ndata: ${JSON.stringify(event)}\n\n`;
        controller.enqueue(new TextEncoder().encode(text));
      }),
    end: () => act(async () => controller.close()),
  };
}

const accepted: Schemas["RunEvent"] = {
  event: "finished",
  verdict: "accepted",
  passed: 3,
  total: 3,
  runtime_ns: 38_000_000,
  memory_bytes: 12.5 * 1024 * 1024,
  cpu_time_ns: null,
  wall_time_ns: null,
  ref_ratio: null,
  comparison: null,
  failed_case: null,
  error: null,
  syntax_error: null,
  stdout: "",
  stderr: "",
  submission: 1,
  record_error: null,
};

const mine = (problems: string[], id = "my-9", title = "Friday"): MockSet => ({
  id,
  pack: null,
  title,
  description: "",
  sections: [{ title: null, problems }],
});

test("walks a set with the arrows and Alt+N/P, keeping every draft, even one typed just before the key", async () => {
  const { mock, at } = await openProblem("/problems/two-sum?set=blind-75");
  expect(within(row()).getByRole("link", { name: "Blind 75" })).toBeTruthy();
  expect(count()).toBe("1 of 3");
  expect(arrow("Previous").getAttribute("aria-disabled")).toBe("true");
  expect(arrow("Previous").getAttribute("aria-label")).toBe(
    "Previous: this is the first problem (Alt+P)",
  );
  expect(arrow("Previous").getAttribute("title")).toBe(
    "Previous: this is the first problem (Alt+P)",
  );
  expect(arrow("Next").getAttribute("aria-label")).toBe("Next: Merge k Sorted Lists (Alt+N)");
  expect(arrow("Next").getAttribute("title")).toBe("Next: Merge k Sorted Lists (Alt+N)");

  await write("one = 1\n");
  await click(arrow("Next"));
  await arrived(MERGE);
  expect(at()).toBe("/problems/merge-k-sorted-lists?set=blind-75");
  expect(count()).toBe("2 of 3");
  expect(arrow("Previous").getAttribute("aria-label")).toBe("Previous: Two Sum (Alt+P)");
  expect(arrow("Next").getAttribute("aria-label")).toBe(`Next: ${LONGEST} (Alt+N)`);
  await write("two = 2\n");

  await click(arrow("Next"));
  await arrived(LONGEST);
  expect(count()).toBe("3 of 3");
  expect(arrow("Next").getAttribute("aria-disabled")).toBe("true");
  expect(arrow("Next").getAttribute("aria-label")).toBe("Next: this is the last problem (Alt+N)");
  expect(arrow("Previous").getAttribute("aria-label")).toBe(
    "Previous: Merge k Sorted Lists (Alt+P)",
  );
  await write("three = 3\n");

  // Typed less than 500 ms ago: it is still there on the way back.
  await altKey("p");
  await arrived(MERGE);
  await waitFor(() => expect(code()).toBe("two = 2\n"));
  await altKey("p");
  await arrived(TWO);
  await waitFor(() => expect(code()).toBe("one = 1\n"));
  await altKey("n");
  await arrived(MERGE);
  await waitFor(() => expect(code()).toBe("two = 2\n"));
  await altKey("n");
  await arrived(LONGEST);
  await waitFor(() => expect(code()).toBe("three = 3\n"));
  await waitFor(() => expect(mock.data.drafts.get("longest-substring")?.code).toBe("three = 3\n"));

  // At an end the key does nothing.
  await altKey("n");
  expect(at()).toBe("/problems/longest-substring?set=blind-75");
  expect(count()).toBe("3 of 3");
  expect(mock.data.drafts.get("two-sum")?.code).toBe("one = 1\n");
  expect(mock.data.drafts.get("merge-k-sorted-lists")?.code).toBe("two = 2\n");
}, 30_000);

test("the arrows keep the set's order whatever the filters say, and All problems follows the list", async () => {
  const first = start("/problems?set=blind-75&difficulty=hard&status=todo");
  await screen.findByRole("table");
  await waitFor(() => expect(document.querySelectorAll(".mc-row")).toHaveLength(1));
  await click(screen.getByRole("link", { name: MERGE }));
  await arrived(MERGE);
  expect(first.at()).toBe("/problems/merge-k-sorted-lists?set=blind-75");
  expect(count()).toBe("2 of 3");
  // The solved and attempted problems before and after it are neither skipped nor filtered out.
  expect(arrow("Previous").getAttribute("aria-label")).toBe("Previous: Two Sum (Alt+P)");
  expect(arrow("Next").getAttribute("aria-label")).toBe(`Next: ${LONGEST} (Alt+N)`);

  // Filters on the problem's address do not change the arrows' order either.
  await act(() =>
    first.router.navigate(
      "/problems/merge-k-sorted-lists?set=blind-75&difficulty=easy&status=solved&starred=true",
    ),
  );
  await waitFor(() => expect(first.at()).toContain("set=blind-75"));
  expect(count()).toBe("2 of 3");
  expect(arrow("Next").getAttribute("aria-label")).toBe(`Next: ${LONGEST} (Alt+N)`);

  cleanup();
  const all = await openProblem("/problems/two-sum?set=");
  expect(within(row()).getByRole("link", { name: "All problems" })).toBeTruthy();
  expect(count()).toBe("1 of 3");
  expect(arrow("Previous").getAttribute("aria-disabled")).toBe("true");
  expect(arrow("Next").getAttribute("aria-label")).toBe(`Next: ${LONGEST} (Alt+N)`);
  await click(arrow("Next"));
  await arrived(LONGEST);
  expect(all.at()).toBe("/problems/longest-substring?set=");
  expect(count()).toBe("2 of 3");
  await click(arrow("Next"));
  await arrived(MERGE);
  expect(count()).toBe("3 of 3");
  expect(arrow("Next").getAttribute("aria-disabled")).toBe("true");
  await click(arrow("Previous"));
  await arrived(LONGEST);
  expect(count()).toBe("2 of 3");
});

test("a problem no pack has now is skipped and not counted", async () => {
  const mock = createMockApi();
  mock.data.sets.push(mine(["two-sum", "gone-problem", "longest-substring"]));
  await openProblem("/problems/two-sum?set=my-9", mock);
  expect(count()).toBe("1 of 2");
  expect(arrow("Next").getAttribute("aria-label")).toBe(`Next: ${LONGEST} (Alt+N)`);
  await click(arrow("Next"));
  await arrived(LONGEST);
  expect(count()).toBe("2 of 2");
  expect(arrow("Next").getAttribute("aria-disabled")).toBe("true");
});

test("reload, Back and Forward keep the set and the place; each arrow is a history entry", async () => {
  const mock = createMockApi();
  const { router, at } = await openProblem("/problems/merge-k-sorted-lists?set=blind-75");
  expect(count()).toBe("2 of 3");
  await write("merge = 1\n");

  await click(arrow("Next"));
  await arrived(LONGEST);
  expect(at()).toBe("/problems/longest-substring?set=blind-75");
  expect(count()).toBe("3 of 3");

  await act(() => router.navigate(-1));
  await arrived(MERGE);
  expect(at()).toBe("/problems/merge-k-sorted-lists?set=blind-75");
  expect(count()).toBe("2 of 3");
  await waitFor(() => expect(code()).toBe("merge = 1\n"));

  await act(() => router.navigate(1));
  await arrived(LONGEST);
  expect(at()).toBe("/problems/longest-substring?set=blind-75");
  expect(count()).toBe("3 of 3");

  cleanup();
  const again = await openProblem("/problems/longest-substring?set=blind-75", mock);
  expect(again.at()).toBe("/problems/longest-substring?set=blind-75");
  expect(count()).toBe("3 of 3");
  expect(arrow("Previous").getAttribute("aria-label")).toBe(
    "Previous: Merge k Sorted Lists (Alt+P)",
  );
});

test("the set's link returns to its list as it was left, filters and scroll included", async () => {
  const { router, at } = start("/problems");
  await screen.findByRole("table");
  await click(screen.getByRole("button", { name: "Problem set: All problems" }));
  await click(screen.getByRole("menuitemradio", { name: /^Blind 75/ }));
  await waitFor(() => expect(screen.getByRole("region", { name: "Blind 75" })).toBeTruthy());
  await click(screen.getByRole("button", { name: "Medium" }));
  expect(at()).toBe("/problems?set=blind-75&difficulty=medium");
  await waitFor(() => expect(document.querySelectorAll(".mc-row")).toHaveLength(1));
  await click(screen.getByRole("link", { name: LONGEST }));
  await arrived(LONGEST);
  expect(at()).toBe("/problems/longest-substring?set=blind-75");
  await click(within(row()).getByRole("link", { name: "Blind 75" }));
  await screen.findByRole("table");
  expect(at()).toBe("/problems?set=blind-75&difficulty=medium");
  expect(screen.getByRole("button", { name: "Medium" }).getAttribute("aria-pressed")).toBe("true");
  expect(document.querySelectorAll(".mc-row")).toHaveLength(1);

  // The scroll position comes back too.
  cleanup();
  const mock = createMockApi();
  mock.data.problems = thousand().slice(0, 100);
  mock.data.sets.push(
    mine(
      mock.data.problems.map((problem) => problem.slug),
      "my-9",
      "Big set",
    ),
  );
  const { at: atBig } = start("/problems?set=my-9", mock);
  await screen.findByRole("table");
  await waitFor(() => expect(document.querySelectorAll(".mc-row").length).toBeGreaterThan(5));
  const box = document.querySelector<HTMLDivElement>(".mc-table-view") as HTMLDivElement;
  await act(async () => {
    box.scrollTop = 900;
    fireEvent.scroll(box);
  });
  expect(box.scrollTop).toBe(900);
  const link = document.querySelector<HTMLAnchorElement>(".mc-row .mc-title") as HTMLAnchorElement;
  await click(link);
  await arrived(link.textContent ?? "", true);
  expect(atBig()).toMatch(/^\/problems\/problem-\d+\?set=my-9$/);
  await click(within(row()).getByRole("link", { name: "Big set" }));
  await screen.findByRole("table");
  await waitFor(() =>
    expect(document.querySelector<HTMLDivElement>(".mc-table-view")?.scrollTop).toBe(900),
  );
  void router;
}, 30_000);

test("a problem from a bare address, the Roadmap or the Wiki has no row", async () => {
  const bare = await openProblem("/problems/two-sum", createMockApi(), false);
  expect(document.querySelector(".mc-ws-set")).toBeNull();
  expect(screen.queryByRole("button", { name: /^(Next|Previous): / })).toBeNull();
  await altKey("n");
  expect(bare.at()).toBe("/problems/two-sum");

  cleanup();
  const roadmap = start("/roadmap?topic=Sliding+Window");
  await screen.findByRole("heading", { level: 2 });
  const panel = screen.getByRole("complementary", { name: "Topic" });
  await click(within(panel).getByRole("link", { name: new RegExp(LONGEST) }));
  await arrived(LONGEST, false);
  expect(roadmap.at()).toBe("/problems/longest-substring");
  expect(document.querySelector(".mc-ws-set")).toBeNull();

  cleanup();
  const wiki = start("/wiki/two-pointers");
  await screen.findByRole("heading", { level: 1, name: "Two pointers" });
  const problems = screen.getByRole("region", { name: "Problems" });
  await click(within(problems).getByRole("link", { name: new RegExp(TWO) }));
  await arrived(TWO, false);
  expect(wiki.at()).toBe("/problems/two-sum");
  expect(document.querySelector(".mc-ws-set")).toBeNull();
});

test("the full Wiki's way back keeps the set", async () => {
  const { at } = await openProblem("/problems/two-sum?set=blind-75");
  await click(screen.getByRole("button", { name: "Start the timer" }));
  await act(async () => void fireEvent.keyDown(window, { key: "w", code: "KeyW", altKey: true }));
  const panel = await screen.findByRole("region", { name: "Wiki" });
  await waitFor(() => expect(within(panel).getByRole("heading", { level: 1 })).toBeTruthy());
  await click(screen.getByRole("button", { name: "Open in Wiki" }));
  expect(at()).toMatch(/^\/wiki\//);
  await click(await screen.findByRole("button", { name: `Back to ${TWO}` }));
  await arrived(TWO);
  expect(at()).toBe("/problems/two-sum?set=blind-75");
  expect(count()).toBe("1 of 3");
});

test("a Submit started before moving on finishes and is shown on the way back", async () => {
  const mock = createMockApi();
  const stream = liveStream();
  mock.on("POST /api/submissions", () =>
    json({ id: 9, total: 3, skipped: [] } satisfies Schemas["QueuedRun"], 202),
  );
  mock.on("GET /api/runs/{id}/events", () => stream.response());
  const { at } = await openProblem("/problems/merge-k-sorted-lists?set=blind-75", mock);
  await write("class Solution:\n    def mergeKLists(self):\n        return []\n");
  await click(screen.getByRole("button", { name: "Submit" }));
  await waitFor(() =>
    expect(screen.getByRole("region", { name: "Console" }).textContent).toContain("Starting"),
  );

  await click(arrow("Next"));
  await arrived(LONGEST);
  expect(at()).toBe("/problems/longest-substring?set=blind-75");
  await stream.send({ event: "queued", position: 0 });
  await stream.send({ event: "started", total: 3 });
  await stream.send(accepted);
  await stream.end();

  await click(arrow("Previous"));
  await arrived(MERGE);
  const region = screen.getByRole("region", { name: "Console" });
  await waitFor(() => expect(region.textContent).toContain("Accepted"));
  expect(region.textContent).toContain("Submit · 3 of 3 cases correct");
  expect(document.querySelector(".mc-ws-console-open")).toBeTruthy();
}, 30_000);

test("Accepted offers the next unsolved problem round the set, and the count includes it", async () => {
  const { at } = await openProblem("/problems/longest-substring?set=blind-75");
  await write(SOLUTION);
  const region = screen.getByRole("region", { name: "Console" });
  await click(screen.getByRole("button", { name: "Submit" }));
  await waitFor(() => expect(region.textContent).toContain("Accepted"));
  await waitFor(() => expect(region.textContent).toContain("Blind 75 · 2 of 3 solved"));
  expect(within(region).queryByRole("button", { name: "Next: Two Sum" })).toBeNull();
  const next = within(region).getByRole("button", { name: "Next: Merge k Sorted Lists" });
  await click(next);
  await arrived(MERGE);
  expect(at()).toBe("/problems/merge-k-sorted-lists?set=blind-75");
});

test("with every problem solved Accepted says so and offers no next; with no set it says nothing", async () => {
  const allSolved = createMockApi();
  for (const problem of allSolved.data.problems) problem.status = "solved";
  const { at } = await openProblem("/problems/two-sum?set=blind-75", allSolved);
  await write(SOLUTION);
  let region = screen.getByRole("region", { name: "Console" });
  await click(screen.getByRole("button", { name: "Submit" }));
  await waitFor(() => expect(region.textContent).toContain("Blind 75 · 3 of 3 solved"));
  expect(within(region).queryByRole("button", { name: /^Next:/ })).toBeNull();
  expect(within(region).queryByText(/Next:/)).toBeNull();
  expect(at()).toBe("/problems/two-sum?set=blind-75");

  cleanup();
  await openProblem("/problems/two-sum", createMockApi(), false);
  await write(SOLUTION);
  region = screen.getByRole("region", { name: "Console" });
  await click(screen.getByRole("button", { name: "Submit" }));
  await waitFor(() => expect(region.textContent).toContain("Accepted"));
  expect(within(region).queryByText(/solved/)).toBeNull();
  expect(within(region).queryByRole("button", { name: /^Next:/ })).toBeNull();
}, 30_000);

test("All problems is worked through like a set: Accepted counts it and offers the next", async () => {
  const mock = createMockApi();
  const { at } = await openProblem("/problems/longest-substring?set=", mock);
  await write(SOLUTION);
  const region = screen.getByRole("region", { name: "Console" });
  await click(screen.getByRole("button", { name: "Submit" }));
  await waitFor(() => expect(region.textContent).toContain("All problems · 2 of 3 solved"));
  await click(within(region).getByRole("button", { name: `Next: ${MERGE}` }));
  await arrived(MERGE);
  expect(at()).toBe("/problems/merge-k-sorted-lists?set=");
}, 30_000);

test("a set that does not exist or does not hold this problem shows no row and no error", async () => {
  const unknown = await openProblem("/problems/two-sum?set=my-404", createMockApi(), false);
  await act(async () => {
    await new Promise((done) => setTimeout(done, 20));
  });
  expect(document.querySelector(".mc-ws-set")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
  await altKey("n");
  expect(unknown.at()).toBe("/problems/two-sum?set=my-404");

  cleanup();
  const other = createMockApi();
  other.data.sets.push(mine(["longest-substring"]));
  await openProblem("/problems/two-sum?set=my-9", other, false);
  await act(async () => {
    await new Promise((done) => setTimeout(done, 20));
  });
  expect(other.requests).toContain("GET /api/sets/my-9");
  expect(document.querySelector(".mc-ws-set")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("moving to another problem resets the timer", async () => {
  await openProblem("/problems/two-sum?set=blind-75");
  await click(screen.getByRole("button", { name: "Start the timer" }));
  expect(screen.getByRole("button", { name: "Pause the timer" })).toBeTruthy();
  await click(arrow("Next"));
  await arrived(MERGE);
  expect(screen.getByRole("button", { name: "Start the timer" })).toBeTruthy();
  expect(screen.getByRole("timer", { name: "Solve timer" }).textContent).toBe("00:00");
});
