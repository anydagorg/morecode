/*
 * A scene at one moment: flat parts, the wires between them, and what travels along those while the
 * step begins. Where everything is comes with the scene, in a wide layout and a narrow one.
 */
import { useEffect, useLayoutEffect, useRef } from "react";
import type { Schemas } from "../../../api/client";
import { Part } from "./Part";
import {
  HALF,
  type Journey,
  journeys,
  type Layout,
  layoutFor,
  linePath,
  onTheWay,
  placeOf,
  type Scene,
  textWidth,
  withHead,
} from "./sceneGeometry";
import "./scene.css";

/** A block taller than this has a side, as the other parts do. */
const TALL = 100;

/** What makes a scene move: the step before, and what to call once everything has arrived. */
export interface Motion {
  before: Schemas["Picture"] | undefined;
  onArrived: () => void;
}

export function SceneView({
  picture,
  width,
  motion,
}: {
  picture: Scene;
  width: number;
  /** Left out when nothing moves: the scene is then as it says. */
  motion?: Motion | undefined;
}) {
  const layout = layoutFor(picture, width);
  const before = motion?.before?.kind === "scene" ? motion.before : undefined;
  const shown = motion ? onTheWay(picture, before) : picture;
  const hidden = new Set(shown.hidden);
  return (
    <svg
      className="mc-scene"
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      style={{ maxWidth: Math.round(layout.width * 1.12) }}
      aria-hidden="true"
    >
      {/* The marked wires over the others, and all of them under the parts. */}
      {[false, true].map((marked) =>
        shown.wires
          .filter(({ id }) => !hidden.has(id) && Object.hasOwn(shown.marks, id) === marked)
          .map((wire) => <WireView key={wire.id} wire={wire} scene={shown} layout={layout} />),
      )}
      {shown.parts.map((part) => (
        <PartView key={part.id} part={part} scene={shown} layout={layout} />
      ))}
      {motion && (
        <Travellers
          journeys={journeys(picture, layout)}
          width={layout.width}
          onArrived={motion.onArrived}
        />
      )}
    </svg>
  );
}

function WireView({
  wire,
  scene,
  layout,
}: {
  wire: Schemas["SceneWire"];
  scene: Scene;
  layout: Layout;
}) {
  const route = layout.routes[wire.id];
  if (!route) return null;
  const mark = scene.marks[wire.id];
  const points = scene.back.includes(wire.id) ? [...route.points].reverse() : route.points;
  const headed = !wire.plain && !wire.width;
  const { line, head } = withHead(points, mark === "now" || mark === "done" ? 10 : 8);
  return (
    <g className="mc-wire" data-mark={mark}>
      <path
        d={wire.width ? linePath(points, 20) : linePath(headed ? line : points)}
        style={wire.width ? { strokeWidth: wire.width } : undefined}
      />
      {headed && <polygon points={head} />}
      {wire.label && route.label && (
        <>
          {wire.number != null && (
            <Numbered x={route.label.x - 14} y={route.label.y - 4} n={wire.number} />
          )}
          <text
            x={route.label.x}
            y={route.label.y}
            className={onBand(wire, route) ? "mc-on-main" : undefined}
          >
            {wire.label}
          </text>
        </>
      )}
    </g>
  );
}

/** Whether the label of a wide wire is written on the wire. */
function onBand(wire: Schemas["SceneWire"], route: Schemas["SceneRoute"]): boolean {
  const { label, points } = route;
  if (!label || (wire.width ?? 0) < 20) return false;
  const middle = { x: label.x + textWidth(wire.label ?? "") / 2, y: label.y - 4.5 };
  const half = (wire.width ?? 0) / 2;
  return points.slice(1).some((to, i) => {
    const from = points[i] as Schemas["Spot"];
    const within = (value: number, a: number, b: number) =>
      value >= Math.min(a, b) - half && value <= Math.max(a, b) + half;
    return within(middle.x, from.x, to.x) && within(middle.y, from.y, to.y);
  });
}

function Numbered({ x, y, n }: { x: number; y: number; n: number }) {
  return (
    <g className="mc-numbered">
      <rect x={x - 8} y={y - 8} width={16} height={16} />
      <text x={x} y={y + 4}>
        {n}
      </text>
    </g>
  );
}

function PartView({
  part,
  scene,
  layout,
}: {
  part: Schemas["ScenePart"];
  scene: Scene;
  layout: Layout;
}) {
  const place = layout.places[part.id];
  if (!place) return null;
  const { x, y, scale } = place;
  const mark = scene.marks[part.id];
  const filled = scene.filled[part.id] ?? 0;
  const badge = scene.badges[part.id];
  const value = scene.values[part.id];
  const [halfWidth, halfHeight] = (HALF[part.icon] ?? HALF.none).map((half) => half * scale) as [
    number,
    number,
  ];
  const left = place.beside ? x + halfWidth + 10 : x;
  // Under the drawing, or in the middle of its side; two lines stand around that middle.
  const two = part.name != null && part.note != null;
  const under = part.icon === "none" ? y + 1 : y + 34 * scale + 15;
  const first = place.beside ? y + (two ? (part.big ? -2 : -4) : 4) : under;
  const second = place.beside ? first + (part.big ? 19 : 17) : first + 17;
  const name = part.big ? "mc-figure" : part.number != null ? "mc-title" : "";
  return (
    <g className="mc-part" data-mark={mark} data-beside={place.beside || undefined}>
      {part.icon === "block" && place.size ? (
        <Block part={part} place={place} size={place.size} full={filled > 0} value={value?.text} />
      ) : (
        <>
          <g transform={`translate(${x} ${y}) scale(${scale})`}>
            <Part icon={part.icon} filled={filled} bad={mark === "bad"} />
          </g>
          {part.caches && (
            <g transform={`translate(${x + halfWidth - 5} ${y + halfHeight - 10}) scale(0.36)`}>
              <Part icon="cache" filled={2} />
            </g>
          )}
          {part.name != null && (
            <text x={left} y={first} className={`mc-name ${name}`}>
              {part.name}
            </text>
          )}
          {part.note != null && (
            <text x={left} y={part.name == null ? first : second} className="mc-note">
              {part.note}
            </text>
          )}
          {value && place.value && (
            <Tag x={x + place.value.x} y={y + place.value.y} tag={value} square />
          )}
        </>
      )}
      {part.number != null && <Numbered x={x - 36 * scale - 8} y={y - 20} n={part.number} />}
      {badge && place.badge && <Tag x={x + place.badge.x} y={y + place.badge.y} tag={badge} />}
    </g>
  );
}

function Block({
  part,
  place: { x, y },
  size,
  full,
  value,
}: {
  part: Schemas["ScenePart"];
  place: Schemas["ScenePlace"];
  size: Schemas["Spot"];
  full: boolean;
  value: string | undefined;
}) {
  const [left, top] = [x - size.x / 2, y - size.y / 2];
  const tall = size.y > TALL;
  const middle = tall ? x - 7 : x;
  return (
    <g className="mc-block" data-full={full || undefined}>
      <rect
        x={left}
        y={top}
        width={size.x}
        height={size.y}
        className={`mc-ink mc-fill-${full ? "main" : "card"}`}
      />
      {tall && (
        <rect
          x={left + size.x - 14}
          y={top}
          width={14}
          height={size.y}
          className={`mc-ink mc-fill-${full ? "main-dark" : "shade"}`}
        />
      )}
      {part.name && (
        <text x={middle} y={tall ? top + 32 : y - 12}>
          {part.name}
        </text>
      )}
      {value && (
        <text x={middle} y={tall ? y + 5 : y + 14}>
          {value}
        </text>
      )}
    </g>
  );
}

/** What just happened at a part, or, `square`, what it holds. A mark has a sign, not only a colour. */
function Tag({
  x,
  y,
  tag: { text, mark },
  square = false,
}: {
  x: number;
  y: number;
  tag: Schemas["SceneTag"];
  square?: boolean;
}) {
  const sign = !square && (mark === "done" || mark === "bad") ? mark : null;
  const height = square ? 22 : 21;
  const width = textWidth(text) + (square ? 14 : 16) + (sign ? 16 : 0);
  const left = x - width / 2;
  return (
    <g className="mc-tag" data-mark={mark ?? undefined}>
      <rect
        x={left}
        y={y - height / 2}
        width={width}
        height={height}
        rx={square ? 3 : height / 2}
      />
      {sign === "done" && <path d={`M${left + 8} ${y}l3.5 3.5l6.5 -7`} />}
      {sign === "bad" && <path d={`M${left + 9} ${y - 4}l8 8m0 -8l-8 8`} />}
      <text x={x + (sign ? 8 : 0)} y={y + 4.5}>
        {text}
      </text>
    </g>
  );
}

/** What is on its way, moved by a clock of its own so that nothing else is drawn again. */
function Travellers({
  journeys: ways,
  width,
  onArrived,
}: {
  journeys: Journey[];
  width: number;
  onArrived: () => void;
}) {
  const group = useRef<SVGGElement>(null);
  // The latest of both, for a clock that starts once: a page that changes its width only moves them.
  const latest = useRef({ ways, onArrived });
  useLayoutEffect(() => {
    latest.current = { ways, onArrived };
  });
  useEffect(() => {
    let frame = 0;
    let start: number | undefined;
    const move = (now: number) => {
      start ??= now;
      const { ways, onArrived } = latest.current;
      const past = now - start;
      ways.forEach((way, i) => {
        const { x, y } = placeOf(way, past);
        const one = group.current?.children[i];
        one?.setAttribute("transform", `translate(${x} ${y})`);
        // The tag stays in the drawing: over the dot, or under it at the top.
        const half = tagWidth(way.tag) / 2 + 3;
        const aside = Math.max(half - x, Math.min(0, width - half - x));
        one?.children[1]?.setAttribute("transform", `translate(${aside} ${y < 36 ? 48 : 0})`);
      });
      if (ways.every((way) => past >= way.start + way.ms)) onArrived();
      else frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
    return () => cancelAnimationFrame(frame);
  }, [width]);
  return (
    <g ref={group} className="mc-travellers">
      {ways.map((way, i) => {
        const { x, y } = placeOf(way, 0);
        const half = tagWidth(way.tag) / 2;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: a journey is its place.
          <g key={i} transform={`translate(${x} ${y})`}>
            <circle r={ways.length > 1 ? 5 : 6.5} />
            {way.tag && (
              <g>
                <rect x={-half} y={-33} width={half * 2} height={21} rx={3} />
                <text y={-18}>{way.tag}</text>
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}

const tagWidth = (tag: string | null) => (tag ? textWidth(tag) + 14 : 0);
