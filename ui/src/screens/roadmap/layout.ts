/*
 * Where the roadmap's boxes and lines go, from the server's layers and positions. Layers are rows,
 * top to bottom, each centred. A line only bends in the space between two rows; one that skips a
 * layer goes straight down through a free space beside that layer's boxes, so it never runs through
 * one. Pixels, drawn as they are: the graph is never scaled, so it stays legible.
 */

/** Four boxes, the widest layer of the NeetCode roadmap, fit the app's smallest window. */
export const NODE = { width: 116, height: 80 };
export const GAP = { x: 12, y: 36 };
export const PAD = 10;

/** The drawing above a name: 22 px, its top 13 px down for one line and 8 px for two. */
export const ICON = { size: 22, topOneLine: 13, topTwoLines: 8 } as const;

/** A name's lines: the first baseline 36 px under the icon's top, then 14 px apart. */
export const LINE = { first: 36, height: 14 } as const;

/** The progress bar: 5 px high, its top 13 px above the box's bottom (8 px below it). */
export const BAR = { inset: 12, height: 5, bottom: 8 } as const;

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A cubic Bézier: start, two control points, end. */
export type Curve = readonly [Point, Point, Point, Point];

export interface Placed {
  readonly name: string;
  readonly layer: number;
  readonly position: number;
}

export interface Edge {
  readonly from: string;
  readonly to: string;
}

export interface Line extends Edge {
  /** Each starts where the one before it ends. */
  readonly curves: readonly Curve[];
}

export interface Layout {
  readonly width: number;
  readonly height: number;
  /** The top left corner of each topic's box, by name. */
  readonly boxes: ReadonlyMap<string, Point>;
  readonly lines: readonly Line[];
}

/**
 * Where a node's parts go, from its box's top left corner: the drawing and each baseline of the
 * name centred on the box's vertical axis, the icon above the name, the bar under both.
 */
export function nodeParts({ x, y }: Point, lines: number) {
  const middle = x + NODE.width / 2;
  const iconTop = y + (lines > 1 ? ICON.topTwoLines : ICON.topOneLine);
  return {
    icon: { x: middle - ICON.size / 2, y: iconTop, size: ICON.size },
    lines: Array.from({ length: lines }, (_, i) => ({
      x: middle,
      y: iconTop + LINE.first + i * LINE.height,
    })),
    bar: {
      x: x + BAR.inset,
      y: y + NODE.height - BAR.bottom - BAR.height,
      width: NODE.width - 2 * BAR.inset,
      height: BAR.height,
    },
  };
}

const rowTop = (layer: number) => PAD + layer * (NODE.height + GAP.y);
const rowWidth = (boxes: number) => boxes * (NODE.width + GAP.x) - GAP.x;

/** Down from `a` to `b`, leaving and arriving vertically; it stays between the two heights. */
function down(a: Point, b: Point): Curve {
  const middle = (a.y + b.y) / 2;
  return [a, { x: a.x, y: middle }, { x: b.x, y: middle }, b];
}

/** The place nearest to `ideal` where a line can cross a row whose boxes start at `lefts`. */
function channel(lefts: readonly number[], ideal: number): number {
  const clearance = GAP.x / 2;
  const free = (x: number) =>
    lefts.every((left) => x <= left - clearance || x >= left + NODE.width + clearance);
  if (free(ideal)) return ideal;
  const beside = lefts.flatMap((left) => [left - clearance, left + NODE.width + clearance]);
  return beside.filter(free).reduce((a, b) => (Math.abs(b - ideal) < Math.abs(a - ideal) ? b : a));
}

export function layout(topics: readonly Placed[], edges: readonly Edge[]): Layout {
  const sizes = new Map<number, number>();
  for (const { layer, position } of topics) {
    sizes.set(layer, Math.max(sizes.get(layer) ?? 0, position + 1));
  }
  const width = rowWidth(Math.max(1, ...sizes.values())) + 2 * PAD;
  const height = rowTop(Math.max(0, ...sizes.keys())) + NODE.height + PAD;

  const boxes = new Map<string, Point>();
  const rows = new Map<number, number[]>();
  const layers = new Map<string, number>();
  for (const { name, layer, position } of topics) {
    const x = (width - rowWidth(sizes.get(layer) ?? 1)) / 2 + position * (NODE.width + GAP.x);
    boxes.set(name, { x, y: rowTop(layer) });
    layers.set(name, layer);
    rows.set(layer, [...(rows.get(layer) ?? []), x]);
  }

  const lines = edges.flatMap(({ from, to }): Line[] => {
    const a = boxes.get(from);
    const b = boxes.get(to);
    if (!a || !b) return [];
    const start = { x: a.x + NODE.width / 2, y: a.y + NODE.height };
    const end = { x: b.x + NODE.width / 2, y: b.y };
    const curves: Curve[] = [];
    let at: Point = start;
    for (let layer = (layers.get(from) ?? 0) + 1; layer < (layers.get(to) ?? 0); layer++) {
      const top = rowTop(layer);
      // Where a straight line from start to end would cross the middle of this row.
      const share = (top + NODE.height / 2 - start.y) / (end.y - start.y);
      const x = channel(rows.get(layer) ?? [], start.x + (end.x - start.x) * share);
      const into = { x, y: top };
      const out = { x, y: top + NODE.height };
      curves.push(down(at, into), down(into, out));
      at = out;
    }
    curves.push(down(at, end));
    return [{ from, to, curves }];
  });

  return { width, height, boxes, lines };
}

/** The `d` of an SVG path through the curves. */
export function pathData(curves: readonly Curve[]): string {
  const at = ({ x, y }: Point) => `${x} ${y}`;
  const start = curves[0]?.[0];
  if (!start) return "";
  return curves.reduce(
    (d, [, c1, c2, end]) => `${d}C${at(c1)} ${at(c2)} ${at(end)}`,
    `M${at(start)}`,
  );
}

/**
 * A topic's name over at most two lines of `max` characters, as SVG does not wrap text. What does
 * not fit ends in an ellipsis; the whole name is still the node's label.
 */
export function wrapName(name: string, max = 16): string[] {
  const lines: string[] = [];
  for (const word of name.split(/\s+/).filter(Boolean)) {
    const last = lines.at(-1);
    if (last !== undefined && last.length + 1 + word.length <= max) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else {
      lines.push(word);
    }
  }
  const cut = (line: string) => (line.length > max ? `${line.slice(0, max - 1)}…` : line);
  if (lines.length <= 2) return lines.map(cut);
  const [first = "", ...rest] = lines;
  return [cut(first), cut(`${rest.join(" ").slice(0, max - 1)}…`)];
}
