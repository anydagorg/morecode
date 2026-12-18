import { CalendarCheck } from "lucide-react";
import { Link } from "react-router";
import { PROBLEMS, REVIEW } from "../../addresses";
import { problemPath } from "../problems/ProblemTable";
import { aboutMinutes, type Review } from "./model";
import { TopicPill } from "./Pill";

/** Where a review opens: the problem as a review, whose arrows go along the problems due. */
export const reviewPath = (slug: string) => problemPath(slug, { from: "review" });

/**
 * The problems due today, each a title, its topic and Review (the Review screen has the rest), and
 * "View queue"; or the empty state, whose button is not a primary one: Pick up has the action.
 */
export function DueForReview({
  due,
  estimateSeconds,
}: {
  due: readonly Review[];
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
        <table className="mc-today-table">
          <thead className="mc-sr-only">
            <tr>
              <th scope="col">Problem</th>
              <th scope="col">Topic</th>
              <th scope="col">Review</th>
            </tr>
          </thead>
          <tbody>
            {due.map((one) => {
              const { problem } = one;
              // While topics are hidden, nothing on a problem says what it is about.
              const topic = problem.topics_hidden ? undefined : problem.topics[0];
              const to = reviewPath(problem.slug);
              return (
                <tr key={problem.slug}>
                  <td>
                    <Link className="mc-today-problem" to={to}>
                      {problem.title}
                    </Link>
                  </td>
                  <td>{topic && <TopicPill name={topic} />}</td>
                  <td className="mc-today-action">
                    <Link
                      className="mc-button mc-today-small"
                      to={to}
                      aria-label={`Review ${problem.title}`}
                    >
                      Review
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
