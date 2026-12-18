import { Link } from "react-router";
import { LEARN } from "../../addresses";
import { type Started, share } from "./model";

/** The topics started, most recent first: a name, a bar of the share solved, and "8/15". */
export function TopicProgress({ topics }: { topics: readonly Started[] }) {
  return (
    <section className="mc-today-section" aria-labelledby="mc-today-topics">
      <header className="mc-today-section-head">
        <h2 id="mc-today-topics">Progress by topic</h2>
        <Link className="mc-today-more" to={LEARN}>
          All topics
        </Link>
      </header>
      {topics.length === 0 ? (
        <p className="mc-today-quiet">Topics you start show up here.</p>
      ) : (
        <ul className="mc-today-topics">
          {topics.map(({ topic }) => (
            <li key={topic.slug} className="mc-today-topic">
              <span className="mc-today-topic-name">{topic.name}</span>
              <div
                className="mc-today-bar"
                role="progressbar"
                aria-label={`${topic.name}: problems solved`}
                aria-valuemin={0}
                aria-valuemax={topic.total}
                aria-valuenow={topic.solved}
              >
                <i style={{ width: `${share(topic.solved, topic.total)}%` }} />
              </div>
              <span className="mc-today-topic-count">
                {topic.solved}/{topic.total}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
