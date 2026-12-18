import { CalendarCheck } from "lucide-react";
import { Link } from "react-router";
import { PROBLEMS, REVIEW } from "../../addresses";
import { ReviewStep, reviewStepOf } from "../../components/ReviewStep";
import { problemPath } from "../problems/ProblemTable";
import { aboutMinutes, lastSolved, type Review } from "./model";
import { DifficultyPill, TopicPill } from "./Pill";

/** Where a review opens: the problem as a review, with the whole queue to walk with the arrows. */
export const reviewPath = (slug: string, queue: readonly string[]) =>
  problemPath(slug, { from: "review", queue });

/** The problems due today with their step, and "View queue"; or the empty state. */
export function DueForReview({
  due,
  estimateSeconds,
}: {
  due: readonly Review[];
  estimateSeconds: number | null | undefined;
}) {
  const queue = due.map((one) => one.problem.slug);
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
          <Link className="mc-button mc-button-primary" to={PROBLEMS}>
            Find a problem
          </Link>
        </div>
      ) : (
        <table className="mc-today-table">
          <thead>
            <tr>
              <th scope="col">Problem</th>
              <th scope="col">Topic</th>
              <th scope="col">Difficulty</th>
              <th scope="col">Step</th>
              <th scope="col">Last solved</th>
              <th scope="col">
                <span className="mc-sr-only">Review</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {due.map((one) => {
              const { problem } = one;
              const step = reviewStepOf(one.step);
              // While topics are hidden, nothing on a problem says what it is about.
              const topic = problem.topics_hidden ? undefined : problem.topics[0];
              const to = reviewPath(problem.slug, queue);
              return (
                <tr key={problem.slug}>
                  <td>
                    <Link className="mc-today-problem" to={to}>
                      {problem.title}
                    </Link>
                  </td>
                  <td>{topic && <TopicPill name={topic} />}</td>
                  <td>
                    <DifficultyPill difficulty={problem.difficulty} />
                  </td>
                  <td>{step !== null && <ReviewStep step={step} />}</td>
                  <td className="mc-today-when">{lastSolved(one.solved_at)}</td>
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
