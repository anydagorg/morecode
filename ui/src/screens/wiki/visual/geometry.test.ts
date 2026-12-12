import fc from "fast-check";
import { expect, test } from "vitest";
import type { Schemas } from "../../../api/client";
import { visuals } from "../../../api/mockVisuals";
import { picture } from "./arbitrary";
import {
  edgeEnds,
  edgeKey,
  everyEdge,
  fitFont,
  type GraphLayout,
  layoutGraph,
  type Point,
  type Route,
} from "./geometry";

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

/** Linked lists as `pack::validate` lets them through: up to two rows, any link between nodes. */
const lists = fc
  .record({
    top: fc.uniqueArray(fc.nat({ max: 7 }), { minLength: 1, maxLength: 8 }),
    bottom: fc.uniqueArray(fc.nat({ max: 7 }), { maxLength: 8 }),
  })
  .chain(({ top, bottom }) => {
    const nodes = [top, bottom].flatMap((row, y) =>
      row.map((x) => ({ id: `n${x}_${y}`, text: `${x}`, x, y })),
    );
    const at = fc.nat({ max: nodes.length - 1 });
    return fc.record({
      nodes: fc.constant(nodes),
      edges: fc
        .array(fc.tuple(at, at), { maxLength: 30 })
        .map((pairs) =>
          pairs.flatMap(([i, j]) => {
            const [from, to] = [nodes[i], nodes[j]];
            if (!from || !to || from === to || skims(nodes, from, to)) return [];
            return [{ from: from.id, to: to.id }];
          }),
        )
        .map((edges) => [...new Map(edges.map((edge) => [edgeKey(edge), edge])).values()]),
      directed: fc.constant(true),
      marks: fc.constant({}),
      labels: fc.dictionary(
        fc.constantFrom(...nodes.map((node) => node.id)),
        fc.constantFrom("p", "curr", "slow fast"),
      ),
    });
  });

/** As `pack::validate` has it: a link to another row may not leave one almost level. */
function skims(nodes: Graph["nodes"], from: Graph["nodes"][number], to: Graph["nodes"][number]) {
  if (from.y === to.y) return false;
  return nodes.some((other) =>
    [[from, to] as const, [to, from] as const].some(([end, far]) => {
      const along = (other.x - end.x) / (far.x - end.x);
      return other !== end && other.y === end.y && along > 0 && along <= 1 / 3;
    }),
  );
}

/** Points along a link: a straight line, or a curve with two handles. */
function along({ from, to, bend }: Route): Point[] {
  const [a, b] = bend ?? [from, to];
  return Array.from({ length: 201 }, (_, i) => {
    const t = i / 200;
    const of = (p0: number, p1: number, p2: number, p3: number) =>
      bend
        ? (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3
        : (1 - t) * p0 + t * p3;
    return { x: of(from.x, a.x, b.x, to.x), y: of(from.y, a.y, b.y, to.y) };
  });
}

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function routesOf(one: Graph, layout: GraphLayout) {
  return one.edges.map((edge) => {
    const route = layout.routes.get(edgeKey(edge));
    if (!route) throw new Error("a link without a route");
    return { ...edge, points: along(route) };
  });
}

test("no link of a list runs through a node or leaves the drawing", () => {
  fc.assert(
    fc.property(lists, room, (one, width) => {
      const layout = layoutGraph(one, labelsOf(one), width);
      for (const { from, to, points } of routesOf(one, layout)) {
        // Points that are wrong are gathered first: an `expect` for each of them would be slow.
        const out = points.filter(
          ({ x, y }) => x < 0 || x > layout.width || y < 0 || y > layout.height,
        );
        expect(out).toEqual([]);
        const through = [...layout.nodes].filter(
          ([id, node]) =>
            id !== from &&
            id !== to &&
            points.some((point) => apart(point, node) <= layout.halfWidth),
        );
        expect(through).toEqual([]);
      }
    }),
    { numRuns: 300 },
  );
});

test("two links that go opposite ways never cover each other", () => {
  fc.assert(
    fc.property(lists, room, (one, width) => {
      const routes = routesOf(one, layoutGraph(one, labelsOf(one), width));
      for (const there of routes) {
        const back = routes.find((r) => r.from === there.to && r.to === there.from);
        if (!back) continue;
        for (const point of there.points) {
          expect(Math.min(...back.points.map((other) => apart(point, other)))).toBeGreaterThan(8);
        }
      }
    }),
  );
});

test("in one row of a list, no link crosses the label under or over a node", () => {
  const row = lists.map((one) => {
    const nodes = one.nodes.filter((node) => node.y === 0);
    const ids = new Set(nodes.map((node) => node.id));
    const edges = one.edges.filter(({ from, to }) => ids.has(from) && ids.has(to));
    const labels = Object.fromEntries(Object.entries(one.labels).filter(([id]) => ids.has(id)));
    return { ...one, nodes, edges, labels };
  });
  fc.assert(
    fc.property(row, room, (one, width) => {
      const layout = layoutGraph(one, labelsOf(one), width);
      const routes = routesOf(one, layout);
      for (const [id, label] of layout.labels) {
        if (label.anchor !== "middle") continue;
        const half = ((one.labels[id]?.length ?? 0) * 13 * 0.6) / 2;
        for (const { x, y } of routes.flatMap((route) => route.points)) {
          const over = Math.abs(x - label.x) < half && y > label.y - 10 && y < label.y + 3;
          expect(over).toBe(false);
        }
      }
    }),
  );
});

test("a link that skips over nodes arcs over the row going on, and under it going back", () => {
  const nodes = [0, 1, 2].map((x) => ({ id: `n${x}`, text: `${x}`, x, y: 0 }));
  const edges = [
    { from: "n0", to: "n2" },
    { from: "n2", to: "n0" },
    { from: "n0", to: "n1" },
  ];
  const one: Graph = { nodes, edges, directed: true, marks: {}, labels: {} };
  const { routes, nodes: places } = layoutGraph(one, labelsOf(one), 300);
  const row = places.get("n0")?.y ?? 0;
  expect(routes.get("n0-n2")?.bend?.[0].y).toBeLessThan(row);
  expect(routes.get("n2-n0")?.bend?.[0].y).toBeGreaterThan(row);
  expect(routes.get("n0-n1")?.bend).toBeUndefined();
});

test("every edge is that of each picture with the same nodes, and of no other", () => {
  const node = (id: string, x: number) => ({ id, text: id, x, y: 0 });
  const of = (nodes: Graph["nodes"], edges: Graph["edges"]): Graph => ({
    nodes,
    edges,
    directed: true,
    marks: {},
    labels: {},
  });
  const two = [node("a", 0), node("b", 1)];
  const first = of(two, [{ from: "a", to: "b" }]);
  const turned = of(two, [{ from: "b", to: "a" }]);
  const other = of([node("a", 0), node("b", 2)], [{ from: "a", to: "b" }]);
  expect(everyEdge(first, [first, turned, first]).map(edgeKey)).toEqual(["a-b", "b-a"]);
  expect(everyEdge(other, [first, turned, other]).map(edgeKey)).toEqual(["a-b"]);
});
