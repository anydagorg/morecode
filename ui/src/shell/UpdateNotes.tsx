/*
 * What a release changes, in a popover beside the update's card or button (docs/architecture/
 * updates.md, "The UI"): "What's new in X", when it was released and its size, its notes as
 * Markdown, and a link to its page. Hover or focus on the card or the button shows it, and so does
 * a click on What's new; Escape, or leaving both, closes it.
 *
 * It is in the card's own element, after what the card has, so it is in the tab order after the
 * card's buttons and hovering it is hovering the card. It is `position: fixed`, placed from where
 * the card is, as the sidebar clips what overflows it.
 */
import {
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Markdown } from "../screens/workspace/Markdown";
import type { UpdateRelease } from "./desktop";
import { megabytes, releasedOn } from "./updates";

/** How long the pointer may be off the card and the popover before it closes: their gap. */
export const LEAVE_MS = 200;

/** Where the popover goes: over the card's head, beside the rail's button, below the bar's. */
export type Placement = "over" | "beside" | "below";

/** The edge kept free between the popover and the window. */
const EDGE = 8;

type Spot = Readonly<Partial<Record<"top" | "bottom" | "left" | "right" | "maxHeight", number>>>;

function spotFor(anchor: DOMRect, placement: Placement): Spot {
  const width = window.innerWidth;
  const height = window.innerHeight;
  switch (placement) {
    case "over":
      return {
        left: Math.max(EDGE, anchor.left + 4),
        bottom: Math.max(EDGE, height - anchor.bottom - 4),
        maxHeight: Math.max(0, anchor.bottom + 4 - EDGE),
      };
    case "beside":
      return {
        left: anchor.right + EDGE,
        bottom: Math.max(EDGE, height - anchor.bottom),
        maxHeight: Math.max(0, anchor.bottom - EDGE),
      };
    case "below":
      return {
        top: anchor.bottom + 6,
        right: Math.max(EDGE, width - anchor.right),
        maxHeight: Math.max(0, height - anchor.bottom - 6 - EDGE),
      };
  }
}

/**
 * Whether the popover shows, and the handlers that decide it, for the element that holds the card
 * and the popover. `opener` is what Escape gives the focus back to from inside the popover.
 */
export function useNotes() {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const leaving = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const popover = useRef<HTMLElement | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => () => clearTimeout(leaving.current), []);
  // A new visit after the popover was dismissed shows it again; What's new's press ends with it.
  useEffect(() => {
    if (!hovered && !focused) {
      setDismissed(false);
      setPressed(false);
    }
  }, [hovered, focused]);

  const open = !dismissed && (hovered || focused || pressed);

  const holder = {
    onMouseEnter: () => {
      clearTimeout(leaving.current);
      setHovered(true);
    },
    onMouseLeave: () => {
      clearTimeout(leaving.current);
      leaving.current = setTimeout(() => setHovered(false), LEAVE_MS);
    },
    onFocus: (event: FocusEvent<HTMLElement>) => {
      const target = event.target;
      // What Escape gives the focus back to: the last of the card's own elements to have it.
      if (target instanceof HTMLElement && !popover.current?.contains(target)) {
        opener.current = target;
      }
      setFocused(true);
    },
    onBlur: (event: FocusEvent<HTMLElement>) => {
      const to = event.relatedTarget;
      if (!(to instanceof Node && event.currentTarget.contains(to))) setFocused(false);
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== "Escape" || !open) return;
      event.stopPropagation();
      const target = event.target;
      if (target instanceof Node && popover.current?.contains(target)) opener.current?.focus();
      setDismissed(true);
    },
  };

  /** What's new: shows the popover on its own, as on a touch screen, and after an Escape. */
  const show = useCallback(() => {
    setDismissed(false);
    setPressed(true);
  }, []);

  return { open, holder, show, popover };
}

export function UpdateNotes({
  release,
  id,
  anchor,
  placement,
  popover,
}: {
  release: UpdateRelease;
  id: string;
  anchor: RefObject<HTMLElement | null>;
  placement: Placement;
  popover: RefObject<HTMLElement | null>;
}) {
  const heading = useId();
  const [spot, setSpot] = useState<Spot>({});

  useLayoutEffect(() => {
    const place = () => {
      const at = anchor.current;
      if (at) setSpot(spotFor(at.getBoundingClientRect(), placement));
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchor, placement]);

  const released = releasedOn(release.publishedAt);
  const facts = [
    released && `Released ${released}`,
    release.size !== null && megabytes(release.size),
  ].filter(Boolean);
  return (
    <section
      ref={popover}
      id={id}
      className="mc-update-notes"
      data-placement={placement}
      aria-labelledby={heading}
      style={spot}
    >
      <h2 id={heading} className="mc-update-notes-title">
        What's new in {release.version}
      </h2>
      {facts.length > 0 && <p className="mc-update-notes-facts">{facts.join(" · ")}</p>}
      <div className="mc-update-notes-body">
        {release.notes.trim() === "" ? (
          <p className="mc-update-notes-none">This release has no notes.</p>
        ) : (
          <Markdown text={release.notes} />
        )}
      </div>
      <a className="mc-update-notes-page" href={release.page} target="_blank" rel="noreferrer">
        All the notes on the release page
      </a>
    </section>
  );
}
