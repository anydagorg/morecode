import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "../App";
import { createApi, type Schemas } from "../api/client";
import { createMockApi, refuse } from "../api/mock";
import { routes } from "../routes";

const SOLUTION = (body: string) =>
  `class Solution:\n    def longestSubstring(self, s: str) -> int:\n        ${body}\n`;

async function open(mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: ["/problems/longest-substring"] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await opened();
  return { mock, router };
}

/** The tabs are drawn before the effect that makes the editor has run. */
async function opened() {
  await screen.findByRole("tablist", { name: "Problem" });
  await waitFor(() => view());
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const region = () => screen.getByRole("region", { name: "Console" });
const inConsole = () => within(region());
const view = () => {
  const editor = document.querySelector<HTMLElement>(".cm-editor");
  const found = editor && EditorView.findFromDOM(editor);
  if (!found) throw new Error("There is no editor");
  return found;
};
const code = () => view().state.doc.toString();
const write = (text: string) =>
  act(async () =>
    view().dispatch({
      changes: { from: 0, to: view().state.doc.length, insert: text },
      userEvent: "input.type",
    }),
  );
const said = (text: string) => waitFor(() => expect(region().textContent).toContain(text));
/** The tabs of the cases a run judged; the console's own tabs and the cases to try are others. */
const caseTabs = () =>
  [...region().querySelectorAll('[role="tablist"][aria-label="Cases"] [role="tab"]')].map((tab) =>
    tab.getAttribute("aria-label"),
  );
/** The value shown under `label` in the case on screen. */
const shown = (label: string) =>
  [...region().querySelectorAll("dt")].find((term) => term.textContent === label)
    ?.nextElementSibling?.textContent;

/** The card that compares a Submit with the reference. */
const compared = () =>
  inConsole()
    .queryAllByRole("figure", { name: "Your solution against the reference solution" })
    .map((card) => card.textContent);
const explained = () => region().querySelector(".mc-run-say")?.textContent;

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
    fail: () => act(async () => controller.error(new TypeError("network error"))),
  };
}

const cancelled: Schemas["RunEvent"] = {
  event: "finished",
  verdict: "cancelled",
  passed: 0,
  total: 2,
  runtime_ns: null,
  memory_bytes: null,
  cpu_time_ns: null,
  wall_time_ns: null,
  ref_ratio: null,
  comparison: null,
  failed_case: null,
  error: "the run was cancelled",
  syntax_error: null,
  stdout: "",
  stderr: "",
  submission: null,
  record_error: null,
};

test("a failing Run shows the case, Keep adds it, and the next Run includes it", async () => {
  const { mock } = await open();
  await write(SOLUTION("print(s)\n        return 3"));
  await click(button("Run"));
  await said("Wrong answer");
  expect(region().textContent).toContain("Run · 1 of 2 cases correct · 38 ms · 12.5 MB");
  expect(caseTabs()).toEqual(["Case 1: Accepted", "Case 2: Wrong answer"]);
  // The first failing case is the one shown.
  expect(shown("Input")).toBe('s = "abba"');
  expect(shown("Your output")).toBe("3");
  expect(shown("Expected")).toBe("2");
  expect(shown("Stdout")).toBe("seen\n");
  // The two values say what is wrong; the checker's message would only repeat them.
  expect(shown("Why")).toBeUndefined();

  await click(inConsole().getByRole("button", { name: "Diff" }));
  const diff = inConsole().getByRole("figure", { name: "Expected against your output" });
  expect(diff.querySelector("del")?.textContent).toContain("2");
  expect(diff.querySelector("ins")?.textContent).toContain("3");

  await click(button("Keep as test case"));
  await said("Kept in your test cases");
  expect(mock.data.cases.get("longest-substring")).toMatchObject([
    { input: ["abba"], expected: 2, origin: "kept", source_submission: 1 },
  ]);
  await click(screen.getByRole("tab", { name: "Test cases" }));
  expect(inConsole().getByRole("tab", { name: "Case 3 (yours)" })).toBeTruthy();
  await click(screen.getByRole("tab", { name: "Result" }));

  await click(button("Run"));
  await waitFor(() =>
    expect(caseTabs()).toEqual([
      "Case 1: Accepted",
      "Case 2: Wrong answer",
      "Case 3 (yours): Wrong answer",
    ]),
  );
  await click(inConsole().getByRole("tab", { name: "Case 3 (yours): Wrong answer" }));
  expect(shown("Input")).toBe('s = "abba"');
  expect(region().textContent).toContain("This is one of your test cases.");

  // The arrows move between the cases.
  await act(async () =>
    fireEvent.keyDown(inConsole().getByRole("tab", { name: "Case 3 (yours): Wrong answer" }), {
      key: "ArrowRight",
    }),
  );
  expect(document.activeElement?.getAttribute("aria-label")).toBe("Case 1: Accepted");
  expect(inConsole().queryByRole("button", { name: "Keep as test case" })).toBeNull();
  // Three runs and a Keep, each waited for in turn: beside the rest of the UI suite it ran past
  // Vitest's 5 s default (#198). This is the test's own budget; the checks are unchanged.
}, 30_000);

test("Submit shows every case, runtime and memory, and the Submissions tab lists it", async () => {
  await open();
  await write(SOLUTION("return 3"));
  await click(button("Run"));
  await said("Wrong answer");
  await write(SOLUTION("return len(s)"));
  await click(button("Submit"));
  await said("3 of 3 cases passed");
  expect(compared()).toEqual([
    "CPU time1.3× the referenceYours13 msReference10 msMemory" +
      "About the same as the referenceYours12.5 MBReference12.4 MB",
  ]);
  expect(screen.queryByRole("button", { name: "Show a hint" })).toBeNull();
  expect(region().textContent).toContain("Accepted");
  expect(caseTabs()).toEqual(["Case 1: Accepted", "Case 2: Accepted", "Case 3: Accepted"]);
  await write(SOLUTION("return 7"));

  await click(screen.getByRole("tab", { name: "Submissions" }));
  const panel = () => screen.getByRole("tabpanel", { name: "Submissions" });
  await waitFor(() => expect(within(panel()).getAllByRole("row")).toHaveLength(3));
  const rows = within(panel()).getAllByRole("row").slice(1);
  expect(rows.map((row) => within(row).getByRole("button").getAttribute("aria-label"))).toEqual([
    "Open Submit 2: Accepted",
    "Open Run 1: Wrong answer",
  ]);
  expect(rows[0]?.textContent).toContain("3/3");
  expect(rows[0]?.textContent).toContain("13 ms");
  expect(rows[0]?.textContent).toContain("12.5 MB");
  expect(rows[0]?.querySelector("time")?.getAttribute("datetime")).toBe("2026-12-01T09:02:00.000Z");
  const bars = within(panel()).getByRole("figure", {
    name: "Your best run against the reference solution",
  });
  expect(bars.textContent).toContain("13 ms");
  expect(bars.textContent).toContain("10 ms");
  expect(bars.textContent).toContain("1.3×");

  await click(within(panel()).getByRole("button", { name: "Open Run 1: Wrong answer" }));
  const diff = await within(panel()).findByRole("figure", {
    name: "Your draft against this submission's code",
  });
  expect(panel().textContent).toContain("− is in your editor now, + comes back with this code.");
  expect(diff.querySelector("del")?.textContent).toContain("return 7");
  expect(diff.querySelector("ins")?.textContent).toContain("return 3");
  expect(within(panel()).getByRole("region", { name: "Case 2" }).textContent).toContain("abba");
  // The diff follows the draft.
  await write(SOLUTION("return 3"));
  expect(panel().textContent).toContain("It is the same as your draft.");

  // A case can be kept from the history too.
  await click(within(panel()).getByRole("button", { name: "Keep as test case" }));
  await click(screen.getByRole("tab", { name: "Test cases" }));
  await waitFor(() =>
    expect(inConsole().getByRole("tab", { name: "Case 3 (yours)" })).toBeTruthy(),
  );
  await click(within(panel()).getByRole("button", { name: "All submissions" }));
  expect(within(panel()).getAllByRole("row")).toHaveLength(3);
});

test("Ctrl+Enter runs and Ctrl+Shift+Enter submits, from the editor, which adds no line", async () => {
  const { mock } = await open();
  await write(SOLUTION("return 3"));
  const press = (shiftKey: boolean) =>
    act(
      async () =>
        void fireEvent.keyDown(view().contentDOM, {
          key: "Enter",
          code: "Enter",
          keyCode: 13,
          ctrlKey: true,
          shiftKey,
        }),
    );
  await press(false);
  await said("Run · 1 of 2");
  await press(true);
  await said("Submit · 1 of 3");
  expect(code()).toBe(SOLUTION("return 3"));
  expect(mock.requests.filter((r) => /^POST \/api\/(runs|submissions)$/.test(r))).toEqual([
    "POST /api/runs",
    "POST /api/submissions",
  ]);
});

test("Ctrl+Shift+Enter while a Submit runs starts nothing and leaves the streak it noted", async () => {
  const mock = createMockApi();
  const stream = liveStream();
  mock.on("POST /api/submissions", () =>
    Response.json({ id: 9, total: 2, skipped: [] }, { status: 202 }),
  );
  mock.on("GET /api/runs/{id}/events", () => stream.response());
  await open(mock);
  await click(button("Submit"));
  await stream.send({ event: "started", total: 2 });
  await said("Running: 0 of 2 cases done");
  const asked = () => mock.requests.filter((r) => r.startsWith("GET /api/activity")).length;
  await waitFor(() => expect(asked()).toBe(1));
  await act(
    async () =>
      void fireEvent.keyDown(view().contentDOM, {
        key: "Enter",
        code: "Enter",
        keyCode: 13,
        ctrlKey: true,
        shiftKey: true,
      }),
  );
  // The streak before the Submit under way is not read again: it may already count its solve.
  expect(asked()).toBe(1);
  expect(mock.requests.filter((r) => r === "POST /api/submissions")).toHaveLength(1);
});

test("shows the place in the queue, the progress, and cancels", async () => {
  const mock = createMockApi();
  const stream = liveStream();
  const deletes: string[] = [];
  mock.on("POST /api/submissions", () =>
    Response.json({ id: 9, total: 2, skipped: [] }, { status: 202 }),
  );
  mock.on("GET /api/runs/{id}/events", () => stream.response());
  mock.on("DELETE /api/runs/{id}", (_request, { id = "" }) => {
    deletes.push(id);
    return new Response(null, { status: 204 });
  });
  const { router } = await open(mock);
  await click(button("Submit"));
  await said("Starting…");
  await stream.send({ event: "queued", position: 1 });
  await said("Waiting in the queue, position 2");
  expect((button("Run") as HTMLButtonElement).disabled).toBe(true);
  expect((button("Submit") as HTMLButtonElement).disabled).toBe(true);

  // Leaving the problem and coming back finds the run still followed.
  await act(async () => void router.navigate("/problems"));
  await screen.findByRole("table");
  await stream.send({ event: "queued", position: 0 });
  await act(async () => void router.navigate("/problems/longest-substring"));
  await opened();
  await said("Waiting in the queue, position 1");

  await stream.send({ event: "started", total: 2 });
  await said("Running: 0 of 2 cases done");
  await click(button("Cancel run"));
  expect(deletes).toEqual(["9"]);
  await stream.send(cancelled);
  await stream.end();
  await said("Cancelled");
  expect(screen.queryByRole("button", { name: "Cancel run" })).toBeNull();
  expect((button("Run") as HTMLButtonElement).disabled).toBe(false);
});

test("cancels a run that the server has not answered for yet", async () => {
  const mock = createMockApi();
  let answer!: (response: Response) => void;
  mock.on(
    "POST /api/runs",
    () =>
      new Promise<Response>((resolve) => {
        answer = resolve;
      }),
  );
  const stream = liveStream();
  const deletes: string[] = [];
  mock.on("GET /api/runs/{id}/events", () => stream.response());
  mock.on("DELETE /api/runs/{id}", (_request, { id = "" }) => {
    deletes.push(id);
    return new Response(null, { status: 204 });
  });
  await open(mock);
  await click(button("Run"));
  await click(button("Cancel run"));
  expect(deletes).toEqual([]);
  await act(async () => answer(Response.json({ id: 4, total: 2, skipped: [] }, { status: 202 })));
  await waitFor(() => expect(deletes).toEqual(["4"]));
});

test("survives an outage: the code stays, the stream is read again", async () => {
  const mock = createMockApi();
  const working = createMockApi();
  const down = () => refuse(503, "server_unreachable", "MoreCode is reconnecting to its server.");
  mock.on("POST /api/runs", down);
  await open(mock);
  await write(SOLUTION("return 3"));
  await click(button("Run"));
  await said("MoreCode is reconnecting to its server.");

  const stream = liveStream();
  mock.on("POST /api/runs", (request) => working.fetch(request));
  mock.on("GET /api/runs/{id}/events", () => stream.response());
  await click(inConsole().getByRole("button", { name: "Try again" }));
  await stream.send({ event: "started", total: 2 });
  await stream.fail();
  await said("Lost touch with this run");

  mock.on("GET /api/runs/{id}/events", down);
  await click(button("Reconnect"));
  await said("Lost touch with this run: MoreCode is reconnecting");

  mock.on("GET /api/runs/{id}/events", (request) => working.fetch(request));
  await click(button("Reconnect"));
  await said("Wrong answer");
  expect(caseTabs()).toHaveLength(2);
  expect(code()).toBe(SOLUTION("return 3"));
});

test("a stream that ends early can be read again, and a forgotten run says where it went", async () => {
  const mock = createMockApi();
  const stream = liveStream();
  mock.on("GET /api/runs/{id}/events", () => stream.response());
  await open(mock);
  await click(button("Run"));
  await stream.end();
  await said("The server closed the stream before the run ended.");
  mock.on("GET /api/runs/{id}/events", () => refuse(404, "unknown_run", "there is no run `1`"));
  await click(button("Reconnect"));
  await said("The server no longer has this run.");
});

test("a Submit that works but is too slow fails, says why, and leads to a hint", async () => {
  const { mock } = await open();
  await write(SOLUTION("return len(s)  # slow"));
  await click(button("Submit"));
  await said("Works, but too slow");
  expect(region().textContent).toContain("Submit · 3 of 3 cases correct");
  expect(explained()).toBe(
    "Your logic is right: all 3 cases gave the correct answer. It is not accepted because it " +
      "takes 852× the CPU time of the reference solution. Look for an approach that does less work.",
  );
  expect(compared()[0]).toContain("852× the reference · limit 50×");
  // Not solved, so it has no time.
  expect(region().textContent).not.toMatch(/solved in/i);
  expect(mock.data.submissions[0]).toMatchObject({ verdict: "too_slow", solve_time_seconds: null });

  // The slowest case is the one to look at.
  expect(caseTabs()).toEqual([
    "Case 1: Accepted",
    "Case 2: Accepted",
    "Case 3: Accepted, the slowest",
  ]);
  expect(shown("CPU time")).toBe("9.0 ms, the slowest case");

  await click(button("Show a hint"));
  const tab = screen.getByRole("tab", { name: "Hints" });
  expect(tab.getAttribute("aria-selected")).toBe("true");
  expect(document.activeElement).toBe(tab);
  const hints = screen.getByRole("tabpanel", { name: "Hints" });
  const unfolded = [...hints.querySelectorAll("details")].map((hint) => hint.open);
  expect(unfolded[0]).toBe(true);
  expect(unfolded.slice(1)).not.toContain(true);
});

test("says which of memory and time a Submit used too much of, and tips off a slowish one", async () => {
  await open();
  await write(SOLUTION("return len(s)  # heavy"));
  await click(button("Submit"));
  await said("Works, but uses too much memory");
  expect(explained()).toContain(
    "because it uses 183 MB more memory than the reference solution. Look for an approach that " +
      "keeps less at once.",
  );
  expect(compared()[0]).toContain("Memory183 MB more · limit 100 MB more");

  await write(SOLUTION("return len(s)  # slow # heavy"));
  await click(button("Submit"));
  await said("Works, but too slow and uses too much memory");
  expect(explained()).toContain(
    "takes 852× the CPU time of the reference solution and uses 183 MB more memory.",
  );

  await write(SOLUTION("return len(s)  # tip"));
  await click(button("Submit"));
  await said("Accepted");
  expect(explained()).toBe(
    "There is probably a faster approach: this one takes 13× the CPU time of the reference solution.",
  );
  expect(button("Show a hint")).toBeTruthy();
});

test("a Submit the time limit stopped is never said to work", async () => {
  await open();
  await write(SOLUTION("return len(s)  # stuck"));
  await click(button("Submit"));
  await said("Too slow to finish");
  expect(explained()).toBe(
    "The first 2 cases gave the correct answer, so the idea may be right. Case 3 was still " +
      "running after 10 s. The reference solution finishes all 3 in 10 ms.",
  );
  expect(compared()).toEqual([
    "CPU timeOver 971× the reference · limit 50×Yours> 10 sReference10 ms",
  ]);
  expect(region().textContent).not.toContain("Your logic is right");
});

test("a Submit says what it is doing, step by step", async () => {
  const mock = createMockApi();
  const stream = liveStream();
  mock.on("GET /api/runs/{id}/events", () => stream.response());
  await open(mock);
  await click(button("Submit"));
  await stream.send({ event: "started", total: 3 });
  await stream.send({ event: "step", step: "reference" });
  await said("Running the reference…");
  await stream.send({ event: "step", step: "solution" });
  await said("Running your solution: 0 of 3 cases done");
  await stream.send({ event: "step", step: "comparing" });
  await said("Comparing the two…");
  await stream.send(cancelled);
  await stream.end();
  await said("Cancelled");
});

test("shows a syntax error, and a traceback with the case that raised", async () => {
  await open();
  await write("class Solution:\n    def f(self\n");
  await click(button("Submit"));
  await said("SyntaxError on line 2: expected ':'");
  expect(caseTabs()).toEqual([]);

  await write(SOLUTION("raise ValueError"));
  await click(button("Run"));
  await said("Runtime error");
  expect(shown("Error")).toContain("Traceback (most recent call last)");
  expect(shown("Your output")).toBeUndefined();

  await click(screen.getByRole("tab", { name: "Submissions" }));
  const panel = screen.getByRole("tabpanel", { name: "Submissions" });
  await click(await within(panel).findByRole("button", { name: "Open Submit 1: Syntax error" }));
  await waitFor(() => expect(panel.textContent).toContain("SyntaxError on line 2"));
});

test("shows the examples, and adds, edits and deletes test cases, and says what is wrong with one", async () => {
  const { mock } = await open();
  await click(screen.getByRole("tab", { name: "Test cases" }));
  // The problem's examples first, read only; Run checks them, and Submit checks every case.
  const examples = () => inConsole().getByRole("tablist", { name: "Cases to try" });
  expect(
    within(examples())
      .getAllByRole("tab")
      .map((tab) => tab.textContent),
  ).toEqual(["Case 1", "Case 2", "Add case"]);
  expect((region().querySelector("input[readonly]") as HTMLInputElement).value).toBe('"abcabcbb"');
  expect(region().textContent).toContain("Run checks these 2 cases. Submit checks all 3.");

  await click(inConsole().getByRole("tab", { name: "Add case" }));
  const field = (name: string) => region().querySelector(`textarea[name="${name}"]`) as Element;
  const fill = (name: string, value: string) =>
    act(async () => void fireEvent.change(field(name), { target: { value } }));
  const cases = () => mock.data.cases.get("longest-substring") ?? [];

  await fill("s", "abba");
  await click(button("Add case"));
  await said("s: write it as JSON");
  await fill("s", "12");
  await click(button("Add case"));
  await said("invalid test case");
  expect(cases()).toEqual([]);

  await fill("s", '"abba"');
  await fill("expected", "2");
  await click(button("Add case"));
  await waitFor(() => expect(cases()).toMatchObject([{ input: ["abba"], expected: 2 }]));
  // The new case is open, as a form to change.
  await waitFor(() => expect(screen.getByRole("form", { name: "Edit test case 3" })).toBeTruthy());
  expect((field("s") as HTMLTextAreaElement).value).toBe('"abba"');
  expect(region().textContent).toContain("Run checks these 3 cases. Submit checks all 3.");

  // Folding the console away and back reads the list again, and keeps what is being edited.
  await click(button("Close the console"));
  await click(screen.getByRole("tab", { name: "Test cases" }));
  expect(screen.getByRole("form", { name: "Edit test case 3" })).toBeTruthy();
  await fill("s", '"tmmzuxt"');
  await fill("expected", "");
  await click(button("Save case"));
  await waitFor(() => expect(cases()).toMatchObject([{ input: ["tmmzuxt"], expected: null }]));
  expect(cases()).toHaveLength(1);

  // An edit whose old case cannot be deleted adds the new one once, and says so.
  mock.on("DELETE /api/problems/{slug}/cases/{id}", () =>
    refuse(503, "server_unreachable", "gone"),
  );
  await fill("s", '"au"');
  await click(button("Save case"));
  await said("Saved, but the old case is still there: gone");
  expect(cases()).toHaveLength(2);

  mock.on("DELETE /api/problems/{slug}/cases/{id}", (_request, { id = "" }) => {
    mock.data.cases.set(
      "longest-substring",
      cases().filter((one) => String(one.id) !== id),
    );
    return new Response(null, { status: 204 });
  });
  await click(button("Delete test case 4"));
  await click(await screen.findByRole("tab", { name: "Case 3 (yours)" }));
  await click(button("Delete test case 3"));
  await waitFor(() => expect(cases()).toEqual([]));
  // What is left to read is the examples.
  expect(inConsole().getByRole("tab", { name: "Case 1", selected: true })).toBeTruthy();
});

test("a case of yours deleted elsewhere while open is not deleted again when the form is saved", async () => {
  const mock = createMockApi();
  mock.data.cases.set("longest-substring", [
    {
      id: 7,
      input: ["abba"],
      expected: 2,
      created_at: 0,
      origin: "typed",
      source_submission: null,
    },
  ]);
  await open(mock);
  await click(screen.getByRole("tab", { name: "Test cases" }));
  await click(await inConsole().findByRole("tab", { name: "Case 3 (yours)" }));
  expect(screen.getByRole("form", { name: "Edit test case 3" })).toBeTruthy();
  // Another client deletes it; folding the console away and back reads the list again.
  mock.data.cases.set("longest-substring", []);
  await click(button("Close the console"));
  await click(screen.getByRole("tab", { name: "Test cases" }));
  await waitFor(() => expect(screen.getByRole("form", { name: "Add a test case" })).toBeTruthy());
  const deletes = () => mock.requests.filter((r) => r.startsWith("DELETE ")).length;
  await click(button("Add case"));
  await waitFor(() => expect(mock.data.cases.get("longest-substring")).toHaveLength(1));
  expect(deletes()).toBe(0);
  expect(region().textContent).not.toContain("the old case is still there");
});

test("says why a problem's own checker refused an answer", async () => {
  const mock = createMockApi();
  const detail = await (await mock.fetch(new Request("http://mock/api/problems/two-sum"))).json();
  mock.on("GET /api/problems/{slug}", () =>
    Response.json({ ...detail, checker: { kind: "custom" } }),
  );
  const stream = liveStream();
  mock.on("GET /api/runs/{id}/events", () => stream.response());
  await open(mock);
  await click(button("Run"));
  await stream.send({
    event: "case",
    index: 0,
    name: "pack:1",
    verdict: "wrong_answer",
    time_ns: 1,
    input: ["ab"],
    expected: [1],
    output: [2],
    output_truncated: false,
    message: "2 is not a queen's column",
    stdout: "",
    stderr: "",
  });
  await waitFor(() => expect(shown("Why")).toBe("2 is not a queen's column"));
});

test("names the call that went wrong in a design problem", async () => {
  const mock = createMockApi();
  const detail = await (await mock.fetch(new Request("http://mock/api/problems/two-sum"))).json();
  mock.on("GET /api/problems/{slug}", () =>
    Response.json({
      ...detail,
      design: [{ name: "getMin", returns: "int", params: [] }],
    }),
  );
  const stream = liveStream();
  mock.on("GET /api/runs/{id}/events", () => stream.response());
  await open(mock);
  await click(button("Run"));
  await stream.send({
    event: "case",
    index: 0,
    name: "pack:1",
    verdict: "wrong_answer",
    time_ns: 1,
    input: [[["push", -3], ["getMin"]]],
    expected: [null, -3],
    output: [null, -2],
    output_truncated: false,
    message: "call 2, getMin(): expected -3, got -2",
    stdout: "",
    stderr: "",
  });
  await waitFor(() => expect(shown("Why")).toBe("call 2, getMin(): expected -3, got -2"));
});
