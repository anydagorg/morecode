/*
 * A hash ring: servers at their places on a circle, and keys that walk clockwise to them. The keys
 * are inside the circle, and where a server is stands outside it.
 */
import { useEffect, useLayoutEffect, useRef } from "react";
import type { Schemas } from "../../../api/client";
import type { Motion } from "./SceneView";
import "./scene.css";

type Ring = Schemas["RingPicture"];

/** How long a key walks, in milliseconds. */
const WALK_MS = 1500;
/** With more servers, each is a small box with no place written beside it. */
const LARGE_NODES = 8;
/** From the circle to the keys inside it. */
const INSIDE = 24;

const WIDE = { width: 460, height: 340, radius: 128 };
const NARROW = { width: 320, height: 290, radius: 98 };
type Layout = typeof WIDE;

/** The point at `share` of the way around, clockwise from the top. */
function pointAt(share: number, radius: number, { width, height }: Layout) {
  const angle = share * 2 * Math.PI;
  return {
    x: width / 2 + radius * Math.sin(angle),
    y: height / 2 - radius * Math.cos(angle),
  };
}

/** How far it is from one place to another, clockwise, as a share of the whole way around. */
export const wayOf = (from: number, to: number, size: number) => ((to - from + size) % size) / size;

function arcPath(from: number, to: number, size: number, layout: Layout) {
  const { radius } = layout;
  const [a, b] = [pointAt(from / size, radius, layout), pointAt(to / size, radius, layout)];
  const large = wayOf(from, to, size) > 0.5 ? 1 : 0;
  return `M${a.x} ${a.y}A${radius} ${radius} 0 ${large} 1 ${b.x} ${b.y}`;
}

export function RingView({
  picture,
  width,
  motion,
}: {
  picture: Ring;
  width: number;
  /** Left out when nothing moves: every key is then where it goes. */
  motion?: Motion | undefined;
}) {
  const { size, nodes, keys, arcs, marks, gone, hidden, title, note } = picture;
  const layout = width >= WIDE.width ? WIDE : NARROW;
  const small = nodes.length > LARGE_NODES;
  const middle = { x: layout.width / 2, y: layout.height / 2 };
  return (
    <svg
      className="mc-scene mc-ring"
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      style={{ maxWidth: Math.round(layout.width * 1.12) }}
      data-small={small || undefined}
      aria-hidden="true"
    >
      <circle cx={middle.x} cy={middle.y} r={layout.radius} className="mc-ring-circle" />
      {arcs.map(({ from, to, mark }, i) => (
        <path
          // biome-ignore lint/suspicious/noArrayIndexKey: two arcs may be the same.
          key={i}
          d={arcPath(from, to, size, layout)}
          className="mc-ring-arc"
          data-mark={mark}
        />
      ))}
      {nodes
        .filter(({ id }) => !hidden.includes(id))
        .map((node) => (
          <NodeView
            key={node.id}
            node={node}
            size={size}
            layout={layout}
            small={small}
            mark={marks[node.id]}
            gone={gone.includes(node.id)}
          />
        ))}
      {title && (
        <text x={middle.x} y={middle.y + (note ? 2 : 8)} className="mc-figure">
          {title}
        </text>
      )}
      {note && (
        <text x={middle.x} y={middle.y + (title ? 22 : 4)} className="mc-note">
          {note}
        </text>
      )}
      <Keys keys={keys} size={size} layout={layout} motion={motion} />
    </svg>
  );
}

function NodeView({
  node: { name, at },
  size,
  layout,
  small,
  mark,
  gone,
}: {
  node: Schemas["RingNode"];
  size: number;
  layout: Layout;
  small: boolean;
  mark: Schemas["Mark"] | undefined;
  gone: boolean;
}) {
  const share = at / size;
  const { x, y } = pointAt(share, layout.radius, layout);
  const half = small ? 10 : 17;
  // Beside the box on the two sides, over and under it at the top and the bottom.
  const [right, up] = [Math.sin(share * 2 * Math.PI), Math.cos(share * 2 * Math.PI)];
  const over = Math.abs(right) < 0.2;
  const place = over
    ? { x, y: up > 0 ? y - half - 10 : y + half + 19 }
    : { x: x + Math.sign(right) * (half + 10), y: y - up * half + 4.5 };
  const anchor = over ? "middle" : right > 0 ? "start" : "end";
  return (
    <g className="mc-ring-node" data-mark={gone ? "bad" : mark}>
      <rect x={x - half} y={y - half} width={half * 2} height={half * 2} className="mc-ink" />
      <text x={x} y={y + (small ? 4 : 5)}>
        {name}
      </text>
      {gone && <path d={`M${x - half} ${y + half}L${x + half} ${y - half}`} />}
      {!small && (
        <text x={place.x} y={place.y} className="mc-note" style={{ textAnchor: anchor }}>
          at {at}
        </text>
      )}
    </g>
  );
}

/** Where a key began is a hollow dot. The walk has a clock of its own, as what travels in a scene. */
function Keys({
  keys,
  size,
  layout,
  motion,
}: {
  keys: Schemas["RingKey"][];
  size: number;
  layout: Layout;
  motion: Motion | undefined;
}) {
  const group = useRef<SVGGElement>(null);
  const spot = ({ at, to }: Schemas["RingKey"], part: number) => {
    const walked = to == null ? 0 : wayOf(at, to, size) * part;
    const { x, y } = pointAt(at / size + walked, layout.radius - INSIDE, layout);
    return `translate(${x} ${y})`;
  };
  const moves = motion !== undefined;
  // The latest of them, for a clock that starts once.
  const latest = useRef({ keys, spot, motion });
  useLayoutEffect(() => {
    latest.current = { keys, spot, motion };
  });
  useEffect(() => {
    if (!moves) return;
    let frame = 0;
    let start: number | undefined;
    const move = (now: number) => {
      start ??= now;
      const past = Math.min(1, (now - start) / WALK_MS);
      const { keys, spot, motion } = latest.current;
      keys.forEach((key, i) => {
        const eased = past * past * (3 - 2 * past);
        group.current?.children[i]?.setAttribute("transform", spot(key, eased));
      });
      if (past === 1) motion?.onArrived();
      else frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
    return () => cancelAnimationFrame(frame);
  }, [moves]);
  return (
    <>
      {keys.map(
        (key, i) =>
          key.to != null && (
            // biome-ignore lint/suspicious/noArrayIndexKey: two keys may be at one place.
            <circle key={i} r={5} transform={spot(key, 0)} className="mc-ring-start" />
          ),
      )}
      <g ref={group} className="mc-travellers">
        {keys.map((key, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: as above.
          <g key={i} transform={spot(key, moves ? 0 : 1)}>
            <circle r={6.5} />
          </g>
        ))}
      </g>
    </>
  );
}
