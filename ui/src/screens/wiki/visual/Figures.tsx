/* Numbers drawn to scale, and the rows of a table: the pictures of a system that are not scenes. */
import { type CSSProperties, useEffect, useRef, useState } from "react";
import type { Schemas } from "../../../api/client";
import { Part } from "./Part";
import { isStill, watch } from "./stage";
import "./scene.css";

/** How long the longest bar takes to grow; the others take as much less as they are shorter. */
const GROW_SECONDS = 2.5;

/** Whether the reader has got to it: what moves once waits for that. */
export function useReached<T extends Element>() {
  const box = useRef<T>(null);
  const [reached, setReached] = useState(false);
  useEffect(() => {
    const element = box.current;
    if (!element || reached || isStill()) return;
    return watch(element, (seen) => seen && setReached(true));
  }, [reached]);
  return [box, reached] as const;
}

/** The bars grow once, when they are reached. */
export function BarsView({ picture: { bars } }: { picture: Schemas["BarsPicture"] }) {
  const [box, reached] = useReached<HTMLDivElement>();
  const most = Math.max(...bars.map((bar) => bar.value)) || 1;
  const icons = bars.some(({ icon }) => icon);
  return (
    <div
      ref={box}
      className="mc-scale"
      data-reached={reached || undefined}
      data-plain={!icons || undefined}
    >
      {bars.map(({ name, icon, value, text, mark }) => {
        const share = value / most;
        const style = { "--share": share, "--grow": `${share * GROW_SECONDS}s` } as CSSProperties;
        return (
          <div key={name} className="mc-scale-row" data-mark={mark ?? undefined} style={style}>
            {icons && (
              <svg viewBox="-36 -34 72 68" aria-hidden="true">
                {icon && <Part icon={icon} filled={2} />}
              </svg>
            )}
            <div>
              <div className="mc-scale-track" data-inside={share > 0.4 || undefined}>
                <span className="mc-scale-room">
                  <span className="mc-scale-fill" />
                </span>
                <b>{text}</b>
              </div>
              <p>{name}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function RecordsView({ picture }: { picture: Schemas["RecordsPicture"] }) {
  const { cols, rows, focus, marks, notes } = picture;
  const at = (c: number) => (c === focus ? "" : undefined);
  return (
    <div className="mc-records" style={{ "--cols": cols.length } as CSSProperties}>
      <div className="mc-record mc-record-head">
        {cols.map((name, c) => (
          <span key={name} data-focus={at(c)}>
            {name}
          </span>
        ))}
      </div>
      {rows.map((row, r) => {
        const mark = marks[r];
        const note = notes[r];
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: a row is its place.
          <div key={r} className="mc-record" data-mark={mark}>
            {row.map((cell, c) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: as its row.
              <span key={c} data-focus={at(c)}>
                <span>{cell}</span>
                {c === 0 && note && <em>{note}</em>}
              </span>
            ))}
          </div>
        );
      })}
    </div>
  );
}
