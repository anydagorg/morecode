/*
 * `themes/<name>/theme.json` is AnyDag's theme format, unchanged. This flattens it onto `<html>` the
 * way AnyDag's `applyTheme.ts` does, as `--mc-*` instead of `--dag-*`: the path is the name
 * (`color.successSoft` is `--mc-color-successSoft`), and numbers get a unit.
 */

type Tree = string | number | readonly Tree[] | { readonly [key: string]: Tree };

export interface Theme {
  readonly name: string;
  readonly fonts: { readonly sans: string; readonly mono: string };
  readonly color: {
    readonly scheme: string;
    readonly card: string;
    readonly hues: Readonly<Record<string, string>>;
    readonly defaultHue: string;
    readonly tintMix: number;
    readonly [key: string]: Tree;
  };
  readonly type: { readonly [key: string]: Tree };
  readonly metric: { readonly [key: string]: Tree };
  readonly ui: { readonly [group: string]: { readonly [step: string]: string | number } };
  /** Not of the file: how much larger than the file's its text is (`withTextSize`). */
  readonly textScale?: number;
}

/** Numbers that are not lengths, by leaf name (AnyDag's list). */
const UNITLESS = new Set([
  "tintMix",
  "edge",
  "marker",
  "edgeQuiet",
  "markerQuiet",
  "bus",
  "junction",
  "stripRule",
  "fanSpan",
  "along",
  "across",
  "t0",
  "t1",
  "base",
  "c4NameLeading",
  "c4DescLeading",
  "stepTitleLeading",
  "stepTitleLines",
  "mdLeading",
  "mdCodeLeading",
  "weightBold",
  "grid",
  "donutInner",
  "minLabelPct",
  "maxTicks",
  "markerMax",
]);

/** `ui.*` is united by group, because its leaf names repeat across groups. */
const UI_UNITS: Readonly<Record<string, string>> = {
  text: "px",
  leading: "px",
  weight: "",
  radius: "px",
  elevation: "",
  layer: "",
  motion: "ms",
  control: "px",
  row: "px",
  focus: "px",
  space: "px",
};

function walk(name: string, leaf: string, value: Tree, out: Map<string, string>): void {
  if (typeof value === "number") {
    out.set(name, UNITLESS.has(leaf) ? String(value) : `${value}px`);
  } else if (typeof value === "string") {
    out.set(name, value);
  } else {
    for (const [key, child] of Object.entries(value)) walk(`${name}-${key}`, key, child, out);
  }
}

/** AnyDag themes refer to their own variables, e.g. in `ui.elevation`. */
const rename = (value: string) => value.replaceAll("var(--dag-", "var(--mc-");

export function themeVars(theme: Theme): Map<string, string> {
  const out = new Map<string, string>();
  walk("--mc-color", "color", theme.color, out);
  walk("--mc-type", "type", theme.type, out);
  walk("--mc-metric", "metric", theme.metric, out);
  for (const [group, unit] of Object.entries(UI_UNITS)) {
    for (const [step, value] of Object.entries(theme.ui[group] ?? {})) {
      out.set(`--mc-ui-${group}-${step}`, typeof value === "number" ? `${value}${unit}` : value);
    }
  }
  out.set("--mc-text-scale", String(theme.textScale ?? 1));
  out.set("--mc-font-sans", theme.fonts.sans);
  out.set("--mc-font-mono", theme.fonts.mono);
  for (const [hue, value] of Object.entries(theme.color.hues)) {
    out.set(
      `--mc-tint-${hue}`,
      `color-mix(in srgb, ${value} ${theme.color.tintMix}%, ${theme.color.card})`,
    );
  }
  out.set("--mc-h-default", `var(--mc-color-hues-${theme.color.defaultHue})`);
  out.set("--mc-t-default", `var(--mc-tint-${theme.color.defaultHue})`);
  for (const [name, value] of out) out.set(name, rename(value));
  return out;
}

export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): void {
  /* Themes need not declare the same variables, and a stale one would silently resolve. */
  for (const name of Array.from(root.style)) {
    if (name.startsWith("--mc-")) root.style.removeProperty(name);
  }
  for (const [name, value] of themeVars(theme)) root.style.setProperty(name, value);
  root.dataset.theme = theme.name;
  root.style.colorScheme = theme.color.scheme;
}
