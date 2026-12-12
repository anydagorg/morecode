import { Search } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router";
import type { Schemas } from "../../api/client";
import { TopicIcon } from "../../topics/TopicIcon";
import { nameMatcher, nameOf } from "../problems/filters";
import { wikiPath } from "./links";

type Page = Schemas["WikiPageSummary"];

/** The group of the pages that name no topic, listed last. */
const NO_TOPIC = "Other";

/** The pages under each of their topics, the topics by name. The pages keep their order. */
export function byTopic(pages: readonly Page[]): [topic: string, pages: Page[]][] {
  const groups = new Map<string, Page[]>();
  for (const page of pages) {
    for (const topic of page.topics.length > 0 ? page.topics : [NO_TOPIC]) {
      const group = groups.get(topic);
      if (group) group.push(page);
      else groups.set(topic, [page]);
    }
  }
  const last = (topic: string) => Number(topic === NO_TOPIC);
  return [...groups].sort(([a], [b]) => last(a) - last(b) || a.localeCompare(b));
}

/**
 * The list of pages and its search. The search is the problem list's: filtered in the page, `/` to
 * reach it, Up and Down through the pages, Enter for the focused one or the first.
 */
export function WikiIndex({ pages }: { pages: readonly Page[] }) {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const searchBox = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const indexed = useMemo(() => pages.map((page) => ({ page, name: nameOf(page.title) })), [pages]);
  const found = useMemo(() => {
    const matches = nameMatcher(text);
    return indexed.filter(({ page, name }) => matches(page.slug, name)).map(({ page }) => page);
  }, [indexed, text]);
  const groups = useMemo(() => byTopic(found), [found]);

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
      const links = [...(list.current?.querySelectorAll("a") ?? [])];

      if (event.key === "/" && !inSearch) {
        event.preventDefault();
        searchBox.current?.focus();
        searchBox.current?.select();
      } else if (event.key === "Enter" && inSearch) {
        const first = groups[0]?.[1][0];
        if (first) void navigate(wikiPath(first.slug));
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const from = links.indexOf(target as HTMLAnchorElement);
        if (from < 0 && !inSearch) return;
        event.preventDefault();
        const to = event.key === "ArrowDown" ? from + 1 : from - 1;
        if (to < 0) searchBox.current?.focus();
        else links[Math.min(to, links.length - 1)]?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [groups, navigate]);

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
        {groups.map(([topic, group]) => (
          <section key={topic} aria-label={topic}>
            <h2>
              <TopicIcon topic={topic} size={15} />
              {topic}
            </h2>
            <ul>
              {group.map((page) => (
                <li key={page.slug}>
                  <NavLink to={wikiPath(page.slug)}>{page.title}</NavLink>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {found.length === 0 && <p>No page matches.</p>}
      <p className="mc-count" role="status">
        {found.length} of {pages.length} pages
      </p>
    </nav>
  );
}
