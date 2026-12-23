import fc from "fast-check";
import { expect, test } from "vitest";
import type { Schemas } from "../../../api/client";
import { visuals } from "../../../api/mockVisuals";
import { journeys, onTheWay, placeOf, pointAt, type Scene, type Spot } from "./sceneGeometry";

const spot = fc.record({ x: fc.nat({ max: 700 }), y: fc.nat({ max: 400 }) });
const line = fc.array(spot, { minLength: 2, maxLength: 6 });
const near = (a: Spot, b: Spot | undefined) => {
  expect(a.x).toBeCloseTo(b?.x ?? Number.NaN, 5);
  expect(a.y).toBeCloseTo(b?.y ?? Number.NaN, 5);
};

test("a way goes from its first point to its last, and never leaves the room of its points", () => {
  fc.assert(
    fc.property(line, fc.double({ min: 0, max: 1, noNaN: true }), (points, share) => {
      near(pointAt(points, 0), points[0]);
      near(pointAt(points, 1), points.at(-1));
      const { x, y } = pointAt(points, share);
      const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
      expect(x).toBeGreaterThanOrEqual(Math.min(...xs) - 1e-6);
      expect(x).toBeLessThanOrEqual(Math.max(...xs) + 1e-6);
      expect(y).toBeGreaterThanOrEqual(Math.min(...ys) - 1e-6);
      expect(y).toBeLessThanOrEqual(Math.max(...ys) + 1e-6);
    }),
  );
});

test("what goes and comes back ends where it began", () => {
  fc.assert(
    fc.property(line, fc.boolean(), (points, round) => {
      const way = { points, tag: null, round, start: 100, ms: 1000 };
      near(placeOf(way, 0), points[0]);
      near(placeOf(way, 1100), round ? points[0] : points.at(-1));
      if (round) near(placeOf(way, 600), points.at(-1));
    }),
  );
});

const { visual } = visuals["visuals/cache-miss.json"] as Schemas["PageVisual"];
const { steps } = visual as Schemas["VisualPlayer"];
const [before, miss, read] = steps.map((step) => step.picture) as unknown as [Scene, Scene, Scene];

test("until it has arrived, a step has changed nothing but its wires", () => {
  const way = onTheWay(miss, before);
  expect(way.badges).toEqual({});
  // The question is on its way: nobody knows yet that it will miss.
  expect(way.marks).toEqual({ ask: "now" });
  expect(onTheWay(read, miss)).toMatchObject({
    filled: {},
    badges: {},
    marks: { ask: "now", read: "now" },
  });
});

test("a way that goes against a wire starts at its end, and goes on along the next", () => {
  const [journey] = journeys(read, read.wide);
  const { ask, read: wire } = read.wide.routes;
  expect(journey?.points).toEqual([...(wire?.points ?? [])].reverse().concat(ask?.points ?? []));
});
