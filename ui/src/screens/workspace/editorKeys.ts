/*
 * VS Code's Linux editing keys, where CodeMirror's default keymap does something else or nothing.
 * They go before `defaultKeymap`, and only on Linux and Windows: a Mac keeps CodeMirror's keys.
 */
import { addCursorAbove, addCursorBelow, copyLineDown, copyLineUp } from "@codemirror/commands";
import { selectNextOccurrence } from "@codemirror/search";
import {
  countColumn,
  EditorSelection,
  type SelectionRange,
  type StateCommand,
  type Text,
} from "@codemirror/state";
import { type Command, EditorView, type KeyBinding } from "@codemirror/view";

/* Words, as VS Code finds them: a run of letters, digits and `_`, or a run of punctuation. */

const PUNCTUATION = new Set("`~!@#$%^&*()-=+[{]}\\|;:'\",.<>/?");

type Kind = "word" | "punctuation" | "space";

function kindOf(char: string | undefined): Kind {
  if (char === undefined || char === " " || char === "\t") return "space";
  return PUNCTUATION.has(char) ? "punctuation" : "word";
}

interface Run {
  /** Where the run is in its line: from `start` up to, not including, `end`. */
  readonly start: number;
  readonly end: number;
  /** A single punctuation mark with a word right behind it, the way the cursor is going. */
  readonly lone: boolean;
}

/** The first run in `line` from `column` on. */
function runAfter(line: string, column: number): Run | null {
  let start = column;
  while (start < line.length && kindOf(line[start]) === "space") start += 1;
  if (start >= line.length) return null;
  const kind = kindOf(line[start]);
  let end = start + 1;
  while (end < line.length && kindOf(line[end]) === kind) end += 1;
  const lone = kind === "punctuation" && end - start === 1 && kindOf(line[end]) === "word";
  return { start, end, lone };
}

/** The last run in `line` before `column`. */
function runBefore(line: string, column: number): Run | null {
  let last = column - 1;
  while (last >= 0 && kindOf(line[last]) === "space") last -= 1;
  if (last < 0) return null;
  const kind = kindOf(line[last]);
  let start = last;
  while (start > 0 && kindOf(line[start - 1]) === kind) start -= 1;
  let end = last + 1;
  while (end < line.length && kindOf(line[end]) === kind) end += 1;
  const lone = kind === "punctuation" && end - start === 1 && kindOf(line[start - 1]) === "word";
  return { start, end, lone };
}

/** Where Ctrl+Right goes from `pos`: the end of a word, over a lone mark before one. */
export function wordRight(doc: Text, pos: number): number {
  let line = doc.lineAt(pos);
  let column = pos - line.from;
  if (pos === line.to && line.number < doc.lines) {
    line = doc.line(line.number + 1);
    column = 0;
  }
  let run = runAfter(line.text, column);
  if (run?.lone) run = runAfter(line.text, run.end);
  return run ? line.from + run.end : line.to;
}

/** Where Ctrl+Left goes from `pos`: the start of a word, over a lone mark after one. */
export function wordLeft(doc: Text, pos: number): number {
  let line = doc.lineAt(pos);
  if (pos === line.from && line.number > 1) line = doc.line(line.number - 1);
  // The end of the line above when the line was left, else where the cursor is.
  const column = Math.min(pos - line.from, line.length);
  let run = runBefore(line.text, column);
  if (run?.lone) run = runBefore(line.text, run.start);
  return run ? line.from + run.start : line.from;
}

/** Where Ctrl+Backspace deletes back to. Two spaces or more go on their own. */
export function deleteLeftTo(doc: Text, pos: number): number {
  const line = doc.lineAt(pos);
  const column = pos - line.from;
  if (column === 0) return Math.max(pos - 1, 0);
  let spaces = column;
  while (spaces > 0 && kindOf(line.text[spaces - 1]) === "space") spaces -= 1;
  if (column - spaces > 1) return line.from + spaces;
  return line.from + (runBefore(line.text, column)?.start ?? 0);
}

/** Where Ctrl+Delete deletes up to. Two spaces or more go on their own. */
export function deleteRightTo(doc: Text, pos: number): number {
  const line = doc.lineAt(pos);
  const column = pos - line.from;
  let spaces = column;
  while (spaces < line.length && kindOf(line.text[spaces]) === "space") spaces += 1;
  if (spaces - column > 1) return line.from + spaces;
  const run = runAfter(line.text, column);
  if (run) return line.from + run.end;
  if (pos < line.to || line.number === doc.lines) return line.to;
  const next = doc.line(line.number + 1);
  return next.from + (runAfter(next.text, 0)?.start ?? next.length);
}

/* The commands. */

type Motion = (doc: Text, pos: number) => number;

function move(motion: Motion, extend: boolean): StateCommand {
  return ({ state, dispatch }) => {
    const next = (range: SelectionRange) => {
      const head = motion(state.doc, range.head);
      return extend ? EditorSelection.range(range.anchor, head) : EditorSelection.cursor(head);
    };
    const { ranges, mainIndex } = state.selection;
    dispatch(
      state.update({
        selection: EditorSelection.create(ranges.map(next), mainIndex),
        scrollIntoView: true,
        userEvent: "select",
      }),
    );
    return true;
  };
}

function erase(motion: Motion, userEvent: "delete.backward" | "delete.forward"): StateCommand {
  return ({ state, dispatch }) => {
    if (state.readOnly) return false;
    const changes = state.changeByRange((range) => {
      let { from, to } = range;
      if (range.empty) {
        const other = motion(state.doc, from);
        [from, to] = other < from ? [other, from] : [from, other];
      }
      return { changes: { from, to }, range: EditorSelection.cursor(from) };
    });
    dispatch(state.update(changes, { scrollIntoView: true, userEvent }));
    return true;
  };
}

/** Ctrl+L: the whole line, and one more with each press. */
export const selectLines: StateCommand = ({ state, dispatch }) => {
  const ranges = state.selection.ranges.map(({ from, to }) =>
    EditorSelection.range(
      state.doc.lineAt(from).from,
      Math.min(state.doc.lineAt(to).to + 1, state.doc.length),
    ),
  );
  dispatch(
    state.update({
      selection: EditorSelection.create(ranges, state.selection.mainIndex),
      scrollIntoView: true,
      userEvent: "select",
    }),
  );
  return true;
};

/** Ctrl+Shift+L: a cursor at every place Ctrl+D would get to, one press at a time. */
export const selectAllOccurrences: StateCommand = ({ state, dispatch }) => {
  let now = state;
  const step = () =>
    selectNextOccurrence({
      state: now,
      dispatch: (transaction) => {
        now = transaction.state;
      },
    });
  let before = now.selection;
  while (step() && !now.selection.eq(before)) before = now.selection;
  if (now === state) return false;
  dispatch(
    state.update({ selection: now.selection, scrollIntoView: true, userEvent: "select.matches" }),
  );
  return true;
};

/** Tab with nothing selected writes spaces up to the next stop, where the cursor is. */
export const insertSpaces: StateCommand = ({ state, dispatch }) => {
  if (state.readOnly || state.selection.ranges.some((range) => !range.empty)) return false;
  const changes = state.changeByRange(({ from }) => {
    const line = state.doc.lineAt(from);
    const column = countColumn(line.text, state.tabSize, from - line.from);
    const insert = " ".repeat(state.tabSize - (column % state.tabSize));
    return { changes: { from, insert }, range: EditorSelection.cursor(from + insert.length) };
  });
  dispatch(state.update(changes, { scrollIntoView: true, userEvent: "input" }));
  return true;
};

/** Ctrl+Up and Ctrl+Down: the view moves by a line, the cursor stays. */
function scrollBy(lines: number): Command {
  return (view) => {
    view.scrollDOM.scrollTop += lines * view.defaultLineHeight;
    return true;
  };
}

/** A binding for Linux and Windows. The browser never gets the key, whatever `run` says. */
function pc(key: string, run: Command, shift?: Command): KeyBinding {
  return { linux: key, win: key, run, ...(shift && { shift }), preventDefault: true };
}

export const editorKeymap: readonly KeyBinding[] = [
  pc("Ctrl-ArrowLeft", move(wordLeft, false), move(wordLeft, true)),
  pc("Ctrl-ArrowRight", move(wordRight, false), move(wordRight, true)),
  pc("Ctrl-Backspace", erase(deleteLeftTo, "delete.backward")),
  pc("Ctrl-Delete", erase(deleteRightTo, "delete.forward")),
  pc("Ctrl-d", selectNextOccurrence),
  pc("Ctrl-Shift-l", selectAllOccurrences),
  pc("Ctrl-l", selectLines),
  pc("Ctrl-Shift-ArrowUp", addCursorAbove),
  pc("Ctrl-Shift-ArrowDown", addCursorBelow),
  pc("Ctrl-Shift-Alt-ArrowUp", copyLineUp),
  pc("Ctrl-Shift-Alt-ArrowDown", copyLineDown),
  pc("Ctrl-ArrowUp", scrollBy(-1)),
  pc("Ctrl-ArrowDown", scrollBy(1)),
  pc("Tab", insertSpaces),
];

/** Alt+click adds a cursor, as Ctrl+click already did; a Mac's Cmd+click stays. */
export const clickAddsCursor = EditorView.clickAddsSelectionRange.of((event) =>
  /Mac|iPhone|iPad/.test(navigator.platform) ? event.metaKey : event.altKey || event.ctrlKey,
);
