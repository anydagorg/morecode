import { completionStatus, currentCompletions, selectedCompletion } from "@codemirror/autocomplete";
import { EditorView } from "@codemirror/view";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { App } from "../../App";
import { createApi } from "../../api/client";
import { createMockApi } from "../../api/mock";
import { routes } from "../../routes";
import { nodeClassesFor, STANDARD_MODULE_MEMBERS } from "./autocomplete";

// CodeMirror reads the platform once, as it loads.
vi.hoisted(() => {
  Object.defineProperty(navigator, "platform", { value: "Linux x86_64", configurable: true });
});

function view(): EditorView {
  const editor = document.querySelector<HTMLElement>(".cm-editor");
  const found = editor && EditorView.findFromDOM(editor);
  if (!found) throw new Error("There is no editor");
  return found;
}

async function open(mock = createMockApi(), path = "/problems/longest-substring") {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await screen.findByRole("tablist", { name: "Problem" });
  await waitFor(view);
  act(() => view().focus());
  return mock;
}

const code = () => view().state.doc.toString();

/** Puts `text` in the editor; `|` is the cursor, two of them a selection, and it counts as typing. */
const write = (text: string) =>
  act(async () => {
    const [before = "", middle = "", after] = text.split("|");
    const at = text.replaceAll("|", "");
    view().dispatch({
      changes: { from: 0, to: view().state.doc.length, insert: at },
      selection: {
        anchor: before.length,
        head: before.length + (after === undefined ? 0 : middle.length),
      },
      userEvent: "input.type",
    });
  });

const KEY_CODES: Record<string, number> = {
  " ": 32,
  Enter: 13,
  Escape: 27,
  Tab: 9,
  ArrowUp: 38,
  ArrowDown: 40,
};

/** A real key press in the editor, as `Ctrl+Shift+Enter`. */
async function press(chord: string) {
  const parts = chord.split("+");
  const key = parts.pop() ?? "";
  return act(async () => {
    const target = view().contentDOM;
    const notCancelled = fireEvent.keyDown(target, {
      key,
      code: key === " " ? "Space" : key,
      keyCode: KEY_CODES[key] ?? key.toUpperCase().charCodeAt(0),
      ctrlKey: parts.includes("Ctrl"),
      altKey: parts.includes("Alt"),
      shiftKey: parts.includes("Shift"),
    });
    return !notCancelled;
  });
}

const labels = () => currentCompletions(view().state).map((completion) => completion.label);

async function list(match: (found: string[]) => boolean = (found) => found.length > 0) {
  await waitFor(
    () => {
      expect(document.querySelector(".cm-tooltip-autocomplete")).not.toBeNull();
      expect(match(labels())).toBe(true);
    },
    { timeout: 3000 },
  );
  // CodeMirror ignores a key that accepts or moves for 75 ms after the list appears.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 100));
  });
  return labels();
}

const noList = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 180));
  });
  expect(completionStatus(view().state)).toBeNull();
  expect(document.querySelector(".cm-tooltip-autocomplete")).toBeNull();
};

const selected = () =>
  selectedCompletion(view().state)?.label ??
  document.querySelector(".cm-tooltip-autocomplete li[aria-selected]")?.textContent ??
  "";

describe("completion", () => {
  beforeEach(async () => {
    await open();
  });

  test("typing offers prelude names and functions, a local variable and a keyword", async () => {
    await write("total = 1\nhea");
    const offered = await list((found) => found.includes("heappush") && found.includes("heapq"));
    expect(offered).toContain("heappush");
    expect(offered).toContain("heapq");

    await press("Escape");
    await write("total = 1\ntot");
    await list((found) => found.includes("total"));

    await press("Escape");
    await write("ret");
    await list((found) => found.includes("return"));
  });

  test("heapq. offers its members and nothing else", async () => {
    const heapq = STANDARD_MODULE_MEMBERS.heapq ?? [];
    await write("heapq.");
    const offered = await list(
      (found) => found.length === heapq.length && found.every((label) => heapq.includes(label)),
    );
    expect(offered.sort()).toEqual([...heapq].sort());

    // Typing a member filters the same list, and it still has only heapq's names.
    await press("Escape");
    await write("heapq.heap");
    const filtered = await list(
      (found) => found.length > 0 && found.every((label) => label.startsWith("heap")),
    );
    expect(filtered.every((label) => heapq.includes(label))).toBe(true);
  });

  test("self. offers the class's own methods and attributes", async () => {
    await write(`class Solution:
    def helper(self):
        return 1

    def __init__(self):
        self.value = 0

    def run(self):
        self.`);
    const offered = await list(
      (found) =>
        found.includes("helper") &&
        found.includes("__init__") &&
        found.includes("run") &&
        found.includes("value"),
    );
    expect(offered).toEqual(expect.arrayContaining(["__init__", "helper", "run", "value"]));
    expect(offered).not.toContain("Counter");
    expect(offered).not.toContain("if");
  });

  test("nodes the problem has are offered, and the others are not", async () => {
    const mock = createMockApi();
    const detail = await (
      await mock.fetch(new Request("http://mock/api/problems/longest-substring"))
    ).json();
    mock.on("GET /api/problems/{slug}", () =>
      Response.json({
        ...detail,
        signature: {
          ...detail.signature,
          params: [
            { name: "root", type: "TreeNode" },
            { name: "head", type: "ListNode | None" },
          ],
        },
      }),
    );
    // Reopen with the problem's signature.
    cleanup();
    await open(mock);
    await write("Tree");
    await list((found) => found.includes("TreeNode"));
    expect(labels()).not.toContain("Node");

    await press("Escape");
    await write("List");
    await list((found) => found.includes("ListNode"));
    expect(labels()).not.toContain("Node");

    expect(
      nodeClassesFor({
        signature: {
          class: "Solution",
          method: "f",
          params: [{ name: "node", type: "GraphNode" }],
          returns: "int",
        },
        design: null,
      }),
    ).toEqual(["Node"]);
  });

  test("nothing opens in a string or a comment, or after an unknown dot", async () => {
    await write('x = "hea');
    await noList();
    await write("# hea");
    await noList();
    await write("nums = [1]\nnums.");
    await noList();
    await press("Ctrl+ ");
    await noList();
  });

  test("Ctrl+Space opens the list explicitly", async () => {
    await write("total = 1\n");
    await press("Ctrl+ ");
    await list((found) => found.includes("total") && found.includes("heappush"));
  });

  test("arrows move the selection, Enter and Tab accept, Escape closes", async () => {
    await write("hea");
    await list((found) => found.includes("heappush") && found.includes("heapq"));
    const first = selected();
    expect(first).not.toBe("");
    await press("ArrowDown");
    const second = selected();
    expect(second).not.toBe(first);
    await press("ArrowUp");
    expect(selected()).toBe(first);
    await press("Enter");
    expect(code()).toBe(first);
    expect(document.querySelector(".cm-tooltip-autocomplete")).toBeNull();

    await write("hea");
    await list((found) => found.includes("heappush") && found.includes("heapq"));
    const choice = selected();
    await press("Tab");
    expect(code()).toBe(choice);
  });

  test("Enter starts a new line after a word typed in full, and Tab indents", async () => {
    for (const typed of ["pass", "n = 1\nprint(n)\nn"]) {
      await write(typed);
      await list((found) => found.includes(typed.slice(typed.lastIndexOf("\n") + 1)));
      await press("Enter");
      expect(code()).toBe(`${typed}\n`);
      expect(document.querySelector(".cm-tooltip-autocomplete")).toBeNull();
    }
    await write("pass");
    await list((found) => found.includes("pass"));
    await press("Tab");
    expect(code()).toBe("pass    ");

    // Another name chosen with the arrows is still accepted.
    await write("break");
    await list((found) => found.includes("breakpoint"));
    await press("ArrowDown");
    expect(selected()).toBe("breakpoint");
    await press("Enter");
    expect(code()).toBe("breakpoint");
  });

  test("Ctrl+Enter and Ctrl+Shift+Enter run and submit with the list open, accepting nothing", async () => {
    const mock = createMockApi();
    cleanup();
    await open(mock);
    await write("hea");
    await list((found) => found.includes("heappush") && found.includes("heapq"));
    await press("Ctrl+Enter");
    await waitFor(() => expect(mock.requests).toContain("POST /api/runs"));
    expect(code()).toBe("hea");
    expect(document.querySelector(".cm-tooltip-autocomplete")).not.toBeNull();
    await list((found) => found.includes("heappush") && found.includes("heapq"));
    await press("Ctrl+Shift+Enter");
    await waitFor(() => expect(mock.requests).toContain("POST /api/submissions"));
    expect(code()).toBe("hea");
    expect(mock.requests.filter((r) => /^POST \/api\/(runs|submissions)$/.test(r))).toEqual([
      "POST /api/runs",
      "POST /api/submissions",
    ]);
  });

  test("Escape closes the list first, leaving the wiki and find panels open", async () => {
    fireEvent.keyDown(window, { key: "w", code: "KeyW", altKey: true });
    const wiki = () => document.querySelector(".mc-ws-column-wiki");
    await waitFor(() => expect(wiki()).not.toBeNull());
    act(() => view().focus());
    await write("hea");
    await list();
    await press("Escape");
    expect(document.querySelector(".cm-tooltip-autocomplete")).toBeNull();
    expect(wiki()).not.toBeNull();
    await press("Escape");
    await waitFor(() => expect(wiki()).toBeNull());

    await press("Ctrl+f");
    expect(document.querySelectorAll(".mc-find")).toHaveLength(1);
    act(() => view().focus());
    await write("hea");
    await list();
    await press("Escape");
    expect(document.querySelector(".cm-tooltip-autocomplete")).toBeNull();
    expect(document.querySelectorAll(".mc-find")).toHaveLength(1);
    await press("Escape");
    expect(document.querySelectorAll(".mc-find")).toHaveLength(0);
  });

  test("Escape then Tab still leaves the editor, and Tab indents with no list open", async () => {
    await write("ab|c");
    await press("Tab");
    expect(code()).toBe("ab  c");

    const escaped = fireEvent.keyDown(view().contentDOM, { key: "Escape", keyCode: 27 });
    expect(escaped).toBe(true);
    const tab = fireEvent.keyDown(view().contentDOM, {
      key: "Tab",
      code: "Tab",
      keyCode: 9,
    });
    expect(tab).toBe(true);
  });
});
