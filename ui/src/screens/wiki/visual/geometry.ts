/* Where the parts of a picture go, for the width there is. Pure: the same picture and width always
   give the same drawing, so a step looks the same from whichever side it is reached. */
import type { Schemas } from "../../../api/client";

type Graph = Schemas["GraphPicture"];

/** About how wide a character is, as a share of the font's size. */
const MONO = 0.61;
const SANS = 0.6;

const longest = (texts: Iterable<string>) => Math.max(0, ...Array.from(texts, (t) => t.length));

/** The largest size from `least` to `most` at which the longest text fits in `room`. */
export function fitFont(texts: Iterable<string>, room: number, least: number, most: number) {
  const characters = Math.max(1, longest(texts));
  return Math.max(least, Math.min(most, room / (characters * MONO)));
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A line from `from` to `to` with an arrow head of `size`, as a path. */
export function arrowPath(from: Point, to: Point, size: number): string {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const a = (to.x - from.x) / length;
  const b = (to.y - from.y) / length;
  const wing = (side: number) =>
    `${round(to.x - a * size - side * b * size * 0.7)} ${round(to.y - b * size + side * a * size * 0.7)}`;
  const tip = `${round(to.x)} ${round(to.y)}`;
  return `M${round(from.x)} ${round(from.y)}L${tip}M${wing(1)}L${tip}L${wing(-1)}`;
}

/** `point` moved `by` towards `to`. */
export function towards(point: Point, to: Point, by: number): Point {
  const length = Math.hypot(to.x - point.x, to.y - point.y) || 1;
  return {
    x: point.x + ((to.x - point.x) * by) / length,
    y: point.y + ((to.y - point.y) * by) / length,
  };
}

const round = (n: number) => Math.round(n * 100) / 100;

/** How high an arrow over a row rises between cells `apart` from each other. */
export const arcHeight = (apart: number) => Math.min(32 + 25 * (Math.abs(apart) - 1), 112);
/** The top of a curve is at three quarters of its handles. */
export const ARC_TOP = 0.75;

/* ---------------------------------------------------------------- graphs */

interface Size {
  /** Half the node's width and height. */
  readonly halfWidth: number;
  readonly halfHeight: number;
  readonly font: number;
}

interface Label extends Point {
  readonly anchor: "start" | "middle" | "end";
}

export interface GraphLayout extends Size {
  readonly box: boolean;
  readonly width: number;
  readonly height: number;
  readonly nodes: ReadonlyMap<string, Point>;
  /** Where the label of a node or an edge goes, by its key in `labels`. */
  readonly labels: ReadonlyMap<string, Label>;
}

export const LABEL_FONT = 13;
const ROW = 60;
const MOST_APART = 100;

export const edgeKey = ({ from, to }: Schemas["PictureEdge"]) => `${from}-${to}`;

/** Nodes of up to three characters are circles, and longer ones boxes. */
const isBox = (graph: Graph) => longest(graph.nodes.map((node) => node.text)) > 3;

/** The sizes a node can have, the largest first. */
function sizes(graph: Graph): [Size, ...Size[]] {
  const characters = longest(graph.nodes.map((node) => node.text));
  if (!isBox(graph)) {
    return [
      { halfWidth: 19, halfHeight: 19, font: 15 },
      { halfWidth: 15, halfHeight: 15, font: 12 },
    ];
  }
  const boxOf = (font: number, padding: number) => ({
    halfWidth: (characters * font * MONO) / 2 + padding,
    halfHeight: font + 1,
    font,
  });
  return [boxOf(12.5, 4), boxOf(10.5, 4), boxOf(9, 2)];
}

/** On which side of a node its label is, clear of the edges that leave the node. */
function labelSide(id: string, graph: Graph): { right: boolean; above: boolean } {
  const at = new Map(graph.nodes.map((node) => [node.id, node]));
  const here = at.get(id);
  const taken = new Set<string>();
  for (const { from, to } of graph.edges) {
    const other = at.get(from === id ? to : to === id ? from : "");
    if (!here || !other) continue;
    taken.add(`${Math.sign(other.x - here.x)} ${Math.sign(other.y - here.y)}`);
  }
  for (const above of [true, false]) {
    for (const right of [true, false]) {
      if (!taken.has(`${right ? 1 : -1} ${above ? -1 : 1}`)) return { right, above };
    }
  }
  return { right: true, above: true };
}

/**
 * Lays out `graph` in `room` pixels. `labels` has the longest text each label ever has, so that the
 * nodes stay in their places from step to step. Wider than its room only when the nodes would touch.
 */
export function layoutGraph(
  graph: Graph,
  labels: ReadonlyMap<string, string>,
  room: number,
): GraphLayout {
  const at = new Map(graph.nodes.map((node) => [node.id, node]));
  const textWidth = (key: string) => (labels.get(key)?.length ?? 0) * LABEL_FONT * SANS;
  const sides = new Map(graph.nodes.map(({ id }) => [id, labelSide(id, graph)]));
  // The middle of each edge, and the way out from it on which its label goes: always upwards.
  const middles = graph.edges.flatMap((edge) => {
    const [from, to] = [at.get(edge.from), at.get(edge.to)];
    if (!from || !to || !labels.has(edgeKey(edge))) return [];
    const [dx, dy] = [(to.x - from.x) * MOST_APART, (to.y - from.y) * ROW];
    const length = Math.hypot(dx, dy) || 1;
    const up = dx > 0 || (dx === 0 && dy < 0) ? 1 : -1;
    const out = { x: (up * dy) / length, y: (-up * dx) / length };
    const anchor = out.x > 0.3 ? "start" : out.x < -0.3 ? "end" : "middle";
    return [
      { key: edgeKey(edge), x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, out, anchor } as const,
    ];
  });

  const fits = (size: Size) => {
    // What each thing takes to the left and to the right of its place.
    const spans = graph.nodes.map((node) => {
      const label = labels.has(node.id) ? size.halfWidth + 5 + textWidth(node.id) : 0;
      const right = sides.get(node.id)?.right;
      return {
        x: node.x,
        left: Math.max(size.halfWidth + 2, right ? 0 : label),
        right: Math.max(size.halfWidth + 2, right ? label : 0),
      };
    });
    for (const { key, x, anchor } of middles) {
      const width = textWidth(key) + 12;
      spans.push({
        x,
        left: anchor === "end" ? width : anchor === "middle" ? width / 2 : 0,
        right: anchor === "start" ? width : anchor === "middle" ? width / 2 : 0,
      });
    }
    let apart = MOST_APART;
    for (const a of spans) {
      for (const b of spans) {
        if (b.x > a.x) apart = Math.min(apart, (room - a.left - b.right) / (b.x - a.x));
      }
    }
    return { size, spans, apart, least: size.halfWidth * 2 + 3 };
  };
  const [first, ...smaller] = sizes(graph);
  let chosen = fits(first);
  for (const size of smaller) if (chosen.apart < chosen.least) chosen = fits(size);
  const { size, spans } = chosen;
  const apart = Math.max(chosen.apart, chosen.least);

  const start = Math.max(...spans.map((span) => span.left - span.x * apart));
  const top = size.halfHeight + 6;
  const rows = graph.nodes.map((node) => node.y);
  const place = (x: number, y: number) => ({
    x: round(start + x * apart),
    y: round(top + (y - Math.min(...rows)) * ROW),
  });
  const nodes = new Map(graph.nodes.map((node) => [node.id, place(node.x, node.y)]));

  const placed = new Map<string, Label>();
  for (const [id, point] of nodes) {
    const { right, above } = sides.get(id) ?? { right: true, above: true };
    placed.set(id, {
      x: point.x + (right ? 1 : -1) * (size.halfWidth + 5),
      y: point.y + (above ? -9 : 19),
      anchor: right ? "start" : "end",
    });
  }
  for (const { key, x, y, out, anchor } of middles) {
    const middle = place(x, y);
    placed.set(key, {
      x: round(middle.x + out.x * 11),
      y: round(middle.y + out.y * 11 + (anchor === "middle" ? 0 : 5)),
      anchor,
    });
  }
  return {
    ...size,
    box: isBox(graph),
    width: Math.ceil(Math.max(...spans.map((span) => start + span.x * apart + span.right))),
    height: top * 2 + (Math.max(...rows) - Math.min(...rows)) * ROW,
    nodes,
    labels: placed,
  };
}

/** The ends of an edge on the borders of its nodes. */
export function edgeEnds({ halfWidth, halfHeight, box }: GraphLayout, from: Point, to: Point) {
  const [dx, dy] = [Math.abs(to.x - from.x), Math.abs(to.y - from.y)];
  const length = Math.hypot(dx, dy) || 1;
  const out = box
    ? length * Math.min(halfWidth / (dx || 0.01), halfHeight / (dy || 0.01))
    : halfWidth;
  return [towards(from, to, out), towards(to, from, out + 2)] as const;
}
