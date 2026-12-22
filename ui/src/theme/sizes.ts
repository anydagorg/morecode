/*
 * The two sizes the user picks: the code in the editor, and all other text. Neither changes the
 * other. The server allows the same values (`routes/settings.rs`) and refuses any other.
 */
import type { Schemas } from "../api/client";
import type { Theme } from "./vars";

export interface Sizes {
  /** The editor's text, in pixels. */
  readonly code: number;
  /** All other text, in percent of the theme's. */
  readonly app: number;
}

export const CODE = { min: 10, max: 28 } as const;
/** The steps the screens are checked at. */
export const APP: readonly number[] = [90, 100, 110, 125, 150];
export const DEFAULT_SIZES: Sizes = { code: 13, app: 100 };

/** One size larger (1) or smaller (-1), or the default (0). */
export type Step = -1 | 0 | 1;

export function stepped(sizes: Sizes, which: keyof Sizes, step: Step): number {
  if (step === 0) return DEFAULT_SIZES[which];
  if (which === "code") return Math.min(CODE.max, Math.max(CODE.min, sizes.code + step));
  const at = Math.min(APP.length - 1, Math.max(0, APP.indexOf(sizes.app) + step));
  return APP[at] ?? DEFAULT_SIZES.app;
}

/** `value` with the default in place of a size that is not allowed. */
function allowed(value: { readonly code?: unknown; readonly app?: unknown } | null): Sizes {
  const { code, app } = value ?? {};
  return {
    code:
      Number.isInteger(code) && Number(code) >= CODE.min && Number(code) <= CODE.max
        ? Number(code)
        : DEFAULT_SIZES.code,
    app: typeof app === "number" && APP.includes(app) ? app : DEFAULT_SIZES.app,
  };
}

export const sizesOf = (settings: Schemas["Settings"]): Sizes =>
  allowed({ code: settings.code_size_px, app: settings.app_text_percent });

/* The settings on the server own the sizes. This copy only spares the first paint a jump. */
const KEY = "morecode.sizes";

export function cachedSizes(): Sizes {
  try {
    return allowed(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    return DEFAULT_SIZES;
  }
}

export function cacheSizes(sizes: Sizes): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(sizes));
  } catch {
    // Storage blocked: the next start has the default sizes until the settings arrive.
  }
}

/** The theme's lengths that grow with the text: not the spaces, so that more fits on the screen. */
const GROWING = ["text", "leading", "control", "row"] as const;

/**
 * `theme` with its text, and the rows and controls that hold it, at `percent` of their size. Only
 * the text keeps a part of a pixel: the rules between rows are drawn sharp on whole ones.
 */
export function withTextSize(theme: Theme, percent: number): Theme {
  const scale = percent / 100;
  if (scale === 1) return theme;
  const ui = { ...theme.ui };
  for (const group of GROWING) {
    ui[group] = Object.fromEntries(
      Object.entries(theme.ui[group] ?? {}).map(([step, value]) => {
        if (typeof value !== "number") return [step, value];
        const size = value * scale;
        return [step, group === "text" ? Math.round(size * 100) / 100 : Math.round(size)];
      }),
    );
  }
  return { ...theme, ui, textScale: scale };
}
