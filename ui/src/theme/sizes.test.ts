import fc from "fast-check";
import { afterEach, describe, expect, test } from "vitest";
import {
  APP,
  CODE,
  cachedSizes,
  cacheSizes,
  DEFAULT_SIZES,
  type Step,
  stepped,
  withTextSize,
} from "./sizes";
import { resolveTheme, themes } from "./themes";
import { themeVars } from "./vars";

const paper = resolveTheme("paper", false);
const size = (vars: Map<string, string>, name: string) => Number.parseFloat(vars.get(name) ?? "");

afterEach(() => localStorage.clear());

describe("a step", () => {
  const steps = fc.array(fc.constantFrom<Step>(-1, 1), { maxLength: 40 });

  test("never leaves the sizes the server allows, whatever the run of steps", () => {
    fc.assert(
      fc.property(steps, (run) => {
        let sizes = DEFAULT_SIZES;
        for (const step of run) {
          sizes = { code: stepped(sizes, "code", step), app: stepped(sizes, "app", step) };
          expect(sizes.code).toBeGreaterThanOrEqual(CODE.min);
          expect(sizes.code).toBeLessThanOrEqual(CODE.max);
          expect(APP).toContain(sizes.app);
        }
        expect(stepped(sizes, "code", 0)).toBe(DEFAULT_SIZES.code);
        expect(stepped(sizes, "app", 0)).toBe(DEFAULT_SIZES.app);
      }),
    );
  });
});

describe("the copy for the first paint", () => {
  test("is what was kept", () => {
    cacheSizes({ code: 18, app: 125 });
    expect(cachedSizes()).toEqual({ code: 18, app: 125 });
  });

  test.each(["", "null", "{", '{"code": 400, "app": 7}', '{"code": "13px", "app": null}'])(
    "falls back to the defaults for %j",
    (kept) => {
      localStorage.setItem("morecode.sizes", kept);
      expect(cachedSizes()).toEqual(DEFAULT_SIZES);
    },
  );
});

describe("the theme at a text size", () => {
  test("is the theme itself at 100%", () => {
    expect(withTextSize(paper, 100)).toBe(paper);
    expect(themeVars(paper).get("--mc-text-scale")).toBe("1");
  });

  test("has larger text, rows and controls, and the same spaces and variables", () => {
    for (const theme of themes) {
      const [before, after] = [themeVars(theme), themeVars(withTextSize(theme, 150))];
      expect([...after.keys()].sort()).toEqual([...before.keys()].sort());
      expect(after.get("--mc-ui-text-md")).toBe("19.5px");
      expect(after.get("--mc-ui-control-md")).toBe("45px");
      expect(after.get("--mc-text-scale")).toBe("1.5");
      for (const [name, value] of before) {
        if (/^--mc-(ui-(text|leading|control|row)-|text-scale$)/.test(name)) continue;
        expect(after.get(name)).toBe(value);
      }
    }
  });

  test("keeps the rows of the problem list at whole pixels, and lines higher than their text", () => {
    for (const percent of APP) {
      const vars = themeVars(withTextSize(paper, percent));
      expect(Number.isInteger(size(vars, "--mc-ui-row-list"))).toBe(true);
      for (const step of Object.keys(paper.ui.text ?? {})) {
        expect(size(vars, `--mc-ui-leading-${step}`)).toBeGreaterThan(
          size(vars, `--mc-ui-text-${step}`),
        );
      }
    }
  });
});
