import { Circle, CircleCheck, CircleDot, Star } from "lucide-react";
import {
  memo,
  type Ref,
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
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
import { useRowLayout } from "./useRowLayout";
import "../../components/list.css";

type Problem = Schemas["ProblemSummary"];

/** Rows drawn past each edge of the view, so that scrolling shows no gap. */
const OVERSCAN = 5;

/**
 * The Topic column: a fact, and the one column that leaves (components/list.css), as the list is by
 * topic and its rows repeat it. It only does at a large text: else the name has room down to the
 * two-line form.
 */
const TOPIC = "mc-list-fact mc-list-leaves-4";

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
      <td className="mc-list-state">
        <StatusDot status={DOT[problem.status]} />
      </td>
      <td className="mc-list-name">
        <Link className="mc-title" to={problemPath(slug, setId)}>
          {problem.title}
        </Link>
        {open && <OpenMark />}
      </td>
      <td className={`mc-topics ${TOPIC}`} title={topics} aria-label={topics}>
        {named.map((topic) => (
          <span key={topic} className="mc-tag mc-topic-tag">
            {topic}
          </span>
        ))}
      </td>
      <td className="mc-list-fact">
        <span className={`mc-tag mc-tag-${problem.difficulty}`}>
          {DIFFICULTIES[problem.difficulty]}
        </span>
      </td>
      <td className="mc-list-end">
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

/** One cell, as a column can leave: a cell over five would then draw a fifth, empty one. */
function Spacer({ height }: { height: number }) {
  if (height <= 0) return null;
  return (
    // biome-ignore lint/a11y/noAriaHiddenOnFocusable: an empty cell has nothing to focus.
    <tr className="mc-list-spacer" aria-hidden="true">
      <td style={{ height }} />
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
 * Only the rows in view are in the page, so a thousand problems cost what twenty do. A row is as
 * high as its name needs (C1); `useRowLayout` measures the rows drawn, which is what places them.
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

  const slugs = useMemo(() => problems.map((problem) => problem.slug), [problems]);
  const layout = useRowLayout(box, slugs, rowHeight, scrollTop, setScrollTop);
  const { at, top, total } = layout.current;
  // A shorter list than the one that was scrolled is drawn at its end.
  const from = Math.max(0, Math.min(scrollTop, total - windowHeight));
  const start = Math.max(0, at(from) - OVERSCAN);
  const end = Math.min(problems.length, at(from + windowHeight) + 1 + OVERSCAN);

  useImperativeHandle(
    ref,
    () => ({
      focusRow(position) {
        const view = box.current;
        if (!view || position < 0 || position >= problems.length) return;
        // The header stays on top of the view in columns, and is out of sight in two lines.
        const head = view.querySelector("thead")?.offsetHeight ?? 0;
        // Rows not drawn before are measured as they are, which can move the one asked for.
        for (let tries = 0; tries < 3; tries += 1) {
          const { top } = layout.current;
          const below = top(position + 1) + (head > 1 ? head : 0) - view.clientHeight;
          const to = Math.min(top(position), Math.max(view.scrollTop, below));
          if (tries > 0 && Math.abs(to - view.scrollTop) < 1) break;
          view.scrollTop = to;
          flushSync(() => setScrollTop(to));
        }
        view
          .querySelector<HTMLElement>(`[data-position="${position}"] a`)
          ?.focus({ preventScroll: true });
      },
      openRow: onOpen,
    }),
    [problems.length, layout, onOpen],
  );

  return (
    <div
      className="mc-list mc-table-view"
      ref={box}
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
    >
      <table className="mc-list-table mc-table" aria-rowcount={problems.length + 1}>
        <thead>
          <tr aria-rowindex={1}>
            <th className="mc-col-status">
              <span className="mc-sr-only">Status</span>
            </th>
            <th>Problem</th>
            <th className={`mc-col-topic ${TOPIC}`}>Topic</th>
            <th className="mc-col-difficulty">Difficulty</th>
            <th className="mc-col-star">
              <span className="mc-sr-only">Starred</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <Spacer height={top(start)} />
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
          <Spacer height={total - top(end)} />
        </tbody>
      </table>
    </div>
  );
}
