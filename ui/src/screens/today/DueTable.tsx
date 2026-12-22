import { CalendarCheck } from "lucide-react";
import { Link } from "react-router";
import { PROBLEMS } from "../../addresses";
import { RowChevron, RowLink } from "../../components/RowLink";
import "../../components/list.css";
import { DueGroups } from "../review/DueGroups";
import { problemsIn } from "../review/groups";
import { dueCards, type QueueRow, rowAddress, rowDoes, rowKey, rowName } from "../review/queue";

/** A problem's main topic; none for a deck, or while the problem's topics are hidden. */
const topicOf = (row: QueueRow): string | undefined =>
  row.kind === "deck" || row.problem.topics_hidden ? undefined : row.problem.topics[0];

/** The rows of one group: each its own link (C3). A group of decks alone has no Topic column. */
function DueList({ rows }: { rows: readonly QueueRow[] }) {
  const topics = problemsIn(rows).length > 0;
  return (
    <div className="mc-list">
      <table className="mc-list-table">
        <thead className="mc-sr-only">
          <tr>
            <th scope="col">{topics ? "Problem" : "Deck"}</th>
            {topics && <th scope="col">Topic</th>}
            <th scope="col">Open</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const topic = topicOf(row);
            return (
              <tr key={rowKey(row)} className="mc-link-row">
                <td className="mc-list-name">
                  <RowLink to={rowAddress(row)} does={rowDoes(row)}>
                    {rowName(row)}
                  </RowLink>
                  {row.kind === "deck" && (
                    <span className="mc-today-cards">{dueCards(row)} due</span>
                  )}
                </td>
                {topics && (
                  <td className="mc-list-fact">
                    {topic !== undefined && <span className="mc-today-topic">{topic}</span>}
                  </td>
                )}
                <td className="mc-list-end">
                  <RowChevron />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Today's queue (S11), grouped by subject as Review's is once two have something due (C12): each
 * problem its title and topic, each deck its name and "15 cards due"; Review has the rest. How many
 * are due is in the line of numbers and on Start review, not here. Or the empty state, whose button
 * is not a primary one: Pick up has the action.
 */
export function DueForReview({ due }: { due: readonly QueueRow[] }) {
  return (
    <section className="mc-today-section" aria-labelledby="mc-today-due">
      <h2 className="mc-today-section-title" id="mc-today-due">
        Due for review
      </h2>
      {due.length === 0 ? (
        <div className="mc-today-empty">
          <CalendarCheck className="lucide" aria-hidden="true" />
          <p>Nothing to review today. Solve a new problem and it comes back tomorrow.</p>
          <Link className="mc-button" to={PROBLEMS}>
            Find a problem
          </Link>
        </div>
      ) : (
        <DueGroups rows={due} heading="h3" labels="several-due">
          {(group) => <DueList rows={group.rows} />}
        </DueGroups>
      )}
    </section>
  );
}
