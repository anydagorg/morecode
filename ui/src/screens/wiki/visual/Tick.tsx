/** The sign of what is finished, in a corner of it. Its middle is at `x`, `y`, and `r` its half. */
export function Tick({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g className="mc-pic-tick" transform={`translate(${x} ${y}) scale(${r / 7})`}>
      <circle r={7} />
      <path d="M-3.2 0.2L-1 2.6L3.4 -2.4" />
    </g>
  );
}
