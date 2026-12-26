/*
 * What passing a review gives, in the tooltip of its step (C2; docs/architecture/ui.md, "A row that
 * is a link"). In a row that is a link, the link lies over the step: a click there opens the row,
 * and the step gets no pointer and no focus of its own. So the tooltip listens to its row
 * (`mc-link-row`): it shows while the pointer is over the step, and while the link has the
 * keyboard's focus, and Escape hides it. A row stays one link and one tab stop. The link names it
 * with `RowLink`'s `describedBy`, so a screen reader reads it after the link.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ReviewStep, type ReviewStepIndex } from "./ReviewStep";

/** Whether the point is in the box. */
const isIn = (box: DOMRect, x: number, y: number) =>
  x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;

export function StepTip({
  step,
  id,
  children: text,
}: {
  step: ReviewStepIndex;
  /** The tooltip's id, for the link's `describedBy`. */
  id: string;
  children: string;
}) {
  const [shown, setShown] = useState(false);
  const place = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);

  // As the row is drawn, not after: a focus that comes at once would find nobody listening.
  useLayoutEffect(() => {
    const row = place.current?.closest<HTMLElement>(".mc-link-row");
    if (!row) return;
    const stop = new AbortController();
    const { signal } = stop;
    let over = false;
    let focused = false;
    const hover = (now: boolean) => {
      // Only as it comes and goes: once hidden with Escape it stays so until then.
      if (now === over) return;
      over = now;
      setShown(over || focused);
    };
    const focus = (now: boolean) => {
      focused = now;
      setShown(over || focused);
    };
    row.addEventListener(
      "pointermove",
      ({ clientX, clientY }) => {
        const box = place.current?.getBoundingClientRect();
        hover(box !== undefined && isIn(box, clientX, clientY));
      },
      { signal },
    );
    row.addEventListener("pointerleave", () => hover(false), { signal });
    row.addEventListener(
      "focusin",
      ({ target }) => focus((target as Element).matches(".mc-row-link:focus-visible")),
      { signal },
    );
    row.addEventListener("focusout", () => focus(false), { signal });
    return () => stop.abort();
  }, []);

  useEffect(() => {
    if (!shown) return;
    const hide = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShown(false);
    };
    document.addEventListener("keydown", hide);
    return () => document.removeEventListener("keydown", hide);
  }, [shown]);

  // Centred under the step, and moved in where that is out of the list.
  useLayoutEffect(() => {
    const box = tip.current;
    const list = box?.closest(".mc-list")?.getBoundingClientRect();
    if (!shown || !box || !list) return;
    box.style.translate = "";
    const { left, right } = box.getBoundingClientRect();
    const by = Math.max(list.left - left, Math.min(0, list.right - right));
    if (by !== 0) box.style.translate = `calc(-50% + ${by}px)`;
  }, [shown]);

  return (
    <span className="mc-step-place" ref={place}>
      <ReviewStep step={step} />
      <span className="mc-step-tip" role="tooltip" id={id} ref={tip} hidden={!shown}>
        {text}
      </span>
    </span>
  );
}
