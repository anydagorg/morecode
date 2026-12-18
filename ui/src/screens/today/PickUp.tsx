import { Braces } from "lucide-react";
import { Link } from "react-router";
import { PROBLEMS } from "../../addresses";
import { problemPath } from "../problems/ProblemTable";
import { wikiPath } from "../wiki/links";
import { currentTopic, lessonWords, nextProblem, type Path, share } from "./model";

/**
 * The topic the path is on: where it stands, a bar of its share solved, a way into its lesson and
 * its next problem that is not solved. Once every topic is done it says so.
 */
export function PickUp({ path }: { path: Path }) {
  const topic = currentTopic(path);
  if (path.roadmap === null || path.topics.length === 0) return null;
  const heading = (
    <h2 id="mc-today-pick" className="mc-today-section-title">
      Pick up where you left off
    </h2>
  );
  if (!topic) {
    return (
      <section className="mc-today-pick-section" aria-labelledby="mc-today-pick">
        {heading}
        <div className="mc-today-pick">
          <div className="mc-today-pick-text">
            <p className="mc-today-pick-line">Every topic on the path is done.</p>
          </div>
          <Link className="mc-button mc-button-primary" to={PROBLEMS}>
            Browse problems
          </Link>
        </div>
      </section>
    );
  }
  const next = nextProblem(topic);
  const first = topic.lesson.parts[0];
  const words = [
    `Topic ${topic.number} of ${path.total}`,
    lessonWords(topic),
    `${topic.solved} of ${topic.total} problems solved`,
  ].filter(Boolean);
  return (
    <section className="mc-today-pick-section" aria-labelledby="mc-today-pick">
      {heading}
      <div className="mc-today-pick">
        <span className="mc-today-tile" aria-hidden="true">
          <Braces className="lucide" />
        </span>
        <div className="mc-today-pick-text">
          <p className="mc-today-pick-name">{topic.name}</p>
          <p className="mc-today-pick-line">{words.join(" · ")}</p>
          <div
            className="mc-today-bar mc-today-bar-action"
            role="progressbar"
            aria-label={`${topic.name}: problems solved`}
            aria-valuemin={0}
            aria-valuemax={topic.total}
            aria-valuenow={topic.solved}
          >
            <i style={{ width: `${share(topic.solved, topic.total)}%` }} />
          </div>
        </div>
        <div className="mc-today-pick-buttons">
          {first && (
            // Until the lesson has its screen (#399), a lesson is its first wiki page.
            <Link className="mc-button" to={wikiPath(first.slug)}>
              Open lesson
            </Link>
          )}
          {next && (
            <Link className="mc-button mc-button-primary" to={problemPath(next.slug)}>
              Solve {next.title}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
