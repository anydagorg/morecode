import { Repeat } from "lucide-react";
import { type Review, solvedLine } from "../../reviews";
import "./review.css";

/**
 * Over the editor while a review goes on: "Review. Solved 7 days ago in 18:40." Nothing in it offers
 * the old code.
 */
export function ReviewBar({ review }: { review: Review }) {
  return (
    <p className="mc-review-bar">
      <Repeat className="lucide mc-review-icon" aria-hidden="true" />
      <span>
        <strong>Review.</strong> {solvedLine(review)}
      </span>
    </p>
  );
}
