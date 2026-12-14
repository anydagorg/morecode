/* The editor's looks, in the theme's variables, so a change of theme needs nothing here. */
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";

/**
 * How much of the accent the selection has, the rest being the card. `accentSoft` could not be
 * told from the card; `ui/scripts/themes.test.mjs` holds every theme to this one.
 */
export const SELECTION_ACCENT = 28;

/** How much of the warning colour a match has, and the match that is selected; the rest is the card. */
export const MATCH_WARNING = 18;
export const CURRENT_MATCH_WARNING = 35;

const tint = (share: number) =>
  `color-mix(in srgb, var(--mc-color-warning) ${share}%, var(--mc-color-card))`;

const selection = `color-mix(in srgb, var(--mc-color-accent) ${SELECTION_ACCENT}%, var(--mc-color-card))`;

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
    { backgroundColor: selection },
  ".cm-activeLine": { backgroundColor: "transparent" },
  "&.cm-focused .cm-activeLine": {
    backgroundColor: "color-mix(in srgb, var(--mc-color-paper200) 40%, transparent)",
  },
  // The line's tint is drawn over the selection and would dull it, so, as in VS Code, it is
  // left out while anything is selected.
  "&.cm-focused.mc-selecting .cm-activeLine": { backgroundColor: "transparent" },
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
  // Find and go to line: a card in the corner, and the code's own background around it.
  ".cm-panels.cm-panels-top": {
    borderBottom: "none",
    backgroundColor: "var(--mc-color-card)",
  },
  ".cm-searchMatch": {
    borderRadius: "3px",
    outline: "1px solid color-mix(in srgb, var(--mc-color-warning) 50%, transparent)",
    backgroundColor: tint(MATCH_WARNING),
  },
  ".cm-searchMatch.cm-searchMatch-selected": {
    outline: "1px solid var(--mc-color-warning)",
    backgroundColor: tint(CURRENT_MATCH_WARNING),
  },
  // On this much colour only the ink can be read.
  ".cm-searchMatch-selected, .cm-searchMatch-selected span": { color: "var(--mc-color-ink)" },
  ".cm-line.mc-goto-line, &.cm-focused .cm-line.mc-goto-line": { backgroundColor: selection },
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

/** `mc-selecting` on the editor while anything is selected. */
const selecting = EditorView.editorAttributes.compute(["selection"], (state) => ({
  class: state.selection.ranges.some((range) => !range.empty) ? "mc-selecting" : "",
}));

export const editorTheme = [looks, selecting, syntaxHighlighting(highlighting)];
