import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  isolateHistory,
} from "@codemirror/commands";
import { python } from "@codemirror/lang-python";
import { bracketMatching, indentOnInput, indentUnit } from "@codemirror/language";
import { type Diagnostic, forceLinting, linter, lintGutter, lintKeymap } from "@codemirror/lint";
import { Annotation, EditorState, StateEffect, type Text } from "@codemirror/state";
import {
  drawSelection,
  dropCursor,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { type Ref, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { useTextSize } from "../../shell/TextSize";
import { ZoomControl } from "../../shell/ZoomControl";
import { completions } from "./autocomplete";
import { clickAddsCursor, editorKeymap } from "./editorKeys";
import { editorTheme } from "./editorTheme";
import { EditorPanel } from "./FindPanel";
import { find, findKeymap, type PanelModel } from "./find";

/** The spaces of one level of indentation. */
const INDENT = 4;

/** Quiet time after a keystroke before the code is linted. */
const LINT_DELAY = 400;

/** A change that is not the user's, so it is not reported to `onChange`. */
const silent = Annotation.define<boolean>();
/** Asks for the code to be linted although it did not change. */
const relint = StateEffect.define();

export interface EditorHandle {
  readonly code: () => string;
  /**
   * Puts `code` in the editor, as one step to undo. The cursor stays on its line and column.
   * With `silently`, `onChange` is not told.
   */
  readonly replace: (code: string, silently?: boolean) => void;
  /** Lints again now, e.g. after a lint that got no answer. */
  readonly lint: () => void;
  /** Puts the focus in the editor, for Ctrl+Z and typing. */
  readonly focus: () => void;
}

function replaceCode(view: EditorView, code: string, silently: boolean): void {
  const old = view.state.doc.toString();
  if (old === code) return;
  // Only what differs is changed, so that findings and bookmarks outside it stay put.
  const shortest = Math.min(old.length, code.length);
  let start = 0;
  while (start < shortest && old[start] === code[start]) start += 1;
  let end = 0;
  while (end < shortest - start && old[old.length - 1 - end] === code[code.length - 1 - end]) {
    end += 1;
  }
  const changes = view.state.changes({
    from: start,
    to: old.length - end,
    insert: code.slice(start, code.length - end),
  });
  const head = view.state.selection.main.head;
  const line = view.state.doc.lineAt(head);
  const next = changes.apply(view.state.doc);
  const target = next.line(Math.min(line.number, next.lines));
  view.dispatch({
    changes,
    selection: { anchor: Math.min(target.from + head - line.from, target.to) },
    annotations: [silent.of(silently), isolateHistory.of("full")],
    userEvent: "input.replace",
    scrollIntoView: true,
  });
}

interface Cursor {
  readonly line: number;
  readonly column: number;
}

function cursorOf({ doc, selection }: EditorState): Cursor {
  const line = doc.lineAt(selection.main.head);
  return { line: line.number, column: selection.main.head - line.from + 1 };
}

export function CodeEditor({
  initialCode,
  onChange,
  lint,
  globals = [],
  ref,
}: {
  initialCode: string;
  onChange: (code: string) => void;
  /** What is wrong with `code`; `doc` is the same text, as the editor holds it. */
  lint: (code: string, doc: Text) => Promise<Diagnostic[]>;
  /** The node classes the problem gives a solution, for completion. */
  globals?: readonly string[];
  ref: Ref<EditorHandle>;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(null);
  // The editor is built once; it calls whatever these are now.
  const callbacks = useRef({ onChange, lint });
  callbacks.current = { onChange, lint };
  const code = useRef(initialCode);
  // The problem's node classes; another problem remounts the editor.
  const initialGlobals = useRef(globals);
  const { code: size } = useTextSize();
  const [cursor, setCursor] = useState<Cursor>({ line: 1, column: 1 });
  const [panel, setPanel] = useState<PanelModel | null>(null);

  // Before the effect that builds the editor, which measures its text. The line at the top of the
  // view stays there.
  useLayoutEffect(() => {
    const place = view.current?.scrollSnapshot();
    host.current?.style.setProperty("--ws-code", `${size}px`);
    if (!view.current) return;
    view.current.requestMeasure();
    if (place) view.current.dispatch({ effects: place });
  }, [size]);

  useEffect(() => {
    const parent = host.current;
    if (!parent) return;
    const editor = new EditorView({
      parent,
      state: EditorState.create({
        doc: code.current,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightActiveLine(),
          highlightSpecialChars(),
          history(),
          EditorState.allowMultipleSelections.of(true),
          clickAddsCursor,
          drawSelection(),
          dropCursor(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          indentUnit.of(" ".repeat(INDENT)),
          EditorState.tabSize.of(INDENT),
          python(),
          completions(initialGlobals.current),
          keymap.of([
            ...closeBracketsKeymap,
            // Before the defaults, which they replace.
            ...findKeymap,
            ...editorKeymap,
            ...defaultKeymap,
            ...historyKeymap,
            ...lintKeymap,
            // Escape, then Tab, leaves the editor.
            indentWithTab,
          ]),
          find(setPanel),
          lintGutter(),
          linter(({ state }) => callbacks.current.lint(state.doc.toString(), state.doc), {
            delay: LINT_DELAY,
            needsRefresh: ({ transactions }) =>
              transactions.some(({ effects }) => effects.some((effect) => effect.is(relint))),
          }),
          editorTheme,
          EditorView.contentAttributes.of({ "aria-label": "Code" }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged || update.selectionSet) {
              const now = cursorOf(update.state);
              setCursor((last) =>
                last.line === now.line && last.column === now.column ? last : now,
              );
            }
            if (!update.docChanged) return;
            code.current = update.state.doc.toString();
            if (update.transactions.some((transaction) => transaction.annotation(silent))) return;
            callbacks.current.onChange(code.current);
          }),
        ],
      }),
    });
    view.current = editor;
    return () => {
      editor.destroy();
      view.current = null;
      setPanel(null);
    };
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      code: () => code.current,
      replace: (next, silently = false) => {
        if (view.current) replaceCode(view.current, next, silently);
      },
      lint: () => {
        if (!view.current) return;
        view.current.dispatch({ effects: relint.of(null) });
        forceLinting(view.current);
      },
      focus: () => view.current?.focus(),
    }),
    [],
  );

  return (
    <div className="mc-ws-code" data-zoom="code">
      <div className="mc-ws-editor" ref={host} />
      {panel && view.current && <EditorPanel view={view.current} model={panel} />}
      <div className="mc-ws-status">
        <span>
          Line {cursor.line}, column {cursor.column}
        </span>
        <span>Spaces: {INDENT}</span>
        <span className="mc-ws-gap" />
        <ZoomControl />
      </div>
    </div>
  );
}
