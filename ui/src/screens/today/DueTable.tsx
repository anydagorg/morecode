import { CalendarCheck, Play } from "lucide-react";
import { Link } from "react-router";
import { PROBLEMS, REVIEW } from "../../addresses";
import { ListAction } from "../../components/ListAction";
import { problemPath } from "../problems/ProblemTable";
import {
  dueCards,
  type QueueRow,
  rowAddress,
  rowKey,
  rowName,
  SUBJECT_NAMES,
} from "../review/queue";
import { aboutMinutes } from "./model";
import { TopicPill } from "./Pill";

/** Where a review opens: the problem as a review, whose arrows go along the problems due. */
export const reviewPath = (slug: string) => problemPath(slug, { from: "review" });

/** What a row's pill says: a problem's main topic, or a deck's subject and its cards due. */
function pillOf(row: QueueRow): string | undefined {
  if (row.kind === "deck") return `${SUBJECT_NAMES[row.subject]} · ${dueCards(row)}`;
  // While topics are hidden, nothing on a problem says what it is about.
  return row.problem.topics_hidden ? undefined : row.problem.topics[0];
}

/**
 * Today's queue (S11): each problem due a title, its topic and Review, each deck with cards due its
 * topic, "System design · 3 cards" and Review (the Review screen has the rest), and "View queue";
 * or the empty state, whose button is not a primary one: Pick up has the action.
 */
export function DueForReview({
  due,
  estimateSeconds,
}: {
  due: readonly QueueRow[];
  estimateSeconds: number | null | undefined;
}) {
  const about = aboutMinutes(estimateSeconds);
  return (
    <section className="mc-today-section" aria-labelledby="mc-today-due">
      <header className="mc-today-section-head">
        <h2 id="mc-today-due">Due for review</h2>
        <span className="mc-today-count">
          {due.length}
          {about && due.length > 0 ? ` · ${about}` : ""}
        </span>
        <Link className="mc-today-more" to={REVIEW}>
          View queue
        </Link>
      </header>
      {due.length === 0 ? (
        <div className="mc-today-empty">
          <CalendarCheck className="lucide" aria-hidden="true" />
          <p>Nothing to review today. Solve a new problem and it comes back tomorrow.</p>
          <Link className="mc-button" to={PROBLEMS}>
            Find a problem
          </Link>
        </div>
      ) : (
        <div className="mc-list">
          <table className="mc-list-table">
            <thead className="mc-sr-only">
              <tr>
                <th scope="col">Problem</th>
                <th scope="col">Topic</th>
                <th scope="col">Review</th>
              </tr>
            </thead>
            <tbody>
              {due.map((row) => {
                const name = rowName(row);
                const pill = pillOf(row);
                const to = rowAddress(row);
                return (
                  <tr key={rowKey(row)}>
                    <td className="mc-list-name">
                      <Link className="mc-list-link mc-today-problem" to={to}>
                        {name}
                      </Link>
                    </td>
                    <td className="mc-list-fact">{pill && <TopicPill name={pill} />}</td>
                    <td className="mc-list-end">
                      <ListAction to={to} word="Review" name={name} icon={Play} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
