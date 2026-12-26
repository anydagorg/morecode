/*
 * Points on a plane: up to three groups, each with its own shape and fill so that they differ in
 * grey too, lines through them, and areas behind them. From one step to the next a point, a line or
 * an area at the same place in its list slides to where it is now (scene.css); with reduced motion
 * it is just there.
 */
import { useId } from "react";
import type { Schemas } from "../../../api/client";
import "./scene.css";

type Plot = Schemas["PlotPicture"];
type Axis = Schemas["PlotAxis"];

/** As `pack/plot.rs` has it: the narrow drawing, the room beside and over the axes, the most they
 * may be high, and how long they are across for each one up without `equal`. */
const NARROW = { width: 320, highest: 300 };
const WIDE = { width: 520, highest: 380 };
const ROOM = { left: 50, right: 14, top: 30, bottom: 30 };
const SHAPE = 4 / 3;
/** The half of a point, of a big one and of a line's end; a letter of a label, its height, and the
 * least room between two. */
const DOT = 4.5;
const BIG = 8;
const END = 3;
/** How far the ring of a marked point reaches past it. */
const RING = 6;
const LETTER = 7;
const LINE = 14;
const GAP = 2;
/** From the end of a line to the middle of a name that is over or under it. */
const CLEAR = 13;
/** From a point or its ring to a label over or under it, and the room a label keeps from a line. */
const OVER = 3;
const TOUCH = 1;

const span = (axis: Axis) => axis.to - axis.from;

/** Where the axes are in a drawing `width` wide, and where a value of each is. */
export function frame(picture: Plot, size: { width: number; highest: number }) {
  const room = size.width - ROOM.left - ROOM.right;
  const aspect = picture.equal ? span(picture.across) / span(picture.up) : SHAPE;
  const high = Math.min(room / aspect, size.highest);
  const wide = high * aspect;
  const left = ROOM.left + (room - wide) / 2;
  const { across, up } = picture;
  return {
    left,
    top: ROOM.top,
    wide,
    high,
    width: size.width,
    height: ROOM.top + high + ROOM.bottom,
    x: (at: number) => left + ((at - across.from) / span(across)) * wide,
    y: (at: number) => ROOM.top + (1 - (at - up.from) / span(up)) * high,
  };
}

/** Where a text beside what is at `x`, `y` begins, and on which side: on the right, or on the left
 * where the right has no room in a drawing `width` wide. `anchor` goes into `style`, as scene.css
 * aligns every text of a scene and wins over an attribute. */
export function besideAt(text: string, x: number, half: number, width: number) {
  const long = [...text].length * LETTER;
  const away = half + 4;
  return x + away + long <= width - GAP
    ? { left: x + away, anchor: "start" as const, at: away }
    : { left: x - away - long, anchor: "end" as const, at: -away };
}

type Box = { left: number; right: number; top: number; bottom: number };

/** Whether the straight way from `a` to `b` goes through `box`. */
function crosses(a: { x: number; y: number }, b: { x: number; y: number }, box: Box) {
  let [from, to] = [0, 1];
  for (const [start, way, low, high] of [
    [a.x, b.x - a.x, box.left, box.right],
    [a.y, b.y - a.y, box.top, box.bottom],
  ] as const) {
    if (way === 0) {
      if (start < low || start > high) return false;
    } else {
      const [one, two] = [(low - start) / way, (high - start) / way];
      from = Math.max(from, Math.min(one, two));
      to = Math.min(to, Math.max(one, two));
    }
  }
  return from <= to;
}

/** On which side of `point` its label is, clear of every line: beside it, else over it, under it or
 * on its other side, and beside it again where a line goes through all four. A narrow drawing
 * decides for both, so that `pack check` knows. */
export function sideOf(picture: Plot, point: Schemas["PlotPoint"]): Side {
  const at = frame(picture, NARROW);
  const [x, y] = [at.x(point.x), at.y(point.y)];
  const long = [...(point.label ?? "")].length * LETTER;
  const half = halfOf(point);
  const beside = besideAt(point.label ?? "", x, half, at.width).anchor === "start";
  const sides: Side[] = [
    beside ? "right" : "left",
    "over",
    "under",
    ...(beside ? (["left"] as const) : []),
  ];
  const free = sides.find((side, i) => {
    const box = labelBox(side, x, y, half, long);
    const room =
      box.left >= at.left &&
      box.right <= at.width - GAP &&
      box.top >= at.top - LINE / 2 &&
      box.bottom <= at.top + at.high;
    const wider = {
      left: box.left - TOUCH,
      right: box.right + TOUCH,
      top: box.top - TOUCH,
      bottom: box.bottom + TOUCH,
    };
    return (
      (i === 0 || room) &&
      !picture.lines.some((line) => {
        const way = line.points.map((p) => ({ x: at.x(p.x), y: at.y(p.y) }));
        const [first] = way;
        if (line.closed && first) way.push(first);
        return way.some((p, n) => {
          const next = way[n + 1];
          return next !== undefined && crosses(p, next, wider);
        });
      })
    );
  });
  return free ?? (beside ? "right" : "left");
}

type Side = "right" | "left" | "over" | "under";

/** What a label `long` wide covers on `side` of a point at `x`, `y` whose half is `half`. */
function labelBox(side: Side, x: number, y: number, half: number, long: number): Box {
  const down = side === "over" ? -1 : side === "under" ? 1 : 0;
  const middle = y + down * (half + OVER + LINE / 2);
  const left =
    side === "right" ? x + half + 4 : side === "left" ? x - half - 4 - long : x - long / 2;
  return { left, right: left + long, top: middle - LINE / 2, bottom: middle + LINE / 2 };
}

/** Where a label begins from the middle of its point, and how far down. */
function labelAt(side: Side, half: number) {
  if (side === "right") return { at: half + 4, down: 0, anchor: "start" as const };
  if (side === "left") return { at: -half - 4, down: 0, anchor: "end" as const };
  const down = (half + OVER + LINE / 2) * (side === "over" ? -1 : 1);
  return { at: 0, down, anchor: "middle" as const };
}

/** How an end of an axis is written: with a true minus, and commas from 10,000, as 2026 may be a year. */
export function written(end: number) {
  const size = Math.abs(end);
  const text = size >= 10_000 ? size.toLocaleString("en-US") : String(size);
  return end < 0 ? `−${text}` : text;
}

/** How far under the end of a line at `y` its name is written, which came from `before`: beside it on
 * the right, and on the left clear of the line, over one that rises and under one that falls, unless
 * the axis at `bottom` is there. */
export function besideLine(anchor: "start" | "end", before: number, y: number, bottom: number) {
  if (anchor === "start") return 0;
  return before < y && y + CLEAR + LINE / 2 <= bottom ? CLEAR : -CLEAR;
}

/** The half of a point as it is drawn, with the ring of a marked one. */
const halfOf = (point: Schemas["PlotPoint"]) => (point.big ? BIG : DOT) + (point.mark ? RING : 0);

/** The texts of a plot that are written over each other: none, in what `pack check` lets through. */
export function overlapping(picture: Plot): string[][] {
  const at = frame(picture, NARROW);
  const bottom = at.top + at.high;
  const texts = [
    ...picture.points.flatMap((point) => {
      if (!point.label) return [];
      const long = [...point.label].length * LETTER;
      const side = sideOf(picture, point);
      const box = labelBox(side, at.x(point.x), at.y(point.y), halfOf(point), long);
      return [{ text: point.label, ...box }];
    }),
    ...picture.lines.flatMap((line) => {
      const end = line.points.at(-1);
      if (!line.name || !end) return [];
      const { left, anchor } = besideAt(line.name, at.x(end.x), END, NARROW.width);
      const before = (line.points.at(-2) ?? end).y;
      const y = at.y(end.y) + besideLine(anchor, at.y(before), at.y(end.y), bottom);
      const right = left + [...line.name].length * LETTER;
      return [{ text: line.name, left, right, top: y - LINE / 2, bottom: y + LINE / 2 }];
    }),
  ];
  return texts.flatMap((a, i) =>
    texts
      .slice(i + 1)
      .filter(
        (b) =>
          a.left < b.right + GAP &&
          b.left < a.right + GAP &&
          a.top < b.bottom + GAP &&
          b.top < a.bottom + GAP,
      )
      .map((b) => [a.text, b.text]),
  );
}

/** The place of a point's group, from 0, or -1 for a plain dot. */
const groupOf = (picture: Plot, group: string | null | undefined) =>
  group == null ? -1 : picture.groups.indexOf(group);

/** The shape of group `group` with its middle at 0, 0. */
function Shape({ group, r }: { group: number; r: number }) {
  if (group === 1) {
    const side = r * 1.7;
    return (
      <rect className="mc-plot-shape" x={-side / 2} y={-side / 2} width={side} height={side} />
    );
  }
  if (group === 2) {
    const h = r * 1.25;
    return (
      <path className="mc-plot-shape" d={`M0 ${-h * 1.15}L${h} ${h * 0.75}L${-h} ${h * 0.75}Z`} />
    );
  }
  return <circle className="mc-plot-shape" r={r} />;
}

const translate = (x: number, y: number) => ({ transform: `translate(${x}px, ${y}px)` });

export function PlotView({ picture, width }: { picture: Plot; width: number }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const size = width >= WIDE.width ? WIDE : NARROW;
  const at = frame(picture, size);
  const { across, up } = picture;
  const bottom = at.top + at.high;
  const right = at.left + at.wide;
  // Inline, so that it wins over the soft fill of scene.css.
  const fill = (group: number) =>
    group === 1
      ? { fill: `url(#${id}-hatch)` }
      : group === 2
        ? { fill: `url(#${id}-dots)` }
        : undefined;
  const path = (points: Schemas["Spot"][], closed: boolean) =>
    `M${points.map((p) => `${round(at.x(p.x))} ${round(at.y(p.y))}`).join("L")}${closed ? "Z" : ""}`;
  return (
    <div className="mc-plot">
      <svg
        className="mc-scene mc-plot-drawing"
        viewBox={`0 0 ${at.width} ${round(at.height)}`}
        style={{ maxWidth: Math.round(at.width * 1.12) }}
        aria-hidden="true"
      >
        <defs>
          <pattern id={`${id}-hatch`} width={7} height={7} patternUnits="userSpaceOnUse">
            <rect width={7} height={7} className="mc-plot-ground" />
            <path d="M-1 8L8 -1M-1 1L1 -1M6 8L8 6" className="mc-plot-hatch" />
          </pattern>
          <pattern id={`${id}-dots`} width={7} height={7} patternUnits="userSpaceOnUse">
            <rect width={7} height={7} className="mc-plot-ground" />
            <circle cx={3.5} cy={3.5} r={1.3} className="mc-plot-dots" />
          </pattern>
        </defs>
        {picture.areas.map((area, i) => {
          const group = groupOf(picture, area.group);
          return (
            <path
              // biome-ignore lint/suspicious/noArrayIndexKey: an area is its place, from step to step.
              key={i}
              className="mc-plot-area"
              data-group={group}
              d={path(area.points, true)}
              style={fill(group)}
            />
          );
        })}
        {across.from < 0 && across.to > 0 && (
          <path d={`M${round(at.x(0))} ${at.top}V${round(bottom)}`} className="mc-plot-zero" />
        )}
        {up.from < 0 && up.to > 0 && (
          <path
            d={`M${round(at.left)} ${round(at.y(0))}H${round(right)}`}
            className="mc-plot-zero"
          />
        )}
        <path
          d={`M${round(at.left)} ${at.top}V${round(bottom)}H${round(right)}`}
          className="mc-plot-axes"
        />
        <text x={round(at.left)} y={16} className="mc-note mc-plot-up">
          {up.name}
        </text>
        <text x={round(at.left - 6)} y={at.top + 4} className="mc-note mc-plot-end">
          {written(up.to)}
        </text>
        <text x={round(at.left - 6)} y={round(bottom + 4)} className="mc-note mc-plot-end">
          {written(up.from)}
        </text>
        <text x={round(at.left)} y={round(bottom + 18)} className="mc-note mc-plot-from">
          {written(across.from)}
        </text>
        <text
          x={round(at.left + at.wide / 2)}
          y={round(bottom + 18)}
          className="mc-note mc-plot-name"
        >
          {across.name}
        </text>
        <text x={round(right)} y={round(bottom + 18)} className="mc-note mc-plot-end">
          {written(across.to)}
        </text>
        {picture.lines.map((line, i) => {
          const end = line.points.at(-1) ?? { x: 0, y: 0 };
          const before = line.points.at(-2) ?? end;
          const [ex, ey] = [at.x(end.x), at.y(end.y)];
          const turn = (Math.atan2(ey - at.y(before.y), ex - at.x(before.x)) * 180) / Math.PI;
          const name = line.name ? besideAt(line.name, ex, END, at.width) : null;
          const down = name ? besideLine(name.anchor, at.y(before.y), ey, bottom) : 0;
          return (
            <g
              // biome-ignore lint/suspicious/noArrayIndexKey: a line is its place, from step to step.
              key={i}
              className="mc-plot-line"
              data-mark={line.mark ?? undefined}
              data-dashed={line.dashed || undefined}
              data-closed={line.closed || undefined}
            >
              <path className="mc-plot-stroke" d={path(line.points, line.closed)} />
              {line.arrow && (
                <path
                  className="mc-plot-head"
                  d="M0 0L-10 -5L-10 5Z"
                  style={{ transform: `translate(${ex}px, ${ey}px) rotate(${round(turn)}deg)` }}
                />
              )}
              {name && line.name && (
                <g className="mc-plot-moves" style={translate(ex, ey)}>
                  <text
                    className="mc-plot-label"
                    x={name.at}
                    y={4.5 + down}
                    style={{ textAnchor: name.anchor }}
                  >
                    {line.name}
                  </text>
                </g>
              )}
            </g>
          );
        })}
        {picture.points.map((point, i) => {
          const group = groupOf(picture, point.group);
          const r = point.big ? BIG : DOT;
          const [x, y] = [at.x(point.x), at.y(point.y)];
          const label = point.label ? labelAt(sideOf(picture, point), halfOf(point)) : null;
          return (
            <g
              // biome-ignore lint/suspicious/noArrayIndexKey: a point is its place, from step to step.
              key={i}
              className="mc-plot-point mc-plot-moves"
              data-group={group}
              data-mark={point.mark ?? undefined}
              data-big={point.big || undefined}
              style={translate(x, y)}
            >
              {point.mark && <circle r={r + 4.5} className="mc-plot-halo" />}
              <Shape group={group} r={r} />
              {label && (
                <text
                  className="mc-plot-label"
                  x={label.at}
                  y={4.5 + label.down}
                  style={{ textAnchor: label.anchor }}
                >
                  {point.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {picture.groups.length > 0 && (
        <ul className="mc-plot-legend">
          {picture.groups.map((name, group) => (
            <li key={name} data-group={group}>
              <svg viewBox="-9 -9 18 18" aria-hidden="true">
                {picture.areas.length > 0 && (
                  <rect
                    x={-9}
                    y={-9}
                    width={18}
                    height={18}
                    style={fill(group)}
                    className="mc-plot-key"
                  />
                )}
                <g className="mc-plot-point" data-group={group}>
                  <Shape group={group} r={DOT} />
                </g>
              </svg>
              {name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const round = (value: number) => Math.round(value * 10) / 10;
