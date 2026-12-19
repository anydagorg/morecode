import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { type RefObject, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { ALGORITHMS, type SubjectId } from "../../addresses";
import { PageNotReady, useSection, useWikiPage } from "../wiki/WikiArticle";
import { Markdown } from "../workspace/Markdown";
import { type Part, partName, partPath, type Topic } from "./path";

/** The window width from which a lesson has its contents beside the text (S14, P1). */
const BESIDE = "(min-width: 1000px)";

/**
 * Whether the window is wide enough for the contents beside the text. A browser without
 * `matchMedia` (a test's) is narrow: the folded contents.
 */
export function useContentsBeside(): boolean {
  const [wide, setWide] = useState(() => window.matchMedia?.(BESIDE).matches ?? false);
  useEffect(() => {
    const query = window.matchMedia?.(BESIDE);
    if (!query) return;
    const change = () => setWide(query.matches);
    change();
    query.addEventListener?.("change", change);
    return () => query.removeEventListener?.("change", change);
  }, []);
  return wide;
}

/**
 * How a lesson's parts are shown: a list beside the text, or folded to one line over it, opened on
 * demand (S14, P1).
 */
export type PartsForm = "contents" | "folded";

/**
 * A lesson's parts (M8, S14): Overview, then each pattern page in its order. On a lesson's page each
 * part is an address of its own, so it is a link, the open one marked as the page; beside a problem
 * (`onPick`) a part has no address, so it is a button. A lesson of one part has nothing to choose
 * between: nothing is drawn.
 */
export function Parts({
  topic,
  current,
  form,
  subject = ALGORITHMS,
  onPick,
}: {
  topic: Topic;
  current: Part;
  form: PartsForm;
  /** Whose lesson it is, for the address of each part. */
  subject?: SubjectId;
  onPick?: (slug: string) => void;
}) {
  const { parts } = topic.lesson;
  // Open for the part it was opened on: another part, picked here or asked for from outside, finds
  // it folded again.
  const [openOn, setOpenOn] = useState<string | undefined>();
  const open = openOn === current.slug;
  const setOpen = (value: boolean) => setOpenOn(value ? current.slug : undefined);
  const toggle = useRef<HTMLButtonElement>(null);
  const listId = useId();
  if (parts.length < 2) return null;
  const read = parts.filter((part) => part.read).length;
  const folded = form === "folded";
  const items = parts.map((part, index) => {
    const here = part.slug === current.slug;
    const label = (
      <>
        {folded && (
          <span className="mc-lesson-part-number" aria-hidden="true">
            {index + 1}
          </span>
        )}
        {part.read && !folded && <Check className="mc-lesson-part-tick" aria-hidden="true" />}
        <span className="mc-lesson-part-name">{partName(part)}</span>
        {part.read && folded && <Check className="mc-lesson-part-tick" aria-hidden="true" />}
        {part.read && <span className="mc-sr-only">, read</span>}
      </>
    );
    return onPick ? (
      <button
        key={part.slug}
        type="button"
        className="mc-lesson-part mc-lesson-row"
        aria-pressed={here}
        onClick={() => {
          setOpen(false);
          toggle.current?.focus();
          onPick(part.slug);
        }}
      >
        {label}
      </button>
    ) : (
      <Link
        key={part.slug}
        className="mc-lesson-part mc-lesson-row"
        to={partPath(topic, part.slug, subject)}
        aria-current={here ? "page" : undefined}
        onClick={() => setOpen(false)}
      >
        {label}
      </Link>
    );
  });
  if (folded) {
    const place = parts.findIndex((part) => part.slug === current.slug) + 1;
    const list = onPick ? (
      // biome-ignore lint/a11y/useSemanticElements: a group of toggle buttons, not a form's fieldset.
      <div
        id={listId}
        className="mc-lesson-folded-list"
        role="group"
        aria-label="Parts"
        hidden={!open}
      >
        {items}
      </div>
    ) : (
      <nav id={listId} className="mc-lesson-folded-list" aria-label="Parts" hidden={!open}>
        {items}
      </nav>
    );
    return (
      // biome-ignore lint/a11y/noStaticElementInteractions: Escape folds the list from anywhere in it.
      <div
        className="mc-lesson-folded"
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !open) return;
          event.stopPropagation();
          setOpen(false);
          toggle.current?.focus();
        }}
      >
        <button
          ref={toggle}
          type="button"
          className="mc-lesson-folded-bar"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen(!open)}
        >
          <span className="mc-lesson-folded-title">In this lesson</span>
          <span className="mc-lesson-folded-open">
            {place}. {partName(current)}
          </span>
          <span className="mc-lesson-folded-count">
            {read} of {parts.length} read
          </span>
          {open ? (
            <ChevronUp className="mc-lesson-folded-chevron" aria-hidden="true" />
          ) : (
            <ChevronDown className="mc-lesson-folded-chevron" aria-hidden="true" />
          )}
        </button>
        {list}
      </div>
    );
  }
  const list = (
    <>
      <p className="mc-lesson-contents-title">In this lesson</p>
      <div className="mc-lesson-contents-list">{items}</div>
      <p className="mc-lesson-contents-count">
        {read} of {parts.length} read
      </p>
    </>
  );
  return onPick ? (
    // biome-ignore lint/a11y/useSemanticElements: a group of toggle buttons, not a form's fieldset.
    <div className="mc-lesson-contents" role="group" aria-label="Parts">
      {list}
    </div>
  ) : (
    <nav className="mc-lesson-contents" aria-label="Parts">
      {list}
    </nav>
  );
}

/**
 * One part of a lesson: its wiki page's Markdown, with the wiki's visuals where they stand. The
 * page's title, problems and neighbours are the lesson's to draw. Mount it afresh for each part.
 * `hash` names a heading to focus and scroll to, in `scrollRoot` when it is in a box of its own.
 */
export function LessonPart({
  slug,
  hash = "",
  nonce,
  scrollRoot,
}: {
  slug: string;
  hash?: string;
  nonce?: string | number;
  scrollRoot?: RefObject<HTMLElement | null>;
}) {
  const load = useWikiPage(slug);
  const body = useRef<HTMLDivElement>(null);
  useSection(body, load.status === "ready", hash, nonce, scrollRoot);
  if (load.status !== "ready") return <PageNotReady load={load} />;
  const page = load.data;
  return (
    <div className="mc-lesson-body" ref={body}>
      <Markdown text={page.markdown} images={page.images} visuals={page.visuals} />
    </div>
  );
}
