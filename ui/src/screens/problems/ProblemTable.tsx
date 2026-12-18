import { Circle, CircleCheck, CircleDot, Star } from "lucide-react";
import {
  memo,
  type Ref,
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { flushSync } from "react-dom";
import { Link, useNavigate } from "react-router";
import { PROBLEMS } from "../../addresses";
import type { Schemas } from "../../api/client";
import { ActionPill } from "../../components/ActionPill";
import { StatusDot } from "../../components/StatusDot";
import { useTheme } from "../../theme/ThemeProvider";
import { DIFFICULTIES, type Status } from "./filters";
import { type Origin, originQuery } from "./origin";

type Problem = Schemas["ProblemSummary"];

/** Rows drawn past each edge of the view, so that scrolling shows no gap. */
const OVERSCAN = 5;
/** The table's columns. */
const COLUMNS = 5;

/** The icons of a problem's status, for the screens that have not moved to the status dot. */
export const STATUS_ICONS = {
  solved: CircleCheck,
  attempted: CircleDot,
  todo: Circle,
} satisfies Record<Status, unknown>;

/**
 * A problem's address. A string adds the picked set, empty included as `?set=`; an `Origin` adds
 * where it was opened from.
 */
export const problemPath = (slug: string, where?: string | Origin) => {
  const path = `${PROBLEMS}/${encodeURIComponent(slug)}`;
  if (where === undefined) return path;
  return typeof where === "string"
    ? `${path}?set=${encodeURIComponent(where)}`
    : `${path}?${originQuery(where)}`;
};

export function formatRuntime(ns: number | null): string {
  if (ns === null) return "–";
  if (ns < 1e6) return `${Math.round(ns / 1e3)} µs`;
  if (ns < 1e9) return `${(ns / 1e6).toFixed(ns < 1e7 ? 1 : 0)} ms`;
  return `${(ns / 1e9).toFixed(2)} s`;
}

const onResize = (listener: () => void) => {
  window.addEventListener("resize", listener);
  return () => window.removeEventListener("resize", listener);
};

/** A problem's status as the redesign's dot: solved is done, attempted is in progress. */
const DOT = { solved: "done", attempted: "progress", todo: "todo" } as const;

interface RowProps {
  readonly problem: Problem;
  /** The picked set of the list it is opened from; empty is All problems. */
  readonly setId: string;
  readonly position: number;
  /** Its number among the table's lines, from 1 for the header. */
  readonly line: number;
  readonly onStar: (problem: Problem) => void;
  readonly onOpen: (slug: string) => void;
  /** The problem left half done (B2): its row is tinted, with the Open mark after its title. */
  readonly open: boolean;
}

const Row = memo(function Row({ problem, setId, position, line, onStar, onOpen, open }: RowProps) {
  const { slug } = problem;
  // Not even in a tooltip or for a screen reader: the line above the list says why it is empty.
  const named = problem.topics_hidden ? [] : problem.topics;
  const topics = named.join(", ") || undefined;
  return (
    <tr
      className={open ? "mc-row mc-row-open" : "mc-row"}
      data-position={position}
      aria-rowindex={line}
      onClick={(event) => {
        // The link and the buttons do their own thing.
        if (!(event.target as Element).closest("a, button")) onOpen(slug);
      }}
    >
      <td className="mc-col-status">
        <StatusDot status={DOT[problem.status]} />
      </td>
      <td title={problem.title}>
        <Link className="mc-title" to={problemPath(slug, setId)}>
          {problem.title}
        </Link>
        {open && <OpenMark />}
      </td>
      <td className="mc-topics" title={topics} aria-label={topics}>
        {named.map((topic) => (
          <span key={topic} className="mc-tag mc-topic-tag">
            {topic}
          </span>
        ))}
      </td>
      <td className="mc-col-difficulty">
        <span className={`mc-tag mc-tag-${problem.difficulty}`}>
          {DIFFICULTIES[problem.difficulty]}
        </span>
      </td>
      <td className="mc-col-star">
        <button
          type="button"
          className="mc-star"
          aria-pressed={problem.starred}
          aria-label={`Star ${problem.title}`}
          onClick={() => onStar(problem)}
        >
          <Star aria-hidden="true" />
        </button>
      </td>
    </tr>
  );
});

/** The mark on the row of the problem left half done (docs/architecture/ui.md, "Problems"). */
function OpenMark() {
  return <ActionPill title="Left half done: open it to go on">Open</ActionPill>;
}

function Spacer({ height, columns }: { height: number; columns: number }) {
  if (height <= 0) return null;
  return (
    // biome-ignore lint/a11y/noAriaHiddenOnFocusable: an empty cell has nothing to focus.
    <tr aria-hidden="true">
      <td className="mc-spacer" colSpan={columns} style={{ height }} />
    </tr>
  );
}

export interface TableHandle {
  /** Scrolls the row into view and puts the focus on its title. */
  readonly focusRow: (position: number) => void;
  /** Opens the problem, as a click on its row does. */
  readonly openRow: (slug: string) => void;
}

/**
 * Only the rows in view are in the page, so a thousand problems cost what twenty do. Every row has
 * the theme's list height, which is what places them.
 */
export function ProblemTable({
  problems,
  setId,
  scrollKey,
  restoreScroll = 0,
  onScrollTop,
  onStar,
  openSlug,
  ref,
}: {
  problems: readonly Problem[];
  /** The picked set of the list, added to the address of a problem it opens. */
  setId: string;
  /** A new value scrolls back to the top. */
  scrollKey: unknown;
  /** Where the list was left, when it is opened again by Problems in the sidebar or by Back. */
  restoreScroll?: number;
  /** Each position, so that the list can be found again where it was left. */
  onScrollTop?: (scrollTop: number) => void;
  onStar: (problem: Problem) => void;
  /** The problem left half done, whose row has the Open mark. */
  openSlug?: string | undefined;
  ref: Ref<TableHandle>;
}) {
  const navigate = useNavigate();
  const rowHeight = Number(useTheme().theme.ui.row?.list);
  // The view is never taller than the window, so there is nothing to measure.
  const windowHeight = useSyncExternalStore(onResize, () => window.innerHeight);
  const box = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(restoreScroll);
  const onOpen = useCallback(
    (slug: string) => void navigate(problemPath(slug, setId)),
    [navigate, setId],
  );

  const [key, setKey] = useState(scrollKey);
  if (key !== scrollKey) {
    setKey(scrollKey);
    setScrollTop(0);
  }
  const left = useRef(onScrollTop);
  left.current = onScrollTop;
  // Every position is reported, so that Problems can return to the list where it was left.
  useLayoutEffect(() => void left.current?.(scrollTop), [scrollTop]);
  // The first draw is where the list was left; a new filter has just set this to the top.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `scrollKey` is what asks for it.
  useLayoutEffect(() => {
    if (box.current) box.current.scrollTop = scrollTop;
  }, [scrollKey]);

  const visible = Math.ceil(windowHeight / rowHeight) + 2 * OVERSCAN;
  const start = Math.max(
    0,
    Math.min(Math.floor(scrollTop / rowHeight) - OVERSCAN, problems.length - visible),
  );
  const end = Math.min(problems.length, start + visible);

  useImperativeHandle(
    ref,
    () => ({
      focusRow(position) {
        const view = box.current;
        if (!view || position < 0 || position >= problems.length) return;
        // The header stays on top of the view and is one row high.
        const below = (position + 2) * rowHeight - view.clientHeight;
        const top = Math.min(position * rowHeight, Math.max(view.scrollTop, below));
        view.scrollTop = top;
        flushSync(() => setScrollTop(top));
        view
          .querySelector<HTMLElement>(`[data-position="${position}"] a`)
          ?.focus({ preventScroll: true });
      },
      openRow: onOpen,
    }),
    [problems.length, rowHeight, onOpen],
  );

  return (
    <div
      className="mc-table-view"
      ref={box}
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
    >
      <table className="mc-table" aria-rowcount={problems.length + 1}>
        <thead>
          <tr aria-rowindex={1}>
            <th className="mc-col-status">
              <span className="mc-sr-only">Status</span>
            </th>
            <th>Problem</th>
            <th className="mc-col-topic">Topic</th>
            <th className="mc-col-difficulty">Difficulty</th>
            <th className="mc-col-star">
              <span className="mc-sr-only">Starred</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <Spacer height={start * rowHeight} columns={COLUMNS} />
          {problems.slice(start, end).map((problem, i) => (
            <Row
              key={problem.slug}
              problem={problem}
              setId={setId}
              position={start + i}
              line={start + i + 2}
              onStar={onStar}
              onOpen={onOpen}
              open={problem.slug === openSlug}
            />
          ))}
          <Spacer height={(problems.length - end) * rowHeight} columns={COLUMNS} />
        </tbody>
      </table>
    </div>
  );
}
