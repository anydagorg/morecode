import { Braces } from "lucide-react";
import { type ReactNode, useSyncExternalStore } from "react";
import { Link } from "react-router";
import { lessonPath, PROBLEMS } from "../../addresses";
import { useApi } from "../../api/context";
import { useSolveTimer } from "../../shell/SolveTimer";
import { Loading } from "../../shell/states";
import { formatTime, shownSeconds } from "../../solveTimer";
import { DIFFICULTIES } from "../problems/filters";
import { problemPath } from "../problems/ProblemTable";
import { type HalfDone, useHalfDone } from "./halfDone";
import { currentTopic, lessonWords, nextProblem, type Path, type PathItem, share } from "./model";
import { savedDay } from "./words";

/**
 * Where to pick up. The problem left half done, when there is one (B2): "Continue <title>", with its
 * difficulty, its topic, its kept draft and the time on its clock, and Continue beside Open lesson.
 * Otherwise the topic the path is on: where it stands, a bar of its share solved, a way into its
 * lesson and its next problem that is not solved. Once every topic is done it says so.
 */
export function PickUp({ path }: { path: Path }) {
  const half = useHalfDone(useApi());
  const topic = currentTopic(path);
  if (path.topics.length === 0 && half.status === "none") return null;
  const section = (children: ReactNode) => (
    <section className="mc-today-pick-section" aria-labelledby="mc-today-pick">
      <h2 id="mc-today-pick" className="mc-today-section-title">
        Pick up where you left off
      </h2>
      {children}
    </section>
  );
  if (half.status === "loading") return section(<Loading label="Loading where you left off…" />);
  if (half.status === "ready") return section(<Continue half={half.halfDone} path={path} />);
  if (path.topics.length === 0) return null;
  if (!topic) {
    return section(
      <div className="mc-today-pick">
        <div className="mc-today-pick-text">
          <p className="mc-today-pick-line">Every topic on the path is done.</p>
        </div>
        <Link className="mc-button mc-button-primary" to={PROBLEMS}>
          Browse problems
        </Link>
      </div>,
    );
  }
  const next = nextProblem(topic);
  const words = [
    `Topic ${topic.number} of ${path.total}`,
    lessonWords(topic),
    `${topic.solved} of ${topic.total} problems solved`,
  ].filter(Boolean);
  return section(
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
        {topic.lesson.parts.length > 0 && (
          <Link className="mc-button" to={lessonPath(topic.slug)}>
            Open lesson
          </Link>
        )}
        {next && (
          <Link className="mc-button mc-button-primary" to={problemPath(next.slug)}>
            Solve {next.title}
          </Link>
        )}
      </div>
    </div>,
  );
}

/**
 * The lesson Open lesson leads to beside Continue: the problem's own topic's, or, while its topics
 * are hidden (its topic is not to be given away), the path's current one. None without parts.
 */
function lessonOf(half: HalfDone, path: Path): PathItem | undefined {
  const { slug, topics_hidden } = half.problem;
  const own = topics_hidden
    ? undefined
    : path.topics.find((topic) => topic.problems.some((problem) => problem.slug === slug));
  const topic = own ?? currentTopic(path) ?? undefined;
  return topic && topic.lesson.parts.length > 0 ? topic : undefined;
}

/** The seconds on the problem's clock while the timer holds it for the reader's return; else 0. */
function useClockOf(slug: string): number {
  const timer = useSolveTimer();
  const state = useSyncExternalStore(timer.subscribe, timer.snapshot);
  return state.pausedFrom === slug ? shownSeconds(state) : 0;
}

function Continue({ half, path }: { half: HalfDone; path: Path }) {
  const { problem, draftSavedAt } = half;
  const clock = useClockOf(problem.slug);
  const [topic] = problem.topics_hidden ? [] : problem.topics;
  const lesson = lessonOf(half, path);
  const words = [
    DIFFICULTIES[problem.difficulty],
    topic,
    draftSavedAt !== null && `your draft from ${savedDay(draftSavedAt)} is kept`,
    clock > 0 && `${formatTime(clock)} on its clock`,
  ].filter(Boolean);
  return (
    <div className="mc-today-pick">
      <span className="mc-today-tile" aria-hidden="true">
        <Braces className="lucide" />
      </span>
      <div className="mc-today-pick-text">
        <p className="mc-today-pick-name">Continue {problem.title}</p>
        <p className="mc-today-pick-line">{words.join(" · ")}</p>
      </div>
      <div className="mc-today-pick-buttons">
        {lesson && (
          <Link className="mc-button" to={lessonPath(lesson.slug)}>
            Open lesson
          </Link>
        )}
        <Link
          className="mc-button mc-button-primary"
          to={half.to}
          aria-label={`Continue ${problem.title}`}
        >
          Continue
        </Link>
      </div>
    </div>
  );
}
