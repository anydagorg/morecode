import { Flame } from "lucide-react";
import type { Schemas } from "../../api/client";
import { inReview, type Reviews, streakWords } from "./model";

/**
 * The one line of numbers under the title: the streak with what keeps it, how many are due today and
 * how many are in review (so "11 in review" is not read as the day's work), then how many are solved
 * and mastered. A list, so a screen reader hears each number apart.
 */
export function Numbers({
  streak,
  reviews,
  solved,
  total,
}: {
  streak: Schemas["Streak"];
  reviews: Reviews;
  solved: number;
  total: number;
}) {
  const { lead, rest } = streakWords(streak, reviews.today.length);
  return (
    <ul className="mc-today-numbers" aria-label="Your numbers">
      <li className="mc-today-streak">
        <Flame className="lucide mc-today-flame" aria-hidden="true" />
        <span>
          {lead && <b>{lead}</b>}
          {lead && ". "}
          {rest}
        </span>
      </li>
      <li>
        <b>{reviews.today.length}</b> due today
      </li>
      <li>
        <b>{inReview(reviews)}</b> in review
      </li>
      <li className="mc-today-mastered">
        <b>{solved}</b> of {total} solved · <b>{reviews.mastered.length}</b> mastered
      </li>
    </ul>
  );
}
