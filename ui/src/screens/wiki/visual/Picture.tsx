/*
 * One moment of a visual, drawn for the width there is: an array with its window, a table of one
 * row or of two sides, a tree or a graph, points on a plane (Plot.tsx), and the pictures of a system
 * (SceneView.tsx, Figures.tsx).
 * A mark (`now`, `open`, `done`, `bad`) has one colour in all of them, in visual.css, and what is
 * `done` a tick too: the primary colour, which `now` has, may be the same green.
 */
import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState } from "react";
import type { Schemas } from "../../../api/client";
import { useTextScale } from "../../../theme/ThemeProvider";
import { CurvesView } from "./Curves";
import { BarsView, RecordsView } from "./Figures";
import {
  ARC_TOP,
  arcHeight,
  arcPath,
  arrowPath,
  edgeKey,
  everyEdge,
  fitFont,
  LABEL_FONT,
  layoutGraph,
  type Point,
  towards,
} from "./geometry";
import { PlotView } from "./Plot";
import { RingView } from "./Ring";
import { type Motion, SceneView } from "./SceneView";

export type Picture = Schemas["Picture"];
type Kind<K extends Picture["kind"]> = Extract<Picture, { kind: K }>;

/** The room of a picture that has not been measured: where there is no layout. */
const UNMEASURED = 440;
/** The figure's padding, in which the name of a pointer at the end of a row may reach. */
const GUTTER = 16;

/** The width of the element without its gutters, kept as it changes. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(UNMEASURED);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () =>
      setWidth(element.clientWidth ? element.clientWidth - 2 * GUTTER : UNMEASURED);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/**
 * Draws `picture`. `all` are the pictures it takes turns with, whose size it shares. With `motion` a
 * scene first shows what travels in it.
 */
export function PictureView({
  picture,
  all,
  motion,
}: {
  picture: Picture;
  all: readonly Picture[];
  motion?: Motion | undefined;
}) {
  const [ref, width] = useWidth();
  // The drawing grows with the app's text (visual.css), so it has that much less room.
  const scale = useTextScale();
  return (
    <div
      ref={ref}
      className="mc-picture"
      style={{ marginInline: -GUTTER, paddingInline: GUTTER }}
      aria-hidden="true"
    >
      {draw(picture, all, width / scale, motion)}
    </div>
  );
}

function draw(
  picture: Picture,
  all: readonly Picture[],
  width: number,
  motion: Motion | undefined,
): ReactNode {
  const alike = <K extends Picture["kind"]>(kind: K) =>
    all.filter((one): one is Kind<K> => one.kind === kind);
  switch (picture.kind) {
    case "array":
      return <ArrayView picture={picture} all={alike("array")} width={width} />;
    case "row":
      return <RowView picture={picture} all={alike("row")} width={width} />;
    case "table":
      return <TableView picture={picture} all={alike("table")} width={width} />;
    case "graph":
      return <GraphView picture={picture} all={alike("graph")} width={width} />;
    case "scene":
      return <SceneView picture={picture} width={width} motion={motion} />;
    case "bars":
      return <BarsView picture={picture} />;
    case "records":
      return <RecordsView picture={picture} />;
    case "curves":
      return <CurvesView picture={picture} width={width} />;
    case "ring":
      return <RingView picture={picture} width={width} motion={motion} />;
    case "plot":
      return <PlotView picture={picture} width={width} />;
  }
}

interface ViewProps<K extends Picture["kind"]> {
  picture: Kind<K>;
  all: readonly Kind<K>[];
  width: number;
}

/* HTML rather than SVG, so that the window and the pointers slide with a CSS transition. */
function ArrayView({ picture, all, width }: ViewProps<"array">) {
  const { cells, window, pointers, marks } = picture;
  // Cells with nothing in them only show where the window is, so they can be small.
  const small = cells.every((cell) => cell === "");
  const cell = Math.min(small ? 30 : 60, width / cells.length);
  const texts = all.flatMap((one) => one.cells);
  const font = fitFont(texts, cell - 4, 12, 18);
  // Each name keeps its side and its height in every step, so that no two are ever in one place.
  const names = [...new Set(all.flatMap((one) => Object.keys(one.pointers)))].sort();
  const levels = { above: Math.floor(names.length / 2), below: Math.ceil(names.length / 2) };
  const share = 100 / cells.length;
  const style: CSSProperties = {
    maxWidth: cells.length * cell,
    fontSize: font,
    marginTop: 8 + levels.above * 18,
    marginBottom: 8 + levels.below * 18,
  };
  return (
    <div className={small ? "mc-pic-array mc-pic-array-small" : "mc-pic-array"} style={style}>
      {cells.map((text, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: a cell is its place.
          key={i}
          className="mc-pic-array-cell"
          data-mark={marks[i]}
          data-outside={small || (window && i >= window.first && i <= window.last) ? undefined : ""}
        >
          {text}
          {marks[i] === "done" && (
            <svg className="mc-pic-array-tick" viewBox="-7 -7 14 14" aria-hidden="true">
              <Tick x={0} y={0} r={7} />
            </svg>
          )}
        </span>
      ))}
      {window && (
        <span
          className="mc-pic-array-window"
          data-mark={window.broken ? "bad" : "now"}
          style={{
            left: `${window.first * share}%`,
            width: `${(window.last - window.first + 1) * share}%`,
          }}
        />
      )}
      {names.map((name, i) => {
        const index = pointers[name];
        if (index === undefined) return null;
        const away = `calc(100% + ${9 + Math.floor(i / 2) * 18}px)`;
        return (
          <span
            key={name}
            className="mc-pic-array-pointer"
            style={{ left: `${(index + 0.5) * share}%`, [i % 2 ? "bottom" : "top"]: away }}
          >
            {name}
          </span>
        );
      })}
    </div>
  );
}

/** The sign of what is finished, in a corner of it. Its middle is at `x`, `y`, and `r` its half. */
function Tick({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g className="mc-pic-tick" transform={`translate(${x} ${y}) scale(${r / 7})`}>
      <circle r={7} />
      <path d="M-3.2 0.2L-1 2.6L3.4 -2.4" />
    </g>
  );
}

function Svg({ width, height, children }: { width: number; height: number; children: ReactNode }) {
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {children}
    </svg>
  );
}

const present = (texts: readonly (string | null)[]) => texts.filter((text) => text !== null);

function RowView({ picture, all, width }: ViewProps<"row">) {
  const { cells, names, marks, arrows } = picture;
  const pitch = Math.min(64, width / cells.length);
  const gap = Math.min(7, pitch * 0.12);
  const font = fitFont(present(all.flatMap((one) => one.cells)), pitch - gap - 6, 12, 19);
  const spans = all.flatMap((one) =>
    one.arrows.map((arrow) => arcHeight(Number(arrow.to) - Number(arrow.from))),
  );
  const top = spans.length > 0 ? Math.max(...spans) * ARC_TOP + 14 : 4;
  const height = 43;
  const middle = (index: number) => (index + 0.5) * pitch;
  const used = new Set(arrows.filter((arrow) => arrow.mark !== "done").map((arrow) => arrow.from));
  return (
    <>
      <Svg width={cells.length * pitch} height={top + height + 26}>
        {/* The chosen arrow is over those it was chosen from. */}
        {[...arrows]
          .sort((a, b) => Number(a.mark != null) - Number(b.mark != null))
          .map(({ from, to, label, mark }) => {
            const [a, b] = [middle(Number(from)), middle(Number(to))];
            const rise = top - 2 - arcHeight(Number(to) - Number(from));
            return (
              <g key={`${from}-${to}`} className="mc-pic-arc" data-mark={mark ?? undefined}>
                <path d={`M${a} ${top - 2}C${a} ${rise} ${b} ${rise} ${b} ${top - 4}`} />
                <circle cx={a} cy={top - 2} r={4} />
                {label != null && (
                  <text x={(a + b) / 2} y={top + 3 - (top - 2 - rise) * ARC_TOP}>
                    {label}
                  </text>
                )}
              </g>
            );
          })}
        {cells.map((cell, i) => (
          <g
            // biome-ignore lint/suspicious/noArrayIndexKey: a cell is its place.
            key={i}
            className="mc-pic-box"
            data-mark={marks[i]}
            data-used={used.has(`${i}`) || undefined}
          >
            <rect
              x={i * pitch + gap / 2 + 1}
              y={top}
              width={pitch - gap - 2}
              height={height}
              rx={8}
            />
            <text
              className="mc-pic-mono"
              data-empty={cell === null || undefined}
              x={middle(i)}
              y={top + height / 2 + font * 0.35}
              fontSize={font}
            >
              {cell ?? "?"}
            </text>
            {marks[i] === "done" && <Tick x={(i + 1) * pitch - gap / 2 - 6} y={top + 5} r={6} />}
            <text
              className="mc-pic-axis"
              x={middle(i)}
              y={top + height + 20}
              fontSize={fitFont(names, pitch - 2, 11, 14)}
            >
              {names[i]}
            </text>
          </g>
        ))}
      </Svg>
      <Facts
        facts={[
          { name: `top: ${picture.top}`, value: "" },
          { name: `below: ${picture.below}`, value: "" },
        ]}
      />
    </>
  );
}

const placeOf = (key: string) => key.split(",").map(Number) as [number, number];

function TableView({ picture, all, width }: ViewProps<"table">) {
  const { rows, cols, cells, marks, arrows } = picture;
  const longest = Math.max(...rows.map((name) => name.length));
  const side = longest > 0 ? longest * 9 + 12 : 0;
  const head = cols.some((name) => name !== "") ? 28 : 2;
  const size = Math.min(46, (width - side - 2) / cols.length);
  const font = fitFont(
    [...present(all.flatMap((one) => one.cells.flat())), ...cols],
    size - 5,
    11,
    17,
  );
  const scale = size / 40;
  const tick = Math.min(5.5, size * 0.13);
  const left = (j: number) => side + 1 + j * size;
  const topOf = (i: number) => head + i * size;
  const middle = (key: string): Point => {
    const [i, j] = placeOf(key);
    return { x: left(j) + size / 2, y: topOf(i) + size / 2 };
  };
  const current = Object.keys(marks)
    .filter((key) => marks[key] === "now")
    .map(placeOf);
  const reached = new Set(arrows.map((arrow) => arrow.to));
  return (
    <Svg width={side + cols.length * size + 2} height={head + rows.length * size + 2}>
      {cols.map((name, j) => (
        <text
          // biome-ignore lint/suspicious/noArrayIndexKey: a column is its place.
          key={j}
          className="mc-pic-axis mc-pic-mono"
          data-mark={current.some((at) => at[1] === j) ? "now" : undefined}
          x={left(j) + size / 2}
          y={head - 11}
          fontSize={Math.min(font, 16)}
        >
          {name}
        </text>
      ))}
      {rows.map((name, i) => (
        <text
          // biome-ignore lint/suspicious/noArrayIndexKey: a row is its place.
          key={i}
          className="mc-pic-axis mc-pic-mono"
          data-mark={current.some((at) => at[0] === i) ? "now" : undefined}
          x={(side - 8) / 2}
          y={topOf(i) + size / 2 + 5}
          fontSize={Math.min(font, 16)}
        >
          {name}
        </text>
      ))}
      {cells.flatMap((line, i) =>
        line.map((text, j) => {
          const key = `${i},${j}`;
          // The arrows come in from above and from the left, so the number makes room for them.
          const aside = reached.has(key) ? scale : 0;
          return (
            <g
              key={key}
              className="mc-pic-square"
              data-mark={marks[key]}
              data-base={rows[i] === "" || cols[j] === "" || undefined}
            >
              <rect x={left(j)} y={topOf(i)} width={size} height={size} />
              {marks[key] && (
                <rect
                  className="mc-pic-square-frame"
                  x={left(j) + 1.25}
                  y={topOf(i) + 1.25}
                  width={size - 2.5}
                  height={size - 2.5}
                />
              )}
              <text
                className="mc-pic-mono"
                x={left(j) + size / 2 + 7 * aside}
                y={topOf(i) + size / 2 + font * 0.35 + 6 * aside}
                fontSize={aside ? font * 0.93 : font}
              >
                {text}
              </text>
              {marks[key] === "done" && (
                <Tick x={left(j + 1) - tick - 3} y={topOf(i) + tick + 3} r={tick} />
              )}
            </g>
          );
        }),
      )}
      {arrows.map(({ from, to, mark }) => {
        const [a, b] = [middle(from), middle(to)];
        return (
          <path
            key={`${from}-${to}`}
            className="mc-pic-arrow"
            data-mark={mark ?? undefined}
            d={arrowPath(towards(a, b, 11 * scale), towards(b, a, 12 * scale), 7 * scale)}
          />
        );
      })}
    </Svg>
  );
}

/** Under this, the waiting calls go below the tree. */
const CALLS_BESIDE = 360;
const CALLS_WIDTH = 96;

function GraphView({ picture, all, width }: ViewProps<"graph">) {
  const { nodes, edges, directed, marks, labels, calls } = picture;
  const widest = new Map<string, string>();
  for (const [key, label] of all.flatMap((one) => Object.entries(one.labels))) {
    if (label.length > (widest.get(key)?.length ?? 0)) widest.set(key, label);
  }
  const beside = calls != null && width >= CALLS_BESIDE;
  // With every edge of every step, so that nothing moves as edges come and go.
  const ever = { ...picture, edges: everyEdge(picture, all) };
  const layout = layoutGraph(ever, widest, beside ? width - CALLS_WIDTH : width);
  const { halfWidth, halfHeight, font, box } = layout;
  const deepest = all.reduce<readonly string[]>(
    (most, one) => ((one.calls?.length ?? 0) > most.length ? (one.calls ?? []) : most),
    [],
  );
  return (
    <div className={beside ? "mc-pic-graph mc-pic-graph-beside" : "mc-pic-graph"}>
      <Svg width={layout.width} height={layout.height}>
        {edges.map((edge) => {
          const [from, to] = [layout.nodes.get(edge.from), layout.nodes.get(edge.to)];
          if (!from || !to) return null;
          const key = edgeKey(edge);
          const route = directed ? layout.routes.get(key) : undefined;
          const path = !route
            ? `M${from.x} ${from.y}L${to.x} ${to.y}`
            : route.bend
              ? arcPath(route.from, route.bend, route.to, 7)
              : arrowPath(route.from, route.to, 7);
          return (
            <path
              key={key}
              className="mc-pic-edge"
              data-edge={key}
              data-mark={marks[key]}
              d={path}
            />
          );
        })}
        {nodes.map(({ id, text }) => {
          const { x, y } = layout.nodes.get(id) as Point;
          return (
            <g
              key={id}
              className={box ? "mc-pic-node-box" : "mc-pic-node-circle"}
              data-mark={marks[id]}
            >
              <rect
                x={x - halfWidth}
                y={y - halfHeight}
                width={halfWidth * 2}
                height={halfHeight * 2}
                rx={box ? 8 : halfWidth}
              />
              <text className="mc-pic-mono" x={x} y={y + font * 0.34} fontSize={font}>
                {text}
              </text>
              {marks[id] === "done" && (
                <Tick
                  x={x + halfWidth * (box ? 1 : Math.SQRT1_2)}
                  y={y - halfHeight * (box ? 1 : Math.SQRT1_2)}
                  r={6.5}
                />
              )}
            </g>
          );
        })}
        {Object.entries(labels).map(([key, label]) => {
          const at = layout.labels.get(key);
          return (
            at && (
              <text
                key={key}
                className="mc-pic-label"
                data-label={key}
                data-mark={marks[key]}
                x={at.x}
                y={at.y}
                fontSize={LABEL_FONT}
                style={{ textAnchor: at.anchor }}
              >
                {label}
              </text>
            )
          );
        })}
      </Svg>
      {calls != null && (
        <Calls
          calls={calls}
          deepest={deepest}
          widest={Math.max(0, ...all.flatMap((one) => one.calls ?? []).map((call) => call.length))}
        />
      )}
    </div>
  );
}

/**
 * The calls that wait, the newest on top. The room for the deepest moment is always there, and each
 * is as wide as the `widest` of any moment, in characters, so that a line of them wraps the same.
 */
function Calls({
  calls,
  deepest,
  widest,
}: {
  calls: readonly string[];
  deepest: readonly string[];
  widest: number;
}) {
  return (
    <div className="mc-pic-calls">
      <span>Waiting calls</span>
      <ul>
        {calls.length === 0 && <li className="mc-pic-calls-none">none</li>}
        {deepest.map((call, i) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: a call is its place in the stack.
            key={i}
            className="mc-pic-mono"
            style={{ width: `calc(${widest}ch + 10px)` }}
            data-mark={i === calls.length - 1 ? "now" : undefined}
            data-absent={i >= calls.length || undefined}
          >
            {calls[i] ?? call}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Values worth watching, under the picture. */
export function Facts({ facts }: { facts: readonly Schemas["VisualFact"][] }) {
  if (facts.length === 0) return null;
  return (
    <div className="mc-pic-facts" aria-hidden="true">
      {facts.map(({ name, value }, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: two may have one name.
        <span key={i}>
          {name} {value && <b>{value}</b>}
        </span>
      ))}
    </div>
  );
}
