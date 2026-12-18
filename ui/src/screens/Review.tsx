import { CalendarCheck } from "lucide-react";
import { useCallback } from "react";
import { Link } from "react-router";
import { PROBLEMS } from "../addresses";
import { useApi } from "../api/context";
import { dayLabel, type Review as ReviewOf, readReviews } from "../reviews";
import { ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { DIFFICULTIES } from "./problems/filters";
import { problemPath } from "./problems/ProblemTable";
import "./problems/problems.css";
import "./review/review.css";

/** One problem with a date: its name, its difficulty and when it comes back. */
function Row({ review }: { review: ReviewOf }) {
  const { problem, days, day } = review;
  return (
    <tr>
      <td>
        <Link className="mc-title" to={problemPath(problem.slug, { from: "review" })}>
          {problem.title}
        </Link>
      </td>
      <td className={`mc-difficulty-${problem.difficulty}`}>{DIFFICULTIES[problem.difficulty]}</td>
      <td className="mc-review-when">{days !== null && day !== null ? dayLabel(days, day) : ""}</td>
    </tr>
  );
}

function Reviews({ title, reviews }: { title: string; reviews: readonly ReviewOf[] }) {
  const id = `mc-review-${title.toLowerCase().replaceAll(" ", "-")}`;
  return (
    <section className="mc-review-section" aria-labelledby={id}>
      <h2 id={id}>
        {title} <span className="mc-review-count">{reviews.length}</span>
      </h2>
      <table className="mc-review-table">
        <thead>
          <tr>
            <th scope="col">Problem</th>
            <th scope="col">Difficulty</th>
            <th scope="col">Comes back</th>
          </tr>
        </thead>
        <tbody>
          {reviews.map((review) => (
            <Row key={review.problem.slug} review={review} />
          ))}
        </tbody>
      </table>
    </section>
  );
}

/**
 * `#/review`: the review queue as the server gives it (`GET /api/reviews`), what is due today and
 * what comes back later. Its own screen comes with #397 (docs/design/mvp.md, "Review"); until then
 * it is this list, each problem opened as a review.
 */
export function Review() {
  const api = useApi();
  const load = useCallback((signal: AbortSignal) => readReviews(api, signal), [api]);
  const result = useLoad(load);
  return (
    <div className="mc-page mc-review">
      <div className="mc-page-inner">
        <h1 className="mc-page-title">Review</h1>
        {result.status === "loading" && <Loading label="Reading the review queue…" />}
        {result.status === "error" && (
          <ErrorState
            title="Could not read the review queue"
            error={result.error}
            onRetry={result.reload}
          />
        )}
        {result.status === "ready" && (
          <>
            {result.data.today.length > 0 ? (
              <Reviews title="Due today" reviews={result.data.today} />
            ) : (
              <div className="mc-review-empty">
                <CalendarCheck aria-hidden="true" />
                <p>Nothing to review today. Solve a new problem and it comes back tomorrow.</p>
                <Link className="mc-button mc-button-primary" to={PROBLEMS}>
                  Find a problem
                </Link>
              </div>
            )}
            {result.data.coming.length > 0 && (
              <Reviews title="Coming up" reviews={result.data.coming} />
            )}
          </>
        )}
      </div>
    </div>
  );
}
