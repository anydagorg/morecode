/*
 * Grids of numbers, each cell shaded by its number from paper (the least) to ink (the most): an
 * image, a filter and what comes out of it, the weights of attention between words, the grids of a
 * product. Side by side, with a sign between each two, where the page is wide enough for what is
 * written in them, and one under the other where it is not. A window over some cells slides from
 * one step to the next (scene.css); with reduced motion it is just there.
 *
 * A shade is where the number is between the ends of the grid's scale, so a negative number is in
 * the half nearer to paper, and 0 is the middle shade of a scale that is symmetric; the number is written in
 * the cell, and a key under the grid says what its ends are. `pack/matrix.rs` measures the drawing
 * on a narrow page, and has to agree with the sizes here.
 */
import { type CSSProperties, useId, useLayoutEffect, useRef } from "react";
import type { Schemas } from "../../../api/client";
import { Tick } from "./Tick";
import "./scene.css";

type Matrix = Schemas["MatrixPicture"];
type Grid = Schemas["MatrixGrid"];

/** The drawing's width on a narrow page, where grids are one under the other, and on a wide one,
 * where they are side by side if the cells have room. */
const NARROW = 320;
const WIDE = 520;
const MARGIN = 4;
/** The most a cell is wide and high, stacked and side by side, unless its texts need more. */
const CELL = 40;
const SIDE_CELL = 44;
const LEAST_SIDE_CELL = 24;
/** A letter, and the room around a number and around a name of a column. */
const LETTER = 7;
const AROUND = 6;
const NAME_AROUND = 4;
/** Over a grid, its title and the names of its columns; under it its key; between two, a sign. */
const TITLE_HEIGHT = 22;
const NAMES_HEIGHT = 22;
const KEY_HEIGHT = 26;
const SIGN_HEIGHT = 28;
const SIGN_WIDTH = 30;
/** The most the grids may be high one under the other. */
export const HIGHEST = 720;

const chars = (text: string) => [...text].length;
const longest = (texts: string[]) => Math.max(0, ...texts.map(chars));
const texts = (grid: Grid) =>
  grid.cells.flatMap((row) => row.flatMap((cell) => (cell?.text ? [cell.text] : [])));

/** The width of the names of the rows of a grid. */
export const sideOf = (grid: Grid) => (grid.rows.length ? longest(grid.rows) * LETTER + 10 : 0);

/** How wide a cell must be for what is written in it and over it. */
export function needs(grid: Grid) {
  const written = longest(texts(grid));
  const named = longest(grid.cols);
  return Math.max(
    written ? written * LETTER + AROUND : 0,
    named ? named * LETTER + NAME_AROUND : 0,
  );
}

const headOf = (grid: Grid) =>
  (grid.title ? TITLE_HEIGHT : 0) + (grid.cols.length ? NAMES_HEIGHT : 0);
const heightOf = (grid: Grid, cell: number) =>
  headOf(grid) + grid.cells.length * cell + (grid.key ? KEY_HEIGHT : 0);
const columns = (grid: Grid) => grid.cells[0]?.length ?? 0;

/** A key's two ends are written under its bar, which is as wide as the grid. */
const keyNeeds = (grid: Grid) =>
  grid.key ? (chars(grid.key.low) + chars(grid.key.high)) * LETTER + 8 : 0;

/** A cell on a page of `width`, with every grid on its own line. */
const stackedCell = (grid: Grid, width: number) =>
  Math.min(
    Math.max(CELL, needs(grid)),
    Math.floor((width - 2 * MARGIN - sideOf(grid)) / columns(grid)),
  );

interface Placed {
  grid: Grid;
  x: number;
  y: number;
  cell: number;
}

export interface Layout {
  side: boolean;
  width: number;
  height: number;
  grids: Placed[];
  signs: { x: number; y: number }[];
}

function stacked(picture: Matrix): Layout {
  let y = MARGIN;
  const grids: Placed[] = [];
  const signs: Layout["signs"] = [];
  for (const [n, grid] of picture.grids.entries()) {
    const cell = stackedCell(grid, NARROW);
    const wide = sideOf(grid) + columns(grid) * cell;
    grids.push({ grid, x: (NARROW - wide) / 2, y, cell });
    y += heightOf(grid, cell);
    if (n < picture.grids.length - 1) {
      signs.push({ x: NARROW / 2, y: y + SIGN_HEIGHT / 2 });
      y += SIGN_HEIGHT;
    }
  }
  return { side: false, width: NARROW, height: y + MARGIN, grids, signs };
}

/** Side by side, or nothing where the cells would be too small for what is written in them. */
function sideBySide(picture: Matrix): Layout | null {
  const { grids } = picture;
  const sides = grids.reduce((sum, grid) => sum + sideOf(grid), 0);
  const across = grids.reduce((sum, grid) => sum + columns(grid), 0);
  const between = (grids.length - 1) * SIGN_WIDTH;
  const least = Math.max(LEAST_SIDE_CELL, ...grids.map(needs));
  const cell = Math.min(
    Math.max(SIDE_CELL, least),
    Math.floor((WIDE - 2 * MARGIN - sides - between) / across),
  );
  if (cell < least || grids.some((grid) => columns(grid) * cell < keyNeeds(grid))) return null;
  const high = Math.max(...grids.map((grid) => heightOf(grid, cell)));
  const used = sides + across * cell + between;
  const placed: Placed[] = [];
  const signs: Layout["signs"] = [];
  let x = (WIDE - used) / 2;
  for (const [n, grid] of grids.entries()) {
    placed.push({ grid, x, y: MARGIN + (high - heightOf(grid, cell)) / 2, cell });
    x += sideOf(grid) + columns(grid) * cell;
    if (n < grids.length - 1) {
      signs.push({ x: x + SIGN_WIDTH / 2, y: MARGIN + high / 2 });
      x += SIGN_WIDTH;
    }
  }
  return { side: true, width: WIDE, height: high + 2 * MARGIN, grids: placed, signs };
}

/** Where everything is in a drawing for a page `width` wide. */
export function layout(picture: Matrix, width: number): Layout {
  return (width >= WIDE ? sideBySide(picture) : null) ?? stacked(picture);
}

/** What does not fit a narrow page, as `pack check` says it: none, in what it lets through. */
export function misfits(picture: Matrix): string[] {
  const found = picture.grids.flatMap((grid, n) => {
    const wide = Math.max(needs(grid), keyNeeds(grid) / columns(grid));
    return stackedCell(grid, NARROW) < wide ? [`grid ${n + 1}`] : [];
  });
  return layout(picture, 0).height > HIGHEST ? [...found, "height"] : found;
}

/** The text over a shade: ink on the light half and paper on the dark half, each with a halo of
 * the other, so that it has the contrast of ink and paper on every shade in every theme. */
export const toneOf = (shade: number) => (shade > 0.5 ? "paper" : "ink");

/** A name that is never wider than `max`: letters are 7 px on average, and a `w` is wider, so where
 * what is written is longer than its room it is squeezed to it, as measured in the browser. */
function Name({
  text,
  max,
  anchor,
  ...at
}: {
  text: string;
  max: number;
  anchor: "start" | "middle" | "end";
  className: string;
  x: number;
  y: number;
}) {
  const ref = useRef<SVGTextElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: it is measured again when the text or its room changes.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.removeAttribute("textLength");
    const long = element.getComputedTextLength?.() ?? 0;
    if (long > max) {
      element.setAttribute("textLength", String(max));
      element.setAttribute("lengthAdjust", "spacingAndGlyphs");
    }
  }, [text, max]);
  return (
    <text ref={ref} {...at} style={{ textAnchor: anchor }}>
      {text}
    </text>
  );
}

const translate = (x: number, y: number) => ({ transform: `translate(${x}px, ${y}px)` });
const round = (value: number) => Math.round(value * 10) / 10;

export function MatrixView({ picture, width }: { picture: Matrix; width: number }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const at = layout(picture, width);
  return (
    <div className="mc-matrix">
      <svg
        className="mc-matrix-drawing"
        viewBox={`0 0 ${at.width} ${round(at.height)}`}
        style={{ maxWidth: Math.round(at.width * 1.12) }}
        data-layout={at.side ? "side" : "stacked"}
        aria-hidden="true"
      >
        <defs>
          <pattern id={`${id}-hidden`} width={6} height={6} patternUnits="userSpaceOnUse">
            <rect width={6} height={6} className="mc-matrix-ground" />
            <path d="M-1 7L7 -1M-1 1L1 -1M5 7L7 5" className="mc-matrix-hatch" />
          </pattern>
          <linearGradient id={`${id}-key`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" className="mc-matrix-paper" />
            <stop offset="1" className="mc-matrix-ink" />
          </linearGradient>
        </defs>
        {at.grids.map((placed, n) => (
          <GridView
            // biome-ignore lint/suspicious/noArrayIndexKey: a grid is its place, from step to step.
            key={n}
            placed={placed}
            id={id}
          />
        ))}
        {at.signs.map((sign, n) => (
          <text
            // biome-ignore lint/suspicious/noArrayIndexKey: a sign is its place.
            key={n}
            className="mc-matrix-sign"
            x={sign.x}
            y={sign.y + 7}
            style={{ textAnchor: "middle" }}
          >
            {picture.signs[n]}
          </text>
        ))}
      </svg>
    </div>
  );
}

function GridView({ placed, id }: { placed: Placed; id: string }) {
  const { grid, x, y, cell } = placed;
  const side = sideOf(grid);
  const top = y + headOf(grid);
  const left = x + side;
  const across = columns(grid) * cell;
  const down = grid.cells.length * cell;
  const { window, key } = grid;
  return (
    <g className="mc-matrix-grid">
      {grid.title && (
        <text
          className="mc-matrix-title"
          x={round(x + (side + across) / 2)}
          y={y + 15}
          style={{ textAnchor: "middle" }}
        >
          {grid.title}
        </text>
      )}
      {grid.cols.map((name, j) => (
        <Name
          // biome-ignore lint/suspicious/noArrayIndexKey: a column is its place.
          key={j}
          className="mc-matrix-name"
          x={round(left + (j + 0.5) * cell)}
          y={top - 7}
          anchor="middle"
          max={cell - 4}
          text={name}
        />
      ))}
      {grid.rows.map((name, i) => (
        <Name
          // biome-ignore lint/suspicious/noArrayIndexKey: a row is its place.
          key={i}
          className="mc-matrix-name"
          x={left - 6}
          y={round(top + (i + 0.5) * cell + 4)}
          anchor="end"
          max={side - 10}
          text={name}
        />
      ))}
      {grid.cells.flatMap((row, i) =>
        row.map((one, j) => {
          const mark = grid.marks[`${i},${j}`];
          const [cx, cy] = [left + j * cell, top + i * cell];
          return (
            <g
              // biome-ignore lint/suspicious/noArrayIndexKey: a cell is its place.
              key={`${i},${j}`}
              className="mc-matrix-cell"
              data-mark={mark}
              data-hidden={one ? undefined : ""}
            >
              <rect
                className="mc-matrix-fill"
                x={cx}
                y={cy}
                width={cell}
                height={cell}
                style={
                  one ? ({ "--share": one.shade } as CSSProperties) : { fill: `url(#${id}-hidden)` }
                }
              />
              {one?.text && (
                <text
                  className="mc-matrix-number"
                  data-tone={toneOf(one.shade)}
                  x={round(cx + cell / 2)}
                  y={round(cy + cell / 2 + 4)}
                  style={{ textAnchor: "middle" }}
                >
                  {one.text}
                </text>
              )}
              {mark && (
                <rect
                  className="mc-matrix-frame"
                  x={cx + 1.5}
                  y={cy + 1.5}
                  width={cell - 3}
                  height={cell - 3}
                />
              )}
              {mark === "done" && (
                <g>
                  <Tick x={cx + cell - 7} y={cy + 7} r={5.5} />
                </g>
              )}
            </g>
          );
        }),
      )}
      {window && (
        <rect
          className="mc-matrix-window"
          data-mark={window.broken ? "bad" : "now"}
          width={window.cols * cell}
          height={window.rows * cell}
          rx={5}
          style={{
            ...translate(left + window.col * cell, top + window.row * cell),
            width: window.cols * cell,
            height: window.rows * cell,
          }}
        />
      )}
      {key && (
        <g className="mc-matrix-key">
          <rect
            className="mc-matrix-bar"
            x={left}
            y={top + down + 5}
            width={across}
            height={8}
            fill={`url(#${id}-key)`}
          />
          <text
            className="mc-matrix-end"
            x={left}
            y={top + down + 24}
            style={{ textAnchor: "start" }}
          >
            {key.low}
          </text>
          <text
            className="mc-matrix-end"
            x={left + across}
            y={top + down + 24}
            style={{ textAnchor: "end" }}
          >
            {key.high}
          </text>
        </g>
      )}
    </g>
  );
}
