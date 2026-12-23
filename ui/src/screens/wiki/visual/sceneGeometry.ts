/* Where the pieces of a scene go. Pure. The sizes are those `pack/scene.rs` checks the scene with. */
import type { Schemas } from "../../../api/client";

export type Scene = Schemas["ScenePicture"];
export type Layout = Schemas["SceneLayout"];
export type Spot = Schemas["Spot"];
type Icon = Schemas["Icon"];

/** Half the width and half the height of each part, at scale 1. */
export const HALF: Record<Icon, readonly [number, number]> = {
  server: [26, 32],
  database: [26, 31],
  cache: [30, 30],
  browser: [34, 26],
  phone: [17, 31],
  balancer: [35, 28],
  queue: [36, 16],
  person: [17, 30],
  file: [20, 28],
  table: [32, 24],
  clock: [27, 27],
  shield: [24, 31],
  cdn: [28, 28],
  key: [29, 13],
  block: [0, 0],
  none: [0, 0],
};

/** The width under which a scene shows its narrow layout. */
export const NARROW = 520;

/** A character of the drawing's text, of 13 px. */
const CHARACTER = 7.8;
export const textWidth = (text: string) => [...text].length * CHARACTER;

export const layoutFor = (scene: Scene, width: number): Layout =>
  (width < NARROW && scene.narrow) || scene.wide;

/** A line through the points, as a path; `radius` rounds its corners. */
export function linePath(points: readonly Spot[], radius = 0): string {
  const [first, ...rest] = points;
  if (!first) return "";
  let path = `M${first.x} ${first.y}`;
  rest.forEach((corner, i) => {
    const before = points[i] as Spot;
    const after = rest[i + 1];
    if (!after || radius === 0) {
      path += `L${corner.x} ${corner.y}`;
      return;
    }
    const at = (to: Spot) => {
      const length = Math.hypot(to.x - corner.x, to.y - corner.y) || 1;
      const by = Math.min(radius, length / 2) / length;
      return `${corner.x + (to.x - corner.x) * by} ${corner.y + (to.y - corner.y) * by}`;
    };
    path += `L${at(before)}Q${corner.x} ${corner.y} ${at(after)}`;
  });
  return path;
}

/** A wire's line, stopped short of its end for the head, and the head's corners. */
export function withHead(points: readonly Spot[], size: number) {
  const end = points.at(-1) as Spot;
  const from = points.at(-2) ?? end;
  const length = Math.hypot(end.x - from.x, end.y - from.y) || 1;
  const a = (end.x - from.x) / length;
  const b = (end.y - from.y) / length;
  const corner = (side: number) =>
    `${end.x - a * size - side * b * size * 0.55},${end.y - b * size + side * a * size * 0.55}`;
  return {
    line: [...points.slice(0, -1), { x: end.x - a * size * 0.8, y: end.y - b * size * 0.8 }],
    head: `${end.x},${end.y} ${corner(1)} ${corner(-1)}`,
  };
}

const length = (points: readonly Spot[]) =>
  points.slice(1).reduce((sum, to, i) => {
    const from = points[i] as Spot;
    return sum + Math.hypot(to.x - from.x, to.y - from.y);
  }, 0);

/** The point a share of the way along the line. */
export function pointAt(points: readonly Spot[], share: number): Spot {
  let left = length(points) * Math.min(1, Math.max(0, share));
  let from = points[0] as Spot;
  for (const to of points.slice(1)) {
    const piece = Math.hypot(to.x - from.x, to.y - from.y);
    if (piece > 0 && left <= piece) {
      const by = left / piece;
      return { x: from.x + (to.x - from.x) * by, y: from.y + (to.y - from.y) * by };
    }
    left -= piece;
    from = to;
  }
  return from;
}

/** Between the starts of two things that travel at once. */
const APART_MS = 70;

export interface Journey {
  points: Spot[];
  tag: string | null;
  round: boolean;
  /** When it starts and how long it takes, in milliseconds. */
  start: number;
  ms: number;
}

/** What travels in this layout, with its way and its time. */
export function journeys(scene: Scene, layout: Layout): Journey[] {
  return scene.moves.map(({ along, tag, round, ms }, i) => {
    const points = along.flatMap(({ wire, back }) => {
      const way = layout.routes[wire]?.points ?? [];
      return back ? [...way].reverse() : way;
    });
    return {
      points,
      tag: tag ?? null,
      round,
      start: i * APART_MS,
      ms: ms ?? Math.max(800, length(points) * 3.6) * (round ? 1.7 : 1),
    };
  });
}

/** Where a journey is `now` milliseconds after all of them began: slow at both its ends. */
export function placeOf({ points, start, ms, round }: Journey, now: number): Spot {
  const t = Math.min(1, Math.max(0, (now - start) / ms));
  const eased = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
  return pointAt(points, round ? 1 - Math.abs(1 - 2 * eased) : eased);
}

/**
 * The scene while something still travels: what it changes has not happened yet, so the parts are as
 * in the step `before`, and a wire is not known to be bad until what goes along it has arrived.
 */
export function onTheWay(scene: Scene, before: Scene | undefined): Scene {
  const parts = new Set(scene.parts.map((part) => part.id));
  const used = new Set(scene.moves.flatMap((move) => move.along.map((hop) => hop.wire)));
  const past = before ?? { ...scene, badges: {} };
  const marks: Scene["marks"] = {};
  for (const [id, mark] of Object.entries(scene.marks)) {
    if (!parts.has(id)) marks[id] = mark === "bad" && used.has(id) ? "now" : mark;
  }
  for (const [id, mark] of Object.entries(past.marks)) if (parts.has(id)) marks[id] = mark;
  const stays = Object.entries(past.badges).filter(
    ([id, badge]) => scene.badges[id]?.text === badge.text,
  );
  return {
    ...scene,
    marks,
    filled: past.filled,
    values: past.values,
    badges: Object.fromEntries(stays),
  };
}
