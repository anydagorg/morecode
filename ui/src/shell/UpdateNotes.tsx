/*
 * The update button's popover (docs/architecture/updates.md, "The UI"): what the update is doing,
 * what a click does, the version, and what the release changes, with a link to its page.
 *
 * It is a native popover (`popover="manual"`), so the browser draws it in its top layer: neither the
 * sidebar, which clips what overflows it, nor the page beside it can cut it. It is still in the
 * button's own element, so it is next in the tab order and hovering it is hovering the button.
 */
import {
  type FocusEvent,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Markdown } from "../screens/workspace/Markdown";
import { megabytes, noteTitle, progressOf, releasedOn, type Seen } from "./updates";

/** How long the pointer rests on the button before it opens: passing over it opens nothing. */
export const OPEN_MS = 300;
/** How long the pointer may be off the button and the popover before it closes: their gap. */
export const LEAVE_MS = 150;

/** Where it goes: over the button in the sidebar (beside it in the rail), or below it in the bar. */
export type Placement = "over" | "below";

/** The sidebar is a rail of icons up to this width (Sidebar.css). */
const RAIL = 900;
/** The edge kept free between the popover and the window, and the gap to the button. */
const EDGE = 8;

type Spot = Readonly<Partial<Record<"top" | "bottom" | "left" | "right", number>>> & {
  /** The height there is for it. */
  readonly room: number;
};

function spotFor(anchor: DOMRect, placement: Placement, width: number): Spot {
  const { innerWidth, innerHeight } = window;
  if (placement === "below") {
    const top = anchor.bottom + EDGE;
    return {
      top,
      right: Math.max(EDGE, innerWidth - anchor.right),
      room: innerHeight - top - EDGE,
    };
  }
  if (innerWidth <= RAIL) {
    const bottom = Math.max(EDGE, innerHeight - anchor.bottom);
    return { left: anchor.right + EDGE, bottom, room: innerHeight - bottom - EDGE };
  }
  const centred = anchor.left + anchor.width / 2 - width / 2;
  return {
    left: Math.max(EDGE, Math.min(centred, innerWidth - width - EDGE)),
    bottom: innerHeight - anchor.top + EDGE,
    room: anchor.top - 2 * EDGE,
  };
}

/**
 * Whether the popover shows, and the handlers that decide it, for the element that holds the button
 * and the popover. It shows while the pointer is on either, while the keyboard's focus is, and while
 * there is something to say (`saying`). The focus that a click leaves behind does not count: it
 * would hold the popover open after the pointer has gone.
 */
export function useNotes(saying: string | null, button: RefObject<HTMLElement | null>) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const popover = useRef<HTMLElement | null>(null);

  const hover = useCallback((on: boolean, after: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setHovered(on), after);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Another window (the system's password dialog, a browser) gets no leave or blur sent to us.
  useEffect(() => {
    const away = () => {
      clearTimeout(timer.current);
      setHovered(false);
      setFocused(false);
    };
    window.addEventListener("blur", away);
    return () => window.removeEventListener("blur", away);
  }, []);

  // A new visit after it was dismissed shows it again, and so does something new to say.
  useEffect(() => {
    if (!hovered && !focused) setDismissed(false);
  }, [hovered, focused]);
  useEffect(() => {
    if (saying !== null) setDismissed(false);
  }, [saying]);

  const open = !dismissed && (hovered || focused || saying !== null);
  const dismiss = useCallback(() => {
    clearTimeout(timer.current);
    setDismissed(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (popover.current?.contains(document.activeElement)) button.current?.focus();
      dismiss();
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [open, dismiss, button]);

  const holder = {
    onMouseEnter: () => hover(true, OPEN_MS),
    onMouseLeave: () => hover(false, LEAVE_MS),
    onFocus: (event: FocusEvent<HTMLElement>) => {
      if (event.target.matches(":focus-visible")) setFocused(true);
    },
    onBlur: (event: FocusEvent<HTMLElement>) => {
      const to = event.relatedTarget;
      if (!(to instanceof Node && event.currentTarget.contains(to))) setFocused(false);
    },
  };

  // Said to nobody who asked: in short, as the release's notes would cover the page.
  const brief = !hovered && !focused;
  return { open, brief, holder, popover, dismiss };
}

export function UpdateNotes({
  state,
  note,
  brief,
  anchor,
  placement,
  popover,
}: {
  state: Seen;
  /** Why a restart was refused. */
  note: string | null;
  /** Without the release's notes: only what there is to say. */
  brief: boolean;
  anchor: RefObject<HTMLElement | null>;
  placement: Placement;
  popover: RefObject<HTMLElement | null>;
}) {
  const [spot, setSpot] = useState<Spot>({ room: 0 });

  useLayoutEffect(() => {
    const own = popover.current;
    // Set here, as an element with the attribute and no `showPopover` (jsdom) stays hidden.
    if (own?.showPopover) {
      own.popover = "manual";
      own.showPopover();
    }
    const place = () => {
      const at = anchor.current;
      const box = popover.current;
      if (at && box) setSpot(spotFor(at.getBoundingClientRect(), placement, box.offsetWidth));
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [anchor, popover, placement]);

  const { room, ...place } = spot;
  const released = releasedOn(state.publishedAt);
  const facts =
    state.kind === "downloading"
      ? [state.version, progressOf(state)]
      : [state.version, released, state.size !== null && megabytes(state.size)].filter(Boolean);
  const byHand = state.kind === "error" ? state.releasePage : undefined;
  const wrong = state.kind === "error" ? state.message : note;
  return (
    <section
      ref={popover}
      className="mc-update-notes"
      data-placement={placement}
      aria-label={`What's new in ${state.version}`}
      style={{ ...place, maxHeight: `min(calc(420px * var(--mc-text-scale)), ${room}px)` }}
    >
      <p className="mc-update-notes-title">{noteTitle(state)}</p>
      <p className="mc-update-notes-facts">{facts.join(" · ")}</p>
      {wrong !== null && <p className="mc-update-notes-wrong">{wrong}</p>}
      {!brief && (
        <div className="mc-update-notes-body">
          {state.notes.trim() === "" ? (
            <p className="mc-update-notes-none">This release has no notes.</p>
          ) : (
            <Markdown text={state.notes} />
          )}
        </div>
      )}
      <a
        className="mc-update-notes-page"
        href={byHand ?? state.page}
        target="_blank"
        rel="noreferrer"
      >
        {byHand === undefined ? "See the release on GitHub" : "Install it by hand from GitHub"}
      </a>
    </section>
  );
}
