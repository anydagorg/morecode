// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import {
  CURRENT_MATCH_WARNING,
  MATCH_WARNING,
  SELECTION_ACCENT,
} from "../src/screens/workspace/editorTheme.ts";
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

/* What completion draws: ink and the accent's highlight on the selected row, details on the card. */
test.each(readdirSync(path("../../themes")))("%s shows the completion list", (folder) => {
  const { color } = JSON.parse(read(path(`../../themes/${folder}/theme.json`)));
  const selected = rgb(color.accentSoft);
  expect(contrast(rgb(color.ink), selected)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(rgb(color.accent), selected)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(rgb(color.ink), rgb(color.card))).toBeGreaterThanOrEqual(4.5);
  expect(contrast(rgb(color.slate), rgb(color.card))).toBeGreaterThanOrEqual(4.5);
});

/* What is found: the code keeps its colours on a match, and has the ink's on the selected one. */
test.each(readdirSync(path("../../themes")))(
  "%s shows the matches and the code on them",
  (folder) => {
    const { color } = JSON.parse(read(path(`../../themes/${folder}/theme.json`)));
    const tint = (share) => mix(rgb(color.warning), rgb(color.card), share / 100);
    const [match, current] = [tint(MATCH_WARNING), tint(CURRENT_MATCH_WARNING)];
    expect(contrast(match, rgb(color.card))).toBeGreaterThanOrEqual(1.1);
    expect(contrast(current, match)).toBeGreaterThanOrEqual(1.1);
    expect(contrast(rgb(color.ink), current)).toBeGreaterThanOrEqual(4.5);
    const { violet, spruce, coral, indigo, teal } = color.hues;
    for (const text of [color.ink, color.slate, violet, spruce, coral, indigo, teal]) {
      expect(contrast(rgb(text), match)).toBeGreaterThanOrEqual(2.9);
    }
  },
);

/* The redesign (M1): the one main button, the done dots and the review steps, on the page and the chrome. */
test.each(readdirSync(path("../../themes")))("%s draws the action and its dots", (folder) => {
  const { color } = JSON.parse(read(path(`../../themes/${folder}/theme.json`)));
  const { fill, hover, text } = color.action;
  for (const background of [color.action.fill, color.action.hover]) {
    expect(contrast(rgb(text), rgb(background))).toBeGreaterThanOrEqual(4.5);
  }
  // The page, the chrome, a callout, and the current topic of the learning path (Chrome hover).
  for (const surface of [color.card, color.paper100, color.callout.fill, color.paper200]) {
    expect(contrast(rgb(fill), rgb(surface))).toBeGreaterThanOrEqual(3);
    expect(contrast(rgb(hover), rgb(surface))).toBeGreaterThanOrEqual(3);
  }
  // The ring of a topic not started, where the path draws it. Paper keeps the design's `#A8A29A`,
  // which is lighter than that (docs/design/mvp.md, "The look"); a dark theme is drawn to 3:1.
  if (color.scheme === "dark") {
    for (const surface of [color.card, color.paper100, color.paper200]) {
      expect(contrast(rgb(color.externalBorder), rgb(surface))).toBeGreaterThanOrEqual(3);
    }
  }
  // The text roles on the page, the chrome and a callout; a sidebar item under the pointer.
  for (const surface of [color.card, color.paper100, color.callout.fill]) {
    for (const ink of [color.ink, color.slate, color.muted]) {
      expect(contrast(rgb(ink), rgb(surface))).toBeGreaterThanOrEqual(4.5);
    }
  }
  for (const ink of [color.ink, color.slate]) {
    expect(contrast(rgb(ink), rgb(color.paper200))).toBeGreaterThanOrEqual(4.5);
  }
  // The pills: each text on its fill.
  for (const [ink, fill] of [
    [color.successText, color.successSoft],
    [color.warningText, color.warningSoft],
    [color.warningText, color.difficulty.medium],
    [color.dangerText, color.dangerSoft],
    [color.accent, color.accentSoft],
  ]) {
    expect(contrast(rgb(ink), rgb(fill))).toBeGreaterThanOrEqual(4.5);
  }
  // Medium and In progress share their ink, not their fill: Learn shows both side by side.
  expect(color.difficulty.medium.toLowerCase()).not.toBe(color.warningSoft.toLowerCase());
});

/*
 * The review step's bars (docs/design/mvp.md, "Two indicators"): done is the action colour, the step
 * under way is `step.current` and the ones to come `step.future`. They sit on the page, the chrome, a
 * row under the pointer and a callout. Paper keeps the design's pale pair. Paper dark's must be told
 * apart: the current bar from the future one, and the done bar from the future one, at 3:1 (it was
 * 2.08:1), and the current bar stands out from every surface; the future bars are a quiet track, so
 * they only have to show against the surface (1.5:1). No pair can be 3:1 against all of the others:
 * the done and the current bars are both green.
 */
test.each(readdirSync(path("../../themes")))("%s tells the review steps apart", (folder) => {
  const { color } = JSON.parse(read(path(`../../themes/${folder}/theme.json`)));
  const { current, future } = color.step;
  expect(current).toMatch(/^#[0-9A-F]{6}$/);
  expect(future).toMatch(/^#[0-9A-F]{6}$/);
  // Each step has a look of its own.
  expect(
    new Set([color.action.fill, current, future].map((value) => value.toLowerCase())).size,
  ).toBe(3);
  if (color.scheme !== "dark") return;
  expect(contrast(rgb(current), rgb(future))).toBeGreaterThanOrEqual(3);
  expect(contrast(rgb(color.action.fill), rgb(future))).toBeGreaterThanOrEqual(3);
  for (const surface of [color.card, color.paper100, color.paper, color.callout.fill]) {
    expect(contrast(rgb(current), rgb(surface))).toBeGreaterThanOrEqual(3);
    expect(contrast(rgb(future), rgb(surface))).toBeGreaterThanOrEqual(1.5);
  }
});

/*
 * The design gives Medium its own fill and In progress another (docs/design/mvp.md, "The look"):
 * each of the six Medium pills (Problems, Today, Review, Learn, the jump box, the workspace's bar)
 * takes `color.difficulty.medium`, and no In progress fill does (#402: Learn's chip once shared a
 * rule with its Medium pill, and so its fill).
 */
test("a Medium pill is filled with difficulty.medium, and In progress is not", () => {
  const rules = [];
  for (const file of readdirSync(path("../src"), { recursive: true })) {
    if (!file.endsWith(".css")) continue;
    const css = read(join(path("../src"), file)).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      rules.push({ file, selector: selector.trim(), body });
    }
  }
  const fill = (body) => /background(?:-color)?:\s*([^;]+)/.exec(body)?.[1].trim();
  const medium = rules.filter(({ selector }) => /medium/.test(selector));
  const pills = medium.filter(({ body }) => fill(body) !== undefined);
  expect(pills.map(({ file }) => file).sort()).toEqual(
    [
      "screens/learn/learn.css",
      "screens/problems/problems.css",
      "screens/review/review.css",
      "screens/workspace/bar.css",
      "shell/JumpBox.css",
    ].sort(),
  );
  for (const { selector, body } of pills) {
    expect(fill(body), selector).toBe("var(--mc-color-difficulty-medium)");
  }
  for (const { selector, body } of rules.filter(({ selector }) => /in_progress/.test(selector))) {
    const background = fill(body);
    if (background !== undefined) expect(background, selector).toBe("var(--mc-color-warningSoft)");
  }
});

/* The primary colours (P7): `color.primaries` of every theme. */
const PRIMARY_NAMES = ["green", "blue", "purple", "rose", "graphite"];

test.each(readdirSync(path("../../themes")))(
  "%s has the five primary colours, readable",
  (folder) => {
    const { color } = JSON.parse(read(path(`../../themes/${folder}/theme.json`)));
    expect(Object.keys(color.primaries)).toEqual(PRIMARY_NAMES);
    // `color.action` stays the default, which is green.
    expect(color.action).toEqual(color.primaries.green);
    for (const name of PRIMARY_NAMES) {
      const { fill, hover, text } = color.primaries[name];
      // Text on the button, the hovered button too, and the button against the page.
      expect(contrast(rgb(text), rgb(fill)), `${name} text on fill`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(rgb(text), rgb(hover)), `${name} text on hover`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(rgb(fill), rgb(color.paper)), `${name} fill on paper`).toBeGreaterThanOrEqual(
        3,
      );
    }
  },
);
