import { BookOpen, List } from "lucide-react";
import type { KeyboardEvent } from "react";
import { Link, useSearchParams } from "react-router";
import type { Schemas } from "../../api/client";
import { TopicIcon } from "../../topics/TopicIcon";
import { practiceAddress, withView } from "../practice/address";
import { OpenMark, type OpenProblem, OpenProblemCard } from "../practice/OpenProblem";
import { DIFFICULTIES, STATUSES } from "../problems/filters";
import { problemPath, STATUS_ICONS } from "../problems/ProblemTable";
import { wikiPath } from "../wiki/links";
import { topicOf } from "../wiki/topics";

type Roadmap = Schemas["Roadmap"];
type Topic = Schemas["RoadmapTopic"];

/** Up and Down move through a list's links, as through the rows of the Problems screen. */
function moveFocus(event: KeyboardEvent<HTMLElement>) {
  const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
  if (!step || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const links = Array.from(event.currentTarget.querySelectorAll("a"));
  const next = links[links.indexOf(event.target as HTMLAnchorElement) + step];
  event.preventDefault();
  next?.focus();
}

/**
 * The problems whose main topic is the selected one, and its wiki pages; before one is selected, what
 * the roadmap is. "Show in the list" is the List | Roadmap switch with the topic kept: the List may
 * show more than this panel, as a topic filter finds a problem under any of its topics. It goes
 * away while topics are hidden, as the List has no topic then.
 */
export function TopicPanel({
  roadmap,
  topic,
  pages,
  topicsHidden,
  passing = null,
  open,
}: {
  roadmap: Roadmap;
  topic: Topic | undefined;
  /** Every wiki page; the topic's are the ones that name it. */
  pages: readonly Schemas["WikiPageSummary"][];
  topicsHidden: boolean;
  /** The slugs the filters let through; the list shows only those. Null: all of them. */
  passing?: ReadonlySet<string> | null;
  /** Practice's open problem: marked Open in the list, and offered with no topic selected. */
  open?: OpenProblem | undefined;
}) {
  const [params] = useSearchParams();
  if (!topic) {
    return (
      <aside className="mc-topic" aria-label="Topic">
        <h2>{roadmap.title}</h2>
        <p>{roadmap.description}</p>
        <p>Select a topic to see its problems.</p>
        {roadmap.set && roadmap.set.unplaced > 0 && (
          <p>
            {roadmap.set.unplaced} {roadmap.set.unplaced === 1 ? "problem" : "problems"} of{" "}
            {roadmap.set.title} {roadmap.set.unplaced === 1 ? "is" : "are"} on no topic here.
          </p>
        )}
        {open && <OpenProblemCard open={open} />}
      </aside>
    );
  }
  const shown = passing
    ? topic.problems.filter((problem) => passing.has(problem.slug))
    : topic.problems;
  const after = roadmap.edges.filter((edge) => edge.to === topic.name).map((edge) => edge.from);
  // In the wiki's order, those that belong to the topic before those that explain it too.
  const reading = pages
    .filter((page) => page.topics.includes(topic.name))
    .sort((a, b) => Number(topicOf(b) === topic.name) - Number(topicOf(a) === topic.name));
  return (
    <aside className="mc-topic" aria-label="Topic">
      <h2>
        <TopicIcon topic={topic.name} size={18} />
        {topic.name}
      </h2>
      <p>
        {topic.solved} of {topic.total}
        {roadmap.set ? ` in ${roadmap.set.title}` : " solved"}
        {after.length > 0 && ` · after ${after.join(", ")}`}
      </p>
      {topic.problems.length === 0 ? (
        <p>
          {roadmap.set
            ? `${roadmap.set.title} has no problem with this as its main topic.`
            : "No problem has this as its main topic yet."}
        </p>
      ) : shown.length === 0 ? (
        <p>No problem here matches the filters.</p>
      ) : (
        <ul aria-label="Problems" onKeyDown={moveFocus}>
          {shown.map((problem) => {
            const Status = STATUS_ICONS[problem.status];
            return (
              <li key={problem.slug}>
                <Link
                  to={problemPath(problem.slug, {
                    from: "roadmap",
                    roadmap: roadmap.id,
                    topic: topic.name,
                    ...(roadmap.set && { set: roadmap.set.id }),
                  })}
                >
                  <span className={`mc-status-${problem.status}`} title={STATUSES[problem.status]}>
                    <Status aria-hidden="true" />
                    <span className="mc-sr-only">{STATUSES[problem.status]}</span>
                  </span>
                  <span className="mc-topic-title">
                    {problem.title}
                    {problem.slug === open?.problem.slug && <OpenMark />}
                  </span>
                  <span className={`mc-difficulty-${problem.difficulty}`}>
                    {DIFFICULTIES[problem.difficulty]}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {reading.length > 0 && (
        <>
          <h3 id="mc-topic-reading">Related reading</h3>
          <ul aria-labelledby="mc-topic-reading" onKeyDown={moveFocus}>
            {reading.map((page) => (
              <li key={page.slug}>
                <Link to={wikiPath(page.slug)}>
                  <BookOpen aria-hidden="true" />
                  <span className="mc-topic-title">{page.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {!topicsHidden && (
        <Link className="mc-button mc-topic-show" to={practiceAddress(withView(params, "list"))}>
          <List aria-hidden="true" />
          Show in the list
        </Link>
      )}
    </aside>
  );
}
