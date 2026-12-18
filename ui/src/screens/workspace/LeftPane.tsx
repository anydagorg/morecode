import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  FileText,
  GraduationCap,
  History,
  Lightbulb,
  Video,
} from "lucide-react";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { flushSync } from "react-dom";
import { Link } from "react-router";
import type { Schemas } from "../../api/client";
import { useApi } from "../../api/context";
import { listenKeys } from "../../shell/shortcuts";
import { TopicIcon } from "../../topics/TopicIcon";
import { DIFFICULTIES } from "../problems/filters";
import { WikiLink } from "../wiki/WikiLink";
import { LessonTab } from "./LessonTab";
import { Markdown } from "./Markdown";
import { type ProblemPlace, placeOf } from "./place";
import { restoreScroll } from "./restoreScroll";
import { Submissions } from "./Submissions";
import type { ProblemSetNav } from "./setNavigation";

type Problem = Schemas["ProblemDetail"];

/** What the problem's side needs of its review. */
export interface ReviewProps {
  /** Its review when it was opened; `null` when it could not be read. */
  review?: Schemas["Review"] | null;
  /** A review is going on and not solved yet: older code would make it a struggle. */
  reviewOpen?: boolean;
  /** The user opened a hint, the solution or older code. */
  onOpened?: (body: Schemas["Opened"]) => void;
}

const TABS = [
  { id: "question", label: "Question", icon: FileText },
  { id: "hints", label: "Hints", icon: Lightbulb },
  { id: "lesson", label: "Lesson", icon: GraduationCap },
  { id: "solution", label: "Solution", icon: BookOpen },
  { id: "submissions", label: "Submissions", icon: History },
] as const;

export type Tab = (typeof TABS)[number]["id"];

const onConnection = (listener: () => void) => {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
};

/** A video is only a link: it plays in the browser, and only with a connection. */
function VideoLink({ url, title }: { url: string; title: string }) {
  const online = useSyncExternalStore(onConnection, () => navigator.onLine);
  const label = `Video: ${title}`;
  return (
    <p className="mc-ws-video">
      <Video aria-hidden="true" />
      {online ? (
        <a href={url} target="_blank" rel="noopener noreferrer">
          {label}
        </a>
      ) : (
        <span>{label} (needs a connection)</span>
      )}
    </p>
  );
}

/** The wiki pages of the problem's topics, its main one first, and those that walk through it. */
function RelatedReading({ pages }: { pages: Problem["wiki"] }) {
  if (pages.length === 0) return null;
  return (
    <nav className="mc-ws-reading" aria-labelledby="mc-ws-reading">
      <h2 id="mc-ws-reading">Related reading</h2>
      <ul>
        {pages.map((page) => (
          <li key={page.slug}>
            <BookOpen aria-hidden="true" />
            <WikiLink slug={page.slug}>{page.title}</WikiLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

interface HiddenTopics {
  /** Says that the topics are hidden, in their place, and nothing that names them. */
  readonly topicsHidden: boolean;
  readonly onShowTopics: () => void;
}

function Question({ problem, topicsHidden, onShowTopics }: { problem: Problem } & HiddenTopics) {
  const pills = useRef<HTMLParagraphElement>(null);
  const show = () => {
    flushSync(onShowTopics);
    // The button is gone: the focus stays where it was, on what it showed.
    pills.current?.focus();
  };
  return (
    <>
      <h1 className="mc-ws-title">{problem.title}</h1>
      <p className="mc-ws-pills" ref={pills} tabIndex={-1}>
        <span className={`mc-pill mc-difficulty-${problem.difficulty}`}>
          {DIFFICULTIES[problem.difficulty]}
        </span>
        {topicsHidden ? (
          <span className="mc-pill mc-pill-hidden">
            <EyeOff aria-hidden="true" />
            Topic hidden
            <button
              type="button"
              className="mc-pill-show"
              aria-label="Show the topic"
              onClick={show}
            >
              Show
            </button>
          </span>
        ) : (
          problem.topics.map((topic, at) => (
            <span key={topic} className={at === 0 ? "mc-pill mc-pill-main" : "mc-pill"}>
              <TopicIcon topic={topic} size={15} />
              {topic}
            </span>
          ))
        )}
      </p>
      <Markdown text={problem.statement} images={problem.images} wikiHidden={topicsHidden} />
      {problem.video && <VideoLink url={problem.video} title={problem.title} />}
      {!topicsHidden && <RelatedReading pages={problem.wiki} />}
    </>
  );
}

function Hints({
  hints,
  images,
  asked,
  unfolded,
  onOpen,
}: Pick<Problem, "hints" | "images"> & {
  /** Opens the first one. */
  asked: boolean;
  /** Those that are open, kept as the reader opens and closes them. */
  unfolded: Set<number>;
  /** The reader opens one. */
  onOpen: () => void;
}) {
  if (hints.length === 0) return <p>This problem has no hint.</p>;
  return (
    <>
      {hints.map((hint, i) => (
        <details
          // biome-ignore lint/suspicious/noArrayIndexKey: hints are numbered, and never move.
          key={i}
          className="mc-ws-hint"
          open={unfolded.has(i) || (asked && i === 0)}
          onToggle={(event) => {
            if (event.currentTarget.open) unfolded.add(i);
            else unfolded.delete(i);
          }}
        >
          {/* biome-ignore lint/a11y/noStaticElementInteractions: a summary is its details' own control. */}
          <summary
            // A click, the keyboard's included: what the reader does, not a fold put back.
            onClick={(event) => {
              if (!(event.currentTarget.parentElement as HTMLDetailsElement).open) onOpen();
            }}
          >
            Hint {i + 1}
          </summary>
          <Markdown text={hint} images={images} />
        </details>
      ))}
    </>
  );
}

/** One tab's panel, scrolled to where it was left when it is first shown. */
function Panel({
  id,
  active,
  place,
  children,
}: {
  id: Tab;
  active: boolean;
  place: ProblemPlace;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const restored = useRef(false);
  const stop = useRef<() => void>(undefined);
  useLayoutEffect(() => {
    if (!active || restored.current || !box.current) return;
    restored.current = true;
    stop.current = restoreScroll(box.current, place.scroll[id] ?? 0);
  }, [active, id, place]);
  useEffect(() => () => stop.current?.(), []);
  return (
    <div
      ref={box}
      id={`mc-panel-${id}`}
      className="mc-ws-panel"
      role="tabpanel"
      aria-labelledby={`mc-tab-${id}`}
      hidden={!active}
      onScroll={(event) => {
        place.scroll[id] = event.currentTarget.scrollTop;
      }}
    >
      {children}
    </div>
  );
}

/**
 * The row above the tabs: where the problem was opened from (a set, a roadmap topic, the wiki, ...),
 * and, where that has an order, the arrows around "n of m".
 */
function SetRow({ nav, onNavigate }: { nav: ProblemSetNav; onNavigate: (slug: string) => void }) {
  const { steps } = nav;
  const previous = steps?.previous
    ? `Previous: ${steps.previous.title} (Alt+P)`
    : "Previous: this is the first problem (Alt+P)";
  const next = steps?.next
    ? `Next: ${steps.next.title} (Alt+N)`
    : "Next: this is the last problem (Alt+N)";
  return (
    <div className="mc-ws-set">
      <Link
        className={nav.origin ? "mc-ws-set-link mc-ws-set-origin" : "mc-ws-set-link"}
        to={nav.back}
        title={nav.backTitle}
      >
        {nav.origin && <ArrowLeft aria-hidden="true" />}
        <span className="mc-ws-set-name">{nav.title}</span>
      </Link>
      {nav.kind !== undefined && <span className="mc-ws-set-kind">· {nav.kind}</span>}
      {steps && (
        <span className="mc-ws-set-steps">
          <button
            type="button"
            className="mc-ws-set-arrow"
            aria-label={previous}
            title={previous}
            aria-keyshortcuts="Alt+P"
            aria-disabled={!steps.previous}
            onClick={() => {
              if (steps.previous) onNavigate(steps.previous.slug);
            }}
          >
            <ChevronLeft aria-hidden="true" />
          </button>
          <span className="mc-ws-set-count">
            {steps.position} of {steps.total}
          </span>
          <button
            type="button"
            className="mc-ws-set-arrow"
            aria-label={next}
            title={next}
            aria-keyshortcuts="Alt+N"
            aria-disabled={!steps.next}
            onClick={() => {
              if (steps.next) onNavigate(steps.next.slug);
            }}
          >
            <ChevronRight aria-hidden="true" />
          </button>
        </span>
      )}
    </div>
  );
}

/** The statement side. A panel that is not shown stays mounted, so its folds are kept. */
export function LeftPane({
  problem,
  hintAsked,
  nav,
  onNavigate,
  onRestore,
  review,
  reviewOpen = false,
  onOpened,
  ...topics
}: {
  problem: Problem;
  hintAsked: number;
  nav?: ProblemSetNav | null;
  onNavigate?: (slug: string) => void;
  onRestore: (code: string, createdAt: number) => void;
} & HiddenTopics &
  ReviewProps) {
  const api = useApi();
  const place = placeOf(api, problem.slug);
  const [tab, setShown] = useState<Tab>(place.tab);
  const opened = useRef(onOpened);
  opened.current = onOpened;
  /** The reader picks a tab. The Solution's is noted; one put back as it was left is not. */
  const setTab = (next: Tab) => {
    if (next === "solution" && tab !== "solution") opened.current?.({ what: "solution" });
    setShown(next);
  };
  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    place.tab = tab;
  }, [place, tab]);

  useEffect(() => {
    if (hintAsked === 0) return;
    opened.current?.({ what: "hint" });
    setShown("hints");
    // Also brings it into view where the two sides are one column.
    tabs.current?.querySelector<HTMLElement>("#mc-tab-hints")?.focus();
  }, [hintAsked]);

  // Alt+N and Alt+P walk the set wherever the focus is, the editor included.
  useEffect(() => {
    if (!nav?.steps || !onNavigate) return;
    const { steps } = nav;
    const onKey = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const key = event.key.toLowerCase();
      const forward = event.code === "KeyN" || key === "n";
      const backward = event.code === "KeyP" || key === "p";
      if (!forward && !backward) return;
      event.preventDefault();
      event.stopPropagation();
      const target = forward ? steps.next : steps.previous;
      if (target) onNavigate(target.slug);
    };
    return listenKeys(onKey, { capture: true });
  }, [nav, onNavigate]);

  const move = (event: React.KeyboardEvent) => {
    const at = TABS.findIndex(({ id }) => id === tab);
    const to = {
      ArrowRight: at + 1,
      ArrowLeft: at - 1,
      Home: 0,
      End: TABS.length - 1,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = TABS[(to + TABS.length) % TABS.length];
    if (!next) return;
    setTab(next.id);
    tabs.current?.querySelector<HTMLElement>(`#mc-tab-${next.id}`)?.focus();
  };

  return (
    <section className="mc-ws-left" aria-label="Problem">
      {nav && onNavigate && <SetRow nav={nav} onNavigate={onNavigate} />}
      <div className="mc-ws-tabs" role="tablist" ref={tabs} onKeyDown={move}>
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            id={`mc-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-controls={`mc-panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
          >
            <Icon aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      {TABS.map(({ id }) => (
        <Panel key={id} id={id} active={tab === id} place={place}>
          {id === "question" && <Question problem={problem} {...topics} />}
          {id === "hints" && (
            <Hints
              hints={problem.hints}
              images={problem.images}
              asked={hintAsked > 0}
              unfolded={place.hints}
              onOpen={() => onOpened?.({ what: "hint" })}
            />
          )}
          {id === "lesson" && <LessonTab problem={problem} active={tab === id} {...topics} />}
          {id === "solution" && <Markdown text={problem.solution} images={problem.images} />}
          {id === "submissions" && (
            <Submissions
              problem={problem}
              active={tab === id}
              onRestore={onRestore}
              review={review}
              reviewOpen={reviewOpen}
              onOpened={onOpened}
            />
          )}
        </Panel>
      ))}
    </section>
  );
}
