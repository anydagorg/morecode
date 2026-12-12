import { Search } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router";
import { nameMatcher, nameOf } from "../problems/filters";
import { wikiPath } from "./links";
import { TopicMark } from "./TopicMark";
import { byTopic, type Page, pageName, topicOf } from "./topics";

/**
 * The list of topics, one open at a time with its pages, and its search. The search is the problem
 * list's: filtered in the page, `/` to reach it, Up and Down through what is listed, Enter for the
 * focused one or the first page. It looks at every page, so each topic it finds something in is open.
 */
export function WikiIndex({ pages, slug }: { pages: readonly Page[]; slug: string | undefined }) {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  // The topic of the page being read, whatever led there; then the reader's own choice.
  const reading = pages.find((page) => page.slug === slug);
  const [open, setOpen] = useState(reading && topicOf(reading));
  const [followed, setFollowed] = useState(slug);
  if (followed !== slug) {
    setFollowed(slug);
    if (reading) setOpen(topicOf(reading));
  }
  const searchBox = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const indexed = useMemo(
    () => pages.map((page) => ({ page, name: nameOf(`${topicOf(page)} ${page.title}`.trim()) })),
    [pages],
  );
  const searching = text.trim() !== "";
  const found = useMemo(() => {
    const matches = nameMatcher(text);
    return new Set(
      indexed.filter(({ page, name }) => matches(page.slug, name)).map(({ page }) => page),
    );
  }, [indexed, text]);
  const topics = useMemo(() => byTopic(pages), [pages]);

  // Up and Down are taken only from the search and the list: in a page they scroll it.
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      // Some layouts need Shift to type a slash.
      if (event.shiftKey && event.key !== "/") return;
      const target = event.target as HTMLElement;
      const inSearch = target === searchBox.current;
      if (!inSearch && target.closest("input, select, textarea, [contenteditable]")) return;
      const links = [...(list.current?.querySelectorAll<HTMLElement>("a, button") ?? [])];

      if (event.key === "/" && !inSearch) {
        event.preventDefault();
        searchBox.current?.focus();
        searchBox.current?.select();
      } else if (event.key === "Enter" && inSearch) {
        const [first] = found;
        if (first) void navigate(wikiPath(first.slug));
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const from = links.indexOf(target);
        if (from < 0 && !inSearch) return;
        event.preventDefault();
        const to = event.key === "ArrowDown" ? from + 1 : from - 1;
        if (to < 0) searchBox.current?.focus();
        else links[Math.min(to, links.length - 1)]?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [found, navigate]);

  return (
    <nav className="mc-wiki-index" aria-label="Wiki pages">
      <span className="mc-search">
        <Search aria-hidden="true" />
        <input
          ref={searchBox}
          type="search"
          aria-label="Search the wiki"
          aria-keyshortcuts="/"
          placeholder="Search by name  ( / )"
          autoComplete="off"
          spellCheck={false}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </span>
      <div ref={list}>
        {topics.map(({ id, name, pages }) => {
          const listed = pages.filter((page) => found.has(page));
          if (listed.length === 0) return null;
          const expanded = searching || open === id;
          return (
            <section key={id} aria-label={name}>
              <h2>
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => {
                    if (open === id && !searching) return setOpen(undefined);
                    setOpen(id);
                    void navigate(wikiPath(pages[0].slug));
                  }}
                >
                  <TopicMark topic={id} size={16} />
                  {name}
                  <span className="mc-wiki-count">
                    {pages.length}
                    <span className="mc-sr-only">{pages.length === 1 ? " page" : " pages"}</span>
                  </span>
                </button>
              </h2>
              {expanded && (
                <ul>
                  {listed.map((page) => (
                    <li key={page.slug}>
                      <NavLink to={wikiPath(page.slug)}>{pageName(page)}</NavLink>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
      {found.size === 0 && <p>No page matches.</p>}
      <p className="mc-sr-only" role="status">
        {found.size} of {pages.length} pages
      </p>
    </nav>
  );
}
