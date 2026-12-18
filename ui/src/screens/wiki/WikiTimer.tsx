import { Clock } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useNavigate } from "react-router";
import { useApi } from "../../api/context";
import { useSolveTimer } from "../../shell/SolveTimer";
import { formatTime, shownSeconds } from "../../solveTimer";
import { lastOpened } from "../problems/lastOpened";
import { problemPath } from "../problems/ProblemTable";

/**
 * Above Learn, a lesson and a page in no lesson: leaving a problem for them pauses the solve timer,
 * and this is the way back to the problem it holds. Coming back leaves it paused, ready to resume.
 */
export function WikiTimerBar() {
  const api = useApi();
  const timer = useSolveTimer();
  const state = useSyncExternalStore(timer.subscribe, timer.snapshot);
  const navigate = useNavigate();
  const slug = state.pausedFrom;
  if (slug === null) return null;
  return (
    <div className="mc-wiki-timer" role="status">
      <Clock aria-hidden="true" />
      <span>Timer paused at {formatTime(shownSeconds(state))}.</span>
      <button
        type="button"
        className="mc-button"
        // The address it was left at, its set included, as Continue on Today has it.
        onClick={() => {
          const last = lastOpened(api);
          void navigate(last?.slug === slug ? last : problemPath(slug));
        }}
      >
        Back to {state.title ?? slug}
      </button>
    </div>
  );
}
