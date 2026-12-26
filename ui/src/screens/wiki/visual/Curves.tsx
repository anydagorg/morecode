/* A few lines on one pair of axes. They are drawn once, all together, when they are reached. */
import type { Schemas } from "../../../api/client";
import { useReached } from "./Figures";
import "./scene.css";

const WIDE = { width: 560, height: 320 };
const NARROW = { width: 320, height: 280 };
/** Around the axes, as `pack/curves.rs` has it for the narrow one: over them are the name of the one that goes up, and of the lines that leave. */
const ROOM = { left: 12, right: 112, top: 46, bottom: 26 };
/** From one name at the right to the next, at least. */
const LINE = 17;

type Curve = Schemas["Curve"];
const endOf = ({ points }: Curve) => points.at(-1) ?? { x: 0, y: 0 };

/**
 * How high the names of the lines that end at the right are written: each at its end, or as much over
 * the one before as it needs.
 */
export function namesAt(ends: readonly number[], bottom: number): number[] {
  const order = ends.map((_, i) => i).sort((a, b) => (ends[b] ?? 0) - (ends[a] ?? 0));
  const found = [...ends];
  let under = bottom + LINE;
  for (const i of order) {
    under = Math.min(ends[i] ?? 0, under - LINE);
    found[i] = under;
  }
  return found;
}

export function CurvesView({
  picture: { across, up, lines },
  width,
}: {
  picture: Schemas["CurvesPicture"];
  width: number;
}) {
  const [box, reached] = useReached<SVGSVGElement>();
  const size = width >= WIDE.width ? WIDE : NARROW;
  const right = size.width - ROOM.right;
  const bottom = size.height - ROOM.bottom;
  const x = (of: number) => ROOM.left + (of / across.most) * (right - ROOM.left);
  const y = (of: number) => bottom - (of / up.most) * (bottom - ROOM.top);
  const leaves = (line: Curve) => endOf(line).y >= up.most;
  const inside = lines.filter((line) => !leaves(line));
  const heights = namesAt(
    inside.map((line) => y(endOf(line).y)),
    bottom,
  );
  return (
    <svg
      ref={box}
      className="mc-scene mc-curves"
      viewBox={`0 0 ${size.width} ${size.height}`}
      style={{ maxWidth: Math.round(size.width * 1.12) }}
      data-reached={reached || undefined}
      aria-hidden="true"
    >
      <path d={`M${ROOM.left} ${ROOM.top}V${bottom}H${right}`} className="mc-curves-axes" />
      <text x={ROOM.left} y={14} className="mc-note">
        {up.most} {up.name}
      </text>
      <text x={right} y={bottom + 18} className="mc-note mc-curves-last">
        {across.most} {across.name}
      </text>
      {lines.map((line) => (
        <g key={line.name} className="mc-curve" data-mark={line.mark ?? undefined}>
          <path
            d={`M${line.points.map((point) => `${x(point.x)} ${y(point.y)}`).join("L")}`}
            pathLength={1}
          />
          {leaves(line) ? (
            <text x={x(endOf(line).x)} y={ROOM.top - 9} className="mc-curves-top">
              {line.name}
            </text>
          ) : (
            <text x={right + 8} y={(heights[inside.indexOf(line)] ?? 0) + 4.5}>
              {line.name}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
