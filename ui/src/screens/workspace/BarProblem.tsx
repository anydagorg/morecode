import { EyeOff, Star } from "lucide-react";
import { useRef } from "react";
import { flushSync } from "react-dom";
import type { Schemas } from "../../api/client";
import { useApi } from "../../api/context";
import { BarPortal } from "../../shell/WorkspaceBar";
import { TopicIcon } from "../../topics/TopicIcon";
import { DIFFICULTIES } from "../problems/filters";
import { useStars } from "../problems/useStars";
import "./bar.css";

type Problem = Schemas["ProblemDetail"];

/**
 * The workspace's part of the bar, after "‹ Problems": "/", the name, its Difficulty and Topic
 * pills (the main topic first) and its star. While the topics are hidden the pill says so, with Show.
 */
export function BarProblem({
  problem,
  topicsHidden,
  onShowTopics,
}: {
  problem: Problem;
  topicsHidden: boolean;
  onShowTopics: () => void;
}) {
  const api = useApi();
  const pills = useRef<HTMLSpanElement>(null);
  const { stars, toggle, error } = useStars(api);
  const starred = stars.get(problem.slug) ?? problem.starred;
  const show = () => {
    flushSync(onShowTopics);
    // The button is gone: the focus stays where it was, on what it showed.
    pills.current?.focus();
  };
  return (
    <BarPortal side="problem">
      <span className="mc-bar-slash" aria-hidden="true">
        /
      </span>
      <span className="mc-bar-name" title={problem.title}>
        {problem.title}
      </span>
      <span className="mc-bar-pills" ref={pills} tabIndex={-1}>
        <span className={`mc-pill mc-bar-pill mc-bar-${problem.difficulty}`}>
          {DIFFICULTIES[problem.difficulty]}
        </span>
        {topicsHidden ? (
          <span className="mc-pill mc-pill-hidden">
            <EyeOff aria-hidden="true" />
            Topic hidden
            <button
              type="button"
              className="mc-pill-show"
              aria-label="Show the topic"
              onClick={show}
            >
              Show
            </button>
          </span>
        ) : (
          problem.topics.map((topic, at) => (
            <span key={topic} className={at === 0 ? "mc-pill mc-pill-main" : "mc-pill"}>
              <TopicIcon topic={topic} size={15} />
              {topic}
            </span>
          ))
        )}
      </span>
      <button
        type="button"
        className="mc-bar-star"
        aria-pressed={starred}
        aria-label={`Star ${problem.title}`}
        title={starred ? "Starred" : "Star"}
        onClick={() => toggle({ ...problem, starred })}
      >
        <Star aria-hidden="true" />
      </button>
      {error && (
        <span className="mc-ws-error" role="alert">
          {error}
        </span>
      )}
    </BarPortal>
  );
}
