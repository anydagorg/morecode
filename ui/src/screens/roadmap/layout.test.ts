import fc from "fast-check";
import { expect, test } from "vitest";
import {
  BAR,
  type Curve,
  type Edge,
  ICON,
  type Layout,
  LINE,
  layout,
  NODE,
  nodeParts,
  PAD,
  type Placed,
  pathData,
  wrapName,
} from "./layout";

/** Points along a curve, close enough together that a box cannot hide between two. */
function along([a, b, c, d]: Curve) {
  return Array.from({ length: 201 }, (_, i) => {
    const t = i / 200;
    const u = 1 - t;
    const mix = (p: number, q: number, r: number, s: number) =>
      u * u * u * p + 3 * u * u * t * q + 3 * u * t * t * r + t * t * t * s;
    return { x: mix(a.x, b.x, c.x, d.x), y: mix(a.y, b.y, c.y, d.y) };
  });
}

/** The boxes a line's points fall inside; touching an edge of a box is not inside. */
function crossed({ boxes, lines }: Layout) {
  const found: string[] = [];
  for (const { from, to, curves } of lines) {
    for (const { x, y } of curves.flatMap(along)) {
      for (const [name, box] of boxes) {
        const inside = x > box.x && x < box.x + NODE.width && y > box.y && y < box.y + NODE.height;
        if (inside) found.push(`${from} → ${to} runs through ${name}`);
      }
    }
  }
  return found;
}

/** A layered graph: rows of 1 to 6 topics, and edges from a row to any row under it. */
const graphs = fc
  .array(fc.integer({ min: 1, max: 6 }), { minLength: 1, maxLength: 8 })
  .chain((sizes) => {
    const topics: Placed[] = sizes.flatMap((size, layer) =>
      Array.from({ length: size }, (_, position) => ({
        name: `${layer}.${position}`,
        layer,
        position,
      })),
    );
    const possible: Edge[] = topics.flatMap((a) =>
      topics.filter((b) => a.layer < b.layer).map((b) => ({ from: a.name, to: b.name })),
    );
    const edges =
      possible.length === 0
        ? fc.constant<Edge[]>([])
        : fc.uniqueArray(fc.constantFrom(...possible), { maxLength: 12 });
    return fc.record({ topics: fc.constant(topics), edges });
  });

test("boxes never overlap, stay inside, and each line joins its two without crossing a box", () => {
  fc.assert(
    fc.property(graphs, ({ topics, edges }) => {
      const drawn = layout(topics, edges);
      const boxes = [...drawn.boxes.values()];
      expect(boxes).toHaveLength(topics.length);
      for (const [i, a] of boxes.entries()) {
        expect(a.x).toBeGreaterThanOrEqual(PAD);
        expect(a.x + NODE.width).toBeLessThanOrEqual(drawn.width - PAD);
        expect(a.y + NODE.height).toBeLessThanOrEqual(drawn.height - PAD);
        for (const b of boxes.slice(i + 1)) {
          expect(Math.abs(a.x - b.x) >= NODE.width || Math.abs(a.y - b.y) >= NODE.height).toBe(
            true,
          );
        }
      }
      expect(drawn.lines).toHaveLength(edges.length);
      for (const { from, to, curves } of drawn.lines) {
        const a = drawn.boxes.get(from);
        const b = drawn.boxes.get(to);
        expect(curves[0]?.[0]).toEqual({
          x: (a?.x ?? 0) + NODE.width / 2,
          y: (a?.y ?? 0) + NODE.height,
        });
        expect(curves.at(-1)?.[3]).toEqual({ x: (b?.x ?? 0) + NODE.width / 2, y: b?.y });
        for (const [i, curve] of curves.slice(1).entries()) {
          expect(curve[0]).toEqual(curves[i]?.[3]);
        }
        for (const point of curves.flatMap(along)) {
          expect(point.x).toBeGreaterThanOrEqual(0);
          expect(point.x).toBeLessThanOrEqual(drawn.width);
        }
      }
      expect(crossed(drawn)).toEqual([]);
    }),
  );
  // Each run is a few milliseconds alone, but the UI suite runs beside it: under load a run of
  // the full 100 took about 9 s, past Vitest's 5 s default. This is the test's own budget (#188).
}, 30_000);

test("four topics in a row fit the app's smallest window beside the panel", () => {
  const four = Array.from({ length: 4 }, (_, position) => ({
    name: `${position}`,
    layer: 0,
    position,
  }));
  // 800 px wide, less a 260 px panel and a scrollbar.
  expect(layout(four, []).width).toBeLessThanOrEqual(800 - 260 - 16);
});

test("a node's icon and each line of its name are centred in its box", () => {
  const box = { x: 37, y: 11 };
  const middle = box.x + NODE.width / 2;
  for (const name of [
    "Trees",
    "Heap / Priority Queue",
    "1-D Dynamic Programming",
    "Arrays & Hashing",
  ]) {
    const lines = wrapName(name);
    expect([1, 2]).toContain(lines.length);
    const { icon, lines: placed, bar } = nodeParts(box, lines.length);
    // The icon and every line share the box's vertical axis.
    expect(icon.x + icon.size / 2).toBe(middle);
    expect(placed.map((line) => line.x)).toEqual(lines.map(() => middle));
    // The icon is above the name's first line, whose baseline is 36 px under the icon's top.
    expect(icon.y).toBe(box.y + (lines.length === 1 ? ICON.topOneLine : ICON.topTwoLines));
    expect(placed.map((line) => line.y)).toEqual(
      lines.map((_, i) => icon.y + LINE.first + i * LINE.height),
    );
    // The bar is under both, its top 13 px above the box's bottom.
    expect(bar.y).toBe(box.y + NODE.height - BAR.bottom - BAR.height);
    expect(bar.y).toBeGreaterThan(placed.at(-1)?.y ?? 0);
  }
  fc.assert(
    fc.property(fc.string({ maxLength: 80 }), (name) => {
      const lines = wrapName(name);
      const { icon, lines: placed } = nodeParts({ x: 0, y: 0 }, lines.length);
      expect(icon.x + icon.size / 2).toBe(NODE.width / 2);
      expect(placed).toHaveLength(lines.length);
      for (const line of placed) expect(line.x).toBe(NODE.width / 2);
    }),
  );
});

test("writes a path through the curves", () => {
  const { lines } = layout(
    [
      { name: "a", layer: 0, position: 0 },
      { name: "b", layer: 1, position: 0 },
    ],
    [{ from: "a", to: "b" }],
  );
  expect(pathData(lines[0]?.curves ?? [])).toBe("M68 90C68 108 68 108 68 126");
});

test("wraps a name over two lines, and cuts what does not fit", () => {
  expect(wrapName("Trees")).toEqual(["Trees"]);
  expect(wrapName("Arrays & Hashing")).toEqual(["Arrays & Hashing"]);
  expect(wrapName("Heap / Priority Queue")).toEqual(["Heap / Priority", "Queue"]);
  expect(wrapName("1-D Dynamic Programming")).toEqual(["1-D Dynamic", "Programming"]);
  expect(wrapName("Antidisestablishmentarianism")).toEqual(["Antidisestablis…"]);
  fc.assert(
    fc.property(fc.string({ maxLength: 80 }), (name) => {
      const lines = wrapName(name);
      expect(lines.length).toBeLessThanOrEqual(2);
      for (const line of lines) expect(line.length).toBeLessThanOrEqual(16);
    }),
  );
});
