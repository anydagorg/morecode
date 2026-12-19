import { act, cleanup, render } from "@testing-library/react";
import fc from "fast-check";
import { afterEach, describe, expect, test, vi } from "vitest";
import { type ThemeControl, ThemeProvider, useTheme } from "./ThemeProvider";
import { resolveTheme, SYSTEM, themes } from "./themes";
import { actionOf, applyTheme, themeVars } from "./vars";

const [paper, dark] = [resolveTheme("paper", false), resolveTheme("paper-dark", false)];
const root = () => document.documentElement;

/** The `--mc-*` variables now on `<html>`. */
const onScreen = () =>
  new Map(
    Array.from(root().style)
      .filter((name) => name.startsWith("--mc-"))
      .map((name) => [name, root().style.getPropertyValue(name)]),
  );

/** A desktop whose colour scheme the test can flip. */
function desktop(dark: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    matches: dark,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  };
  vi.stubGlobal("matchMedia", () => query);
  return (next: boolean) => {
    query.matches = next;
    for (const listener of listeners) listener();
  };
}

const seen = {} as { control: ThemeControl };

function Probe() {
  seen.control = useTheme();
  return null;
}

function provide() {
  render(
    <ThemeProvider>
      <Probe />
    </ThemeProvider>,
  );
  return seen;
}

afterEach(() => vi.unstubAllGlobals());

describe("the primary colour", () => {
  const action = (vars: Map<string, string>) =>
    ["fill", "hover", "text"].map((step) => vars.get(`--mc-color-action-${step}`));

  test("takes the action's three colours from the theme's entry of that name", () => {
    for (const theme of [paper, dark]) {
      expect(theme.color.primaries).toBeTruthy();
      const primaries = theme.color.primaries as Record<string, Record<string, string>>;
      for (const [name, colours] of Object.entries(primaries)) {
        expect(action(themeVars(theme, name))).toEqual([colours.fill, colours.hover, colours.text]);
      }
      // The choices are not variables of their own.
      expect([...themeVars(theme, "blue").keys()].some((key) => key.includes("primaries"))).toBe(
        false,
      );
    }
  });

  test("falls back to color.action without a name, with an unknown one, or without primaries", () => {
    const plain = themeVars(paper);
    const fallback = actionOf(paper);
    expect(action(plain)).toEqual([fallback.fill, fallback.hover, fallback.text]);
    expect(action(themeVars(paper, "teal"))).toEqual(action(plain));
    const { primaries: _, ...color } = paper.color;
    const bare = { ...paper, color } as typeof paper;
    expect(action(themeVars(bare, "blue"))).toEqual(action(plain));
  });

  test("the provider applies the choice, keeps it for the next paint and leaves success alone", () => {
    localStorage.clear();
    const app = provide();
    const success = () => root().style.getPropertyValue("--mc-color-successText");
    const before = success();
    expect(before).not.toBe("");
    expect(app.control.primary).toBe("green");
    act(() => app.control.setPrimary("rose"));
    expect(root().style.getPropertyValue("--mc-color-action-fill")).toBe(
      actionOf(paper, "rose").fill,
    );
    expect(root().style.getPropertyValue("--mc-color-action-fill")).not.toBe(
      actionOf(paper, "green").fill,
    );
    expect(success()).toBe(before);
    expect(localStorage.getItem("morecode.primary")).toBe("rose");
    // A settings answer does not undo what the user picked meanwhile.
    act(() => app.control.adoptPrimary("blue"));
    expect(app.control.primary).toBe("rose");
    cleanup();
    expect(provide().control.primary).toBe("rose");
    localStorage.clear();
  });
});

describe("theme.json to --mc-* variables", () => {
  test("names a variable by its path and gives numbers their unit", () => {
    const vars = themeVars(paper);
    expect(vars.get("--mc-color-successSoft")).toBe(paper.color.successSoft);
    expect(vars.get("--mc-color-hues-indigo")).toBe(paper.color.hues.indigo);
    expect(vars.get("--mc-metric-radius-card")).toBe("16px");
    expect(vars.get("--mc-color-tintMix")).toBe(String(paper.color.tintMix));
    expect(vars.get("--mc-ui-motion-fast")).toBe("120ms");
    expect(vars.get("--mc-ui-weight-strong")).toBe("600");
    expect(vars.get("--mc-font-mono")).toBe(paper.fonts.mono);
  });

  test("has the redesign's keys, the action, the callout, the review step and the Medium pill (M1)", () => {
    for (const theme of themes) {
      const vars = themeVars(theme);
      for (const name of [
        "--mc-color-action-fill",
        "--mc-color-action-hover",
        "--mc-color-action-text",
        "--mc-color-callout-fill",
        "--mc-color-callout-border",
        "--mc-color-step-current",
        "--mc-color-step-future",
        "--mc-color-difficulty-medium",
      ]) {
        expect(vars.get(name), `${theme.name} ${name}`).toMatch(/^#[0-9A-F]{6}$/);
      }
    }
    const { action, callout } = paper.color as unknown as Record<string, Record<string, string>>;
    expect(themeVars(paper).get("--mc-color-action-fill")).toBe(action?.fill);
    expect(themeVars(paper).get("--mc-color-callout-fill")).toBe(callout?.fill);
    // The design's Medium pill is its own colour, apart from In progress's warningSoft (#402).
    expect(themeVars(paper).get("--mc-color-difficulty-medium")).not.toBe(
      themeVars(paper).get("--mc-color-warningSoft"),
    );
  });

  test("renames the theme's references to its own variables", () => {
    for (const theme of themes) {
      for (const value of themeVars(theme).values()) expect(value).not.toContain("--dag-");
    }
    expect(themeVars(paper).get("--mc-ui-elevation-raised")).toContain("var(--mc-color-shadow)");
  });

  test("every theme declares the same variables, so a switch restyles everything", () => {
    const names = [...themeVars(paper).keys()].sort();
    for (const theme of themes) expect([...themeVars(theme).keys()].sort()).toEqual(names);
  });

  test("after any run of switches, only the last theme's variables remain", () => {
    root().style.setProperty("--other", "1"); // not a theme's, so no switch removes it
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...themes), { minLength: 1, maxLength: 3 }), (run) => {
        for (const theme of run) applyTheme(theme);
        const last = run[run.length - 1] ?? paper;
        expect(root().style.getPropertyValue("--other")).toBe("1");
        expect(root().dataset.theme).toBe(last.name);
        expect([...onScreen().keys()].sort()).toEqual([...themeVars(last).keys()].sort());
        expect(onScreen().get("--mc-color-ink")).toBe(last.color.ink);
      }),
      { numRuns: 4 },
    );
  }, 30_000); // jsdom takes ~150 ms to set a theme's variables
});

describe("the choice", () => {
  test("follows the desktop until the user picks", () => {
    const flip = desktop(false);
    const seen = provide();
    expect(seen.control.choice).toBe(SYSTEM);
    expect(root().dataset.theme).toBe("paper");
    act(() => flip(true));
    expect(root().dataset.theme).toBe("paper-dark");
    expect(onScreen().get("--mc-color-paper")).toBe(dark.color.paper);
    act(() => seen.control.setChoice("paper"));
    act(() => flip(false));
    act(() => flip(true));
    expect(root().dataset.theme).toBe("paper");
  });

  test("is remembered for the next start", () => {
    const first = provide();
    act(() => first.control.setChoice("paper-dark"));
    cleanup();
    expect(provide().control.choice).toBe("paper-dark");
  });

  test("is not undone by settings that arrive after the user picked", () => {
    const seen = provide();
    act(() => seen.control.adopt("paper-dark"));
    expect(root().dataset.theme).toBe("paper-dark");
    act(() => seen.control.setChoice("paper"));
    act(() => seen.control.adopt("paper-dark"));
    expect(root().dataset.theme).toBe("paper");
  });

  test("of a theme that does not exist falls back to the desktop's", () => {
    expect(resolveTheme("gone", true).name).toBe("paper-dark");
    expect(resolveTheme("gone", false).name).toBe("paper");
  });
});
