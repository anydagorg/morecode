import { type KeyboardEvent, useLayoutEffect, useRef, useState } from "react";
import type { Schemas } from "../../api/client";
import { useTextScale } from "../../theme/ThemeProvider";
import { weekName, weekScale, weekShort, weekText } from "./weeks";

type Week = Schemas["StatsWeek"];

/** The room of a chart that has not been measured: where there is no layout. */
const UNMEASURED = 560;
const HEIGHT = 200;

/** The width of the plot, kept as it changes. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(UNMEASURED);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setWidth(element.clientWidth || UNMEASURED);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/**
 * The last 12 weeks as stacked SVG bars: new at the bottom, reviewed above it with a small gap.
 * Each week can be pointed at for its numbers, or moved to with the arrows once Tab is on the chart;
 * the same numbers are a table for a screen reader. No chart library.
 */
export function WeeksChart({ weeks }: { weeks: readonly Week[] }) {
  const [ref, width] = useWidth();
  const scale = useTextScale();
  const [active, setActive] = useState<number | null>(null);
  /** The one week Tab stops at: the last one looked at by keyboard, or this week. */
  const [stop, setStop] = useState(weeks.length - 1);
  const hits = useRef<Array<HTMLButtonElement | null>>([]);

  const left = 34 * scale;
  const right = width - 18 * scale;
  const top = 12 * scale;
  const height = HEIGHT * scale;
  const bottom = height - 28 * scale;
  const plotHeight = Math.max(1, bottom - top);
  const plotWidth = Math.max(1, right - left);
  const column = plotWidth / Math.max(1, weeks.length);
  const barWidth = Math.max(6 * scale, Math.min(28 * scale, column * 0.44));
  const gap = 2 * scale;

  const highest = Math.max(0, ...weeks.map((week) => week.new + week.reviewed));
  const { top: scaleTop, ticks } = weekScale(highest);
  const y = (value: number) =>
    scaleTop === 0 ? bottom : bottom - (Math.min(value, scaleTop) / scaleTop) * plotHeight;

  const step = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const move =
      event.key === "ArrowLeft"
        ? index - 1
        : event.key === "ArrowRight"
          ? index + 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? weeks.length - 1
              : null;
    if (move === null) return;
    event.preventDefault();
    const next = Math.min(weeks.length - 1, Math.max(0, move));
    hits.current[next]?.focus();
  };

  const activeWeek = active === null ? null : weeks[active];
  // Over the middle of its week, and shifted by as much of itself as the week is along the plot: the
  // first week's starts near it, the last week's ends near it, and none leaves the plot.
  const tipCentre = active === null ? 0 : left + (active + 0.5) * column;

  return (
    <figure className="mc-weeks">
      <div ref={ref} className="mc-weeks-plot">
        <svg
          className="mc-weeks-svg"
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          aria-hidden="true"
          focusable="false"
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line className="mc-week-grid" x1={left} x2={right} y1={y(tick)} y2={y(tick)} />
              <text
                className="mc-week-axis"
                x={left - 6 * scale}
                y={y(tick) + 4 * scale}
                textAnchor="end"
              >
                {tick}
              </text>
            </g>
          ))}
          {weeks.map((week, at) => {
            const x = left + at * column + (column - barWidth) / 2;
            const newHeight = scaleTop === 0 ? 0 : (week.new / scaleTop) * plotHeight;
            const reviewedHeight = scaleTop === 0 ? 0 : (week.reviewed / scaleTop) * plotHeight;
            const reviewedY = bottom - newHeight - (newHeight > 0 ? gap : 0) - reviewedHeight;
            const radius = Math.min(4 * scale, barWidth / 2);
            return (
              <g key={week.start}>
                {week.new > 0 && (
                  <rect
                    className="mc-week-new"
                    x={x}
                    y={bottom - newHeight}
                    width={barWidth}
                    height={Math.max(1, newHeight)}
                    rx={radius}
                  />
                )}
                {week.reviewed > 0 && (
                  <rect
                    className="mc-week-reviewed"
                    x={x}
                    y={reviewedY}
                    width={barWidth}
                    height={Math.max(1, reviewedHeight)}
                    rx={radius}
                  />
                )}
              </g>
            );
          })}
          {weeks.map((week, at) => {
            const last = at === weeks.length - 1;
            if (at % 4 !== 0 && !last) return null;
            const x = left + (at + 0.5) * column;
            return (
              <text
                key={`label-${week.start}`}
                className="mc-week-axis"
                x={x}
                y={height - 6 * scale}
                textAnchor="middle"
              >
                {last ? "Now" : weekShort(week.start)}
              </text>
            );
          })}
        </svg>

        <fieldset className="mc-week-hits" aria-label="Last 12 weeks">
          {weeks.map((week, at) => (
            <button
              key={week.start}
              ref={(element) => {
                hits.current[at] = element;
              }}
              type="button"
              className="mc-week-hit"
              tabIndex={at === stop ? 0 : -1}
              style={{
                left: left + at * column,
                top,
                width: column,
                height: plotHeight,
              }}
              aria-label={weekText(week)}
              onPointerEnter={() => setActive(at)}
              onPointerLeave={(event) => {
                if (document.activeElement !== event.currentTarget) {
                  setActive((now) => (now === at ? null : now));
                }
              }}
              onFocus={() => {
                setStop(at);
                setActive(at);
              }}
              onBlur={() => setActive((now) => (now === at ? null : now))}
              onKeyDown={(event) => step(event, at)}
            />
          ))}
        </fieldset>

        {activeWeek && (
          <div
            className="mc-week-tip"
            style={{
              left: tipCentre,
              bottom: height - top + 6 * scale,
              transform: `translateX(${(-100 * tipCentre) / width}%)`,
            }}
            aria-hidden="true"
          >
            {weekText(activeWeek)}
          </div>
        )}
      </div>

      <div className="mc-week-legend" aria-hidden="true">
        <span>
          <span className="mc-swatch mc-swatch-new" />
          New
        </span>
        <span>
          <span className="mc-swatch mc-swatch-reviewed" />
          Reviewed
        </span>
      </div>

      <table className="mc-sr-only">
        <caption>Last 12 weeks</caption>
        <thead>
          <tr>
            <th scope="col">Week</th>
            <th scope="col">New</th>
            <th scope="col">Reviewed</th>
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={`row-${week.start}`}>
              <th scope="row">{weekName(week.start)}</th>
              <td>{week.new}</td>
              <td>{week.reviewed}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
