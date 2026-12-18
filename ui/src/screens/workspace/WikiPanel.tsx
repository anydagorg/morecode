import { BookOpen, ExternalLink, X } from "lucide-react";
import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import type { Api, Schemas } from "../../api/client";
import { useApi } from "../../api/context";
import { listenKeys } from "../../shell/shortcuts";
import { lessonOf } from "../learn/path";
import { wikiPath } from "../wiki/links";
import { useWikiPage, WikiArticle } from "../wiki/WikiArticle";
import { type WikiOpener, WikiOpenProvider } from "../wiki/WikiLink";
import { LeftPane, type ReviewProps } from "./LeftPane";
import { ProblemPathProvider, useProblemPath } from "./ProblemPath";
import { ResizeHandle } from "./ResizeHandle";
import type { ProblemSetNav } from "./setNavigation";

type Problem = Schemas["ProblemDetail"];

interface Page {
  slug: string;
  hash: string;
  /** A new value for each visit, so the same link followed again scrolls there again. */
  at: number;
}

interface LastRead {
  slug: string;
  hash: string;
}

/** The last page read beside each problem, by its slug, for as long as the app lives. */
const reads = new WeakMap<Api, Map<string, LastRead>>();

function readsOf(api: Api) {
  const known = reads.get(api) ?? new Map<string, LastRead>();
  reads.set(api, known);
  return known;
}

/** What Escape belongs to before the panel: a dialog, a tooltip, the lint panel. */
const ESCAPE_TAKEN = '[role="dialog"], [role="tooltip"], .cm-panel, .cm-tooltip';

/** The page the panel shows, read and drawn as a page in no lesson is (`WikiArticle`). */
function PanelPage({
  page,
  scrollRoot,
}: {
  page: Page;
  scrollRoot: RefObject<HTMLDivElement | null>;
}) {
  const load = useWikiPage(page.slug);
  return <WikiArticle load={load} hash={page.hash} nonce={page.at} scrollRoot={scrollRoot} />;
}

/**
 * The problem's column: the problem, then the wiki panel under it. The split keeps the code
 * column its full width, and the panel never replaces the problem.
 */
export function ProblemColumn(props: ColumnProps) {
  return (
    <ProblemPathProvider>
      <Column {...props} />
    </ProblemPathProvider>
  );
}

type ColumnProps = {
  problem: Problem;
  /** Rises each time the first hint is asked for. */
  hintAsked?: number;
  /** Nothing may name the problem's topics, a wiki page about it included. */
  topicsHidden: boolean;
  onShowTopics: () => void;
  nav?: ProblemSetNav | null;
  onNavigate?: (slug: string) => void;
  /** Puts an old submission's code back in the editor. */
  onRestore: (code: string, createdAt: number) => void;
} & ReviewProps;

function Column({
  problem,
  hintAsked = 0,
  topicsHidden,
  onShowTopics,
  nav,
  onNavigate,
  onRestore,
  review,
  reviewOpen = false,
  onOpened,
}: ColumnProps) {
  const api = useApi();
  const navigate = useNavigate();
  const [page, setPage] = useState<Page | null>(null);
  // A page is a part of a lesson: Open the lesson writes that address, `/learn/…`.
  const path = useProblemPath();
  const topics = path.status === "ready" ? path.data.topics : null;
  const [showing, setShowing] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);
  /** Where the panel was left, so that closing and opening it again keeps the reader's place. */
  const scroll = useRef(0);
  const returnTo = useRef<HTMLElement | null>(null);
  const openNow = useRef(false);
  const pageNow = useRef<Page | null>(page);
  pageNow.current = page;

  const open = useCallback<WikiOpener>(
    (slug, hash = "") => {
      // Following a link inside the panel keeps the place the reader came back to.
      if (!openNow.current) {
        openNow.current = true;
        const active = document.activeElement;
        returnTo.current = active instanceof HTMLElement ? active : null;
        if (pageNow.current?.slug !== slug) scroll.current = 0;
        setShowing(true);
      } else if (pageNow.current?.slug !== slug) {
        scroll.current = 0;
        if (body.current) body.current.scrollTop = 0;
      }
      setPage((last) => ({ slug, hash, at: (last?.at ?? 0) + 1 }));
      readsOf(api).set(problem.slug, { slug, hash });
    },
    [api, problem.slug],
  );

  const close = useCallback(() => {
    if (!openNow.current) return;
    openNow.current = false;
    scroll.current = body.current?.scrollTop ?? scroll.current;
    setShowing(false);
    const target = returnTo.current;
    returnTo.current = null;
    // The editor, the console and the tabs are still there: the reader goes back to them.
    if (target?.isConnected) target.focus({ preventScroll: true });
  }, []);

  // Topics hidden while a page about them is open, in Settings over this screen: it goes with them,
  // and the focus stays where it is, in Settings.
  useEffect(() => {
    if (!topicsHidden) return;
    openNow.current = false;
    returnTo.current = null;
    setShowing(false);
    setPage(null);
  }, [topicsHidden]);

  // A hidden panel keeps its DOM, but not always its scroll position: put it back.
  useLayoutEffect(() => {
    if (showing && body.current && !pageNow.current?.hash) body.current.scrollTop = scroll.current;
  }, [showing]);

  // Opening moves the focus into the panel, at its heading. A section has its own heading to focus.
  useEffect(() => {
    if (showing && !pageNow.current?.hash) heading.current?.focus({ preventScroll: true });
  }, [showing]);

  const first = problem.wiki[0]?.slug;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.code !== "KeyW" && event.key.toLowerCase() !== "w") return;
      event.preventDefault();
      if (openNow.current) {
        close();
        return;
      }
      // Its pages are about its topics, the last one read too.
      if (topicsHidden) return;
      const last = readsOf(api).get(problem.slug);
      if (last) open(last.slug, last.hash);
      else if (first) open(first, "");
    };
    // Before the editor: Alt+W is the panel's, wherever the focus is.
    return listenKeys(onKey, { capture: true });
  }, [api, close, first, open, problem.slug, topicsHidden]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !openNow.current) return;
      // A dialog, a tooltip or the lint panel is open: this Escape is theirs.
      if (document.querySelector(ESCAPE_TAKEN)) return;
      event.preventDefault();
      close();
    };
    return listenKeys(onKey, { capture: true });
  }, [close]);

  return (
    <WikiOpenProvider open={open}>
      <div className={showing ? "mc-ws-column mc-ws-column-wiki" : "mc-ws-column"}>
        <LeftPane
          problem={problem}
          hintAsked={hintAsked}
          topicsHidden={topicsHidden}
          onShowTopics={onShowTopics}
          nav={nav}
          onNavigate={onNavigate}
          onRestore={onRestore}
          review={review}
          reviewOpen={reviewOpen}
          onOpened={onOpened}
        />
        <ResizeHandle
          pane="below"
          label="Resize the reading panel"
          variable="--ws-wiki"
          initial={58}
          storageKey="morecode.workspace.wiki"
          hidden={!showing}
        />
        <section
          className="mc-ws-wiki"
          aria-labelledby="mc-ws-wiki-title"
          aria-keyshortcuts="Alt+W"
          hidden={!showing}
        >
          <div className="mc-ws-wiki-bar">
            <h2 className="mc-ws-wiki-title" id="mc-ws-wiki-title" ref={heading} tabIndex={-1}>
              <BookOpen aria-hidden="true" />
              Reading
            </h2>
            <button
              type="button"
              className="mc-ws-wiki-icon"
              aria-label="Open the lesson"
              title="Open the lesson"
              disabled={!page}
              onClick={() =>
                page &&
                void navigate(
                  (topics && lessonOf(topics, page.slug)?.address) || wikiPath(page.slug),
                )
              }
            >
              <ExternalLink aria-hidden="true" />
            </button>
            <button
              type="button"
              className="mc-ws-wiki-icon"
              aria-label="Close the reading panel"
              aria-keyshortcuts="Escape"
              title="Close (Esc)"
              onClick={close}
            >
              <X aria-hidden="true" />
            </button>
          </div>
          <div className="mc-ws-wiki-body" ref={body}>
            {page && <PanelPage key={page.slug} page={page} scrollRoot={body} />}
          </div>
        </section>
      </div>
    </WikiOpenProvider>
  );
}
