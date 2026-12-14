import { Clock } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useNavigate } from "react-router";
import { useSolveTimer } from "../../shell/SolveTimer";
import { formatTime, shownSeconds } from "../../solveTimer";
import { problemPath } from "../problems/ProblemTable";

/**
 * Above the open wiki page: the full Wiki screen pauses the solve timer, and this is the way back
 * to the problem it holds. Coming back leaves it paused, ready to resume.
 */
export function WikiTimerBar() {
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
        onClick={() => void navigate({ pathname: problemPath(slug), search: state.search })}
      >
        Back to {state.title ?? slug}
      </button>
    </div>
  );
}
