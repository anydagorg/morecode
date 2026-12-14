import { BookOpen, EyeOff, FileText, History, Lightbulb, Video } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import type { Schemas } from "../../api/client";
import { TopicIcon } from "../../topics/TopicIcon";
import { DIFFICULTIES } from "../problems/filters";
import { WikiLink } from "../wiki/WikiLink";
import { Markdown } from "./Markdown";
import { Submissions } from "./Submissions";

type Problem = Schemas["ProblemDetail"];

const TABS = [
  { id: "question", label: "Question", icon: FileText },
  { id: "hints", label: "Hints", icon: Lightbulb },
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
}: Pick<Problem, "hints" | "images"> & { /** Opens the first one. */ asked: boolean }) {
  if (hints.length === 0) return <p>This problem has no hint.</p>;
  return (
    <>
      {hints.map((hint, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: hints are numbered, and never move.
        <details key={i} className="mc-ws-hint" open={asked && i === 0}>
          <summary>Hint {i + 1}</summary>
          <Markdown text={hint} images={images} />
        </details>
      ))}
    </>
  );
}

/** The statement side. A panel that is not shown stays mounted, so its folds are kept. */
export function LeftPane({
  problem,
  hintAsked,
  ...topics
}: { problem: Problem; hintAsked: number } & HiddenTopics) {
  const [tab, setTab] = useState<Tab>("question");
  const tabs = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (hintAsked === 0) return;
    setTab("hints");
    // Also brings it into view where the two sides are one column.
    tabs.current?.querySelector<HTMLElement>("#mc-tab-hints")?.focus();
  }, [hintAsked]);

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
        <div
          key={id}
          id={`mc-panel-${id}`}
          className="mc-ws-panel"
          role="tabpanel"
          aria-labelledby={`mc-tab-${id}`}
          hidden={tab !== id}
        >
          {id === "question" && <Question problem={problem} {...topics} />}
          {id === "hints" && (
            <Hints hints={problem.hints} images={problem.images} asked={hintAsked > 0} />
          )}
          {id === "solution" && <Markdown text={problem.solution} images={problem.images} />}
          {id === "submissions" && <Submissions problem={problem} active={tab === id} />}
        </div>
      ))}
    </section>
  );
}
