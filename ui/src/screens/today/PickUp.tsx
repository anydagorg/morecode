import { type ReactNode, useSyncExternalStore } from "react";
import { Link } from "react-router";
import { ALGORITHMS, lessonPath, PROBLEMS, type SubjectId, studyAddress } from "../../addresses";
import { useApi } from "../../api/context";
import { useSolveTimer } from "../../shell/SolveTimer";
import { Loading } from "../../shell/states";
import { formatTime, shownSeconds } from "../../solveTimer";
import { hasTopicIcon, TopicIcon } from "../../topics/TopicIcon";
import { DIFFICULTIES } from "../problems/filters";
import { problemPath } from "../problems/ProblemTable";
import { type HalfDone, useHalfDone } from "./halfDone";
import {
  currentTopic,
  lessonWords,
  nextProblem,
  type Path,
  type PathItem,
  type PickUpState,
  pickUpState,
  readTime,
  share,
} from "./model";
import { savedDay } from "./words";

/** The card's heading and its body, as each state makes them. */
interface Card {
  readonly heading: string;
  /** The topic whose drawing is the tile: none for a topic with no drawing, or one not to be given away (""). */
  readonly icon?: string;
  readonly name?: string;
  /** The words under the name. */
  readonly words: string;
  /** The topic whose share solved is drawn as a bar: not for one with no problems. */
  readonly bar?: PathItem;
  readonly buttons: ReactNode;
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

/**
 * The problem left half done (B2): "Continue <title>", with its difficulty, its topic, its kept
 * draft and the time on its clock, and Continue beside Open lesson.
 */
function continueCard(half: HalfDone, path: Path, clock: number, main: string): Card {
  const { problem, draftSavedAt } = half;
  const [topic] = problem.topics_hidden ? [] : problem.topics;
  const lesson = lessonOf(half, path);
  return {
    heading: "Pick up where you left off",
    icon: topic ?? "",
    name: `Continue ${problem.title}`,
    words: [
      DIFFICULTIES[problem.difficulty],
      topic,
      draftSavedAt !== null && `your draft from ${savedDay(draftSavedAt)} is kept`,
      clock > 0 && `${formatTime(clock)} on its clock`,
    ]
      .filter(Boolean)
      .join(" · "),
    buttons: (
      <>
        {lesson && (
          <Link className="mc-button" to={lessonPath(lesson.slug)}>
            Open lesson
          </Link>
        )}
        <Link className={main} to={half.to} aria-label={`Continue ${problem.title}`}>
          Continue
        </Link>
      </>
    ),
  };
}

/**
 * The card for where the learner stands on the path, from `pickUpState`. Every state gives its own
 * heading, words and buttons, and at most one primary button: `main` is the primary's class, or the
 * plain button's while the screen's own primary, Start review, is on the page.
 */
function pathCard(state: PickUpState, main: string): Card {
  if (state.kind === "done") {
    return {
      heading: "Pick up where you left off",
      words: "Every topic on the path is done.",
      buttons: (
        <Link className={main} to={PROBLEMS}>
          Browse problems
        </Link>
      ),
    };
  }
  const { topic } = state;
  const lesson = topic.lesson.parts.length > 0;
  const next = nextProblem(topic);
  if (state.kind === "start") {
    // A first start reads the first lesson; with no lesson, the first problem is the way in.
    return {
      heading: "Start here",
      icon: topic.name,
      name: topic.name,
      words: [topic.group, readTime(topic)].filter(Boolean).join(" · "),
      bar: topic.total > 0 ? topic : undefined,
      buttons: lesson ? (
        <Link className={main} to={lessonPath(topic.slug)}>
          Read {topic.name}
        </Link>
      ) : (
        next && (
          <Link className={main} to={problemPath(next.slug)}>
            Solve {next.title}
          </Link>
        )
      ),
    };
  }
  return {
    heading: "Pick up where you left off",
    icon: topic.name,
    name: topic.name,
    words: [
      lessonWords(topic),
      topic.total > 0 ? `${topic.solved} of ${topic.total} problems solved` : null,
    ]
      .filter(Boolean)
      .join(" · "),
    bar: topic.total > 0 ? topic : undefined,
    buttons: (
      <>
        {lesson && (
          <Link className="mc-button" to={lessonPath(topic.slug)}>
            Open lesson
          </Link>
        )}
        {next && (
          <Link className={main} to={problemPath(next.slug)}>
            Solve {next.title}
          </Link>
        )}
      </>
    ),
  };
}

/** The path of a subject that has no problems, with the name the server says (S13). */
export interface SubjectPath {
  readonly subject: SubjectId;
  readonly name: string;
  readonly path: Path;
}

/**
 * The card of a subject with no problems (S13: System design and every one after it), when its
 * current topic is half done: "Continue Caching", "System design · 1 of 4 lesson parts read · 6 of
 * 14 cards known", Open lesson and Study (its due cards, or every card when none is due). None when
 * nothing there is started.
 */
function subjectCard({ subject, name, path }: SubjectPath, main: string): Card | null {
  const topic = currentTopic(path);
  if (topic?.state !== "in_progress") return null;
  const due = topic.due;
  return {
    heading: "Pick up where you left off",
    name: `Continue ${topic.name}`,
    words: [
      name,
      lessonWords(topic),
      topic.cards > 0 ? `${topic.known} of ${topic.cards} cards known` : null,
    ]
      .filter(Boolean)
      .join(" · "),
    buttons: (
      <>
        {topic.lesson.parts.length > 0 && (
          <Link className="mc-button" to={lessonPath(topic.slug, undefined, subject)}>
            Open lesson
          </Link>
        )}
        {topic.cards > 0 && (
          <Link
            className={main}
            to={studyAddress(subject, topic.slug, due > 0 ? undefined : { all: true })}
          >
            {due > 0 ? `Study ${due} ${due === 1 ? "card" : "cards"}` : "Study cards"}
          </Link>
        )}
      </>
    ),
  };
}

/** One card of Pick up: its tile (only for a topic with a drawing), its name and words, its bar and its buttons. */
function CardView({ card }: { card: Card }) {
  return (
    <div className="mc-today-pick">
      {card.icon !== undefined && hasTopicIcon(card.icon) && (
        <span className="mc-today-tile" aria-hidden="true">
          <TopicIcon topic={card.icon} size={20} />
        </span>
      )}
      <div className="mc-today-pick-text">
        {card.name && <p className="mc-today-pick-name">{card.name}</p>}
        <p className="mc-today-pick-line">{card.words}</p>
        {card.bar && (
          <div
            className="mc-today-bar mc-today-bar-action"
            role="progressbar"
            aria-label={`${card.bar.name}: problems solved`}
            aria-valuemin={0}
            aria-valuemax={card.bar.total}
            aria-valuenow={card.bar.solved}
          >
            <i style={{ width: `${share(card.bar.solved, card.bar.total)}%` }} />
          </div>
        )}
      </div>
      <div className="mc-today-pick-buttons">{card.buttons}</div>
    </div>
  );
}

/**
 * Where to pick up. The problem left half done, when there is one (B2), as Continue. Otherwise the
 * topic the path is on: where it stands, a bar of its share solved, a way into its lesson and its
 * next problem that is not solved; on a first start it is "Start here" with the first lesson; once
 * every topic is done it says so. `primary` is whether its main button is the screen's one primary:
 * not while something is due, as Start review is then.
 */
export function PickUp({
  path,
  others = [],
  primary,
}: {
  path: Path;
  /** The paths of the subjects with no problems (S13): a card each under the first. */
  others?: readonly SubjectPath[];
  primary: boolean;
}) {
  const half = useHalfDone(useApi());
  const clock = useClockOf(half.status === "ready" ? half.halfDone.problem.slug : "");
  const state = pickUpState(path);
  const main = primary ? "mc-button mc-button-primary" : "mc-button";
  const section = (heading: string, children: ReactNode) => (
    <section className="mc-today-pick-section" aria-labelledby="mc-today-pick">
      <h2 id="mc-today-pick" className="mc-today-section-title">
        {heading}
      </h2>
      {children}
    </section>
  );
  if (half.status === "loading") {
    return section("Pick up where you left off", <Loading label="Loading where you left off…" />);
  }
  const card =
    half.status === "ready"
      ? continueCard(half.halfDone, path, clock, main)
      : state && pathCard(state, main);
  // By subject, as two of them may have a topic of the same name.
  const cards: [string, Card][] = card ? [[ALGORITHMS, card]] : [];
  for (const other of others) {
    // The one primary button is the first card's: a later one has it only when it is alone.
    const next = subjectCard(other, cards.length === 0 ? main : "mc-button");
    if (next) cards.push([other.subject, next]);
  }
  const [first] = cards;
  if (!first) return null;
  if (cards.length === 1) return section(first[1].heading, <CardView card={first[1]} />);
  return section(
    first[1].heading,
    <div className="mc-today-pick-list">
      {cards.map(([subject, one]) => (
        <CardView key={subject} card={one} />
      ))}
    </div>,
  );
}
