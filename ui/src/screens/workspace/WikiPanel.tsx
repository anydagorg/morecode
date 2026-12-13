import { BookOpen, ExternalLink, X } from "lucide-react";
import {
  type CSSProperties,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router";
import type { Api, Schemas } from "../../api/client";
import { useApi } from "../../api/context";
import { wikiPath } from "../wiki/links";
import { useWikiPage, WikiArticle } from "../wiki/WikiArticle";
import { type WikiOpener, WikiOpenProvider } from "../wiki/WikiLink";
import { LeftPane } from "./LeftPane";

type Problem = Schemas["ProblemDetail"];

/** The panel's height, as the split's width is kept. */
const KEY = "morecode.workspace.wiki";
const DEFAULT = 58;
const MIN = 20;
const MAX = 82;
const STEP = 4;

const clamp = (percent: number) => Math.min(MAX, Math.max(MIN, percent));

function saved(): number {
  try {
    const percent = Number(localStorage.getItem(KEY));
    return percent ? clamp(percent) : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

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

/** The page the panel shows, read with the Wiki screen's hook and drawn with its page view. */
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
export function ProblemColumn({
  problem,
  hintAsked = 0,
}: {
  problem: Problem;
  /** Rises each time the first hint is asked for. */
  hintAsked?: number;
}) {
  const api = useApi();
  const navigate = useNavigate();
  const [page, setPage] = useState<Page | null>(null);
  const [showing, setShowing] = useState(false);
  const [percent, setPercent] = useState(saved);
  const column = useRef<HTMLDivElement>(null);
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
      const last = readsOf(api).get(problem.slug);
      if (last) open(last.slug, last.hash);
      else if (first) open(first, "");
    };
    // Before the editor: Alt+W is the panel's, wherever the focus is.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [api, close, first, open, problem.slug]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !openNow.current) return;
      // A dialog, a tooltip or the lint panel is open: this Escape is theirs.
      if (document.querySelector(ESCAPE_TAKEN)) return;
      event.preventDefault();
      close();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [close]);

  const resize = (next: number) => {
    const value = clamp(next);
    setPercent(value);
    try {
      localStorage.setItem(KEY, String(value));
    } catch {
      // The next visit starts from the default.
    }
  };

  return (
    <WikiOpenProvider open={open}>
      <div
        className={showing ? "mc-ws-column mc-ws-column-wiki" : "mc-ws-column"}
        ref={column}
        style={{ "--ws-wiki": percent } as CSSProperties}
      >
        <LeftPane problem={problem} hintAsked={hintAsked} />
        {/* biome-ignore lint/a11y/useSemanticElements: an <hr> cannot be focused and dragged. */}
        <div
          className="mc-ws-wiki-resize"
          role="separator"
          aria-label="Resize the wiki"
          aria-orientation="horizontal"
          aria-valuemin={MIN}
          aria-valuemax={MAX}
          aria-valuenow={Math.round(percent)}
          hidden={!showing}
          tabIndex={0}
          onPointerDown={(event) => {
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
            const { top = 0, height = 0 } = column.current?.getBoundingClientRect() ?? {};
            if (height > 0) resize(((top + height - event.clientY) / height) * 100);
          }}
          onKeyDown={(event) => {
            const next =
              event.key === "ArrowUp"
                ? percent + STEP
                : event.key === "ArrowDown"
                  ? percent - STEP
                  : undefined;
            if (next === undefined) return;
            event.preventDefault();
            resize(next);
          }}
        >
          <span className="mc-ws-wiki-grip" aria-hidden="true" />
        </div>
        <section
          className="mc-ws-wiki"
          aria-labelledby="mc-ws-wiki-title"
          aria-keyshortcuts="Alt+W"
          hidden={!showing}
        >
          <div className="mc-ws-wiki-bar">
            <h2 className="mc-ws-wiki-title" id="mc-ws-wiki-title" ref={heading} tabIndex={-1}>
              <BookOpen aria-hidden="true" />
              Wiki
            </h2>
            <button
              type="button"
              className="mc-ws-wiki-icon"
              aria-label="Open in Wiki"
              title="Open in Wiki"
              disabled={!page}
              onClick={() => page && void navigate(wikiPath(page.slug))}
            >
              <ExternalLink aria-hidden="true" />
            </button>
            <button
              type="button"
              className="mc-ws-wiki-icon"
              aria-label="Close the wiki"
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
