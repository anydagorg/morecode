import { List, Search, Star } from "lucide-react";
import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router";
import { type Schemas, unwrap } from "../api/client";
import { useApi } from "../api/context";
import { EmptyState, ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import {
  DIFFICULTIES,
  type Difficulty,
  index,
  NO_FILTERS,
  STATUSES,
  type Status,
  search,
  toggleDifficulty,
} from "./problems/filters";
import { ProblemTable, type TableHandle, workspacePath } from "./problems/ProblemTable";
import { useStars } from "./problems/useStars";
import { useUrlFilters } from "./problems/useUrlFilters";
import "./problems/problems.css";

type Problem = Schemas["ProblemSummary"];

export function Problems() {
  const api = useApi();
  const load = useCallback(
    async (signal: AbortSignal) => unwrap(await api.client.GET("/api/problems", { signal })),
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
  if (result.data.length === 0) {
    return (
      <EmptyState icon={List} title="Problems">
        <p>No problem pack has a problem to show.</p>
      </EmptyState>
    );
  }
  return <ProblemList loaded={result.data} />;
}

function ProblemList({ loaded }: { loaded: readonly Problem[] }) {
  const api = useApi();
  const [filters, setFilters] = useUrlFilters();
  const { stars, toggle, error } = useStars(api);
  const searchBox = useRef<HTMLInputElement>(null);
  const table = useRef<TableHandle>(null);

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
  const found = useMemo(() => search(current, filters), [current, filters]);
  const topics = useMemo(() => {
    const names = new Set(loaded.flatMap((problem) => problem.topics));
    // A topic from the URL that no problem has still shows as what is selected.
    if (filters.topic) names.add(filters.topic);
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [loaded, filters.topic]);

  useListKeys(searchBox, table, found);

  return (
    <div className="mc-problems">
      <h1 className="mc-sr-only">Problems</h1>
      <div className="mc-filters">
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
      </div>
      {error && (
        <p className="mc-problems-error" role="alert">
          {error}
        </p>
      )}
      <ProblemTable ref={table} problems={found} scrollKey={filters} onStar={toggle} />
      {found.length === 0 && (
        <div className="mc-no-match">
          <p>No problem matches these filters.</p>
          <button type="button" className="mc-button" onClick={() => setFilters(NO_FILTERS)}>
            Clear filters
          </button>
        </div>
      )}
      <p className="mc-count" role="status">
        {found.length} of {loaded.length} problems
      </p>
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
) {
  const navigate = useNavigate();
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      // Some layouts need Shift to type a slash.
      if (event.shiftKey && event.key !== "/") return;
      const target = event.target as HTMLElement;
      const inSearch = target === searchBox.current;
      // Any other field, a select included, uses these keys itself.
      if (!inSearch && target.closest("input, select, textarea, [contenteditable]")) return;

      if (event.key === "/" && !inSearch) {
        event.preventDefault();
        searchBox.current?.focus();
        searchBox.current?.select();
      } else if (event.key === "Enter" && inSearch) {
        const first = found[0];
        if (first) void navigate(workspacePath(first.slug));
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
  }, [searchBox, table, found, navigate]);
}
