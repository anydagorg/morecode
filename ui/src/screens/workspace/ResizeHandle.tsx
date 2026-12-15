import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/** One press of an arrow, and with Shift, in percent. */
const STEP = 2;
const LEAP = 10;

/** Where the panes are one under the other and the page scrolls, as in workspace.css. */
const STACKED = "(max-width: 759px)";

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

function saved(key: string): number | undefined {
  try {
    const percent = Number(localStorage.getItem(key));
    return percent > 0 && percent < 100 ? percent : undefined;
  } catch {
    return undefined;
  }
}

/** A pane's size and how far it can go, in the unit `whole` is in: what 100 % stands for. */
interface Room {
  readonly whole: number;
  readonly size: number;
  readonly min: number;
  readonly max: number;
}

const inPercent = ({ whole, size, min, max }: Room) => ({
  now: Math.round((size / whole) * 100),
  min: Math.round((min / whole) * 100),
  max: Math.round((max / whole) * 100),
});

/**
 * The handle between two panes, dragged or moved with the keys. It sits between them in a flex box
 * and gives `variable`, the percent of the box that its pane takes, to that box's style.
 *
 * The smallest sizes are the panes' own `min-width` and `min-height` in the stylesheet, so the
 * layout holds them in any window. What is saved is the size that was picked: a window too small
 * for it only limits what is shown.
 */
export function ResizeHandle({
  pane,
  label,
  variable,
  initial,
  storageKey,
  hidden = false,
}: {
  /** The pane that is sized; the one on the other side takes the rest. */
  pane: "left" | "below";
  label: string;
  variable: `--${string}`;
  /** The default size, in percent. */
  initial: number;
  /** Where `localStorage` keeps the size. */
  storageKey: string;
  hidden?: boolean;
}) {
  const left = pane === "left";
  const [percent, setPercent] = useState(() => saved(storageKey) ?? initial);
  const [shown, setShown] = useState({ now: Math.round(percent), min: 0, max: 100 });
  const handle = useRef<HTMLDivElement>(null);
  /** The press that is dragging: how far the pane's size is from the pointer's place. */
  const grab = useRef<number | null>(null);

  const room = useCallback((): Room => {
    const [before, after] = [
      handle.current?.previousElementSibling,
      handle.current?.nextElementSibling,
    ];
    const [sized, other] = left ? [before, after] : [after, before];
    const length = (element?: Element | null) =>
      element?.getBoundingClientRect()[left ? "width" : "height"] ?? 0;
    const limit = (element: Element, which: "min" | "max") =>
      Number.parseFloat(getComputedStyle(element)[`${which}${left ? "Width" : "Height"}`]);

    const stacked = window.matchMedia?.(STACKED).matches ?? false;
    const whole = stacked ? window.innerHeight : length(handle.current?.parentElement);
    const size = length(sized);
    // Nothing is laid out: the percents are all there is.
    if (!sized || !other || !whole || !size) return { whole: 100, size: percent, min: 0, max: 100 };
    const min = limit(sized, "min") || 0;
    // In one column the other pane gives nothing up: the page grows.
    const spare = stacked ? Number.POSITIVE_INFINITY : length(other) - (limit(other, "min") || 0);
    const most = Math.min(size + spare, limit(sized, "max") || whole);
    return { whole, size, min, max: Math.max(min, most) };
  }, [left, percent]);

  const measure = useCallback(() => {
    const next = inPercent(room());
    setShown((last) =>
      last.now === next.now && last.min === next.min && last.max === next.max ? last : next,
    );
  }, [room]);

  useLayoutEffect(() => {
    handle.current?.parentElement?.style.setProperty(variable, String(percent));
    measure();
  }, [variable, percent, measure]);

  // The window, the text's size and the other handles move the limits too.
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    for (const beside of [
      handle.current?.previousElementSibling,
      handle.current?.nextElementSibling,
    ]) {
      if (beside) observer.observe(beside);
    }
    return () => observer.disconnect();
  }, [measure]);

  const keep = (next: number) => {
    setPercent(next);
    try {
      localStorage.setItem(storageKey, String(next));
    } catch {
      // The next visit starts from the default.
    }
  };
  const resize = (size: number, { whole, min, max }: Room) =>
    keep(Math.round((clamp(size, min, max) / whole) * 10_000) / 100);

  /** Where the pointer is, along the way the pane grows. */
  const along = (event: React.PointerEvent) => (left ? event.clientX : -event.clientY);

  return (
    // biome-ignore lint/a11y/useSemanticElements: an <hr> cannot be focused and dragged.
    <div
      ref={handle}
      className={`mc-ws-handle mc-ws-handle-${pane}`}
      role="separator"
      aria-label={label}
      aria-orientation={left ? "vertical" : "horizontal"}
      aria-valuemin={shown.min}
      aria-valuemax={shown.max}
      aria-valuenow={shown.now}
      hidden={hidden}
      tabIndex={0}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        // No text is selected on the way, and the focus stays where it was.
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        grab.current = room().size - along(event);
      }}
      onPointerMove={(event) => {
        if (grab.current !== null) resize(grab.current + along(event), room());
      }}
      onLostPointerCapture={() => {
        grab.current = null;
      }}
      onDoubleClick={() => keep(initial)}
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const now = room();
        const step = ((event.shiftKey ? LEAP : STEP) / 100) * now.whole;
        const size = {
          [left ? "ArrowRight" : "ArrowUp"]: now.size + step,
          [left ? "ArrowLeft" : "ArrowDown"]: now.size - step,
          Home: now.min,
          End: now.max,
        }[event.key];
        if (size === undefined) return;
        event.preventDefault();
        resize(size, now);
      }}
    >
      <span aria-hidden="true" />
    </div>
  );
}
