/*
 * Find, replace and go to line in the code editor: what is open, what it found, and the keys.
 * `FindPanel.tsx` draws it. CodeMirror does the searching and the replacing; the rest is as VS Code.
 */
import {
  closeSearchPanel,
  findNext,
  findPrevious,
  getSearchQuery,
  openSearchPanel,
  SearchQuery,
  search,
  searchPanelOpen,
  setSearchQuery,
} from "@codemirror/search";
import { EditorSelection, type EditorState, StateEffect, StateField } from "@codemirror/state";
import {
  type Command,
  Decoration,
  EditorView,
  type KeyBinding,
  type Panel,
  showPanel,
} from "@codemirror/view";

/** Matches are counted up to here: past it, how many more does not matter. */
export const MOST_COUNTED = 999;

export type Field = "find" | "replace";

export interface FindModel {
  readonly kind: "find";
  /** Where in the editor the panel is drawn. */
  readonly host: HTMLElement;
  readonly query: SearchQuery;
  readonly found: Found;
  /** The replace field is shown. */
  readonly replacing: boolean;
  /** The field to put the cursor in, once for each `asked`. */
  readonly field: Field;
  readonly asked: number;
}

export interface LineModel {
  readonly kind: "line";
  readonly host: HTMLElement;
  readonly lines: number;
}

/** The panel that is open. There is one at a time, as both have the same corner. */
export type PanelModel = FindModel | LineModel;

/* What is found. */

export interface Found {
  readonly total: number;
  /** There are more than were counted. */
  readonly more: boolean;
  /** Which of them is selected, from 1; 0 when none is. */
  readonly current: number;
}

export function findAll(state: EditorState, query: SearchQuery): Found {
  let total = 0;
  let current = 0;
  if (!query.valid) return { total, more: false, current };
  const { from, to } = state.selection.main;
  const cursor = query.getCursor(state);
  for (let match = cursor.next(); !match.done; match = cursor.next()) {
    if (total === MOST_COUNTED) return { total, more: true, current };
    total += 1;
    if (match.value.from === from && match.value.to === to) current = total;
  }
  return { total, more: false, current };
}

export type Change = Partial<
  Pick<SearchQuery, "search" | "replace" | "caseSensitive" | "wholeWord" | "regexp">
>;

function changed(query: SearchQuery, change: Change): SearchQuery {
  const { search, replace, caseSensitive, wholeWord, regexp } = query;
  // `literal`: a typed `\n` is those two characters, as in VS Code, and not a new line.
  return new SearchQuery({
    search,
    replace,
    caseSensitive,
    wholeWord,
    regexp,
    literal: true,
    ...change,
  });
}

/** The first match from the selection on, and past the end from the top. */
function firstMatch(state: EditorState, query: SearchQuery) {
  if (!query.valid) return null;
  for (const from of [state.selection.main.from, 0]) {
    const match = query.getCursor(state, from).next();
    if (!match.done) return EditorSelection.range(match.value.from, match.value.to);
  }
  return null;
}

const intoView = (range: ReturnType<typeof EditorSelection.range>) =>
  EditorView.scrollIntoView(range, { yMargin: 40 });

/** Changes what is looked for, and goes to its first match as it is typed. */
export function changeQuery(view: EditorView, change: Change): void {
  const query = changed(getSearchQuery(view.state), change);
  const effects: StateEffect<unknown>[] = [setSearchQuery.of(query)];
  const onlyReplace = Object.keys(change).every((key) => key === "replace");
  const match = onlyReplace ? null : firstMatch(view.state, query);
  if (match) effects.push(intoView(match));
  view.dispatch({
    effects,
    ...(match && { selection: EditorSelection.create([match]), userEvent: "select.search" }),
  });
}

/* Which panel is open. */

interface Shown {
  readonly replacing: boolean;
  readonly field: Field;
  readonly asked: number;
}

const show = StateEffect.define<Omit<Shown, "asked">>();

const shown = StateField.define<Shown>({
  create: () => ({ replacing: false, field: "find", asked: 0 }),
  update: (value, { effects }) =>
    effects.reduce(
      (last, effect) => (effect.is(show) ? { ...effect.value, asked: last.asked + 1 } : last),
      value,
    ),
});

/** The line that is shown while its number is typed: 0 before there is one. `null` when closed. */
const showLine = StateEffect.define<number | null>();

const line = StateField.define<number | null>({
  create: () => null,
  update: (value, { effects, docChanged, selection }) => {
    for (const effect of effects) if (effect.is(showLine)) return effect.value;
    // The code was clicked or typed in: what was asked for no longer is.
    return docChanged || selection ? null : value;
  },
});

const lineMark = Decoration.line({ class: "mc-goto-line" });

/* The commands. */

/**
 * What to look for when the panel opens: the selection, or the word at the cursor, as VS Code
 * has it. Nothing when neither is there, or the selection is of several lines.
 */
function seed(state: EditorState, query: SearchQuery): string | null {
  const { main } = state.selection;
  const range = main.empty ? state.wordAt(main.head) : main;
  const text = range ? state.sliceDoc(range.from, range.to) : "";
  if (text === "" || text.includes("\n")) return null;
  return query.regexp ? text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&") : text;
}

/** The panel has the focus, so what is in it was typed there. */
const inPanel = (view: EditorView) => !view.hasFocus && searchPanelOpen(view.state);

function open(field: Field): Command {
  return (view) => {
    const last = getSearchQuery(view.state);
    const text = inPanel(view) ? null : seed(view.state, last);
    const query = changed(last, text === null ? {} : { search: text });
    // With nothing to find yet, there is nothing to replace either.
    const effects = show.of({
      replacing:
        field === "replace" || (searchPanelOpen(view.state) && view.state.field(shown).replacing),
      field: query.search === "" ? "find" : field,
    });
    view.dispatch({ effects: showLine.of(null) });
    openSearchPanel(view);
    view.dispatch({ effects: [setSearchQuery.of(query), effects] });
    return true;
  };
}

export const openFind = open("find");
export const openReplace = open("replace");

/** The arrow beside the find field. */
export function toggleReplace(view: EditorView): void {
  const { replacing } = view.state.field(shown);
  view.dispatch({
    effects: show.of({ replacing: !replacing, field: replacing ? "find" : "replace" }),
  });
}

/** Where the code was scrolled to before lines were shown. */
const scrolledTo = new WeakMap<EditorView, StateEffect<unknown>>();

export const openLine: Command = (view) => {
  closeSearchPanel(view);
  if (view.state.field(line) === null) scrolledTo.set(view, view.scrollSnapshot());
  view.dispatch({ effects: showLine.of(0) });
  return true;
};

/** Where `12` or `12:5` is, as near as the code has it; `null` for anything else. */
export function placeOf({ doc }: EditorState, text: string): number | null {
  const [, number, column] = /^\s*(\d+)(?:\s*[:,]\s*(\d*))?\s*$/.exec(text) ?? [];
  if (number === undefined) return null;
  const at = doc.line(Math.min(Math.max(Number(number), 1), doc.lines));
  return Math.min(at.from + Math.max(Number(column || 1), 1) - 1, at.to);
}

/** Shows the line that is typed, with the cursor where it was. */
export function previewLine(view: EditorView, text: string): void {
  const place = placeOf(view.state, text);
  const effects: StateEffect<unknown>[] = [
    showLine.of(place === null ? 0 : view.state.doc.lineAt(place).number),
  ];
  if (place !== null) effects.push(EditorView.scrollIntoView(place, { y: "center" }));
  view.dispatch({ effects });
}

/** Goes to the line that is typed, if it is one, and back to the code. */
export function goToLine(view: EditorView, text: string): void {
  const place = placeOf(view.state, text);
  if (place === null) return;
  view.focus();
  view.dispatch({
    selection: { anchor: place },
    effects: [showLine.of(null), EditorView.scrollIntoView(place, { y: "center" })],
    userEvent: "select",
  });
}

/** Closes whichever panel is open. Lines shown and not gone to leave the code where it was. */
export const closePanel: Command = (view) => {
  if (view.state.field(line) === null) return closeSearchPanel(view);
  view.focus();
  const back = scrolledTo.get(view);
  view.dispatch({ effects: back ? [showLine.of(null), back] : showLine.of(null) });
  return true;
};

const key = (binding: KeyBinding): KeyBinding => ({
  ...binding,
  scope: "editor search-panel",
  preventDefault: true,
});

/** VS Code's. A Mac's Cmd+H hides the window, and its Cmd+G finds the next one. */
export const findKeymap: readonly KeyBinding[] = [
  key({ key: "Mod-f", run: openFind }),
  key({ linux: "Ctrl-h", win: "Ctrl-h", mac: "Cmd-Alt-f", run: openReplace }),
  key({ key: "Ctrl-g", run: openLine }),
  key({ key: "F3", mac: "Cmd-g", run: findNext, shift: findPrevious }),
  // Not `key`: with no panel open, Escape is for whatever comes after.
  { key: "Escape", run: closePanel, scope: "editor search-panel" },
];

/** The editor's part of the panels. `tell` gets the open one at each change, and `null` after. */
export function find(tell: (panel: PanelModel | null) => void) {
  const host = document.createElement("div");
  // The same function each time: another one would be another panel to CodeMirror.
  const panel = (): Panel => ({ dom: host, top: true });

  const model = (state: EditorState): PanelModel | null => {
    if (state.field(line) !== null) return { kind: "line", host, lines: state.doc.lines };
    if (!searchPanelOpen(state)) return null;
    const query = getSearchQuery(state);
    return { kind: "find", host, query, found: findAll(state, query), ...state.field(shown) };
  };

  return [
    search({ top: true, literal: true, createPanel: panel, scrollToMatch: intoView }),
    shown,
    line,
    showPanel.compute([line], (state) => (state.field(line) === null ? null : panel)),
    EditorView.decorations.compute([line], (state) => {
      const number = state.field(line);
      return number ? Decoration.set(lineMark.range(state.doc.line(number).from)) : Decoration.none;
    }),
    EditorView.updateListener.of(
      ({ startState, state, docChanged, selectionSet, transactions }) => {
        const isOpen = (at: EditorState) => at.field(line) !== null || searchPanelOpen(at);
        if (!isOpen(state) && !isOpen(startState)) return;
        const asked = transactions.some(({ effects }) => effects.length > 0);
        if (docChanged || selectionSet || asked) tell(model(state));
      },
    ),
  ];
}
