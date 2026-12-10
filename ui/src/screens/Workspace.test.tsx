import { forceLinting, forEachDiagnostic } from "@codemirror/lint";
import { EditorView } from "@codemirror/view";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi, refuse } from "../api/mock";
import { routes } from "../routes";

const LONGEST = "Longest Substring Without Repeating Characters";
const STARTER = "class Solution:\n    def longestSubstring(self, s: str) -> int:\n        pass\n";

afterEach(() => vi.useRealTimers());

async function open(mock = createMockApi(), path = "/workspace/longest-substring") {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  await opened();
  return { mock, router, api };
}

/** The tabs are drawn before the effect that makes the editor has run. */
async function opened() {
  await screen.findByRole("tablist");
  await waitFor(() => view());
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const button = (name: string) => screen.getByRole("button", { name });
const tab = (name: string) => screen.getByRole("tab", { name });
const panel = () => screen.getByRole("tabpanel");
const status = () => screen.getByRole("status").textContent;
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
const saved = (mock: ReturnType<typeof createMockApi>) =>
  mock.data.drafts.get("longest-substring")?.code;
const settle = (check: () => void) => waitFor(check, { timeout: 3000 });

test("shows the question, the hints one fold each, the solution and the submissions", async () => {
  await open();
  expect(screen.getByRole("heading", { level: 1, name: LONGEST })).toBeTruthy();
  expect(within(panel()).getByText("Medium")).toBeTruthy();
  expect(within(panel()).getByRole("heading", { name: "Constraints" })).toBeTruthy();
  const video = within(panel()).getByRole("link", { name: `Video: ${LONGEST}` });
  expect(video.getAttribute("href")).toBe("https://example.org/videos/walkthrough");
  expect(video.getAttribute("target")).toBe("_blank");
  expect(tab("Question").getAttribute("aria-selected")).toBe("true");

  await click(tab("Hints"));
  const folds = panel().querySelectorAll("details");
  expect(folds).toHaveLength(2);
  expect([...folds].map((fold) => fold.open)).toEqual([false, false]);
  await click(within(panel()).getByText("Hint 2"));
  expect([...folds].map((fold) => fold.open)).toEqual([false, true]);

  await click(tab("Solution"));
  expect(within(panel()).getByRole("heading", { name: "Sliding window" })).toBeTruthy();

  await click(tab("Submissions"));
  await waitFor(() => expect(panel().textContent).toContain("Nothing run or submitted yet."));

  // The arrows move between the tabs, and a fold stays as it was left.
  await act(async () => fireEvent.keyDown(tab("Submissions"), { key: "ArrowRight" }));
  expect(document.activeElement).toBe(tab("Question"));
  await act(async () => fireEvent.keyDown(tab("Question"), { key: "ArrowRight" }));
  expect(panel().querySelectorAll("details")[1]?.open).toBe(true);

  expect(document.body.textContent).not.toMatch(/python/i);
});

test("says that the video needs a connection when there is none", async () => {
  const offline = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  await open();
  expect(screen.queryByRole("link", { name: `Video: ${LONGEST}` })).toBeNull();
  expect(panel().textContent).toContain("needs a connection");
  offline.mockRestore();
  await act(async () => window.dispatchEvent(new Event("online")));
  expect(screen.getByRole("link", { name: `Video: ${LONGEST}` })).toBeTruthy();
});

test("renders no raw HTML and fetches no image from a statement", async () => {
  const mock = createMockApi();
  const detail = await (await mock.fetch(new Request("http://mock/api/problems/two-sum"))).json();
  mock.on("GET /api/problems/{slug}", () =>
    Response.json({
      ...detail,
      statement: [
        "![inline](data:image/png;base64,iVBORw0KGgo=)",
        "![remote](https://example.org/a.png)",
        "![beside](diagram.png)",
        '<img src="x" onerror="alert(1)">',
        "[bad](javascript:alert(1)) [anchor](#settings)",
      ].join("\n\n"),
    }),
  );
  await open(mock, "/workspace/two-sum");
  const images = panel().querySelectorAll("img");
  expect([...images].map((img) => img.getAttribute("alt"))).toEqual(["inline"]);
  expect(within(panel()).getByRole("link", { name: "remote (online)" })).toBeTruthy();
  expect(panel().textContent).toContain("[beside]");
  expect(within(panel()).queryByRole("link", { name: "bad" })).toBeNull();
  expect(within(panel()).queryByRole("link", { name: "anchor" })).toBeNull();
});

test("stars the problem from every tab, and the list shows it", async () => {
  const mock = createMockApi();
  const { router } = await open(mock);
  const star = () => button(`Star ${LONGEST}`);
  expect(star().getAttribute("aria-pressed")).toBe("true");

  for (const name of ["Question", "Hints", "Solution", "Submissions"]) {
    await click(tab(name));
    expect(star()).toBeTruthy();
  }
  await click(star());
  expect(star().getAttribute("aria-pressed")).toBe("false");
  await settle(() => expect(mock.data.problems[1]?.starred).toBe(false));
  await click(star());
  await settle(() => expect(mock.data.problems[1]?.starred).toBe(true));
  await click(star());
  await settle(() => expect(mock.data.problems[1]?.starred).toBe(false));

  await act(async () => void router.navigate("/problems"));
  await screen.findByRole("table");
  expect(star().getAttribute("aria-pressed")).toBe("false");
});

test("puts a refused star back, and says so", async () => {
  const mock = createMockApi();
  mock.on("DELETE /api/stars/{slug}", () => refuse(500, "internal_error", "The disk is full"));
  await open(mock);
  await click(button(`Star ${LONGEST}`));
  expect((await screen.findByRole("alert")).textContent).toContain("The disk is full");
  expect(button(`Star ${LONGEST}`).getAttribute("aria-pressed")).toBe("true");
});

test("saves the draft as it is typed, and brings it back after a restart", async () => {
  const mock = createMockApi();
  await open(mock);
  expect(code()).toBe(STARTER);
  expect(status()).toBe("Saved");

  await write("answer = 1\n");
  expect(status()).toBe("Saving…");
  expect(mock.requests.filter((r) => r.startsWith("PUT /api/drafts"))).toHaveLength(0);
  await settle(() => expect(saved(mock)).toBe("answer = 1\n"));
  await settle(() => expect(status()).toBe("Saved"));

  // A new page over the same server.
  cleanup();
  localStorage.clear();
  await open(mock);
  expect(code()).toBe("answer = 1\n");
});

test("sends what is waiting when the problem is left", async () => {
  const mock = createMockApi();
  const { router } = await open(mock);
  await write("left = True\n");
  await act(async () => void router.navigate("/problems"));
  await settle(() => expect(saved(mock)).toBe("left = True\n"));
  await act(async () => void router.navigate("/workspace/longest-substring"));
  await opened();
  expect(code()).toBe("left = True\n");
});

test("keeps the draft through an outage, retries, and lets the user retry", async () => {
  const mock = createMockApi();
  let down = true;
  const put = vi.fn();
  mock.on("PUT /api/drafts/{slug}", async (request) => {
    put();
    if (down) return refuse(503, "server_unreachable", "There is no server");
    const { code } = (await request.json()) as { code: string };
    mock.data.drafts.set("longest-substring", { code, saved_at: 1 });
    return Response.json({ code, saved_at: 1 });
  });
  const { router } = await open(mock);
  await write("kept = 1\n");
  await settle(() => expect(status()).toBe("Not saved: There is no server"));

  // Leaving and coming back during the outage shows the unsaved code, not the server's.
  await act(async () => void router.navigate("/problems"));
  await screen.findByRole("table");
  await act(async () => void router.navigate("/workspace/longest-substring"));
  await opened();
  expect(code()).toBe("kept = 1\n");

  const before = put.mock.calls.length;
  down = false;
  await click(button("Retry now"));
  await settle(() => expect(saved(mock)).toBe("kept = 1\n"));
  expect(put.mock.calls.length).toBe(before + 1);
  expect(status()).toBe("Saved");
});

test("restores what a closed window had not sent, unless the draft changed elsewhere", async () => {
  const mock = createMockApi();
  mock.on("PUT /api/drafts/{slug}", () => refuse(503, "server_unreachable", "gone"));
  await open(mock);
  await write("unsent = 1\n");
  cleanup();

  // The window is opened again: a new page, so nothing in memory, only `localStorage`.
  const again = createMockApi();
  await open(again);
  expect(code()).toBe("unsent = 1\n");
  await settle(() => expect(saved(again)).toBe("unsent = 1\n"));
  cleanup();

  const other = createMockApi();
  other.on("PUT /api/drafts/{slug}", () => refuse(503, "server_unreachable", "gone"));
  await open(other);
  await write("stale = 1\n");
  cleanup();
  const elsewhere = createMockApi();
  elsewhere.data.drafts.set("longest-substring", { code: "from_the_cli = 1\n", saved_at: 99 });
  await open(elsewhere);
  expect(code()).toBe("from_the_cli = 1\n");
});

test("resets to the starter code after asking", async () => {
  const mock = createMockApi();
  mock.data.drafts.set("longest-substring", { code: "mine = 1\n", saved_at: 1 });
  await open(mock);
  await click(button("Reset"));
  await click(button("Cancel"));
  expect(code()).toBe("mine = 1\n");

  await click(button("Reset"));
  await click(button("Reset code"));
  expect(code()).toBe(STARTER);
  await settle(() => expect(mock.data.drafts.size).toBe(0));
  await settle(() => expect(status()).toBe("Saved"));
  expect(mock.requests).not.toContain("PUT /api/drafts/longest-substring");
});

test("formats from the button and from the save shortcut", async () => {
  const mock = createMockApi();
  await open(mock);
  await write("x = 1   \n\n\n");
  await click(button("Format"));
  await settle(() => expect(code()).toBe("x = 1\n"));
  await settle(() => expect(saved(mock)).toBe("x = 1\n"));

  await write("y = 2  \n");
  const shortcut = new KeyboardEvent("keydown", { key: "s", ctrlKey: true, cancelable: true });
  await act(async () => void window.dispatchEvent(shortcut));
  expect(shortcut.defaultPrevented).toBe(true);
  await settle(() => expect(code()).toBe("y = 2\n"));

  mock.on("POST /api/format", () => refuse(422, "syntax_error", "Line 1 does not parse"));
  await click(button("Format"));
  expect((await screen.findByRole("alert")).textContent).toContain("Line 1 does not parse");
});

test("marks what ruff finds, and applies its safe fix", async () => {
  await open();
  await write("import os\nimport re\nre.compile('é😀')\n");
  await act(async () => forceLinting(view()));
  const found = () => {
    const all: { message: string; from: number; to: number; fixes: string[] }[] = [];
    forEachDiagnostic(view().state, (diagnostic, from, to) => {
      all.push({
        message: diagnostic.message,
        from,
        to,
        fixes: (diagnostic.actions ?? []).map((action) => action.name),
      });
    });
    return all;
  };
  await settle(() => expect(found()).toHaveLength(1));
  expect(found()[0]).toEqual({
    message: "`os` imported but unused",
    from: 7,
    to: 9,
    fixes: ["Remove unused import: `os`"],
  });

  forEachDiagnostic(view().state, (diagnostic, from, to) => {
    act(() => diagnostic.actions?.[0]?.apply(view(), from, to));
  });
  expect(code()).toBe("import re\nre.compile('é😀')\n");
});

test("offers no quick fix that is not safe, and survives a lint that fails", async () => {
  const mock = createMockApi();
  mock.on("POST /api/lint", () =>
    Response.json({
      diagnostics: [
        {
          code: "F841",
          message: "unused variable",
          span: { from: 0, to: 1 },
          fix: { message: "Remove it", applicability: "unsafe", edits: [] },
        },
      ],
    }),
  );
  await open(mock);
  await act(async () => forceLinting(view()));
  await settle(() => {
    let actions: number | undefined;
    forEachDiagnostic(view().state, (diagnostic) => {
      actions = diagnostic.actions?.length;
    });
    expect(actions).toBe(0);
  });

  mock.on("POST /api/lint", () => refuse(503, "server_unreachable", "no server"));
  await write("z = 1\n");
  await act(async () => forceLinting(view()));
  expect((await screen.findByRole("alert")).textContent).toContain("Lint is not available");
});

test("lints again once the server is back", async () => {
  const mock = createMockApi();
  const working = createMockApi();
  mock.on("POST /api/lint", () => refuse(503, "server_unreachable", "no server"));
  mock.on("PUT /api/drafts/{slug}", () => refuse(503, "server_unreachable", "no server"));
  await open(mock);
  await write("import os\n");
  await act(async () => forceLinting(view()));
  await settle(() => expect(status()).toBe("Not saved: no server"));

  mock.on("POST /api/lint", (request) => working.fetch(request));
  mock.on("PUT /api/drafts/{slug}", (request) => working.fetch(request));
  await click(button("Retry now"));
  await settle(() => expect(screen.queryByRole("alert")).toBeNull());
  await settle(() => expect(document.querySelector(".cm-lintRange")).not.toBeNull());
});

test("resizes the panels from the keyboard and remembers the size", async () => {
  await open();
  const divider = () => screen.getByRole("separator", { name: "Resize the panels" });
  expect(divider().getAttribute("aria-valuenow")).toBe("45");
  await act(async () => fireEvent.keyDown(divider(), { key: "ArrowRight" }));
  await act(async () => fireEvent.keyDown(divider(), { key: "ArrowRight" }));
  expect(divider().getAttribute("aria-valuenow")).toBe("49");
  cleanup();
  await open();
  expect(divider().getAttribute("aria-valuenow")).toBe("49");
  await act(async () => fireEvent.keyDown(divider(), { key: "End" }));
  expect(divider().getAttribute("aria-valuenow")).toBe("80");
});

test("counts the time while the window shows, and stores it", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  let hidden = false;
  const visibility = vi
    .spyOn(document, "visibilityState", "get")
    .mockImplementation(() => (hidden ? "hidden" : "visible"));
  const hide = async (value: boolean) => {
    hidden = value;
    await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
  };
  const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

  const mock = createMockApi();
  mock.data.time.set("longest-substring", 60);
  const router = createMemoryRouter(routes, {
    initialEntries: ["/workspace/longest-substring"],
  });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  for (let i = 0; i < 20 && !screen.queryByRole("timer"); i += 1) await pass(1);
  const timer = () => screen.getByRole("timer").textContent;
  expect(timer()).toBe("01:00");

  await pass(3000);
  expect(timer()).toBe("01:03");
  await hide(true);
  expect(mock.data.time.get("longest-substring")).toBe(63);
  await pass(60_000);
  expect(timer()).toBe("01:03");
  await hide(false);
  await pass(12_000);
  expect(timer()).toBe("01:15");
  // Stored every ten seconds while it runs.
  expect(mock.data.time.get("longest-substring")).toBeGreaterThanOrEqual(73);

  await act(async () => void router.navigate("/settings"));
  await pass(10);
  expect(mock.data.time.get("longest-substring")).toBe(75);
  visibility.mockRestore();
});

test("says why a problem cannot be opened, and tries again", async () => {
  const mock = createMockApi();
  let down = true;
  const draft = { code: "back = 1\n", saved_at: 1 };
  mock.on("GET /api/drafts/{slug}", () =>
    down ? refuse(503, "server_unreachable", "There is no server") : Response.json(draft),
  );
  const router = createMemoryRouter(routes, {
    initialEntries: ["/workspace/longest-substring"],
  });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  expect((await screen.findByRole("alert")).textContent).toContain("There is no server");
  down = false;
  await click(button("Try again"));
  await opened();
  expect(code()).toBe("back = 1\n");
});

test("typing in a 300-line file takes under 16 ms a keystroke", async () => {
  const mock = createMockApi();
  const lines = Array.from({ length: 100 }, (_, i) =>
    [
      `def window_${i}(s: str, left: int = ${i}) -> int:`,
      `    seen = {c: n for n, c in enumerate(s) if c != "${i}"}  # ${i}`,
      "    return max(seen.values(), default=left)",
    ].join("\n"),
  ).join("\n");
  mock.data.drafts.set("longest-substring", { code: lines, saved_at: 1 });
  await open(mock);
  expect(view().state.doc.lines).toBe(300);

  const times: number[] = [];
  let at = view().state.doc.line(150).to;
  for (let i = 0; i < 120; i += 1) {
    const before = performance.now();
    act(() =>
      view().dispatch({
        changes: { from: at, insert: "x" },
        selection: { anchor: at + 1 },
        userEvent: "input.type",
      }),
    );
    // The first ones only warm the code up.
    if (i >= 20) times.push(performance.now() - before);
    at += 1;
  }
  // As in the Problems test: the machine's other work only adds time, so take the lower quartile.
  const typical = times.sort((a, b) => a - b)[Math.floor(times.length / 4)] ?? Number.NaN;
  console.info(`keystroke in a 300-line file: ${typical.toFixed(2)} ms`);
  expect(typical).toBeLessThan(16);
});
