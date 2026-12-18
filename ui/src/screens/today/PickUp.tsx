import { Link } from "react-router";
import { lessonPath, PROBLEMS } from "../../addresses";
import { TopicIcon } from "../../topics/TopicIcon";
import { problemPath } from "../problems/ProblemTable";
import {
  lessonWords,
  nextProblem,
  type Path,
  type PathItem,
  type PickUpState,
  pickUpState,
  readTime,
  share,
} from "./model";

/** The card's heading and its body, as each state of `pickUpState` makes them. */
interface Card {
  readonly heading: string;
  readonly topic?: PathItem;
  /** The words under the topic's name. */
  readonly words?: string;
  /** Whether the topic's share solved is drawn: not for a topic with no problems. */
  readonly bar?: boolean;
  readonly buttons: React.ReactNode;
}

/**
 * Where the learner stands, as a card. Every state gives its own heading, words and buttons, and at
 * most one primary button: `primary` is false while the screen's own primary, Start review, is on
 * the page.
 */
function cardOf(path: Path, state: PickUpState, primary: boolean): Card {
  const main = primary ? "mc-button mc-button-primary" : "mc-button";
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
      topic,
      words: [`Topic ${topic.number} of ${path.total}`, topic.group, readTime(topic)]
        .filter(Boolean)
        .join(" · "),
      bar: topic.total > 0,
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
    topic,
    words: [
      `Topic ${topic.number} of ${path.total}`,
      lessonWords(topic),
      topic.total > 0 ? `${topic.solved} of ${topic.total} problems solved` : null,
    ]
      .filter(Boolean)
      .join(" · "),
    bar: topic.total > 0,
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

/**
 * The topic the path is on: where it stands, a bar of its share solved, a way into its lesson and
 * its next problem that is not solved. On a first start it is "Start here" with the first lesson;
 * once every topic is done it says so. `primary` is whether its main button is the screen's one
 * primary: not while something is due, as Start review is then.
 */
export function PickUp({ path, primary }: { path: Path; primary: boolean }) {
  const state = pickUpState(path);
  if (!state) return null;
  const card = cardOf(path, state, primary);
  return (
    <section className="mc-today-pick-section" aria-labelledby="mc-today-pick">
      <h2 id="mc-today-pick" className="mc-today-section-title">
        {card.heading}
      </h2>
      <div className="mc-today-pick">
        {card.topic && (
          <span className="mc-today-tile" aria-hidden="true">
            <TopicIcon topic={card.topic.name} size={20} />
          </span>
        )}
        <div className="mc-today-pick-text">
          {card.topic && <p className="mc-today-pick-name">{card.topic.name}</p>}
          <p className="mc-today-pick-line">{card.words}</p>
          {card.topic && card.bar && (
            <div
              className="mc-today-bar mc-today-bar-action"
              role="progressbar"
              aria-label={`${card.topic.name}: problems solved`}
              aria-valuemin={0}
              aria-valuemax={card.topic.total}
              aria-valuenow={card.topic.solved}
            >
              <i style={{ width: `${share(card.topic.solved, card.topic.total)}%` }} />
            </div>
          )}
        </div>
        <div className="mc-today-pick-buttons">{card.buttons}</div>
      </div>
    </section>
  );
}
