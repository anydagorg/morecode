import { expect, test } from "vitest";
import { weekName, weekScale, weekShort, weekText } from "./weeks";

test("the scale has at most three whole-number lines from 0 and fits the highest week", () => {
  expect(weekScale(0)).toEqual({ top: 0, ticks: [0] });
  expect(weekScale(1)).toEqual({ top: 1, ticks: [0, 1] });
  expect(weekScale(3)).toEqual({ top: 5, ticks: [0, 5] });
  expect(weekScale(10)).toEqual({ top: 10, ticks: [0, 5, 10] });
  expect(weekScale(40)).toEqual({ top: 50, ticks: [0, 25, 50] });
  expect(weekScale(101)).toEqual({ top: 200, ticks: [0, 100, 200] });
  for (const highest of [1, 2, 3, 7, 10, 40, 152]) {
    const { top, ticks } = weekScale(highest);
    expect(top).toBeGreaterThanOrEqual(highest);
    expect(ticks.length).toBeLessThanOrEqual(3);
    expect(ticks[0]).toBe(0);
    expect(ticks.at(-1)).toBe(top);
    for (const tick of ticks) expect(Number.isInteger(tick)).toBe(true);
  }
});

test("a week is named and read as a person reads it", () => {
  expect(weekName("2026-10-26")).toBe("26 October");
  expect(weekShort("2026-09-28")).toBe("28 Sep");
  expect(weekText({ start: "2026-10-26", new: 4, reviewed: 2 })).toBe(
    "Week of 26 October: 4 new, 2 reviewed",
  );
});
