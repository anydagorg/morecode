/* ruff's findings, as CodeMirror shows them. Spans are UTF-16 code units, which is what it counts. */
import type { Diagnostic } from "@codemirror/lint";
import type { Text } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { Schemas } from "../../api/client";

/** `doc` is the text that was linted: a fix's spans mean nothing in any other. */
export function toDiagnostics(found: readonly Schemas["Diagnostic"][], doc: Text): Diagnostic[] {
  const within = (position: number) => Math.min(position, doc.length);
  return found.map(({ code, message, span, fix }) => ({
    from: within(span.from),
    to: within(span.to),
    severity: code === "invalid-syntax" ? "error" : "warning",
    source: code,
    message,
    // Only a fix that cannot change what the code does is offered.
    actions:
      fix?.applicability === "safe"
        ? [
            {
              name: fix.message,
              apply(view: EditorView) {
                if (!view.state.doc.eq(doc)) return;
                // The changes of one transaction all refer to the text before it.
                view.dispatch({
                  changes: fix.edits.map((edit) => ({
                    from: within(edit.span.from),
                    to: within(edit.span.to),
                    insert: edit.insert,
                  })),
                  userEvent: "input.quickfix",
                });
              },
            },
          ]
        : [],
  }));
}
