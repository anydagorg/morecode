import { EyeOff, List, Search, Shuffle, Star } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { type Schemas, unwrap } from "../api/client";
import { useApi } from "../api/context";
import { blindSettled, onBlindChange, orderHidden } from "../blind";
import { dayLabel, type Reviews, readReviews } from "../reviews";
import { SandboxNotice } from "../shell/SandboxNotice";
import { SettingsLink } from "../shell/SettingsDialog";
import { listenKeys } from "../shell/shortcuts";
import { EmptyState, ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { listKey, readRoadmap, readView } from "./practice/address";
import type { OpenProblem } from "./practice/OpenProblem";
import { listScroll, rememberPractice } from "./practice/place";
import { RoadmapView } from "./practice/RoadmapView";
import { ViewSwitch } from "./practice/ViewSwitch";
import {
  DIFFICULTIES,
  type Difficulty,
  type Filters,
  index,
  inSet,
  NO_FILTERS,
  STATUSES,
  type StatusFilter,
  search,
  TO_REVIEW,
  toggleDifficulty,
} from "./problems/filters";
import { ListsPopover } from "./problems/ListsPopover";
import { lastOpened } from "./problems/lastOpened";
import {
  type ComingBack,
  ProblemTable,
  problemPath,
  type TableHandle,
} from "./problems/ProblemTable";
import { SetHeader } from "./problems/SetHeader";
import { SetMenu } from "./problems/SetMenu";
import {
  createList,
  deleteList,
  fetchSets,
  removeFromList,
  renameList,
  type SetSummary,
} from "./problems/sets";
import { useSet } from "./problems/useSet";
import { useStars } from "./problems/useStars";
import { useUrlFilters } from "./problems/useUrlFilters";
import { onSolved } from "./workspace/runs";
import "./problems/problems.css";
import "./practice/practice.css";

type Problem = Schemas["ProblemSummary"];

/**
 * `#/practice`: the problems in one of two views, the List or the Roadmap, which share the set, the
 * search, the filters, the topic and the open problem (docs/architecture/ui.md, "Practice").
 */
export function Practice() {
  const api = useApi();
  const load = useCallback(
    async (signal: AbortSignal) => {
      // A switch still being saved would otherwise be missed by the read of the problems.
      await blindSettled(api);
      const [problems, sets, reviews] = await Promise.all([
        api.client.GET("/api/problems", { signal }).then(unwrap),
        fetchSets(api, signal),
        // Without it there is no "To review" set, and the list works as ever.
        readReviews(api, signal).catch(() => null),
      ]);
      return { problems, sets, reviews, blind: await orderHidden(api, problems, signal) };
    },
    [api],
  );
  const result = useLoad(load);
  const { refresh } = result;
  useEffect(() => onBlindChange(api, refresh), [api, refresh]);

  if (result.status === "error") {
    return (
      <ErrorState
        title="Could not load the problems"
        error={result.error}
        onRetry={result.reload}
      />
    );
  }
  if (result.status === "loading") {
    return (
      <>
        <h1 className="mc-sr-only">Practice</h1>
        <Loading />
      </>
    );
  }
  if (result.data.problems.length === 0) {
    return (
      <EmptyState icon={List} title="Practice">
        <p>No problem pack has a problem to show.</p>
      </EmptyState>
    );
  }
  const { problems, sets, reviews, blind } = result.data;
  return (
    <PracticeScreen
      loaded={problems}
      listed={sets}
      reviews={reviews}
      blind={blind}
      onStale={refresh}
    />
  );
}

/** Said of a list whose order is not its own, because that would give topics away. */
const EASIEST_FIRST = "Easiest first";

/** The problem whose lists are being picked, and the button that asked. */
interface Picking {
  readonly slug: string;
  readonly title: string;
  readonly anchor: HTMLElement;
}

function PracticeScreen({
  loaded,
  listed,
  reviews,
  blind,
  onStale,
}: {
  loaded: readonly Problem[];
  listed: readonly SetSummary[];
  /** What is due today and every coming date, for the "To review" set; `null` when it could not be read. */
  reviews: Reviews | null;
  /** Topics are hidden until a problem is solved: nothing here may give one away. */
  blind: boolean;
  /** The problems are not what they were: they are read again, behind the ones shown. */
  onStale: () => void;
}) {
  const api = useApi();
  const navigate = useNavigate();
  const [asked, setFilters] = useUrlFilters();
  const [params] = useSearchParams();
  const view = readView(params);
  const roadmapId = readRoadmap(params);
  // Nor is a topic a filter then, also when the address has one.
  const filters = useMemo(() => (blind ? { ...asked, topic: "" } : asked), [asked, blind]);
  const { stars, toggle, error } = useStars(api);
  const searchBox = useRef<HTMLInputElement>(null);
  const table = useRef<TableHandle>(null);
  const [sets, setSets] = useState(listed);
  const picked = useSet(api, filters.set);
  const { set, move, reload } = picked;

  // The place as it was left, so the Practice tab and Back return to it: the address, whichever
  // view it is, and the List's scroll while it is the List that is open.
  const { search: query } = useLocation();
  const key = listKey(query);
  const restoreScroll = listScroll(api, key);
  const at = useRef(restoreScroll);
  const listing = view === "list";
  const remember = useCallback(
    (scrollTop: number) => {
      at.current = scrollTop;
      rememberPractice(api, { list: { key, scrollTop } });
    },
    [api, key],
  );
  useLayoutEffect(() => {
    rememberPractice(api, {
      search: query,
      ...(listing && { list: { key, scrollTop: at.current } }),
    });
  }, [api, query, key, listing]);
  // The problem last opened, marked Open and offered by Continue: the screen is shown anew each
  // time one is left for it, so it needs no subscription.
  const openProblem = useMemo((): OpenProblem | undefined => {
    const opened = lastOpened(api);
    const problem = opened && loaded.find((one) => one.slug === opened.slug);
    return opened && problem
      ? { problem, to: { pathname: opened.pathname, search: opened.search } }
      : undefined;
  }, [api, loaded]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [picking, setPicking] = useState<Picking | null>(null);
  const [removeError, setRemoveError] = useState<string>();

  const indexed = useMemo(() => loaded.map(index), [loaded]);
  const current = useMemo(
    () =>
      stars.size === 0
        ? indexed
        : indexed.map((entry) => {
            const starred = stars.get(entry.problem.slug);
            return starred === undefined || starred === entry.problem.starred
              ? entry
              : { ...entry, problem: { ...entry.problem, starred } };
          }),
    [indexed, stars],
  );
  const entries = useMemo(() => set?.sections.flatMap((section) => section.problems), [set]);
  // What the filters search: every problem, or the picked set's.
  const shown = useMemo(
    () => inSet(current, filters.set ? (entries ?? []).map((entry) => entry.slug) : null, blind),
    [current, filters.set, entries, blind],
  );
  // Every problem that has a date, the soonest first, and the words for it.
  const { dated, comingBack } = useMemo(() => {
    const all = [...(reviews?.today ?? []), ...(reviews?.coming ?? [])];
    const comingBack: ComingBack = new Map();
    for (const { problem, days, day } of all) {
      if (days !== null && day !== null) {
        comingBack.set(problem.slug, { label: dayLabel(days, day), soon: days <= 0 });
      }
    }
    return { dated: [...comingBack.keys()], comingBack };
  }, [reviews]);
  const reviewing = filters.status === "review";
  const sections = useMemo(
    () =>
      set &&
      !blind &&
      !reviewing &&
      new Map(
        set.sections.flatMap((section) =>
          section.problems.map((problem) => [problem.slug, section] as const),
        ),
      ),
    [set, blind, reviewing],
  );
  // A set that is divided by topic, with a section for the topic: the list goes to that section
  // and marks it, so the other topics are still there. Anywhere else the topic is a filter.
  const jump = useMemo(
    () =>
      sections && filters.topic && set?.sections.some((section) => section.title === filters.topic)
        ? filters.topic
        : "",
    [sections, set, filters.topic],
  );
  const found = useMemo(
    () => search(shown, jump ? { ...filters, topic: "" } : filters, dated),
    [shown, filters, dated, jump],
  );
  const onMove = useMemo(
    () =>
      set?.pack === null && !blind && !reviewing
        ? (slug: string, to: string) => {
            const target = entries?.find((entry) => entry.slug === to);
            if (target) move(slug, target.position);
          }
        : undefined,
    [set, entries, move, blind, reviewing],
  );
  // What the filters but the topic let through, for the Roadmap to dim a topic they leave empty;
  // null while the picked set is still being read.
  const passing = useMemo(
    () =>
      view === "roadmap" && !(filters.set && !set)
        ? new Set(search(shown, { ...filters, topic: "" }, dated).map((problem) => problem.slug))
        : null,
    [view, shown, filters, dated, set],
  );
  const topics = useMemo(() => {
    const names = new Set(loaded.flatMap((problem) => problem.topics));
    // A topic from the URL that no problem has still shows as what is selected.
    if (filters.topic) names.add(filters.topic);
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [loaded, filters.topic]);

  const openFound = useCallback(
    (slug: string) => void navigate(problemPath(slug, filters.set)),
    [navigate, filters.set],
  );
  useListKeys(searchBox, table, found, !menuOpen, openFound);

  // A Submit the user left behind was accepted: its topics are no longer hidden.
  useEffect(() => {
    if (!blind) return;
    return onSolved(api, () => {
      onStale();
      reload();
    });
  }, [api, blind, onStale, reload]);

  const picker = usePick(
    jump ? { ...filters, topic: "" } : filters,
    (slug) => void navigate(problemPath(slug, filters.set)),
  );
  const nothingToPick = !found.some((problem) => problem.status !== "solved");

  // A list was made or changed: the picker's names and the picked set may be out of date.
  const refresh = useCallback(() => {
    fetchSets(api).then(setSets, () => {});
    reload();
  }, [api, reload]);
  const closeLists = useCallback(() => setPicking(null), []);
  const openLists = useCallback(
    ({ slug, title }: Problem, anchor: HTMLElement) =>
      setPicking((before) => (before?.anchor === anchor ? null : { slug, title, anchor })),
    [],
  );

  const create = async (title: string) => {
    const made = await createList(api, title);
    setSets(await fetchSets(api));
    setFilters({ ...NO_FILTERS, set: made.id });
  };

  return (
    <div className="mc-problems">
      <h1 className="mc-sr-only">Practice</h1>
      <SandboxNotice />
      <div className="mc-filters">
        <SetMenu
          sets={sets}
          value={filters.set}
          onChange={(id) => {
            setRemoveError(undefined);
            setFilters({ ...filters, set: id });
          }}
          onCreate={create}
          onOpenChange={setMenuOpen}
        />
        <span className="mc-search">
          <Search aria-hidden="true" />
          <input
            ref={searchBox}
            type="search"
            aria-label="Search problems"
            aria-keyshortcuts="/"
            placeholder="Search by name  ( / )"
            autoComplete="off"
            spellCheck={false}
            value={filters.text}
            onChange={(event) => setFilters({ ...filters, text: event.target.value })}
          />
        </span>
        <button
          type="button"
          className="mc-chip mc-chip-star"
          aria-pressed={filters.starred}
          onClick={() => setFilters({ ...filters, starred: !filters.starred })}
        >
          <Star aria-hidden="true" />
          Starred
        </button>
        {(Object.keys(DIFFICULTIES) as Difficulty[]).map((difficulty) => (
          <button
            key={difficulty}
            type="button"
            className="mc-chip"
            aria-pressed={filters.difficulties.includes(difficulty)}
            onClick={() => setFilters(toggleDifficulty(filters, difficulty))}
          >
            {DIFFICULTIES[difficulty]}
          </button>
        ))}
        {!blind && (
          <select
            aria-label="Topic"
            value={filters.topic}
            onChange={(event) => setFilters({ ...filters, topic: event.target.value })}
          >
            <option value="">All topics</option>
            {topics.map((topic) => (
              <option key={topic} value={topic}>
                {topic}
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Status"
          value={filters.status}
          onChange={(event) =>
            setFilters({ ...filters, status: event.target.value as StatusFilter | "" })
          }
        >
          <option value="">Any status</option>
          {Object.entries(STATUSES).map(([status, label]) => (
            <option key={status} value={status}>
              {label}
            </option>
          ))}
          <option value="review">{TO_REVIEW}</option>
        </select>
        <button
          type="button"
          className="mc-chip"
          // Not `disabled`: it can still be reached to read why.
          aria-disabled={nothingToPick}
          title={
            nothingToPick && (set || !filters.set) ? "Every problem shown is solved" : undefined
          }
          onClick={() => {
            if (!nothingToPick) void picker.pick();
          }}
        >
          <Shuffle aria-hidden="true" />
          Pick one
        </button>
        <ViewSwitch view={view} />
      </div>
      {blind && (
        <p className="mc-topics-hidden">
          <EyeOff aria-hidden="true" />
          Topics are hidden.
          <SettingsLink section="practice">Change in Settings</SettingsLink>
        </p>
      )}
      {listing && set && (
        <SetHeader
          key={set.id}
          set={set}
          order={blind ? EASIEST_FIRST : undefined}
          onRename={async (title) => {
            await renameList(api, set.id, title);
            refresh();
          }}
          onDelete={async () => {
            await deleteList(api, set.id);
            setSets(await fetchSets(api));
            setFilters({ ...filters, set: "" });
          }}
          onRemove={(slug) => {
            setRemoveError(undefined);
            removeFromList(api, set.id, slug).then(refresh, (failure: Error) =>
              setRemoveError(`Could not remove ${slug}: ${failure.message}`),
            );
          }}
        />
      )}
      {[error, picked.error, removeError, picker.error].map(
        (message) =>
          message && (
            <p key={message} className="mc-problems-error" role="alert">
              {message}
            </p>
          ),
      )}
      {view === "roadmap" ? (
        <RoadmapView
          id={roadmapId}
          topic={params.get("topic") || undefined}
          set={filters.set}
          passing={passing}
          open={openProblem}
        />
      ) : filters.set && !set ? (
        picked.failure ? (
          <div className="mc-no-match">
            <p role="alert">Could not open this set: {picked.failure.message}</p>
            <button type="button" className="mc-button" onClick={reload}>
              Try again
            </button>
            <button
              type="button"
              className="mc-button"
              onClick={() => setFilters({ ...filters, set: "" })}
            >
              Show all problems
            </button>
          </div>
        ) : (
          <Loading />
        )
      ) : (
        <>
          <ProblemTable
            ref={table}
            problems={found}
            setId={filters.set}
            scrollKey={filters}
            restoreScroll={restoreScroll}
            onScrollTop={remember}
            onStar={toggle}
            onLists={openLists}
            sections={sections || undefined}
            marked={jump || undefined}
            onMove={onMove}
            comingBack={reviewing ? comingBack : undefined}
            openSlug={openProblem?.problem.slug}
          />
          {shown.length === 0 ? (
            <div className="mc-no-match">
              <p>
                {set?.pack === null
                  ? "This set is empty. Add problems to it with the Save button on a problem."
                  : "This set has no problem to show."}
              </p>
              <button
                type="button"
                className="mc-button"
                onClick={() => setFilters({ ...filters, set: "" })}
              >
                Show all problems
              </button>
            </div>
          ) : (
            found.length === 0 &&
            (reviewing && dated.length === 0 ? (
              <div className="mc-no-match">
                <p>
                  {reviews
                    ? "Nothing to review yet. Solved problems come back here after a few days."
                    : "Could not read when problems come back."}
                </p>
              </div>
            ) : (
              <div className="mc-no-match">
                <p>No problem matches these filters.</p>
                <button
                  type="button"
                  className="mc-button"
                  onClick={() => setFilters({ ...NO_FILTERS, set: filters.set })}
                >
                  Clear filters
                </button>
              </div>
            ))
          )}
          <div className="mc-count-line">
            <p className="mc-count" role="status">
              {found.length} of {shown.length} problems
            </p>
            {blind && !set && <span className="mc-list-order">{EASIEST_FIRST}</span>}
          </div>
        </>
      )}
      {picking && (
        <ListsPopover key={picking.slug} {...picking} onClose={closeLists} onChanged={refresh} />
      )}
    </div>
  );
}

/** Asks the server for an unsolved problem that passes `filters`, at random, and opens it. */
function usePick(filters: Filters, open: (slug: string) => void) {
  const api = useApi();
  const [error, setError] = useState<string>();
  const asking = useRef(false);
  const pick = async () => {
    if (asking.current) return;
    asking.current = true;
    setError(undefined);
    const { set, text, difficulties, topic, status, starred } = filters;
    const query = {
      ...(set && { set }),
      ...(text && { text }),
      ...(topic && { topic: [topic] }),
      // Every problem to review is solved: nothing is picked from them.
      ...(status && status !== "review" && { status: [status] }),
      ...(starred && { starred }),
      difficulty: [...difficulties],
    };
    try {
      open(unwrap(await api.client.GET("/api/pick", { params: { query } })).slug);
    } catch (failure) {
      const why = failure instanceof Error ? failure.message : String(failure);
      setError(`Could not pick a problem: ${why}`);
    }
    asking.current = false;
  };
  return { pick, error };
}

/**
 * `/` goes to the search field. Up and down move through the rows, and Enter opens the focused one
 * (it is a link) or, from the search field, the first one.
 *
 * The listener is attached in a layout effect, not a passive one: a passive effect can run after
 * the rows are already drawn, and a key pressed in that gap was dropped.
 */
function useListKeys(
  searchBox: React.RefObject<HTMLInputElement | null>,
  table: React.RefObject<TableHandle | null>,
  found: readonly Problem[],
  enabled: boolean,
  open: (slug: string) => void,
) {
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!enabled) return;
      if (event.defaultPrevented || event.isComposing) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement;
      if (target.closest?.('[role="menu"]')) return;
      // Some layouts need Shift to type a slash.
      if (event.shiftKey && event.key !== "/") return;
      const inSearch = target === searchBox.current;
      // Any other field, a select included, uses these keys itself, and so does a popover.
      const own = "input, select, textarea, [contenteditable], [role=dialog]";
      if (!inSearch && target.closest(own)) return;

      if (event.key === "/" && !inSearch) {
        event.preventDefault();
        searchBox.current?.focus();
        searchBox.current?.select();
      } else if (event.key === "Enter" && inSearch) {
        const first = found[0];
        if (first) open(first.slug);
      } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && table.current) {
        // Only while the List is shown: on the Roadmap the keys scroll the graph.
        const focused = target.closest<HTMLElement>("[data-position]")?.dataset.position;
        const from = focused === undefined ? -1 : Number(focused);
        const to = event.key === "ArrowDown" ? from + 1 : from - 1;
        event.preventDefault();
        if (to < 0) searchBox.current?.focus();
        else if (found.length > 0) table.current?.focusRow(Math.min(to, found.length - 1));
      }
    };
    return listenKeys(onKey);
  }, [searchBox, table, found, enabled, open]);
}
