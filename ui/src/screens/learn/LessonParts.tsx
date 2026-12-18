import { type RefObject, useRef } from "react";
import { Link } from "react-router";
import { PageNotReady, useSection, useWikiPage } from "../wiki/WikiArticle";
import { Markdown } from "../workspace/Markdown";
import { type Part, partName, partPath, type Topic } from "./path";

/**
 * The row of parts on a lesson's screen (M8): Overview, then each pattern page in its order. Each
 * part is an address of its own, so they are links, the current one marked as the page.
 */
export function PartLinks({ topic, current }: { topic: Topic; current: Part }) {
  const { parts } = topic.lesson;
  if (parts.length < 2) return null;
  return (
    <nav className="mc-lesson-parts" aria-label="Parts">
      {parts.map((part) => (
        <Link
          key={part.slug}
          className="mc-lesson-part"
          to={partPath(topic, part.slug)}
          aria-current={part.slug === current.slug ? "page" : undefined}
        >
          {partName(part)}
        </Link>
      ))}
    </nav>
  );
}

/** The same row in the Lesson tab beside a problem, where a part has no address: buttons. */
export function PartButtons({
  topic,
  current,
  onPick,
}: {
  topic: Topic;
  current: Part;
  onPick: (slug: string) => void;
}) {
  const { parts } = topic.lesson;
  if (parts.length < 2) return null;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of toggle buttons, not a form's fieldset.
    <div className="mc-lesson-parts" role="group" aria-label="Parts">
      {parts.map((part) => (
        <button
          key={part.slug}
          type="button"
          className="mc-lesson-part"
          aria-pressed={part.slug === current.slug}
          onClick={() => onPick(part.slug)}
        >
          {partName(part)}
        </button>
      ))}
    </div>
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
