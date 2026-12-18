import { type CSSProperties, memo, type ReactElement } from "react";
import "./TopicIcon.css";

/*
 * The approved drawings: a 24 × 24 viewBox, stroked at 1.8. Everything is stroked with the text's
 * colour, except the part filled with the accent (`mc-topic-icon-fill`) and the part stroked with
 * it (`mc-topic-icon-line`). A topic no drawing names gets the open frame.
 */

const DRAWINGS: ReadonlyMap<string, ReactElement> = new Map([
  [
    "Big-O",
    <>
      <path d="M3.5 3.5v17h17" />
      <path
        className="mc-topic-icon-line"
        d="M6.5 17.5c4 0 6.2-1.6 8-5.2 1.3-2.6 2.5-4.3 4.5-5.3"
      />
      <circle className="mc-topic-icon-fill" cx="19" cy="7" r="2.1" />
    </>,
  ],
  [
    "Python for interviews",
    <>
      <rect x="2.5" y="4" width="19" height="16" rx="3" />
      <path d="M7 9.3l3 2.7-3 2.7" />
      <path className="mc-topic-icon-line" d="M12.5 15.2h4.5" />
    </>,
  ],
  [
    "Arrays & Hashing",
    <>
      <rect x="2.5" y="13" width="19" height="7.5" rx="2" />
      <path d="M8.8 13v7.5M15.2 13v7.5M12 3.5v6M9.7 7.3 12 9.6l2.3-2.3" />
      <rect className="mc-topic-icon-fill" x="10.2" y="14.9" width="3.6" height="3.7" rx="1" />
    </>,
  ],
  [
    "Two Pointers",
    <>
      <path d="M3 8.5h6M6.5 5.5l3 3-3 3M21 8.5h-6M17.5 5.5l-3 3 3 3" />
      <path d="M3 18.5h18M3 16.5v4M21 16.5v4" />
      <circle className="mc-topic-icon-fill" cx="12" cy="18.5" r="2.3" />
    </>,
  ],
  [
    "Stack",
    <>
      <rect x="4" y="16.5" width="16" height="4.5" rx="1.5" />
      <rect x="4" y="9.8" width="16" height="4.5" rx="1.5" />
      <rect className="mc-topic-icon-fill" x="4" y="2.6" width="16" height="4.8" rx="1.5" />
    </>,
  ],
  [
    "Binary Search",
    <>
      <path d="M3 5h18M3 3v4M21 3v4M12 12h9M12 10v4M21 10v4" />
      <path className="mc-topic-icon-line" d="M12 19h4.5M12 17v4M16.5 17v4" />
    </>,
  ],
  [
    "Sliding Window",
    <>
      <rect x="6.5" y="4.5" width="11" height="15" rx="2.5" />
      <path d="M2.5 9v6M21.5 9v6" />
      <path className="mc-topic-icon-line" d="M10.2 9v6M13.8 9v6" />
    </>,
  ],
  [
    "Linked List",
    <>
      <rect x="1.5" y="8.8" width="6.4" height="6.4" rx="2" />
      <path d="M8 12h7.2M12.6 9.3l2.7 2.7-2.7 2.7" />
      <circle className="mc-topic-icon-fill" cx="19.2" cy="12" r="3.3" />
    </>,
  ],
  [
    "Trees",
    <>
      <path d="M10.5 7 7 11.5M13.5 7l3.5 4.5M5 15.5l-1.2 2.3M7.2 15.5l1.2 2.3" />
      <circle cx="6" cy="13.5" r="2.2" />
      <circle cx="18" cy="13.5" r="2.2" />
      <circle cx="3.3" cy="19.6" r="1.6" />
      <circle cx="8.9" cy="19.6" r="1.6" />
      <circle className="mc-topic-icon-fill" cx="12" cy="4.9" r="2.9" />
    </>,
  ],
  [
    "Tries",
    <>
      <circle cx="4" cy="12" r="2" />
      <path d="M6 12h12.5M10 12c3.5 0 2.5-7 6-7h2.5M10 12c3.5 0 2.5 7 6 7h2.5" />
      <circle className="mc-topic-icon-fill" cx="20" cy="5" r="2" />
      <circle className="mc-topic-icon-fill" cx="20" cy="12" r="2" />
      <circle className="mc-topic-icon-fill" cx="20" cy="19" r="2" />
    </>,
  ],
  [
    "Heap / Priority Queue",
    <>
      <path d="M12 3 21.5 20.5h-19zM5.9 14.5h12.2" />
      <path className="mc-topic-icon-fill" d="M12 3.3 15.4 9.6H8.6z" />
      <path d="M8.6 9.5h6.8" />
    </>,
  ],
  [
    "Backtracking",
    <>
      <path d="M4 21V9.5A4.5 4.5 0 0 1 8.5 5H14" />
      <path d="M19 12h-5.5a3.5 3.5 0 0 0-3.5 3.5V20M7.2 17.5 10 20.3l2.8-2.8" />
      <path className="mc-topic-icon-line" d="M17.2 2.7l4.6 4.6M21.8 2.7l-4.6 4.6" />
    </>,
  ],
  [
    "Intervals",
    <>
      <path d="M3 5.5h9M3 3.5v4M12 3.5v4M12 18.5h9M12 16.5v4M21 16.5v4" />
      <path className="mc-topic-icon-line" d="M7.5 12h9M7.5 10v4M16.5 10v4" />
    </>,
  ],
  [
    "Greedy",
    <>
      <circle cx="4" cy="18" r="1.9" />
      <circle cx="10" cy="16.7" r="3" />
      <circle className="mc-topic-icon-fill" cx="18" cy="15.2" r="4.6" />
      <path d="M18 3v4M15.8 5.2 18 7.4l2.2-2.2" />
    </>,
  ],
  [
    "Advanced Graphs",
    <>
      <path d="M5.5 13.8 10.2 18M13.8 18l4.7-4.2" />
      <path className="mc-topic-icon-line" d="M5.3 10.2 10.4 6M13.6 6l5.1 4.2" />
      <circle cx="4" cy="12" r="2" />
      <circle cx="20" cy="12" r="2" />
      <circle cx="12" cy="19.3" r="2" />
      <circle className="mc-topic-icon-fill" cx="12" cy="4.8" r="2.3" />
    </>,
  ],
  [
    "Graphs",
    <>
      <path d="M7.3 5.8 16.7 5M6 8.2l1.2 8.5M18.4 7l.6 9M9.5 18.5l7.5-.2M7.4 7.5l9.9 9" />
      <circle cx="5.3" cy="6" r="2.1" />
      <circle cx="18.5" cy="4.9" r="2.1" />
      <circle cx="7.5" cy="18.8" r="2.1" />
      <circle className="mc-topic-icon-fill" cx="19" cy="18.2" r="2.6" />
    </>,
  ],
  [
    "1-D Dynamic Programming",
    <>
      <path d="M2.5 21H7v-4.7h4.7v-4.7h4.7V7H21.5" />
      <circle className="mc-topic-icon-fill" cx="19" cy="3.7" r="2.1" />
    </>,
  ],
  [
    "2-D Dynamic Programming",
    <>
      <rect x="3" y="3" width="18" height="18" rx="2.5" />
      <path d="M9 3v18M15 3v18M3 9h18M3 15h18" />
      <rect className="mc-topic-icon-fill" x="16" y="16" width="4" height="4" rx="1" />
    </>,
  ],
  [
    "Bit Manipulation",
    <>
      <path className="mc-topic-icon-line" d="M4.5 7.5 7.5 5v14M4.5 19h6" />
      <rect x="14" y="5" width="6.5" height="14" rx="3.25" />
    </>,
  ],
  [
    "Math & Geometry",
    <>
      <path d="M4 4v16h16z" />
      <path d="M4 15.5h4.5V20" />
      <circle className="mc-topic-icon-fill" cx="12" cy="12" r="2.2" />
    </>,
  ],
]);

/** Any topic without a drawing of its own: the open frame. */
const FRAME: ReactElement = (
  <>
    <path d="M13 4H8a4 4 0 0 0-4 4v8a4 4 0 0 0 4 4h8a4 4 0 0 0 4-4v-5" />
    <circle className="mc-topic-icon-fill" cx="18.5" cy="5.5" r="2.6" />
  </>
);

/** The names a drawing is made for, for a test to hold against the bundled roadmap. */
export const TOPIC_ICON_NAMES: readonly string[] = [...DRAWINGS.keys()];

/** Whether a topic has a drawing; anything else, a user's pack included, gets the open frame. */
export const hasTopicIcon = (topic: string): boolean => DRAWINGS.has(topic);

/** A drawing in the page grows with the app's text, as the name beside it does. */
export const grown = (size: number): CSSProperties => ({
  width: `calc(${size}px * var(--mc-text-scale))`,
  height: `calc(${size}px * var(--mc-text-scale))`,
});

/**
 * A topic's drawing, at the size its place asks for, beside the topic's name. It is decoration:
 * the name says it, so it is hidden from a screen reader and never carries a label.
 */
export const TopicIcon = memo(function TopicIcon({
  topic,
  size = 24,
  x,
  y,
  className,
}: {
  readonly topic: string;
  readonly size?: number;
  /** For a drawing inside another SVG (the roadmap's nodes); left out in the page. */
  readonly x?: number;
  readonly y?: number;
  readonly className?: string;
}) {
  return (
    <svg
      className={className === undefined ? "mc-topic-icon" : `mc-topic-icon ${className}`}
      x={x}
      y={y}
      width={size}
      height={size}
      // Inside another SVG it has that one's scale.
      style={x === undefined ? grown(size) : undefined}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      {DRAWINGS.get(topic) ?? FRAME}
    </svg>
  );
});
