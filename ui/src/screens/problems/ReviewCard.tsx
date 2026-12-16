import { Repeat } from "lucide-react";
import { useId } from "react";
import { useNavigate } from "react-router";
import type { Review } from "../../reviews";
import { problemPath } from "./ProblemTable";

/**
 * Over the filters, while something is due: "3 to review today", their titles in order on one line,
 * and Start, which opens the first, the longest overdue. Filters and sets do not change it.
 */
export function ReviewCard({ today }: { today: readonly Review[] }) {
  const navigate = useNavigate();
  const heading = useId();
  const titles = useId();
  const first = today[0]?.problem;
  if (!first) return null;
  const names = today.map((one) => one.problem.title).join(", ");
  return (
    <section className="mc-review-card" aria-labelledby={heading}>
      <Repeat className="lucide mc-review-card-icon" aria-hidden="true" />
      <div className="mc-review-card-text">
        <h2 id={heading}>{today.length} to review today</h2>
        <p id={titles} className="mc-review-card-titles" title={names}>
          {names}
        </p>
      </div>
      <button
        type="button"
        className="mc-button mc-review-start"
        aria-label={`Start: ${first.title}`}
        aria-describedby={titles}
        onClick={() => void navigate(problemPath(first.slug, { from: "review" }))}
      >
        Start
      </button>
    </section>
  );
}
