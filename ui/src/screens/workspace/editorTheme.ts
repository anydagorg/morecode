/* The editor's looks, in the theme's variables, so a change of theme needs nothing here. */
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";

const looks = EditorView.theme({
  "&": {
    height: "100%",
    backgroundColor: "var(--mc-color-card)",
    color: "var(--mc-color-ink)",
    // Set on the editor's place by CodeEditor: the app's text size does not change the code.
    fontSize: "var(--ws-code)",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "var(--mc-font-mono)", lineHeight: "1.7" },
  ".cm-content": { caretColor: "var(--mc-color-ink)" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--mc-color-ink)" },
  ".cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground":
    { backgroundColor: "var(--mc-color-accentSoft)" },
  ".cm-activeLine": { backgroundColor: "transparent" },
  "&.cm-focused .cm-activeLine": {
    backgroundColor: "color-mix(in srgb, var(--mc-color-paper200) 40%, transparent)",
  },
  ".cm-gutters": {
    backgroundColor: "var(--mc-color-card)",
    color: "var(--mc-color-muted)",
    border: "none",
  },
  ".cm-activeLineGutter": { backgroundColor: "var(--mc-color-paper100)" },
  "&.cm-focused .cm-matchingBracket": { backgroundColor: "var(--mc-color-paper200)" },
  "&.cm-focused .cm-nonmatchingBracket": { backgroundColor: "var(--mc-color-dangerSoft)" },
  ".cm-tooltip": {
    border: "var(--mc-metric-line-hair) solid var(--mc-color-outline)",
    borderRadius: "var(--mc-ui-radius-control)",
    backgroundColor: "var(--mc-color-card)",
    boxShadow: "var(--mc-ui-elevation-overlay)",
    fontFamily: "var(--mc-font-sans)",
  },
  ".cm-panels": {
    backgroundColor: "var(--mc-color-paper100)",
    color: "var(--mc-color-ink)",
  },
  // Over the editor's own colours for the list, with and without the focus.
  ".cm-panel.cm-panel-lint ul [aria-selected], .cm-panel.cm-panel-lint ul:focus [aria-selected]": {
    backgroundColor: "var(--mc-color-accentSoft)",
    color: "var(--mc-color-ink)",
  },
  ".cm-lintRange": { backgroundImage: "none", textUnderlineOffset: "3px" },
  ".cm-lintRange-warning": { textDecoration: "underline wavy var(--mc-color-warning)" },
  ".cm-lintRange-error": { textDecoration: "underline wavy var(--mc-color-danger)" },
  ".cm-diagnostic-warning": { borderLeftColor: "var(--mc-color-warning)" },
  ".cm-diagnostic-error": { borderLeftColor: "var(--mc-color-danger)" },
  ".cm-diagnosticAction": {
    backgroundColor: "var(--mc-color-accentSoft)",
    color: "var(--mc-color-ink)",
    borderRadius: "var(--mc-metric-radius-small)",
    cursor: "pointer",
  },
});

const highlighting = HighlightStyle.define([
  { tag: tags.keyword, color: "var(--mc-color-hues-violet)" },
  { tag: [tags.string, tags.special(tags.string)], color: "var(--mc-color-hues-spruce)" },
  { tag: [tags.number, tags.bool, tags.null], color: "var(--mc-color-hues-coral)" },
  { tag: tags.comment, color: "var(--mc-color-slate)", fontStyle: "italic" },
  {
    tag: [tags.definition(tags.variableName), tags.function(tags.variableName)],
    color: "var(--mc-color-hues-indigo)",
  },
  { tag: tags.function(tags.definition(tags.variableName)), color: "var(--mc-color-hues-indigo)" },
  { tag: [tags.className, tags.typeName], color: "var(--mc-color-hues-teal)" },
]);

export const editorTheme = [looks, syntaxHighlighting(highlighting)];
