import { Circle, CircleCheck, CircleDot, Star } from "lucide-react";
import {
  memo,
  type Ref,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { flushSync } from "react-dom";
import { Link, useNavigate } from "react-router";
import type { Schemas } from "../../api/client";
import { useTheme } from "../../theme/ThemeProvider";
import { DIFFICULTIES, STATUSES, type Status } from "./filters";

type Problem = Schemas["ProblemSummary"];

/** Rows drawn past each edge of the view, so that scrolling shows no gap. */
const OVERSCAN = 5;
const COLUMNS = 6;

export const STATUS_ICONS = {
  solved: CircleCheck,
  attempted: CircleDot,
  todo: Circle,
} satisfies Record<Status, unknown>;

export const workspacePath = (slug: string) => `/workspace/${encodeURIComponent(slug)}`;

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

interface RowProps {
  readonly problem: Problem;
  readonly position: number;
  readonly onStar: (problem: Problem) => void;
  readonly onOpen: (slug: string) => void;
}

const Row = memo(function Row({ problem, position, onStar, onOpen }: RowProps) {
  const StatusIcon = STATUS_ICONS[problem.status];
  const topics = problem.topics.join(", ");
  return (
    <tr
      className="mc-row"
      data-position={position}
      aria-rowindex={position + 2}
      onClick={(event) => {
        // The link and the star do their own thing.
        if (!(event.target as Element).closest("a, button")) onOpen(problem.slug);
      }}
    >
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
      <td className={`mc-status-${problem.status}`} title={STATUSES[problem.status]}>
        <StatusIcon aria-hidden="true" />
        <span className="mc-sr-only">{STATUSES[problem.status]}</span>
      </td>
      <td title={problem.title}>
        <Link className="mc-title" to={workspacePath(problem.slug)}>
          {problem.title}
        </Link>
      </td>
      <td className={`mc-difficulty-${problem.difficulty}`}>{DIFFICULTIES[problem.difficulty]}</td>
      <td className="mc-topics" title={topics}>
        {topics}
      </td>
      <td className="mc-runtime">{formatRuntime(problem.best_runtime_ns)}</td>
    </tr>
  );
});

function Spacer({ height }: { height: number }) {
  if (height <= 0) return null;
  return (
    // biome-ignore lint/a11y/noAriaHiddenOnFocusable: an empty cell has nothing to focus.
    <tr aria-hidden="true">
      <td className="mc-spacer" colSpan={COLUMNS} style={{ height }} />
    </tr>
  );
}

export interface TableHandle {
  /** Scrolls the row into view and puts the focus on its title. */
  readonly focusRow: (position: number) => void;
}

/**
 * Only the rows in view are in the page, so a thousand problems cost what twenty do. Every row has
 * the theme's list height, which is what places them.
 */
export function ProblemTable({
  problems,
  scrollKey,
  onStar,
  ref,
}: {
  problems: readonly Problem[];
  /** A new value scrolls back to the top. */
  scrollKey: unknown;
  onStar: (problem: Problem) => void;
  ref: Ref<TableHandle>;
}) {
  const navigate = useNavigate();
  const rowHeight = Number(useTheme().theme.ui.row?.list);
  // The view is never taller than the window, so there is nothing to measure.
  const windowHeight = useSyncExternalStore(onResize, () => window.innerHeight);
  const box = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [onOpen] = useState(() => (slug: string) => void navigate(workspacePath(slug)));

  const [key, setKey] = useState(scrollKey);
  if (key !== scrollKey) {
    setKey(scrollKey);
    setScrollTop(0);
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: `scrollKey` is what asks for it.
  useLayoutEffect(() => {
    if (box.current) box.current.scrollTop = 0;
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
        if (!view) return;
        // The header stays on top of the view and is one row high.
        const above = position * rowHeight;
        const below = above + 2 * rowHeight - view.clientHeight;
        const top = Math.min(above, Math.max(view.scrollTop, below));
        view.scrollTop = top;
        flushSync(() => setScrollTop(top));
        view
          .querySelector<HTMLElement>(`[data-position="${position}"] a`)
          ?.focus({ preventScroll: true });
      },
    }),
    [rowHeight],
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
            <th className="mc-col-star">
              <span className="mc-sr-only">Starred</span>
            </th>
            <th className="mc-col-status">
              <span className="mc-sr-only">Status</span>
            </th>
            <th>Problem</th>
            <th className="mc-col-difficulty">Difficulty</th>
            <th className="mc-col-topic">Topic</th>
            <th className="mc-col-runtime">Your best</th>
          </tr>
        </thead>
        <tbody>
          <Spacer height={start * rowHeight} />
          {problems.slice(start, end).map((problem, i) => (
            <Row
              key={problem.slug}
              problem={problem}
              position={start + i}
              onStar={onStar}
              onOpen={onOpen}
            />
          ))}
          <Spacer height={(problems.length - end) * rowHeight} />
        </tbody>
      </table>
    </div>
  );
}
