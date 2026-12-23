/*
 * The flat parts of a scene: a server, a database, a cache, … Each is drawn around 0, 0 in a box of
 * about 64 by 64 (`HALF` in sceneGeometry.ts has the sizes). A cache is the one solid thing, in the
 * primary colour; the rest is ink and paper. Colours are in scene.css.
 */
import type { ReactNode } from "react";
import type { Schemas } from "../../../api/client";

interface Props {
  /** How many of a cache's slots hold something. */
  filled?: number;
  bad?: boolean;
}

const box = (x: number, y: number, width: number, height: number, fill: string, rx?: number) => (
  <rect
    key={`${x} ${y} ${width} ${height}`}
    x={x}
    y={y}
    width={width}
    height={height}
    rx={rx}
    className={`mc-ink mc-fill-${fill}`}
  />
);
const shape = (d: string, fill: string) => <path d={d} className={`mc-ink mc-fill-${fill}`} />;
const lines = (d: string) => <path d={d} className="mc-line" />;
const dot = (cx: number, cy: number, r: number, fill = "ink") => (
  <circle key={`${cx} ${cy} ${r}`} cx={cx} cy={cy} r={r} className={`mc-ink mc-fill-${fill}`} />
);
const ROWS = [0, 1, 2];

const DRAWN: Record<Schemas["Icon"], (props: Props) => ReactNode> = {
  server: ({ bad }) => (
    <>
      {box(-26, -32, 52, 64, bad ? "bad" : "card")}
      {box(15, -32, 11, 64, "shade")}
      {ROWS.map((i) => box(-20, -25 + i * 19, 28, 12, "paper"))}
      {ROWS.map((i) => dot(2, -19 + i * 19, 1.8))}
    </>
  ),
  database: ({ bad }) => (
    <>
      {shape("M-26 -22V22A26 9 0 0 0 26 22V-22", bad ? "bad" : "paper")}
      {shape("M13 -14.2A26 9 0 0 0 26 -22V22A26 9 0 0 1 13 29.8Z", "shade")}
      <ellipse cx={0} cy={-22} rx={26} ry={9} className="mc-ink mc-fill-card" />
      {lines("M-26 -7A26 9 0 0 0 26 -7M-26 8A26 9 0 0 0 26 8")}
    </>
  ),
  cache: ({ filled = 0, bad }) => (
    <>
      {box(-30, -30, 60, 60, bad ? "bad" : "main")}
      {box(19, -30, 11, 60, bad ? "shade" : "main-dark")}
      {ROWS.map((i) => (
        <rect
          key={i}
          x={-23}
          y={-22 + i * 16.5}
          width={35}
          height={11}
          className="mc-slot"
          data-full={i < filled || undefined}
          data-bad={bad || undefined}
        />
      ))}
    </>
  ),
  browser: ({ bad }) => (
    <>
      {box(-34, -26, 68, 52, bad ? "bad" : "card")}
      {box(-34, -26, 68, 12, "paper")}
      {ROWS.map((i) => dot(-28 + i * 6, -20, 1.7))}
      {box(-27, -7, 22, 24, "main-soft")}
      {lines("M2 -5H26M2 3H26M2 11H18")}
    </>
  ),
  phone: ({ bad }) => (
    <>
      {box(-17, -31, 34, 62, bad ? "bad" : "card", 4)}
      {box(-12, -23, 24, 42, "paper")}
      {lines("M-4 25H4")}
    </>
  ),
  balancer: ({ bad }) => (
    <>
      {box(-27, -14, 11, 42, "paper")}
      {box(16, -14, 11, 42, "shade")}
      {box(-35, -28, 70, 14, bad ? "bad" : "card")}
      {[-18, 0, 18].map((x) => dot(x, -21, 2.2))}
    </>
  ),
  queue: ({ bad }) => (
    <>
      {box(-36, -16, 72, 32, bad ? "bad" : "paper", 16)}
      {[-25, -9, 7].map((x, i) => box(x, -7, 13, 14, i === 2 ? "main" : "card"))}
    </>
  ),
  person: ({ bad }) => (
    <>
      {shape("M-17 30L-7 -4H7L17 30Z", bad ? "bad" : "paper")}
      {shape("M4 -4H7L17 30H8Z", "shade")}
      {dot(0, -15, 11, "card")}
    </>
  ),
  file: ({ bad }) => (
    <>
      {shape("M-20 -28H9L20 -17V28H-20Z", bad ? "bad" : "card")}
      {shape("M9 -28V-17H20Z", "shade")}
      {lines("M-13 -6H13M-13 3H13M-13 12H13M-13 21H4")}
    </>
  ),
  table: ({ bad }) => (
    <>
      {box(-32, -24, 64, 48, bad ? "bad" : "card")}
      {box(-32, -24, 64, 12, "ink")}
      {lines("M-10 -12V24M12 -12V24M-32 0H32M-32 12H32")}
    </>
  ),
  clock: ({ bad }) => (
    <>
      {dot(0, 0, 27, bad ? "bad" : "card")}
      {lines("M0 -25V-21M0 21V25M-25 0H-21M21 0H25M0 -15V0L11 7")}
    </>
  ),
  shield: ({ bad }) => (
    <>
      {shape("M0 -30L24 -20V4C24 18 12 26 0 31C-12 26 -24 18 -24 4V-20Z", bad ? "bad" : "paper")}
      {shape("M0 -30L24 -20V4C24 18 12 26 0 31Z", "shade")}
      {lines("M-9 0L-2 8L11 -8")}
    </>
  ),
  cdn: ({ bad }) => (
    <>
      {dot(0, 0, 28, bad ? "bad" : "card")}
      {lines("M-28 0H28M0 -28C-15 -12 -15 12 0 28C15 12 15 -12 0 -28M-23 -15H23M-23 15H23")}
      {dot(18, -18, 7, "main")}
    </>
  ),
  key: ({ bad }) => (
    <>
      {dot(-13, 0, 13, bad ? "bad" : "card")}
      {dot(-13, 0, 5, "shade")}
      {shape("M0 -4H29V11H22V4H16V9H10V4H0Z", "card")}
    </>
  ),
  // Its place says how large it is (Scene.tsx).
  block: () => null,
  none: () => null,
};

export function Part({ icon, ...props }: Props & { icon: Schemas["Icon"] }) {
  // An own key, as the name comes from a file.
  return Object.hasOwn(DRAWN, icon) ? DRAWN[icon](props) : null;
}
