// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { SELECTION_ACCENT } from "../src/screens/workspace/editorTheme.ts";
import { themeVars } from "../src/theme/vars.ts";

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const read = (file) => readFileSync(file, "utf8");

test("every --mc-* variable the styles use exists in every theme", () => {
  const used = new Set();
  for (const file of readdirSync(path("../src"), { recursive: true })) {
    if (!/\.(css|tsx?)$/.test(file) || file.includes(".test.") || file === "theme/vars.ts")
      continue;
    for (const [, name] of read(join(path("../src"), file)).matchAll(/var\((--mc-[\w-]+)/g)) {
      used.add(name);
    }
  }
  expect(used.size).toBeGreaterThan(0);
  for (const folder of readdirSync(path("../../themes"))) {
    const vars = themeVars(JSON.parse(read(path(`../../themes/${folder}/theme.json`))));
    expect([...used].filter((name) => !vars.has(name))).toEqual([]);
  }
});

const rgb = (hex) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
/** `share` of `a`, the rest `b`, as `color-mix(in srgb, …)` mixes them. */
const mix = (a, b, share) => a.map((value, at) => value * share + b[at] * (1 - share));
const luminance = (colour) =>
  colour
    .map((value) => value / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, at) => sum + value * [0.2126, 0.7152, 0.0722][at], 0);
const contrast = (a, b) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

/* What editorTheme.ts draws: the selection on the card, its line's tint left out. */
test.each(readdirSync(path("../../themes")))(
  "%s shows the selection and the code on it",
  (folder) => {
    const { color } = JSON.parse(read(path(`../../themes/${folder}/theme.json`)));
    const card = rgb(color.card);
    const selection = mix(rgb(color.accent), card, SELECTION_ACCENT / 100);
    expect(contrast(selection, card)).toBeGreaterThanOrEqual(1.5);
    expect(contrast(rgb(color.ink), selection)).toBeGreaterThanOrEqual(4.5);
    const { violet, spruce, coral, indigo, teal } = color.hues;
    for (const text of [color.slate, violet, spruce, coral, indigo, teal]) {
      expect(contrast(rgb(text), selection)).toBeGreaterThanOrEqual(2.9);
    }
  },
);
