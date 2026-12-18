import { EyeOff, List, Search, Star } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import { type Schemas, unwrap } from "../api/client";
import { useApi } from "../api/context";
import { blindSettled, onBlindChange, orderHidden } from "../blind";
import { SandboxNotice } from "../shell/SandboxNotice";
import { SettingsLink } from "../shell/SettingsDialog";
import { listenKeys } from "../shell/shortcuts";
import { EmptyState, ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { asksForSearch, listKey } from "./practice/address";
import { listScroll, rememberPractice } from "./practice/place";
import {
  DIFFICULTIES,
  type Difficulty,
  index,
  inListOrder,
  NO_FILTERS,
  STATUS_FILTERS,
  type StatusFilter,
  search,
} from "./problems/filters";
import { ProblemTable, problemPath, type TableHandle } from "./problems/ProblemTable";
import { fetchSets, type SetSummary } from "./problems/sets";
import { useSet } from "./problems/useSet";
import { useStars } from "./problems/useStars";
import { useUrlFilters } from "./problems/useUrlFilters";
import { onSolved } from "./workspace/runs";
import "./problems/problems.css";

type Problem = Schemas["ProblemSummary"];

/**
 * `#/problems`: every problem in the learning path's order, with the search, the Set, Topic,
 * Difficulty and Status filters and Starred only, all kept in the address (docs/architecture/ui.md,
 * "Problems").
 */
export function Problems() {
  const api = useApi();
  const load = useCallback(
    async (signal: AbortSignal) => {
      // A switch still being saved would otherwise be missed by the read of the problems.
      await blindSettled(api);
      const [problems, sets] = await Promise.all([
        api.client
          .GET("/api/problems", { params: { query: { sort: "path" } }, signal })
          .then(unwrap),
        fetchSets(api, signal),
      ]);
      return { problems, sets, blind: await orderHidden(api, problems, signal) };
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
  return <ProblemsScreen loaded={problems} listed={sets} blind={blind} onStale={refresh} />;
}

/** What the list says under it while topics are hidden: their order would give them away. */
const EASIEST_FIRST = "easiest first";

/** "1 problem", "12 problems". */
const problemsCount = (n: number) => `${n} ${n === 1 ? "problem" : "problems"}`;

function ProblemsScreen({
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
  const navigate = useNavigate();
  const [asked, setFilters] = useUrlFilters();
  // Nor is a topic a filter then, also when the address has one.
  const filters = useMemo(() => (blind ? { ...asked, topic: "" } : asked), [asked, blind]);
  const { stars, toggle, error } = useStars(api);
  const searchBox = useRef<HTMLInputElement>(null);
  const table = useRef<TableHandle>(null);
  const picked = useSet(api, filters.set);
  const { set, reload } = picked;

  // The place as it was left, so Problems in the sidebar and Back return to it: the address and
  // the list's scroll.
  const { search: query, state, key: entry } = useLocation();
  const key = listKey(query);
  const restoreScroll = listScroll(api, key);
  const at = useRef(restoreScroll);
  const remember = useCallback(
    (scrollTop: number) => {
      at.current = scrollTop;
      rememberPractice(api, { list: { key, scrollTop } });
    },
    [api, key],
  );
  useLayoutEffect(() => {
    rememberPractice(api, { search: query, list: { key, scrollTop: at.current } });
  }, [api, query, key]);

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
  const members = useMemo(
    () =>
      set
        ? new Set(set.sections.flatMap((section) => section.problems.map((one) => one.slug)))
        : null,
    [set],
  );
  // What the filters search: every problem, or the picked set's, in the path's order.
  const shown = useMemo(
    () => inListOrder(current, filters.set ? (members ?? new Set()) : null, blind),
    [current, filters.set, members, blind],
  );
  const found = useMemo(() => search(shown, filters), [shown, filters]);
  const topics = useMemo(() => {
    const names = new Set(loaded.flatMap((problem) => problem.topics));
    // A topic from the URL that no problem has still shows as what is selected.
    if (filters.topic) names.add(filters.topic);
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [loaded, filters.topic]);
  const solved = useMemo(() => loaded.filter((one) => one.status === "solved").length, [loaded]);

  const openFound = useCallback(
    (slug: string) => void navigate(problemPath(slug, filters.set)),
    [navigate, filters.set],
  );
  useListKeys(searchBox, table, found, openFound);
  // Search problems in the sidebar: the list, with its search field focused.
  const wantsSearch = asksForSearch(state);
  // biome-ignore lint/correctness/useExhaustiveDependencies: each move that asks, once.
  useLayoutEffect(() => {
    if (!wantsSearch) return;
    searchBox.current?.focus();
    searchBox.current?.select();
  }, [entry, wantsSearch]);

  // A Submit the user left behind was accepted: its topics are no longer hidden.
  useEffect(() => {
    if (!blind) return;
    return onSolved(api, () => {
      onStale();
      reload();
    });
  }, [api, blind, onStale, reload]);

  const clear = () => setFilters(NO_FILTERS);
  // Starred only is why the list is empty when nothing is starred, in the set or out of it.
  const noStars = filters.starred && !shown.some((one) => one.problem.starred);
  const waiting = filters.set !== "" && !set && !picked.failure;

  return (
    <div className="mc-problems">
      <SandboxNotice />
      <div className="mc-problems-inner">
        <div className="mc-problems-head">
          <h1 className="mc-page-title">Problems</h1>
          <p className="mc-problems-sub">
            {problemsCount(loaded.length)} · {solved} solved
          </p>
        </div>
        <div className="mc-filters">
          <span className="mc-search">
            <Search aria-hidden="true" />
            <input
              ref={searchBox}
              type="search"
              aria-label="Search problems"
              aria-keyshortcuts="/"
              placeholder="Search by name"
              autoComplete="off"
              spellCheck={false}
              value={filters.text}
              onChange={(event) => setFilters({ ...filters, text: event.target.value })}
            />
          </span>
          {listed.length > 0 && (
            <label className="mc-filter">
              Set
              <select
                value={filters.set}
                onChange={(event) => setFilters({ ...filters, set: event.target.value })}
              >
                <option value="">All</option>
                {listed.map((one) => (
                  <option key={one.id} value={one.id}>
                    {one.title}
                  </option>
                ))}
                {/* A set from the address that no pack has still shows as what is selected. */}
                {filters.set && !listed.some((one) => one.id === filters.set) && (
                  <option value={filters.set}>{filters.set}</option>
                )}
              </select>
            </label>
          )}
          {!blind && (
            <label className="mc-filter">
              Topic
              <select
                value={filters.topic}
                onChange={(event) => setFilters({ ...filters, topic: event.target.value })}
              >
                <option value="">All</option>
                {topics.map((topic) => (
                  <option key={topic} value={topic}>
                    {topic}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="mc-filter">
            Difficulty
            <select
              value={filters.difficulties.length > 1 ? "several" : (filters.difficulties[0] ?? "")}
              onChange={(event) =>
                setFilters({
                  ...filters,
                  difficulties: event.target.value ? [event.target.value as Difficulty] : [],
                })
              }
            >
              <option value="">Any</option>
              {(Object.keys(DIFFICULTIES) as Difficulty[]).map((difficulty) => (
                <option key={difficulty} value={difficulty}>
                  {DIFFICULTIES[difficulty]}
                </option>
              ))}
              {/* An address can name more than one: the select says so until another is chosen. */}
              {filters.difficulties.length > 1 && (
                <option value="several">
                  {filters.difficulties.map((one) => DIFFICULTIES[one]).join(", ")}
                </option>
              )}
            </select>
          </label>
          <label className="mc-filter">
            Status
            <select
              value={filters.status}
              onChange={(event) =>
                setFilters({ ...filters, status: event.target.value as StatusFilter | "" })
              }
            >
              <option value="">All</option>
              {(Object.keys(STATUS_FILTERS) as StatusFilter[]).map((status) => (
                <option key={status} value={status}>
                  {STATUS_FILTERS[status]}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="mc-chip"
            aria-pressed={filters.starred}
            onClick={() => setFilters({ ...filters, starred: !filters.starred })}
          >
            <Star aria-hidden="true" />
            Starred only
          </button>
        </div>
        {blind && (
          <p className="mc-topics-hidden">
            <EyeOff aria-hidden="true" />
            Topics are hidden.
            <SettingsLink section="practice">Change in Settings</SettingsLink>
          </p>
        )}
        {error && (
          <p className="mc-problems-error" role="alert">
            {error}
          </p>
        )}
        {filters.set && !set && picked.failure ? (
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
        ) : waiting ? (
          <Loading />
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
            />
            {found.length === 0 &&
              (noStars ? (
                <div className="mc-no-match">
                  <p>No starred problems yet. Star a problem to find it here later.</p>
                </div>
              ) : (
                <div className="mc-no-match">
                  <p>No problems match these filters.</p>
                  <button type="button" className="mc-button" onClick={clear}>
                    Clear filters
                  </button>
                </div>
              ))}
            <p className="mc-count" role="status">
              {filters.starred
                ? `${found.length} starred`
                : `${found.length === shown.length ? problemsCount(found.length) : `${found.length} of ${problemsCount(shown.length)}`}, ${blind ? EASIEST_FIRST : "in learning-path order"}`}
            </p>
          </>
        )}
      </div>
    </div>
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
  open: (slug: string) => void,
) {
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement;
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
        const focused = target.closest<HTMLElement>("[data-position]")?.dataset.position;
        const from = focused === undefined ? -1 : Number(focused);
        const to = event.key === "ArrowDown" ? from + 1 : from - 1;
        event.preventDefault();
        if (to < 0) searchBox.current?.focus();
        else if (found.length > 0) table.current?.focusRow(Math.min(to, found.length - 1));
      }
    };
    return listenKeys(onKey);
  }, [searchBox, table, found, open]);
}
