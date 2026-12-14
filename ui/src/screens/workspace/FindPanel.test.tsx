import { SearchQuery } from "@codemirror/search";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import fc from "fast-check";
import { createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { App } from "../../App";
import { createApi } from "../../api/client";
import { createMockApi } from "../../api/mock";
import { routes } from "../../routes";
import { findAll, MOST_COUNTED, placeOf } from "./find";

// CodeMirror reads the platform once, as it loads.
vi.hoisted(() => {
  Object.defineProperty(navigator, "platform", { value: "Linux x86_64", configurable: true });
});

const CODE = `class Solution:
    def longest(self, s):
        seen = {}
        left = 0
        for i, c in enumerate(s):
            if c in seen and seen[c] >= left:
                left = seen[c] + 1
        return left`;

function view(): EditorView {
  const editor = document.querySelector<HTMLElement>(".cm-editor");
  const found = editor && EditorView.findFromDOM(editor);
  if (!found) throw new Error("There is no editor");
  return found;
}

beforeEach(async () => {
  const router = createMemoryRouter(routes, { initialEntries: ["/problems/longest-substring"] });
  const mock = createMockApi();
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await waitFor(view, { timeout: 10_000 });
  await act(async () => {
    const to = view().state.doc.length;
    view().dispatch({ changes: { from: 0, to, insert: CODE }, selection: { anchor: 0 } });
    view().focus();
  });
});

const code = () => view().state.doc.toString();
const selected = () => {
  const { from, to } = view().state.selection.main;
  return { line: view().state.doc.lineAt(from).number, text: view().state.sliceDoc(from, to) };
};
/** Puts the cursor in the first `text`, or selects it. */
const put = (text: string, select = false) =>
  act(async () => {
    const anchor = code().indexOf(text);
    view().dispatch({ selection: { anchor, head: anchor + (select ? text.length : 0) } });
  });

const KEY_CODES: Record<string, number> = { Enter: 13, Escape: 27, F3: 114 };

/** A real key press where the focus is, as `Ctrl+Shift+Enter`. */
async function press(chord: string) {
  const parts = chord.split("+");
  const key = parts.pop() ?? "";
  await act(async () => {
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key,
      keyCode: KEY_CODES[key] ?? key.toUpperCase().charCodeAt(0),
      ctrlKey: parts.includes("Ctrl"),
      altKey: parts.includes("Alt"),
      shiftKey: parts.includes("Shift"),
    });
  });
}

const field = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name });
const type = (name: string, value: string) =>
  act(async () => void fireEvent.change(field(name), { target: { value } }));
const click = (name: string) =>
  act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const said = () => document.querySelector(".mc-find-count")?.textContent;
const panels = () => document.querySelectorAll(".mc-find").length;

describe("find", () => {
  test("Ctrl+F opens it on the word at the cursor, and Enter goes through the matches", async () => {
    await put("left = 0");
    await press("Ctrl+f");
    expect(document.activeElement).toBe(field("Find"));
    expect(field("Find").value).toBe("left");
    expect(said()).toBe("4 results");

    await press("Enter");
    expect(selected()).toEqual({ line: 4, text: "left" });
    expect(said()).toBe("1 of 4");
    await press("Enter");
    expect(said()).toBe("2 of 4");
    await press("Shift+Enter");
    await press("Shift+Enter");
    // Past the first comes the last.
    expect(said()).toBe("4 of 4");
    expect(selected().line).toBe(8);
    expect(document.activeElement).toBe(field("Find"));
  });

  test("goes to the first match from the cursor as it is typed", async () => {
    await put("{}");
    await press("Ctrl+f");
    await type("Find", "see");
    expect(selected()).toEqual({ line: 6, text: "see" });
    await type("Find", "seen[");
    expect(selected()).toEqual({ line: 6, text: "seen[" });
    expect(said()).toBe("1 of 2");
    await type("Find", "self");
    expect(selected()).toEqual({ line: 2, text: "self" });
  });

  test("a selection in one line is what is looked for, and one of several lines is not", async () => {
    await put("in seen", true);
    await press("Ctrl+f");
    expect(field("Find").value).toBe("in seen");
    await press("Escape");
    await put("{}\n        left", true);
    await press("Ctrl+f");
    expect(field("Find").value).toBe("in seen");
  });

  test("says when there is nothing, and when the pattern is not one", async () => {
    await press("Ctrl+f");
    await type("Find", "missing");
    expect(said()).toBe("No results");
    expect(field("Find").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("button", { name: "Next match" }).getAttribute("aria-disabled")).toBe(
      "true",
    );
    await press("Alt+r");
    await type("Find", "se(");
    expect(said()).toBe("Not a pattern");
    await type("Find", "se(en|lf)");
    expect(said()).toMatch(/of 5$/);
  });

  test("a pattern that matches nothing at all breaks nothing", async () => {
    await press("Ctrl+f");
    await press("Alt+r");
    await type("Find", "x*");
    await press("Enter");
    await press("Enter");
    expect(panels()).toBe(1);
    expect(code()).toBe(CODE);
  });

  test("case and whole words are minded when asked", async () => {
    await press("Ctrl+f");
    await type("Find", "S");
    const all = Number(said()?.split(" of ")[1]);
    await press("Alt+c");
    expect(screen.getByRole("button", { name: "Match case" }).ariaPressed).toBe("true");
    expect(said()).toBe("1 of 1");
    await press("Alt+c");
    await click("Whole word");
    const whole = Number(said()?.split(" of ")[1]);
    expect(whole).toBe(2);
    expect(all).toBeGreaterThan(whole);
  });

  test("Escape closes it, in the field and in the code, and F3 goes on without it", async () => {
    await put("seen");
    await press("Ctrl+f");
    await press("Enter");
    await press("Escape");
    expect(panels()).toBe(0);
    expect(view().hasFocus).toBe(true);
    await press("F3");
    expect(selected()).toEqual({ line: 6, text: "seen" });
    await press("Shift+F3");
    expect(selected()).toEqual({ line: 3, text: "seen" });

    await press("Ctrl+f");
    act(() => view().focus());
    await press("Escape");
    expect(panels()).toBe(0);
  });

  test("Escape leaves the wiki panel open", async () => {
    fireEvent.keyDown(window, { key: "w", code: "KeyW", altKey: true });
    const wiki = () => document.querySelector(".mc-ws-column-wiki");
    await waitFor(() => expect(wiki()).not.toBeNull());
    act(() => view().focus());
    await press("Ctrl+f");
    await press("Escape");
    expect(panels()).toBe(0);
    expect(wiki()).not.toBeNull();
    await press("Escape");
    await waitFor(() => expect(wiki()).toBeNull());
  });
});

describe("replace", () => {
  test("Ctrl+H opens it, Enter replaces one and Ctrl+Alt+Enter all the others", async () => {
    await put("left = 0");
    await press("Ctrl+h");
    expect(document.activeElement).toBe(field("Replace with"));
    await type("Replace with", "start");
    // The first press selects a match, as nothing was.
    await press("Enter");
    expect(code()).toBe(CODE);
    await press("Enter");
    expect(code()).toBe(CODE.replace("left", "start"));
    expect(said()).toBe("1 of 3");
    await press("Ctrl+Alt+Enter");
    expect(code()).toBe(CODE.replaceAll("left", "start"));
    expect(said()).toBe("No results");
  });

  test("with nothing to find, the find field comes first", async () => {
    await put("{}");
    await press("Ctrl+h");
    expect(document.activeElement).toBe(field("Find"));
  });

  test("the arrow shows and hides it, and Ctrl+F leaves it shown", async () => {
    await press("Ctrl+f");
    expect(screen.queryByRole("textbox", { name: "Replace with" })).toBeNull();
    await click("Replace");
    await press("Ctrl+f");
    expect(document.activeElement).toBe(field("Find"));
    await click("Replace");
    expect(screen.queryByRole("textbox", { name: "Replace with" })).toBeNull();
  });

  test("a pattern's groups are used, and what is typed is taken as it is without one", async () => {
    await press("Ctrl+h");
    await type("Find", "seen\\[(\\w)\\]");
    expect(said()).toBe("No results");
    await press("Alt+r");
    await type("Replace with", "seen.get($1)");
    await click("Replace all");
    expect(code()).toBe(CODE.replaceAll("seen[c]", "seen.get(c)"));
  });
});

describe("go to line", () => {
  const marked = () => document.querySelector(".mc-goto-line")?.textContent;

  test("Ctrl+G shows the line as it is typed, and Enter goes there", async () => {
    await press("Ctrl+g");
    expect(document.activeElement).toBe(field("Line"));
    expect(said()).toBe("Line 1 to 8");
    await type("Line", "4");
    expect(marked()).toBe("        left = 0");
    expect(selected().line).toBe(1);
    await press("Enter");
    expect(panels()).toBe(0);
    expect(marked()).toBeUndefined();
    expect(selected()).toEqual({ line: 4, text: "" });
    expect(view().hasFocus).toBe(true);
  });

  test("Escape leaves the cursor where it was", async () => {
    await put("seen");
    await press("Ctrl+g");
    await type("Line", "8");
    await press("Escape");
    expect(panels()).toBe(0);
    expect(selected().line).toBe(3);
    expect(view().hasFocus).toBe(true);
  });

  test("what is no line goes nowhere", async () => {
    await press("Ctrl+g");
    await type("Line", "left");
    expect(marked()).toBeUndefined();
    await press("Enter");
    expect(panels()).toBe(1);
  });

  test("there is one panel at a time, and a click in the code closes this one", async () => {
    await press("Ctrl+f");
    await press("Ctrl+g");
    expect(panels()).toBe(1);
    expect(document.activeElement).toBe(field("Line"));
    await press("Ctrl+f");
    expect(panels()).toBe(1);
    expect(document.activeElement).toBe(field("Find"));
    await press("Ctrl+g");
    await put("seen");
    expect(panels()).toBe(0);
  });

  test("a line past the end is the last one, and a column is taken too", () => {
    const state = EditorState.create({ doc: "ab\ncdef\ng" });
    expect(placeOf(state, "2")).toBe(3);
    expect(placeOf(state, " 2 : 3 ")).toBe(5);
    expect(placeOf(state, "2:")).toBe(3);
    expect(placeOf(state, "2:99")).toBe(7);
    expect(placeOf(state, "99")).toBe(8);
    expect(placeOf(state, "0")).toBe(0);
    expect(placeOf(state, "-1")).toBeNull();
    expect(placeOf(state, "")).toBeNull();
  });
});

describe("the count", () => {
  test("is that of the text's places, one after the other", () => {
    const letters = (max: number) =>
      fc.array(fc.constantFrom("a", "b", "(", "\\", "\n"), { maxLength: max });
    fc.assert(
      fc.property(letters(40), letters(3), (doc, text) => {
        const search = text.join("").replaceAll("\n", "");
        fc.pre(search !== "");
        const state = EditorState.create({ doc: doc.join("") });
        const { total, more } = findAll(state, new SearchQuery({ search, literal: true }));
        expect(total).toBe(doc.join("").split(search).length - 1);
        expect(more).toBe(false);
      }),
    );
  });

  test("stops where more does not matter", () => {
    const query = new SearchQuery({ search: "a", literal: true });
    const at = (length: number) => findAll(EditorState.create({ doc: "a".repeat(length) }), query);
    expect(at(MOST_COUNTED)).toMatchObject({ total: MOST_COUNTED, more: false });
    expect(at(MOST_COUNTED + 1)).toMatchObject({ total: MOST_COUNTED, more: true });
  });
});
