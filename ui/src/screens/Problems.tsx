import { EyeOff, List, ListPlus, Search, Shuffle, Star } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { type Schemas, unwrap } from "../api/client";
import { useApi } from "../api/context";
import { blindSettled, readBlind } from "../blind";
import { SandboxNotice } from "../shell/SandboxNotice";
import { EmptyState, ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import {
  DIFFICULTIES,
  type Difficulty,
  type Filters,
  index,
  inOrder,
  inSet,
  NO_FILTERS,
  STATUSES,
  type Status,
  search,
  toggleDifficulty,
} from "./problems/filters";
import { ListNameForm } from "./problems/ListNameForm";
import { ListsPopover } from "./problems/ListsPopover";
import { listScroll, rememberList } from "./problems/listView";
import { ProblemTable, type TableHandle } from "./problems/ProblemTable";
import { SetHeader } from "./problems/SetHeader";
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

type Problem = Schemas["ProblemSummary"];

export function Problems() {
  const api = useApi();
  const load = useCallback(
    async (signal: AbortSignal) => {
      // A switch still being saved would otherwise be missed by the read of the problems.
      await blindSettled(api);
      const [problems, sets, blind] = await Promise.all([
        api.client.GET("/api/problems", { signal }).then(unwrap),
        fetchSets(api, signal),
        // Without an answer the list still opens, and what it was given is what tells.
        readBlind(api, signal).catch(() => null),
      ]);
      return { problems, sets, blind: blind ?? problems.some((one) => one.topics_hidden) };
    },
    [api],
  );
  const result = useLoad(load);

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
        <h1 className="mc-sr-only">Problems</h1>
        <Loading />
      </>
    );
  }
  if (result.data.problems.length === 0) {
    return (
      <EmptyState icon={List} title="Problems">
        <p>No problem pack has a problem to show.</p>
      </EmptyState>
    );
  }
  const { problems, sets, blind } = result.data;
  return <ProblemList loaded={problems} listed={sets} blind={blind} onStale={result.refresh} />;
}

/** Said of a list whose order is not its own, because that would give topics away. */
const EASIEST_FIRST = "Easiest first";

/** The problem whose lists are being picked, and the button that asked. */
interface Picking {
  readonly slug: string;
  readonly title: string;
  readonly anchor: HTMLElement;
}

function ProblemList({
  loaded,
  listed,
  blind,
  onStale,
}: {
  loaded: readonly Problem[];
  listed: readonly SetSummary[];
  /** Topics are hidden until a problem is solved: nothing here may give one away. */
  blind: boolean;
  /** The problems are not what they were: they are read again, behind the ones shown. */
  onStale: () => void;
}) {
  const api = useApi();
  const [asked, setFilters] = useUrlFilters();
  // Nor is a topic a filter then, also when the address has one.
  const filters = useMemo(() => (blind ? { ...asked, topic: "" } : asked), [asked, blind]);
  const { stars, toggle, error } = useStars(api);
  const searchBox = useRef<HTMLInputElement>(null);
  const table = useRef<TableHandle>(null);
  const [sets, setSets] = useState(listed);
  const picked = useSet(api, filters.set);
  const { set, move, reload } = picked;

  // The list as it was left, so the Problems tab and Back return to it.
  const { pathname, search: params } = useLocation();
  const [restoreScroll] = useState(() => listScroll(pathname, params));
  const at = useRef(restoreScroll);
  const remember = useCallback(
    (scrollTop: number) => {
      at.current = scrollTop;
      rememberList({ pathname, search: params, scrollTop });
    },
    [pathname, params],
  );
  useLayoutEffect(() => {
    rememberList({ pathname, search: params, scrollTop: at.current });
  }, [pathname, params]);
  const [naming, setNaming] = useState(false);
  const newList = useRef<HTMLButtonElement>(null);
  const [picking, setPicking] = useState<Picking | null>(null);
  const [removeError, setRemoveError] = useState<string>();

  const indexed = useMemo(() => inOrder(loaded, blind).map(index), [loaded, blind]);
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
    () =>
      filters.set
        ? inSet(
            current,
            inOrder(entries ?? [], blind).map((entry) => entry.slug),
          )
        : current,
    [current, filters.set, entries, blind],
  );
  const found = useMemo(() => search(shown, filters), [shown, filters]);
  const sections = useMemo(
    () =>
      set &&
      !blind &&
      new Map(
        set.sections.flatMap((section) =>
          section.problems.map((problem) => [problem.slug, section] as const),
        ),
      ),
    [set, blind],
  );
  const onMove = useMemo(
    () =>
      set?.pack === null && !blind
        ? (slug: string, to: string) => {
            const target = entries?.find((entry) => entry.slug === to);
            if (target) move(slug, target.position);
          }
        : undefined,
    [set, entries, move, blind],
  );
  const topics = useMemo(() => {
    const names = new Set(loaded.flatMap((problem) => problem.topics));
    // A topic from the URL that no problem has still shows as what is selected.
    if (filters.topic) names.add(filters.topic);
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [loaded, filters.topic]);

  useListKeys(searchBox, table, found);

  // A Submit the user left behind was accepted: its topics are no longer hidden.
  useEffect(() => {
    if (!blind) return;
    return onSolved(api, () => {
      onStale();
      reload();
    });
  }, [api, blind, onStale, reload]);

  const picker = usePick(filters, (slug) => table.current?.openRow(slug));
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
  const stopNaming = () => {
    setNaming(false);
    newList.current?.focus();
  };

  const create = async (title: string) => {
    const made = await createList(api, title);
    setSets(await fetchSets(api));
    setFilters({ ...NO_FILTERS, set: made.id });
    stopNaming();
  };

  return (
    <div className="mc-problems">
      <h1 className="mc-sr-only">Problems</h1>
      <SandboxNotice />
      <div className="mc-filters">
        <SetPicker
          sets={sets}
          value={filters.set}
          onChange={(id) => {
            setRemoveError(undefined);
            setFilters({ ...filters, set: id });
          }}
        />
        <button
          ref={newList}
          type="button"
          className="mc-chip"
          aria-expanded={naming}
          onClick={() => setNaming(!naming)}
        >
          <ListPlus aria-hidden="true" />
          New list
        </button>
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
            setFilters({ ...filters, status: event.target.value as Status | "" })
          }
        >
          <option value="">Any status</option>
          {Object.entries(STATUSES).map(([status, label]) => (
            <option key={status} value={status}>
              {label}
            </option>
          ))}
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
      </div>
      {blind && (
        <p className="mc-topics-hidden">
          <EyeOff aria-hidden="true" />
          Topics are hidden.
          <Link to="/settings">Change in Settings</Link>
        </p>
      )}
      {naming && <ListNameForm action="Create" onSubmit={create} onCancel={stopNaming} />}
      {set && (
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
      {filters.set && !set ? (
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
            scrollKey={filters}
            restoreScroll={restoreScroll}
            onScrollTop={remember}
            onStar={toggle}
            onLists={openLists}
            sections={sections || undefined}
            onMove={onMove}
          />
          {shown.length === 0 ? (
            <div className="mc-no-match">
              <p>
                {set?.pack === null
                  ? "This list is empty. Add problems to it with the list button on a problem."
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
            found.length === 0 && (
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
            )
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
      ...(status && { status: [status] }),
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

function SetPicker({
  sets,
  value,
  onChange,
}: {
  sets: readonly SetSummary[];
  value: string;
  onChange: (id: string) => void;
}) {
  const groups = [
    ["Bundled sets", sets.filter((set) => set.pack !== null)],
    ["Your lists", sets.filter((set) => set.pack === null)],
  ] as const;
  return (
    <select
      aria-label="Problem set"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">All problems</option>
      {groups.map(
        ([label, group]) =>
          group.length > 0 && (
            <optgroup key={label} label={label}>
              {group.map((set) => (
                <option key={set.id} value={set.id}>
                  {set.title}
                </option>
              ))}
            </optgroup>
          ),
      )}
      {/* A set from the URL that does not exist still shows as what is selected. */}
      {value && !sets.some((set) => set.id === value) && <option value={value}>{value}</option>}
    </select>
  );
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
) {
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      // Some layouts need Shift to type a slash.
      if (event.shiftKey && event.key !== "/") return;
      const target = event.target as HTMLElement;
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
        if (first) table.current?.openRow(first.slug);
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const focused = target.closest<HTMLElement>("[data-position]")?.dataset.position;
        const from = focused === undefined ? -1 : Number(focused);
        const to = event.key === "ArrowDown" ? from + 1 : from - 1;
        event.preventDefault();
        if (to < 0) searchBox.current?.focus();
        else if (found.length > 0) table.current?.focusRow(Math.min(to, found.length - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [searchBox, table, found]);
}
