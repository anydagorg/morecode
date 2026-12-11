import { type ReactNode, useRef, useState } from "react";

const KEY = "morecode.workspace.split";
const DEFAULT = 45;
const MIN = 20;
const MAX = 80;
const STEP = 2;

const clamp = (percent: number) => Math.min(MAX, Math.max(MIN, percent));

function saved(): number {
  try {
    const percent = Number(localStorage.getItem(KEY));
    return percent ? clamp(percent) : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

/** Two panes side by side with a divider to drag; on a narrow window, one under the other. */
export function Split({ left, right }: { left: ReactNode; right: ReactNode }) {
  const [percent, setPercent] = useState(saved);
  const box = useRef<HTMLDivElement>(null);

  const resize = (next: number) => {
    const value = clamp(next);
    setPercent(value);
    try {
      localStorage.setItem(KEY, String(value));
    } catch {
      // The next visit starts from the default.
    }
  };

  return (
    <div className="mc-ws" ref={box} style={{ "--ws-split": `${percent}%` } as React.CSSProperties}>
      {left}
      {/* biome-ignore lint/a11y/useSemanticElements: an <hr> cannot be focused and dragged. */}
      <div
        className="mc-ws-divider"
        role="separator"
        aria-label="Resize the panels"
        aria-orientation="vertical"
        aria-valuemin={MIN}
        aria-valuemax={MAX}
        aria-valuenow={Math.round(percent)}
        tabIndex={0}
        onPointerDown={(event) => {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
          const { left: start = 0, width = 0 } = box.current?.getBoundingClientRect() ?? {};
          if (width > 0) resize(((event.clientX - start) / width) * 100);
        }}
        onDoubleClick={() => resize(DEFAULT)}
        onKeyDown={(event) => {
          const next = {
            ArrowLeft: percent - STEP,
            ArrowRight: percent + STEP,
            Home: MIN,
            End: MAX,
          }[event.key];
          if (next === undefined) return;
          event.preventDefault();
          resize(next);
        }}
      />
      {right}
    </div>
  );
}
