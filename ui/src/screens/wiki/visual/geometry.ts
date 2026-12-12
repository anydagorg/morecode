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

const written = (point: Point) => `${round(point.x)} ${round(point.y)}`;

/** An arrow head of `size` at `to`, for a line that comes there from the side of `from`. */
function arrowHead(from: Point, to: Point, size: number): string {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const a = (to.x - from.x) / length;
  const b = (to.y - from.y) / length;
  const wing = (side: number) =>
    `${round(to.x - a * size - side * b * size * 0.7)} ${round(to.y - b * size + side * a * size * 0.7)}`;
  return `M${wing(1)}L${written(to)}L${wing(-1)}`;
}

/** A line from `from` to `to` with an arrow head of `size`, as a path. */
export const arrowPath = (from: Point, to: Point, size: number) =>
  `M${written(from)}L${written(to)}${arrowHead(from, to, size)}`;

/** As `arrowPath`, along the curve with these handles. */
export const arcPath = (from: Point, [a, b]: readonly [Point, Point], to: Point, size: number) =>
  `M${written(from)}C${written(a)} ${written(b)} ${written(to)}${arrowHead(b, to, size)}`;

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

/** A link of a directed graph, from the border of one node to the border of the other. */
export interface Route {
  readonly from: Point;
  readonly to: Point;
  /** The handles of a link that arcs around the nodes between its ends. */
  readonly bend?: readonly [Point, Point];
}

export interface GraphLayout extends Size {
  readonly box: boolean;
  readonly width: number;
  readonly height: number;
  readonly nodes: ReadonlyMap<string, Point>;
  /** Where the label of a node or an edge goes, by its key in `labels`. */
  readonly labels: ReadonlyMap<string, Label>;
  /** How each link of a directed graph is drawn, by its key; empty for another graph. */
  readonly routes: ReadonlyMap<string, Route>;
}

export const LABEL_FONT = 13;
const ROW = 60;
/** How far apart rows go at most to keep a slanted link off a node. */
const MOST_ROW = 120;
const MOST_APART = 100;
/** Between two nodes of a row of a directed graph: what an arrow should have, and what it must. */
const ARROW_ROOM = 16;
const LEAST_ARROW = 10;

export const edgeKey = ({ from, to }: Schemas["PictureEdge"]) => `${from}-${to}`;

/**
 * Every edge the graph of `picture` ever has: those of all the pictures of `all` that have its
 * nodes. Laid out with these, nothing moves as edges come and go.
 */
export function everyEdge(picture: Graph, all: readonly Graph[]): Schemas["PictureEdge"][] {
  const nodes = JSON.stringify(picture.nodes);
  const found = new Map<string, Schemas["PictureEdge"]>();
  for (const one of all) {
    if (one.directed !== picture.directed || JSON.stringify(one.nodes) !== nodes) continue;
    for (const edge of one.edges) found.set(edgeKey(edge), edge);
  }
  return [...found.values()];
}

type GraphNode = Graph["nodes"][number];
/** Over a row, or under it. */
type Side = -1 | 1;

/**
 * The side a link of a directed graph arcs over, when nodes of its row are between its ends. One
 * that goes forward arcs over the row and one that goes back under it, so that two that go
 * opposite ways never meet.
 */
export function arcSide(graph: Graph, from: GraphNode, to: GraphNode): Side | null {
  if (!graph.directed || from.y !== to.y) return null;
  const [left, right] = [Math.min(from.x, to.x), Math.max(from.x, to.x)];
  if (!graph.nodes.some((node) => node.y === from.y && node.x > left && node.x < right))
    return null;
  return to.x > from.x ? -1 : 1;
}

/** How far the top of an arc is from the middle of its row: the longer the arc, the farther. */
function arcRise(from: GraphNode, to: GraphNode, { halfHeight }: Size): number {
  const columns = Math.round(Math.abs(to.x - from.x));
  return halfHeight + 13 + 8 * Math.max(0, Math.min(columns - 2, 5));
}

/** Nodes of up to three characters are circles, and longer ones boxes. */
const isBox = (graph: Graph) => longest(graph.nodes.map((node) => node.text)) > 3;

/** The sizes a node can have, the largest first. */
function sizes(graph: Graph): [Size, ...Size[]] {
  const characters = longest(graph.nodes.map((node) => node.text));
  if (!isBox(graph)) {
    return [
      { halfWidth: 19, halfHeight: 19, font: 15 },
      { halfWidth: 15, halfHeight: 15, font: 12 },
      // Smaller still where arrows would have no room between them.
      ...(graph.directed ? [{ halfWidth: 12, halfHeight: 12, font: 11 }] : []),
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
    const [tail, head] = [at.get(from), at.get(to)];
    const other = at.get(from === id ? to : to === id ? from : "");
    if (!here || !tail || !head || !other) continue;
    const up = arcSide(graph, tail, head) ?? Math.sign(other.y - here.y);
    taken.add(`${Math.sign(other.x - here.x)} ${up}`);
  }
  for (const above of [true, false]) {
    for (const right of [true, false]) {
      if (!taken.has(`${right ? 1 : -1} ${above ? -1 : 1}`)) return { right, above };
    }
  }
  return { right: true, above: true };
}

/**
 * The side of a node of a directed graph on which its label goes in the middle, away from the
 * arrows: under it (1) or else over it (-1). Null when links go both ways from it, and for another
 * graph.
 */
function centred(node: GraphNode, graph: Graph): Side | null {
  if (!graph.directed) return null;
  const at = new Map(graph.nodes.map((one) => [one.id, one]));
  const taken = new Set<number>();
  for (const { from, to } of graph.edges) {
    const [tail, head] = [at.get(from), at.get(to)];
    if (!tail || !head) continue;
    const side = arcSide(graph, tail, head);
    if (side !== null) {
      // The arc also passes the nodes between its ends.
      const within = (node.x - tail.x) * (node.x - head.x) <= 0;
      if (node.y === tail.y && within) taken.add(side);
    } else if (from === node.id || to === node.id) {
      taken.add(Math.sign((from === node.id ? head : tail).y - node.y));
    }
  }
  return !taken.has(1) ? 1 : !taken.has(-1) ? -1 : null;
}

/** Whether the straight line from `a` to `b` stays out of a node whose middle is `node`. */
function clears(
  a: Point,
  b: Point,
  node: Point,
  { halfWidth, halfHeight, box }: Size & { box: boolean },
): boolean {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const [wide, high] = [halfWidth + 1, halfHeight + 1];
  if (!box) {
    const along = ((node.x - a.x) * dx + (node.y - a.y) * dy) / (dx * dx + dy * dy || 1);
    const t = Math.max(0, Math.min(1, along));
    return Math.hypot(a.x + t * dx - node.x, a.y + t * dy - node.y) > wide;
  }
  // A box: where the line is across from it, it is all over it or all under it.
  const left = Math.max(node.x - wide, Math.min(a.x, b.x));
  const right = Math.min(node.x + wide, Math.max(a.x, b.x));
  if (left > right) return true;
  const ends = dx ? [left, right].map((x) => a.y + ((x - a.x) / dx) * dy) : [a.y, b.y];
  return Math.min(...ends) > node.y + high || Math.max(...ends) < node.y - high;
}

/** The way out from a line to its left, going `dx` across and `dy` down. */
const leftOf = (dx: number, dy: number): Point => {
  const length = Math.hypot(dx, dy) || 1;
  return { x: dy / length, y: -dx / length };
};

/**
 * Lays out `graph` in `room` pixels. Its `edges` are all it ever has (`everyEdge`) and `labels` the
 * longest text each label ever has, so that nodes, links and labels keep their places from step to
 * step. Wider than its room only when the nodes would touch.
 */
export function layoutGraph(
  graph: Graph,
  labels: ReadonlyMap<string, string>,
  room: number,
): GraphLayout {
  const at = new Map(graph.nodes.map((node) => [node.id, node]));
  const textWidth = (key: string) => (labels.get(key)?.length ?? 0) * LABEL_FONT * SANS;
  const sides = new Map(graph.nodes.map(({ id }) => [id, labelSide(id, graph)]));
  const middled = new Map(graph.nodes.map((node) => [node.id, centred(node, graph)]));
  const keys = new Set(graph.edges.map(edgeKey));
  /** Whether a link has another going the opposite way, which it must not cover. */
  const paired = (from: string, to: string) =>
    graph.directed && keys.has(edgeKey({ from: to, to: from }));
  // How many columns apart the closest two nodes of one row are.
  const closest = Math.min(
    ...graph.nodes.flatMap((a) =>
      graph.nodes.filter((b) => b.y === a.y && b.x > a.x).map((b) => b.x - a.x),
    ),
  );
  // The middle of each edge, and the way out from it on which its label goes: upwards, unless the
  // edge arcs or has another beside it.
  const middles = graph.edges.flatMap((edge) => {
    const [from, to] = [at.get(edge.from), at.get(edge.to)];
    if (!from || !to || !labels.has(edgeKey(edge))) return [];
    const [dx, dy] = [(to.x - from.x) * MOST_APART, (to.y - from.y) * ROW];
    const arc = arcSide(graph, from, to);
    const beside = paired(edge.from, edge.to);
    const flip = beside || dx > 0 || (dx === 0 && dy < 0) ? 1 : -1;
    const left = leftOf(dx, dy);
    const out = arc === null ? { x: flip * left.x, y: flip * left.y } : { x: 0, y: arc };
    const anchor = out.x > 0.3 ? "start" : out.x < -0.3 ? "end" : "middle";
    const [x, y] = [(from.x + to.x) / 2, (from.y + to.y) / 2];
    return [{ key: edgeKey(edge), x, y, out, anchor, from, to, arc, beside } as const];
  });

  const fits = (size: Size) => {
    // What each thing takes to the left and to the right of its place.
    const spans = graph.nodes.map((node) => {
      const half = size.halfWidth + 2;
      if (labels.has(node.id) && middled.get(node.id)) {
        const side = Math.max(half, textWidth(node.id) / 2 + 1);
        return { x: node.x, left: side, right: side };
      }
      const label = labels.has(node.id) ? size.halfWidth + 5 + textWidth(node.id) : 0;
      const right = sides.get(node.id)?.right;
      return {
        x: node.x,
        left: Math.max(half, right ? 0 : label),
        right: Math.max(half, right ? label : 0),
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
    const touching = size.halfWidth * 2 + 3;
    const spaced = (gap: number) =>
      graph.directed ? Math.max(touching, (size.halfWidth * 2 + gap) / closest) : touching;
    return { size, spans, apart, wanted: spaced(ARROW_ROOM), least: spaced(LEAST_ARROW) };
  };
  const [first, ...smaller] = sizes(graph);
  let chosen = fits(first);
  for (const size of smaller) if (chosen.apart < chosen.wanted) chosen = fits(size);
  const { size, spans } = chosen;
  const apart = Math.max(chosen.apart, chosen.least);

  // How far each row reaches over and under its middle: its nodes, their labels and the arcs.
  const rows = [...new Set(graph.nodes.map((node) => node.y))].sort((a, b) => a - b);
  const over = new Map(rows.map((row) => [row, size.halfHeight]));
  const under = new Map(over);
  const reach = (row: number, side: Side, far: number) => {
    const of = side < 0 ? over : under;
    of.set(row, Math.max(of.get(row) ?? 0, far));
  };
  for (const node of graph.nodes) {
    const side = middled.get(node.id);
    if (side && labels.has(node.id)) reach(node.y, side, size.halfHeight + 19);
  }
  for (const edge of graph.edges) {
    const [from, to] = [at.get(edge.from), at.get(edge.to)];
    const side = from && to ? arcSide(graph, from, to) : null;
    if (!from || !to || side === null) continue;
    reach(from.y, side, arcRise(from, to, size) + (labels.has(edgeKey(edge)) ? 20 : 4));
  }
  // Rows stay evenly apart, as `pack::validate` takes them to be when it looks for edges that run
  // over a node.
  let step = Math.max(
    ROW,
    ...rows.slice(1).map((row, i) => {
      const before = rows[i] as number;
      return ((under.get(before) ?? 0) + (over.get(row) ?? 0) + 4) / (row - before);
    }),
  );
  const [highest, lowest] = [rows[0] ?? 0, rows.at(-1) ?? 0];

  const start = Math.max(...spans.map((span) => span.left - span.x * apart));
  const top = (over.get(highest) ?? 0) + 6;
  const place = (x: number, y: number) => ({
    x: round(start + x * apart),
    y: round(top + (y - highest) * step),
  });
  const box = isBox(graph);
  // Far enough for the arrow heads of the two not to touch.
  const aside = round(Math.max(5, size.halfHeight * 0.32));
  /** The ends of a straight link of a directed graph. */
  const straight = (from: GraphNode, to: GraphNode) =>
    edgeEnds(
      { ...size, box },
      place(from.x, from.y),
      place(to.x, to.y),
      paired(from.id, to.id) ? aside : 0,
    );
  // A link from one row to another is beside its lane's line, and may graze a node near its ends:
  // the further apart the rows, the further off it passes.
  const grazes = () =>
    graph.edges.some((edge) => {
      const [from, to] = [at.get(edge.from), at.get(edge.to)];
      if (!from || !to || from.y === to.y) return false;
      const [tail, head] = straight(from, to);
      return graph.nodes.some(
        (node) =>
          node !== from &&
          node !== to &&
          !clears(tail, head, place(node.x, node.y), { ...size, box }),
      );
    });
  while (graph.directed && step < MOST_ROW && grazes()) step += 4;
  const nodes = new Map(graph.nodes.map((node) => [node.id, place(node.x, node.y)]));

  const placed = new Map<string, Label>();
  for (const [id, point] of nodes) {
    const side = middled.get(id);
    if (side) {
      const y = point.y + (side > 0 ? size.halfHeight + 14 : -size.halfHeight - 6);
      placed.set(id, { x: point.x, y, anchor: "middle" });
      continue;
    }
    const { right, above } = sides.get(id) ?? { right: true, above: true };
    placed.set(id, {
      x: point.x + (right ? 1 : -1) * (size.halfWidth + 5),
      y: point.y + (above ? -9 : 19),
      anchor: right ? "start" : "end",
    });
  }

  const routes = new Map<string, Route>();
  for (const edge of graph.directed ? graph.edges : []) {
    const [from, to] = [at.get(edge.from), at.get(edge.to)];
    if (!from || !to) continue;
    const [a, b] = [place(from.x, from.y), place(to.x, to.y)];
    const side = arcSide(graph, from, to);
    if (side === null) {
      const [tail, head] = straight(from, to);
      routes.set(edgeKey(edge), { from: tail, to: head });
      continue;
    }
    // Off the top or the bottom of one node and onto that of the other.
    const forward = Math.sign(b.x - a.x);
    const off = size.halfWidth * 0.45;
    const border = size.halfHeight * (box ? 1 : 0.89);
    const tail = { x: a.x + forward * off, y: a.y + side * border };
    const head = { x: b.x - forward * off, y: b.y + side * (border + 2) };
    // The curve's top is a quarter of the way at its ends and three quarters at its handles.
    const handle = a.y + (side * (arcRise(from, to, size) - border / 4)) / 0.75;
    const lean = (head.x - tail.x) * 0.12;
    routes.set(edgeKey(edge), {
      from: tail,
      to: head,
      bend: [
        { x: tail.x + lean, y: handle },
        { x: head.x - lean, y: handle },
      ],
    });
  }

  for (const { key, x, y, out, anchor, from, to, arc, beside } of middles) {
    const middle = place(x, y);
    if (arc !== null) {
      const far = arcRise(from, to, size);
      placed.set(key, { x: middle.x, y: middle.y + arc * far + (arc < 0 ? -5 : 14), anchor });
      continue;
    }
    const by = 11 + (beside ? aside : 0);
    placed.set(key, {
      x: round(middle.x + out.x * by),
      y: round(middle.y + out.y * by + (anchor === "middle" ? 0 : 5)),
      anchor,
    });
  }
  return {
    ...size,
    box,
    width: Math.ceil(Math.max(...spans.map((span) => start + span.x * apart + span.right))),
    height: top + (lowest - highest) * step + (under.get(lowest) ?? 0) + 6,
    nodes,
    labels: placed,
    routes,
  };
}

/**
 * The ends of an edge on the borders of its nodes. `aside` moves the line that far to the left of
 * the way it goes.
 */
export function edgeEnds(
  { halfWidth, halfHeight, box }: Pick<GraphLayout, "halfWidth" | "halfHeight" | "box">,
  from: Point,
  to: Point,
  aside = 0,
) {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const way = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
  const left = { x: way.y * aside, y: -way.x * aside };
  /** How far from beside a node's middle its border is, going the way of `by`. */
  const out = (by: Point, beside: Point) => {
    if (!box) return Math.sqrt(halfWidth * halfWidth - aside * aside);
    const edge = (half: number, way: number, off: number) =>
      (half - Math.sign(way) * off) / (Math.abs(way) || 0.0001);
    return Math.min(edge(halfWidth, by.x, beside.x), edge(halfHeight, by.y, beside.y));
  };
  const along = (point: Point, by: number) => ({
    x: point.x + left.x + way.x * by,
    y: point.y + left.y + way.y * by,
  });
  return [
    along(from, out(way, left)),
    along(to, -out({ x: -way.x, y: -way.y }, left) - 2),
  ] as const;
}
