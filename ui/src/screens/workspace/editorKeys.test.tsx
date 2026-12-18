import { Text } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import fc from "fast-check";
import { createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { App } from "../../App";
import { createApi } from "../../api/client";
import { createMockApi } from "../../api/mock";
import { routes } from "../../routes";
import { deleteLeftTo, deleteRightTo, wordLeft, wordRight } from "./editorKeys";

// CodeMirror reads the platform once, as it loads.
vi.hoisted(() => {
  Object.defineProperty(navigator, "platform", { value: "Linux x86_64", configurable: true });
});

/** Every place the cursor stops, shown with `|`, going one way through `line`. */
function stops(line: string, motion: typeof wordLeft): string {
  const doc = Text.of([line]);
  const forward = motion === wordRight;
  const seen = new Set<number>();
  for (let pos = forward ? 0 : line.length; ; ) {
    const next = motion(doc, pos);
    if (next === pos) break;
    seen.add(next);
    pos = next;
  }
  return [...line, ""].map((char, at) => (seen.has(at) ? `|${char}` : char)).join("");
}

describe("words, where VS Code stops in Python", () => {
  test.each([
    [
      "    def two_sum(self, nums, target):",
      "    def| two_sum|(self|,| nums|,| target|):|",
      "|    |def |two_sum(|self, |nums, |target|):",
    ],
    [
      "        value_x = nums[0] + 10",
      "        value_x| =| nums|[0|]| +| 10|",
      "|        |value_x |= |nums[|0] |+ |10",
    ],
    [
      "self.seen.get(c, -1) >= start",
      "self|.seen|.get|(c|,| -1|)| >=| start|",
      "|self.|seen.|get(|c, |-|1) |>= |start",
    ],
    ["x = a_b2 # été 'déjà'", "x| =| a_b2| #| été| 'déjà|'|", "|x |= |a_b2 |# |été |'|déjà'"],
  ])("%s", (line, right, left) => {
    expect(stops(line, wordRight)).toBe(right);
    expect(stops(line, wordLeft)).toBe(left);
  });

  test("a line's end is left for the first word below, its start for the end above", () => {
    const doc = Text.of(["return a  ", "", "    pass"]);
    expect(wordRight(doc, 8)).toBe(10);
    expect(wordRight(doc, 10)).toBe(11);
    expect(wordRight(doc, 11)).toBe(20);
    expect(wordLeft(doc, 12)).toBe(11);
    expect(wordLeft(doc, 11)).toBe(7);
  });

  test("deleting takes a word, or the spaces alone when there are several", () => {
    const doc = Text.of(["    foo.bar    = 1", "x"]);
    expect(deleteLeftTo(doc, 11)).toBe(8);
    expect(deleteLeftTo(doc, 15)).toBe(11);
    expect(deleteLeftTo(doc, 4)).toBe(0);
    expect(deleteLeftTo(doc, 19)).toBe(18);
    expect(deleteRightTo(doc, 0)).toBe(4);
    expect(deleteRightTo(doc, 4)).toBe(7);
    expect(deleteRightTo(doc, 11)).toBe(15);
    expect(deleteRightTo(doc, 18)).toBe(19);
    expect(deleteRightTo(doc, 20)).toBe(20);
  });

  const code = fc
    .array(fc.constantFrom("a", "_", "1", "é", " ", "\t", ".", "(", ")", "=", ":", "\n"))
    .map((chars) => Text.of(chars.join("").split("\n")));

  test("every motion moves its own way, and only stands still at the document's end", () => {
    fc.assert(
      fc.property(code, fc.nat(), (doc, n) => {
        const pos = n % (doc.length + 1);
        for (const [motion, towards] of [
          [wordRight, 1],
          [deleteRightTo, 1],
          [wordLeft, -1],
          [deleteLeftTo, -1],
        ] as const) {
          const next = motion(doc, pos);
          expect(next).toBeGreaterThanOrEqual(0);
          expect(next).toBeLessThanOrEqual(doc.length);
          const end = towards > 0 ? doc.length : 0;
          if (pos === end) expect(next).toBe(pos);
          else expect(Math.sign(next - pos)).toBe(towards);
        }
      }),
    );
  });
});

async function open() {
  const router = createMemoryRouter(routes, { initialEntries: ["/problems/longest-substring"] });
  const mock = createMockApi();
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await screen.findByRole("tablist", { name: "Problem" });
  await waitFor(() => view());
}

function view(): EditorView {
  const editor = document.querySelector<HTMLElement>(".cm-editor");
  const found = editor && EditorView.findFromDOM(editor);
  if (!found) throw new Error("There is no editor");
  return found;
}

const code = () => view().state.doc.toString();

/** Puts `text` in the editor; `|` is the cursor, two of them a selection. */
const write = (text: string) =>
  act(async () => {
    const [before = "", middle = "", after] = text.split("|");
    view().dispatch({
      changes: { from: 0, to: view().state.doc.length, insert: text.replaceAll("|", "") },
    });
    view().dispatch({
      selection: {
        anchor: before.length,
        head: before.length + (after === undefined ? 0 : middle.length),
      },
    });
  });

const KEY_CODES: Record<string, number> = {
  Backspace: 8,
  Tab: 9,
  End: 35,
  Home: 36,
  ArrowLeft: 37,
  ArrowUp: 38,
  ArrowRight: 39,
  ArrowDown: 40,
  Delete: 46,
  d: 68,
  k: 75,
  l: 76,
  "/": 191,
};

/** A real key press, as `Ctrl+Shift+ArrowLeft`. */
async function press(chord: string) {
  const parts = chord.split("+");
  const key = parts.pop() ?? "";
  const shiftKey = parts.includes("Shift");
  await act(async () => {
    fireEvent.keyDown(view().contentDOM, {
      key: shiftKey && key.length === 1 ? key.toUpperCase() : key,
      keyCode: KEY_CODES[key],
      ctrlKey: parts.includes("Ctrl"),
      altKey: parts.includes("Alt"),
      shiftKey,
    });
  });
}

const selected = () =>
  view().state.selection.ranges.map(({ from, to }) => view().state.sliceDoc(from, to));
const head = () => view().state.selection.main.head;

describe("the editor's keys", () => {
  beforeEach(open);

  test("Ctrl+arrows move by word, and with Shift select by word", async () => {
    await write("|nums[0] += self.total");
    await press("Ctrl+ArrowRight");
    expect(head()).toBe(4);
    await press("Ctrl+ArrowRight");
    expect(head()).toBe(6);
    await press("Ctrl+Shift+ArrowRight");
    await press("Ctrl+Shift+ArrowRight");
    expect(selected()).toEqual(["] +="]);
    await write("nums[0] += self.total|");
    await press("Ctrl+Shift+ArrowLeft");
    await press("Ctrl+Shift+ArrowLeft");
    expect(selected()).toEqual(["self.total"]);
    await press("Ctrl+ArrowLeft");
    expect(head()).toBe(8);
  });

  test("Ctrl+Backspace and Ctrl+Delete delete by word", async () => {
    await write("total = nums[0]|");
    await press("Ctrl+Backspace");
    expect(code()).toBe("total = nums[0");
    await write("|total = 1");
    await press("Ctrl+Delete");
    expect(code()).toBe(" = 1");
  });

  test("Ctrl+D adds the next occurrence, and what is typed goes to each", async () => {
    await write("le|ft = 0\nleftmost = left");
    await press("Ctrl+d");
    expect(selected()).toEqual(["left"]);
    await press("Ctrl+d");
    expect(selected()).toEqual(["left", "left"]);
    await act(async () => view().dispatch(view().state.replaceSelection("lo")));
    expect(code()).toBe("lo = 0\nleftmost = lo");
  });

  test("Ctrl+Shift+L takes every occurrence of the word", async () => {
    await write("n|ums = nums + nums");
    await press("Ctrl+Shift+l");
    expect(selected()).toEqual(["nums", "nums", "nums"]);
  });

  test("Ctrl+L selects the line, and the next one each time", async () => {
    await write("a = 1\nb |= 2\nc = 3\nd = 4");
    await press("Ctrl+l");
    expect(selected()).toEqual(["b = 2\n"]);
    await press("Ctrl+l");
    expect(selected()).toEqual(["b = 2\nc = 3\n"]);
  });

  test("lines are deleted, moved, copied and commented", async () => {
    await write("a\n|b\nc");
    await press("Ctrl+Shift+k");
    expect(code()).toBe("a\nc");
    await press("Alt+ArrowUp");
    expect(code()).toBe("c\na");
    await press("Alt+ArrowDown");
    expect(code()).toBe("a\nc");
    await press("Shift+Alt+ArrowDown");
    expect(code()).toBe("a\nc\nc");
    await press("Ctrl+Shift+Alt+ArrowUp");
    expect(code()).toBe("a\nc\nc\nc");
    await press("Ctrl+/");
    expect(code()).toBe("a\nc\n# c\nc");
    // On an Italian keyboard `/` is Shift+7.
    await act(async () => {
      const at = { key: "/", keyCode: 55, ctrlKey: true, shiftKey: true };
      fireEvent.keyDown(view().contentDOM, at);
    });
    expect(code()).toBe("a\nc\nc\nc");
  });

  test("Ctrl+Home and Ctrl+End go to the ends of the code", async () => {
    await write("a\nb|\nc");
    await press("Ctrl+Shift+End");
    expect(selected()).toEqual(["\nc"]);
    await press("Ctrl+Home");
    expect(head()).toBe(0);
  });

  test("Tab writes spaces at the cursor, and indents a selection", async () => {
    await write("ab|c");
    await press("Tab");
    expect(code()).toBe("ab  c");
    await write("|ab|c");
    await press("Tab");
    expect(code()).toBe("    abc");
    await press("Shift+Tab");
    expect(code()).toBe("abc");
  });

  test("the editor says when something is selected, so the line's tint can go", async () => {
    await write("|abc");
    const editor = view().dom;
    expect(editor.classList.contains("mc-selecting")).toBe(false);
    await press("Ctrl+Shift+ArrowRight");
    expect(editor.classList.contains("mc-selecting")).toBe(true);
    await press("Ctrl+Home");
    expect(editor.classList.contains("mc-selecting")).toBe(false);
  });

  test("Alt+click and Ctrl+click add a cursor", () => {
    const adds = view().state.facet(EditorView.clickAddsSelectionRange)[0];
    expect(adds?.(new MouseEvent("mousedown", { altKey: true }))).toBe(true);
    expect(adds?.(new MouseEvent("mousedown", { ctrlKey: true }))).toBe(true);
    expect(adds?.(new MouseEvent("mousedown"))).toBe(false);
  });
});
