import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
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
import { type Ref, useEffect, useImperativeHandle, useRef } from "react";
import { editorTheme } from "./editorTheme";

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
    annotations: silent.of(silently),
    userEvent: "input.replace",
    scrollIntoView: true,
  });
}

export function CodeEditor({
  initialCode,
  onChange,
  lint,
  ref,
}: {
  initialCode: string;
  onChange: (code: string) => void;
  /** What is wrong with `code`; `doc` is the same text, as the editor holds it. */
  lint: (code: string, doc: Text) => Promise<Diagnostic[]>;
  ref: Ref<EditorHandle>;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(null);
  // The editor is built once; it calls whatever these are now.
  const callbacks = useRef({ onChange, lint });
  callbacks.current = { onChange, lint };
  const code = useRef(initialCode);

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
          drawSelection(),
          dropCursor(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          indentUnit.of("    "),
          EditorState.tabSize.of(4),
          python(),
          keymap.of([
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...historyKeymap,
            ...lintKeymap,
            // Escape, then Tab, leaves the editor.
            indentWithTab,
          ]),
          lintGutter(),
          linter(({ state }) => callbacks.current.lint(state.doc.toString(), state.doc), {
            delay: LINT_DELAY,
            needsRefresh: ({ transactions }) =>
              transactions.some(({ effects }) => effects.some((effect) => effect.is(relint))),
          }),
          editorTheme,
          EditorView.contentAttributes.of({ "aria-label": "Code" }),
          EditorView.updateListener.of((update) => {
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
    }),
    [],
  );

  return <div className="mc-ws-editor" ref={host} />;
}
