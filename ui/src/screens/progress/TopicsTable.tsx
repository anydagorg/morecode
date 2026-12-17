import { Link, useNavigate } from "react-router";
import type { Schemas } from "../../api/client";
import { formatTime } from "../../solveTimer";
import { TopicIcon } from "../../topics/TopicIcon";
import { roadmapAddress } from "../practice/address";

type Topic = Schemas["StatsTopic"];

const RANK_NOTE = "A topic is ranked once you have solved three of its problems.";

/** The time a topic usually takes: the median the server sent, or a dash when none was timed. */
function usualTime(seconds: number | null): string {
  return seconds === null ? "–" : formatTime(Math.round(seconds));
}

/**
 * The ranked topics, weakest first, in the server's order. A topic that a roadmap has links to it
 * (and a click anywhere on the row does the same); one no roadmap has is plain text.
 */
export function TopicsTable({
  topics,
  roadmapTopics,
}: {
  topics: readonly Topic[];
  /** The roadmap's id for each topic a roadmap has; empty for the first, which has none in its address. */
  roadmapTopics: ReadonlyMap<string, string>;
}) {
  const navigate = useNavigate();
  const ranked = topics.filter((topic) => topic.ranked);
  return (
    <section className="mc-progress-section" aria-labelledby="mc-topics-heading">
      <h2 id="mc-topics-heading">Topics to work on</h2>
      {ranked.length > 0 && (
        <div className="mc-topics-box">
          <table className="mc-topics-table" aria-label="Topics to work on">
            <thead>
              <tr>
                <th scope="col">Topic</th>
                <th scope="col" className="mc-col-solved">
                  Solved
                </th>
                <th scope="col" className="mc-col-rft">
                  Right first time
                </th>
                <th scope="col" className="mc-col-usual">
                  Usual time
                </th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((topic) => {
                const roadmap = roadmapTopics.get(topic.name);
                // The first roadmap is the one with no id in the address.
                const to =
                  roadmap === undefined
                    ? undefined
                    : roadmapAddress(roadmap || undefined, topic.name);
                const share = topic.solved > 0 ? (topic.right_first_time / topic.solved) * 100 : 0;
                const name = (
                  <>
                    <TopicIcon topic={topic.name} size={18} />
                    <span>{topic.name}</span>
                  </>
                );
                return (
                  <tr
                    key={topic.name}
                    className={to ? "mc-topic-row mc-topic-linked" : "mc-topic-row"}
                    onClick={
                      to
                        ? (event) => {
                            if ((event.target as Element).closest("a, button")) return;
                            navigate(to);
                          }
                        : undefined
                    }
                  >
                    <td className="mc-topic-name">
                      {to ? (
                        <Link className="mc-topic-link" to={to}>
                          {name}
                        </Link>
                      ) : (
                        <span className="mc-topic-plain">{name}</span>
                      )}
                    </td>
                    <td className="mc-col-solved">
                      {topic.solved} of {topic.total}
                    </td>
                    <td className="mc-col-rft">
                      <span className="mc-topic-rft">
                        <span className="mc-progress-track mc-rft-track" aria-hidden="true">
                          <span
                            className="mc-progress-fill mc-rft-fill"
                            style={{ width: `${share}%` }}
                          />
                        </span>
                        <span className="mc-topic-rft-text">
                          {topic.right_first_time} of {topic.solved}
                        </span>
                      </span>
                    </td>
                    <td className="mc-col-usual">{usualTime(topic.usual_time_seconds)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mc-topics-note">{RANK_NOTE}</p>
    </section>
  );
}
