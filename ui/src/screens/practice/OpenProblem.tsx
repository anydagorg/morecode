import { Clock, Play } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Link } from "react-router";
import type { Schemas } from "../../api/client";
import { useSolveTimer } from "../../shell/SolveTimer";
import { formatTime, shownSeconds } from "../../solveTimer";
import { TopicIcon } from "../../topics/TopicIcon";
import { DIFFICULTIES } from "../problems/filters";
import "./practice.css";

/** Practice's open problem, as the panel and the List show it (docs/architecture/ui.md, "Practice"). */
export interface OpenProblem {
  readonly problem: Schemas["ProblemSummary"];
  /** Its whole address, its set or origin included: what Continue opens. */
  readonly to: { readonly pathname: string; readonly search: string };
}

/** The mark on the open problem's row. */
export function OpenMark() {
  return <span className="mc-open-mark">Open</span>;
}

/**
 * At the set with no topic selected, the Roadmap's panel offers the open problem: its title, topic
 * and difficulty, the time on its clock (when it has one), and Continue, which opens it with its
 * origin, so the code and the way back are as they were left.
 */
export function OpenProblemCard({ open }: { open: OpenProblem }) {
  const timer = useSolveTimer();
  const state = useSyncExternalStore(timer.subscribe, timer.snapshot);
  const { problem } = open;
  const topic = problem.topics_hidden ? undefined : problem.topics[0];
  // Held by the timer while another screen, such as this one, is open.
  const clock =
    (state.slug === problem.slug || state.pausedFrom === problem.slug) && state.phase !== "idle";
  const held = state.phase === "paused" || state.phase === "zero";
  return (
    <section className="mc-open-card" aria-labelledby="mc-open-title">
      <h3 id="mc-open-title">Open problem</h3>
      <p className="mc-open-name">{problem.title}</p>
      <p className="mc-open-facts">
        {topic && (
          <span>
            <TopicIcon topic={topic} size={14} />
            {topic}
          </span>
        )}
        <span className={`mc-difficulty-${problem.difficulty}`}>
          {DIFFICULTIES[problem.difficulty]}
        </span>
        {clock && (
          <span>
            <Clock aria-hidden="true" />
            {formatTime(shownSeconds(state))}
            {held && " paused"}
          </span>
        )}
      </p>
      <Link className="mc-button" to={open.to}>
        <Play aria-hidden="true" />
        Continue
        <span className="mc-sr-only"> {problem.title}</span>
      </Link>
    </section>
  );
}
