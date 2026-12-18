import {
  ChevronDown,
  ChevronUp,
  Circle,
  CircleCheck,
  CircleDot,
  GripVertical,
  ListPlus,
  Star,
} from "lucide-react";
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
import { useTheme } from "../../theme/ThemeProvider";
import { TopicIcon } from "../../topics/TopicIcon";
import { OpenMark } from "../practice/OpenMark";
import { DIFFICULTIES, STATUSES, type Status } from "./filters";
import { type Origin, originQuery } from "./origin";

type Problem = Schemas["ProblemSummary"];
type Section = Schemas["SetSection"];

/** When each problem comes back, by slug: the words, and whether its day has come. */
export type ComingBack = Map<string, { readonly label: string; readonly soon: boolean }>;

/** Rows drawn past each edge of the view, so that scrolling shows no gap. */
const OVERSCAN = 5;
/** The columns every table has; a list of yours has one more, to reorder it. */
const COLUMNS = 7;
/** What a dragged row carries, so that nothing else can be dropped on one. */
const DRAGGED = "application/x-morecode-problem";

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

interface RowProps {
  readonly problem: Problem;
  /** The picked set of the list it is opened from; empty is All problems. */
  readonly setId: string;
  readonly position: number;
  /** Its number among the table's lines, from 1 for the header. */
  readonly line: number;
  readonly onStar: (problem: Problem) => void;
  readonly onOpen: (slug: string) => void;
  readonly onLists: (problem: Problem, anchor: HTMLElement) => void;
  /** Moves a row to where another one is; without it the rows stay where they are. */
  readonly onMove: ((slug: string, to: string) => void) | undefined;
  /** The problems shown above and below, which a move up or down goes to. */
  readonly above: string | undefined;
  readonly below: string | undefined;
  /** Where the row being dragged would land, if it were dropped on this one. */
  readonly drop: "above" | "below" | undefined;
  readonly onDrag: (event: "start" | "over" | "end", slug: string) => void;
  /** When it comes back, shown in the place of its best runtime. */
  readonly comingBack: { readonly label: string; readonly soon: boolean } | undefined;
  /** Practice's open problem: its row has the Open mark. */
  readonly open: boolean;
}

const Row = memo(function Row({
  problem,
  setId,
  position,
  line,
  onStar,
  onOpen,
  onLists,
  onMove,
  above,
  below,
  drop,
  onDrag,
  comingBack,
  open,
}: RowProps) {
  const { slug, title } = problem;
  const move = (to: string | undefined) => {
    if (to !== undefined) onMove?.(slug, to);
  };
  const StatusIcon = STATUS_ICONS[problem.status];
  // Not even in a tooltip or for a screen reader: the line above the list says why it is empty.
  const named = problem.topics_hidden ? [] : problem.topics;
  const topics = named.join(", ") || undefined;
  return (
    <tr
      className={drop ? `mc-row mc-drop-${drop}` : "mc-row"}
      data-position={position}
      aria-rowindex={line}
      onClick={(event) => {
        // The link and the buttons do their own thing.
        if (!(event.target as Element).closest("a, button")) onOpen(slug);
      }}
      draggable={onMove !== undefined}
      onDragStart={(event) => {
        if (!onMove) return;
        event.dataTransfer.setData(DRAGGED, slug);
        event.dataTransfer.effectAllowed = "move";
        onDrag("start", slug);
      }}
      onDragOver={(event) => {
        if (!onMove || !event.dataTransfer.types.includes(DRAGGED)) return;
        event.preventDefault();
        onDrag("over", slug);
      }}
      onDrop={(event) => {
        if (!onMove || !event.dataTransfer.types.includes(DRAGGED)) return;
        event.preventDefault();
        const dragged = event.dataTransfer.getData(DRAGGED);
        if (dragged && dragged !== slug) onMove(dragged, slug);
        onDrag("end", slug);
      }}
      onDragEnd={() => onDrag("end", slug)}
      onKeyDown={(event) => {
        if (!onMove || !event.altKey) return;
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        event.preventDefault();
        move(event.key === "ArrowUp" ? above : below);
      }}
    >
      {onMove && (
        <td className="mc-col-move">
          <GripVertical className="mc-grip" aria-hidden="true" />
          <button
            type="button"
            className="mc-icon-button"
            aria-label={`Move ${title} up`}
            aria-keyshortcuts="Alt+ArrowUp"
            title="Move up (Alt+Up)"
            // Not `disabled`: the focus stays on it when the row reaches the top.
            aria-disabled={above === undefined}
            onClick={() => move(above)}
          >
            <ChevronUp aria-hidden="true" />
          </button>
          <button
            type="button"
            className="mc-icon-button"
            aria-label={`Move ${title} down`}
            aria-keyshortcuts="Alt+ArrowDown"
            title="Move down (Alt+Down)"
            aria-disabled={below === undefined}
            onClick={() => move(below)}
          >
            <ChevronDown aria-hidden="true" />
          </button>
        </td>
      )}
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
        {/* A dragged link would carry its address, not the row. */}
        <Link className="mc-title" to={problemPath(slug, setId)} draggable={onMove === undefined}>
          {problem.title}
        </Link>
        {open && <OpenMark />}
      </td>
      <td className={`mc-difficulty-${problem.difficulty}`}>{DIFFICULTIES[problem.difficulty]}</td>
      <td className="mc-topics" title={topics} aria-label={topics}>
        {named.map((topic) => (
          <span key={topic} className="mc-topic-tag">
            <TopicIcon topic={topic} size={15} />
            <span>{topic}</span>
          </span>
        ))}
      </td>
      {comingBack ? (
        <td className={comingBack.soon ? "mc-when mc-when-soon" : "mc-when"}>{comingBack.label}</td>
      ) : (
        <td className="mc-runtime">{formatRuntime(problem.best_runtime_ns)}</td>
      )}
      <td className="mc-col-lists">
        <button
          type="button"
          className="mc-icon-button"
          aria-label={`Save ${title} to a problem set`}
          aria-haspopup="dialog"
          title="Save to a problem set"
          onClick={(event) => onLists(problem, event.currentTarget)}
        >
          <ListPlus aria-hidden="true" />
        </button>
      </td>
    </tr>
  );
});

function Spacer({ height, columns }: { height: number; columns: number }) {
  if (height <= 0) return null;
  return (
    // biome-ignore lint/a11y/noAriaHiddenOnFocusable: an empty cell has nothing to focus.
    <tr aria-hidden="true">
      <td className="mc-spacer" colSpan={columns} style={{ height }} />
    </tr>
  );
}

/** One line of the table: a problem, or the title of the section the next ones are in. */
type Line =
  | { readonly title: string; readonly problem?: undefined }
  | { readonly problem: Problem; readonly position: number };

/** The lines to show, and the line each problem is on. */
function lines(problems: readonly Problem[], sections?: ReadonlyMap<string, Section>) {
  const all: Line[] = [];
  const lineOf: number[] = [];
  let section: Section | undefined;
  for (const [position, problem] of problems.entries()) {
    const next = sections?.get(problem.slug);
    // A section without a problem to show has no title either.
    if (next !== section && next?.title) all.push({ title: next.title });
    section = next;
    lineOf.push(all.length);
    all.push({ problem, position });
  }
  return { all, lineOf };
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
  onLists,
  sections,
  marked,
  onMove,
  comingBack,
  openSlug,
  ref,
}: {
  problems: readonly Problem[];
  /** The picked set of the list, added to the address of a problem it opens. */
  setId: string;
  /** A new value scrolls back to the top. */
  scrollKey: unknown;
  /** Where the list was left, when it is opened again by the Practice tab or by Back. */
  restoreScroll?: number;
  /** Each position, so that the list can be found again where it was left. */
  onScrollTop?: (scrollTop: number) => void;
  onStar: (problem: Problem) => void;
  onLists: (problem: Problem, anchor: HTMLElement) => void;
  /** The section of each problem, by slug, in a set that has them. */
  sections?: ReadonlyMap<string, Section> | undefined;
  /** The title of a section to go to and mark: Practice's topic, when the set has a section for it. */
  marked?: string | undefined;
  /** Given for a list of yours, whose rows can be moved. */
  onMove?: ((slug: string, to: string) => void) | undefined;
  /** Given under "To review": when each problem comes back, in the place of the runtime. */
  comingBack?: ComingBack | undefined;
  /** Practice's open problem, which has the Open mark. */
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

  const { all, lineOf } = useMemo(() => lines(problems, sections), [problems, sections]);
  const columns = onMove ? COLUMNS + 1 : COLUMNS;
  const visible = Math.ceil(windowHeight / rowHeight) + 2 * OVERSCAN;
  const start = Math.max(
    0,
    Math.min(Math.floor(scrollTop / rowHeight) - OVERSCAN, all.length - visible),
  );
  const end = Math.min(all.length, start + visible);

  // The marked section is brought to the top, when it is marked and when the list changes under it;
  // a position that was restored on opening is where it stays.
  const markedLine =
    marked === undefined ? -1 : all.findIndex((line) => !line.problem && line.title === marked);
  const placed = useRef(restoreScroll > 0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `scrollKey` and the mark ask for it.
  useLayoutEffect(() => {
    if (markedLine < 0) return;
    if (placed.current) {
      placed.current = false;
      return;
    }
    const top = markedLine * rowHeight;
    if (box.current) box.current.scrollTop = top;
    setScrollTop(top);
  }, [scrollKey, marked, markedLine >= 0]);

  /** Scrolls so that the problem at `position` is in view; returns where that is. */
  const reveal = useCallback(
    (position: number) => {
      const view = box.current;
      const line = lineOf[position];
      if (!view || line === undefined) return;
      // The header stays on top of the view and is one row high. A section's title comes along
      // with its first problem.
      const first = line > 0 && !all[line - 1]?.problem ? line - 1 : line;
      const below = (line + 2) * rowHeight - view.clientHeight;
      const top = Math.min(first * rowHeight, Math.max(view.scrollTop, below));
      view.scrollTop = top;
      return top;
    },
    [all, lineOf, rowHeight],
  );

  useImperativeHandle(
    ref,
    () => ({
      focusRow(position) {
        const top = reveal(position);
        if (top === undefined) return;
        flushSync(() => setScrollTop(top));
        box.current
          ?.querySelector<HTMLElement>(`[data-position="${position}"] a`)
          ?.focus({ preventScroll: true });
      },
      openRow: onOpen,
    }),
    [reveal, onOpen],
  );

  // A row that was moved stays in view, and with it the focus on its buttons.
  const follow = useRef<string>(undefined);
  const move = useMemo(
    () =>
      onMove &&
      ((slug: string, to: string) => {
        follow.current = slug;
        onMove(slug, to);
      }),
    [onMove],
  );
  useLayoutEffect(() => {
    const slug = follow.current;
    if (slug === undefined) return;
    follow.current = undefined;
    const top = reveal(problems.findIndex((problem) => problem.slug === slug));
    if (top !== undefined) setScrollTop(top);
  }, [problems, reveal]);

  const [drag, setDrag] = useState<{ from: string; over: string }>();
  const [onDrag] = useState(() => (event: "start" | "over" | "end", slug: string) => {
    if (event === "end") setDrag(undefined);
    else if (event === "start") setDrag({ from: slug, over: slug });
    else setDrag((before) => before && { ...before, over: slug });
  });
  const from = drag ? problems.findIndex((problem) => problem.slug === drag.from) : -1;

  return (
    <div
      className="mc-table-view"
      ref={box}
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
    >
      <table className="mc-table" aria-rowcount={all.length + 1}>
        <thead>
          <tr aria-rowindex={1}>
            {onMove && (
              <th className="mc-col-move">
                <span className="mc-sr-only">Move</span>
              </th>
            )}
            <th className="mc-col-star">
              <span className="mc-sr-only">Starred</span>
            </th>
            <th className="mc-col-status">
              <span className="mc-sr-only">Status</span>
            </th>
            <th>Problem</th>
            <th className="mc-col-difficulty">Difficulty</th>
            <th className="mc-col-topic">Topic</th>
            {comingBack ? (
              <th className="mc-col-runtime mc-col-when">Comes back</th>
            ) : (
              <th className="mc-col-runtime">Your best</th>
            )}
            <th className="mc-col-lists">
              <span className="mc-sr-only">Save</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <Spacer height={start * rowHeight} columns={columns} />
          {all.slice(start, end).map((line, i) => {
            const index = start + i + 2;
            if (!line.problem) {
              return (
                <tr
                  key={`section at ${index}`}
                  className="mc-section"
                  aria-rowindex={index}
                  aria-current={marked !== undefined && line.title === marked ? "true" : undefined}
                >
                  <th colSpan={columns} scope="colgroup">
                    {line.title}
                  </th>
                </tr>
              );
            }
            const { problem, position } = line;
            return (
              <Row
                key={problem.slug}
                problem={problem}
                setId={setId}
                position={position}
                line={index}
                onStar={onStar}
                onOpen={onOpen}
                onLists={onLists}
                onMove={move}
                above={move && problems[position - 1]?.slug}
                below={move && problems[position + 1]?.slug}
                drop={
                  drag && drag.over === problem.slug && drag.over !== drag.from
                    ? from < position
                      ? "below"
                      : "above"
                    : undefined
                }
                onDrag={onDrag}
                comingBack={comingBack?.get(problem.slug)}
                open={problem.slug === openSlug}
              />
            );
          })}
          <Spacer height={(all.length - end) * rowHeight} columns={columns} />
        </tbody>
      </table>
    </div>
  );
}
