import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "../../App";
import { createApi, type Schemas } from "../../api/client";
import { createMockApi, eventStream, refuse } from "../../api/mock";
import { routes } from "../../routes";

const LONGEST = "longest-substring";
const SOLUTION =
  "class Solution:\n    def longestSubstring(self, s: str) -> int:\n        return len(s)\n";
const YEAR = new Date().getFullYear();
const LONG_DATE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** A moment in the year the test runs, or another one for a date that shows its year. */
const at = (month: number, day: number, year = YEAR, hour = 9) => Date.UTC(year, month, day, hour);
const long = (milliseconds: number) => LONG_DATE.format(new Date(milliseconds));

function submission(
  id: number,
  values: Partial<Schemas["SubmissionDetail"]> = {},
): Schemas["SubmissionDetail"] {
  return {
    id,
    slug: LONGEST,
    language: "python",
    mode: "submit",
    code: "",
    verdict: "accepted",
    passed: 3,
    total: 3,
    runtime_ns: 1_200_000,
    memory_kb: 12_800,
    ref_ratio: 1.25,
    error: null,
    solve_time_seconds: null,
    created_at: at(10, 2),
    cases: [],
    ...values,
  };
}

/** The history the server would keep for the times, oldest first with the ids that order them. */
function seedTimes(
  mock: ReturnType<typeof createMockApi>,
  times: readonly { seconds: number; created_at: number }[],
): void {
  for (const [index, one] of times.entries()) {
    mock.data.submissions.unshift(
      submission(1001 + index, {
        solve_time_seconds: one.seconds,
        created_at: one.created_at,
      }),
    );
  }
}

async function open(mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: [`/problems/${LONGEST}`] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await screen.findByRole("tablist", { name: "Problem" });
  await waitFor(() => document.querySelector(".cm-editor"));
  return { mock, router };
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const tab = () => screen.getByRole("tab", { name: "Submissions" });
const panel = () => screen.getByRole("tabpanel", { name: "Submissions" });
const region = () => screen.getByRole("region", { name: "Solve times" });
const items = () => within(region()).queryAllByRole("listitem");
const said = () => items().map((item) => item.querySelector(".mc-sr-only")?.textContent ?? "");
const write = (text: string) =>
  act(async () => {
    const editor = document.querySelector<HTMLElement>(".cm-editor");
    const view = editor && EditorView.findFromDOM(editor);
    if (!view) throw new Error("There is no editor");
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: text },
      userEvent: "input.type",
    });
  });

test("shows every solve time oldest first, with the best marked by a word, a colour and its share", async () => {
  const mock = createMockApi();
  seedTimes(mock, [
    { seconds: 754, created_at: at(10, 2, YEAR - 1) },
    { seconds: 900, created_at: at(2, 3) },
    { seconds: 1200, created_at: at(5, 7) },
    { seconds: 1508, created_at: at(10, 1) },
  ]);
  await open(mock);
  await click(tab());
  await waitFor(() => expect(items()).toHaveLength(4));

  expect(region().textContent).toContain("Solved 4 times with the timer. Your best is 12:34.");
  expect(said()).toEqual([
    `${long(at(10, 2, YEAR - 1))}, 12 minutes 34 seconds, best`,
    `${long(at(2, 3))}, 15 minutes`,
    `${long(at(5, 7))}, 20 minutes`,
    `${long(at(10, 1))}, 25 minutes 8 seconds`,
  ]);
  // A date from another year says it; the current year's dates do not.
  expect(items()[0]?.querySelector(".mc-solve-date")?.textContent).toBe(`2 Nov ${YEAR - 1}`);
  expect(items()[1]?.querySelector(".mc-solve-date")?.textContent).toBe("3 Mar");
  // The bar is the time as a share of the longest, and only the best is the success colour.
  const bars = [...region().querySelectorAll<HTMLElement>(".mc-solve-bar")];
  expect(bars).toHaveLength(4);
  expect(bars[0]?.classList.contains("mc-solve-bar-best")).toBe(true);
  expect(bars.slice(1).some((bar) => bar.classList.contains("mc-solve-bar-best"))).toBe(false);
  expect(Number.parseFloat(bars[0]?.style.width ?? "")).toBeCloseTo(50);
  expect(Number.parseFloat(bars[3]?.style.width ?? "")).toBeCloseTo(100);
  expect(items()[0]?.textContent).toContain("best");
});

test("says once and in when the timer has one time", async () => {
  const mock = createMockApi();
  seedTimes(mock, [{ seconds: 754, created_at: at(10, 2) }]);
  await open(mock);
  await click(tab());
  await waitFor(() => expect(items()).toHaveLength(1));
  expect(region().textContent).toContain("Solved once with the timer, in 12:34.");
  expect(said()).toEqual([`${long(at(10, 2))}, 12 minutes 34 seconds, best`]);
});

test("says how to get a time when there is none, and still says there is nothing submitted", async () => {
  await open();
  await click(tab());
  await waitFor(() =>
    expect(panel().textContent).toContain(
      "No solve time yet. Start the timer before you solve it, and an Accepted submission keeps the time.",
    ),
  );
  expect(panel().textContent).toContain("Nothing run or submitted yet.");
  expect(items()).toHaveLength(0);
});

test("shows the newest ten and the best even when it is older, then all of them on request", async () => {
  const mock = createMockApi();
  seedTimes(
    mock,
    Array.from({ length: 23 }, (_, index) => ({
      seconds: 600 + index * 10,
      created_at: at(0, index + 1),
    })),
  );
  await open(mock);
  await click(tab());
  await waitFor(() => expect(items()).toHaveLength(11));
  // The best is the oldest, and the ten newest follow it, oldest first.
  expect(said()[0]).toBe(`${long(at(0, 1))}, 10 minutes, best`);
  expect(said()[1]).toBe(`${long(at(0, 14))}, 12 minutes 10 seconds`);
  expect(said()[10]).toBe(`${long(at(0, 23))}, 13 minutes 40 seconds`);

  const all = within(region()).getByRole("button", { name: "Show all 23" });
  expect(all.getAttribute("aria-expanded")).toBe("false");
  await click(all);
  expect(items()).toHaveLength(23);
  expect(
    within(region())
      .getByRole("button", { name: "Show the newest 10" })
      .getAttribute("aria-expanded"),
  ).toBe("true");
});

test("a new accepted submission with a time appears without a reload", async () => {
  const mock = createMockApi();
  const { router } = await open(mock);
  await click(tab());
  await waitFor(() => expect(region().textContent).toContain("No solve time yet."));
  expect(mock.requests.filter((one) => one.endsWith("/solve-times"))).toHaveLength(1);

  // The server keeps the time with the Accepted Submit, and the page hears the run end.
  const ended: Schemas["RunEvent"] = {
    event: "finished",
    verdict: "accepted",
    passed: 1,
    total: 1,
    runtime_ns: 38_000_000,
    memory_bytes: 13_107_200,
    cpu_time_ns: null,
    wall_time_ns: null,
    ref_ratio: 1.25,
    comparison: null,
    failed_case: null,
    error: null,
    syntax_error: null,
    stdout: "",
    stderr: "",
    submission: 7,
    record_error: null,
  };
  mock.on("POST /api/submissions", () => {
    mock.data.submissions.unshift(
      submission(7, { solve_time_seconds: 754, created_at: at(10, 2) }),
    );
    return Response.json({ id: 7, total: 1, skipped: [] }, { status: 202 });
  });
  mock.on("GET /api/runs/{id}/events", () => eventStream([{ event: "finished", data: ended }]));

  await write(SOLUTION);
  await click(screen.getByRole("button", { name: "Submit" }));
  await waitFor(() => expect(said()).toEqual([`${long(at(10, 2))}, 12 minutes 34 seconds, best`]));
  expect(region().textContent).toContain("Solved once with the timer, in 12:34.");
  // It was read again when the run ended, not because the tab was opened again.
  expect(router.state.location.pathname).toBe(`/problems/${LONGEST}`);
  expect(mock.requests.filter((one) => one.endsWith("/solve-times"))).toHaveLength(2);
  expect(within(panel()).getByRole("button", { name: "Open Submit 7: Accepted" })).toBeTruthy();
});

test("shows the submissions even when the solve times cannot be loaded", async () => {
  const mock = createMockApi();
  mock.data.submissions.unshift(
    submission(1, { mode: "run", verdict: "wrong_answer", solve_time_seconds: null }),
  );
  mock.on("GET /api/problems/{slug}/solve-times", () =>
    refuse(503, "server_unreachable", "There is no server"),
  );
  await open(mock);
  await click(tab());
  await waitFor(() =>
    expect(within(panel()).getByRole("button", { name: "Open Run 1: Wrong answer" })).toBeTruthy(),
  );
  expect(region().textContent).toContain("Solve times could not be loaded.");
});
