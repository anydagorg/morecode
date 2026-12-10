import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MINIMUM, restore } from "../src/window-state.ts";

const screen = { x: 0, y: 0, width: 1920, height: 1080 };

describe("the window's place", () => {
  it("comes back as it was left", () => {
    const left = { x: 40, y: 30, width: 1000, height: 700, maximized: true };
    expect(restore(left, [screen])).toEqual(left);
  });

  it("forgets a place on a screen that is gone, and keeps the size", () => {
    const left = { x: 2500, y: 100, width: 1000, height: 700, maximized: false };
    expect(restore(left, [screen])).toEqual({ width: 1000, height: 700, maximized: false });
  });

  it("opens at a default size when nothing sound was saved", () => {
    for (const saved of [null, undefined, "x", 3, [], { width: "wide", x: Number.NaN, y: 0 }]) {
      expect(restore(saved, [screen])).toEqual({ width: 1280, height: 800, maximized: false });
    }
  });

  it("is never too small, and is only placed where it can be reached", () => {
    const number = fc.oneof(fc.integer({ min: -5000, max: 5000 }), fc.double(), fc.string());
    const saved = fc.record(
      { x: number, y: number, width: number, height: number, maximized: fc.boolean() },
      { requiredKeys: [] },
    );
    const display = fc.record({
      x: fc.integer({ min: -3000, max: 3000 }),
      y: fc.integer({ min: -3000, max: 3000 }),
      width: fc.integer({ min: 640, max: 4000 }),
      height: fc.integer({ min: 480, max: 3000 }),
    });
    fc.assert(
      fc.property(saved, fc.array(display, { minLength: 1, maxLength: 3 }), (from, displays) => {
        const state = restore(from, displays);
        expect(state.width).toBeGreaterThanOrEqual(MINIMUM.width);
        expect(state.height).toBeGreaterThanOrEqual(MINIMUM.height);
        const { x, y } = state;
        expect(x === undefined).toBe(y === undefined);
        if (x === undefined || y === undefined) return;
        expect(
          displays.some(
            (screen) =>
              x < screen.x + screen.width &&
              x + state.width > screen.x &&
              y >= screen.y &&
              y < screen.y + screen.height,
          ),
        ).toBe(true);
        // Restoring what was restored changes nothing.
        expect(restore(state, displays)).toEqual(state);
      }),
    );
  });
});
