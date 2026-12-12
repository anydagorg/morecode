import fc from "fast-check";
import { expect, test } from "vitest";
import type { Schemas } from "../../../api/client";
import { visuals } from "../../../api/mockVisuals";
import { picture } from "./arbitrary";
import { edgeEnds, edgeKey, fitFont, layoutGraph } from "./geometry";

type Graph = Schemas["GraphPicture"];

const graph = picture.filter((one) => one.kind === "graph") as fc.Arbitrary<
  Graph & { kind: "graph" }
>;
const room = fc.integer({ min: 240, max: 900 });
const labelsOf = (one: Graph) => new Map(Object.entries(one.labels));

test("every node is inside the drawing, and none is on another", () => {
  fc.assert(
    fc.property(graph, room, (one, width) => {
      const layout = layoutGraph(one, labelsOf(one), width);
      const places = [...layout.nodes.values()];
      expect(places).toHaveLength(one.nodes.length);
      for (const [i, { x, y }] of places.entries()) {
        expect(x - layout.halfWidth).toBeGreaterThanOrEqual(0);
        expect(x + layout.halfWidth).toBeLessThanOrEqual(layout.width);
        expect(y - layout.halfHeight).toBeGreaterThanOrEqual(0);
        expect(y + layout.halfHeight).toBeLessThanOrEqual(layout.height);
        for (const other of places.slice(i + 1)) {
          const apart =
            Math.abs(other.x - x) >= 2 * layout.halfWidth ||
            Math.abs(other.y - y) >= 2 * layout.halfHeight;
          expect(apart).toBe(true);
        }
      }
      for (const { from, to } of one.edges) {
        const ends = [from, to].map((id) => layout.nodes.get(id));
        if (!ends[0] || !ends[1]) throw new Error("an edge without a node");
        for (const { x, y } of edgeEnds(layout, ends[0], ends[1])) {
          expect(Number.isFinite(x + y)).toBe(true);
        }
      }
    }),
  );
});

test("the fixture pack's graphs fit a narrow page with their labels", () => {
  const all = Object.values(visuals).flatMap(({ visual }) => {
    if (!visual) return [];
    return "steps" in visual
      ? visual.steps.map((step) => step.picture)
      : visual.columns.flatMap((column) => column.pictures);
  });
  const graphs = all.filter((one) => one.kind === "graph");
  expect(graphs.length).toBeGreaterThan(20);
  for (const one of graphs) {
    for (const width of [238, 270, 440]) {
      const layout = layoutGraph(one, labelsOf(one), width);
      expect(layout.width).toBeLessThanOrEqual(width);
      for (const key of Object.keys(one.labels)) expect(layout.labels.has(key)).toBe(true);
    }
  }
});

test("a label is on the side its node's edges leave free, and an edge's beside the edge", () => {
  const tree: Graph = {
    nodes: [
      { id: "a", text: "1", x: 0.5, y: 0 },
      { id: "b", text: "2", x: 0, y: 1 },
      { id: "c", text: "3", x: 1, y: 1 },
    ],
    edges: [
      { from: "a", to: "b" },
      { from: "a", to: "c" },
    ],
    directed: false,
    marks: {},
    labels: { b: "left", c: "right", "a-b": "ab", "a-c": "ac" },
  };
  const { labels, nodes } = layoutGraph(tree, labelsOf(tree), 400);
  expect(labels.get("b")?.anchor).toBe("end");
  expect(labels.get("c")?.anchor).toBe("start");
  const middle = ((nodes.get("a")?.x ?? 0) + (nodes.get("b")?.x ?? 0)) / 2;
  expect(labels.get(edgeKey({ from: "a", to: "b" }))?.x).toBeLessThan(middle);
});

test("a font is as large as its room lets it be, within its limits", () => {
  expect(fitFont(["1"], 500, 12, 18)).toBe(18);
  expect(fitFont(["a long text"], 20, 12, 18)).toBe(12);
  const font = fitFont(["1234"], 40, 12, 18);
  expect(font).toBeGreaterThan(12);
  expect(font).toBeLessThan(18);
});
