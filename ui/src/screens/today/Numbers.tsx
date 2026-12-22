import { Flame } from "lucide-react";
import type { Schemas } from "../../api/client";
import { aboutMinutes, streakWords } from "./model";

/**
 * The one line of numbers under the title: the streak with what keeps it, how many are due with the
 * time they take, how many problems are solved, and with flashcards how many are known. What is in
 * review and what is mastered are the counts on Review's tabs, not here (C12). A list, so a screen reader hears each number apart.
 */
export function Numbers({
  streak,
  due,
  estimateSeconds,
  solved,
  total,
  cards,
}: {
  streak: Schemas["Streak"];
  /** The queue's rows: a deck with cards due is one, as on the Review badge (S12). */
  due: number;
  /** The server's estimate for them; none when it has none. */
  estimateSeconds: number | null | undefined;
  solved: number;
  total: number;
  /** The flashcards, and how many are known (S13); none without a pack that has cards. */
  cards?: { readonly known: number; readonly total: number };
}) {
  const about = due > 0 ? aboutMinutes(estimateSeconds) : "";
  const { lead, rest } = streakWords(streak, due);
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
        <b>{due}</b> due{about && ` · ${about}`}
      </li>
      <li className="mc-today-solved">
        <b>{solved}</b> of {total} solved
      </li>
      {cards && cards.total > 0 && (
        <li>
          <b>{cards.known}</b> of {cards.total} cards known
        </li>
      )}
    </ul>
  );
}
