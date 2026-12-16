import { Flame } from "lucide-react";
import type { Schemas } from "../../api/client";
import { streakWords } from "./words";

/** The streak, with how it stands today. `first` is a start with nothing done in any area. */
export function Streak({ streak, first }: { streak: Schemas["Streak"]; first: boolean }) {
  const { big, small } = streakWords(streak, first);
  return (
    <div className="mc-streak">
      <Flame className="lucide mc-streak-icon" aria-hidden="true" />
      <p className="mc-streak-text">
        <b>{big}</b>
        <span>{small}</span>
      </p>
    </div>
  );
}
