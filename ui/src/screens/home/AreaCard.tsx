import { useId } from "react";
import { Link, useNavigate } from "react-router";
import type { Schemas } from "../../api/client";
import { DIFFICULTIES } from "../problems/filters";
import { problemPath } from "../problems/ProblemTable";
import { wikiPath } from "../wiki/links";
import { about, draftDay, plural } from "./words";

type Area = Schemas["Area"];
type Step = Schemas["Step"];

/** One step: its title, what it is about, and the button that does it. */
function StepRow({
  number,
  title,
  detail,
  button,
  label,
  main,
  to,
}: {
  number: number;
  title: string;
  /** The line under the title; the first part may be cut, the rest never is. */
  detail: { cut: string; rest: string };
  button: string;
  /** The button's whole name, which says what it opens. */
  label: string;
  main?: boolean;
  to: string;
}) {
  const navigate = useNavigate();
  const text = useId();
  return (
    <li className="mc-home-step">
      <span className="mc-home-step-number" aria-hidden="true">
        {number}
      </span>
      <span className="mc-home-step-text" id={text}>
        <b>{title}</b>
        <span className="mc-home-step-detail">
          <span className="mc-home-step-cut" title={detail.cut}>
            {detail.cut}
          </span>
          {detail.rest && <span className="mc-home-step-rest">{detail.rest}</span>}
        </span>
      </span>
      <button
        type="button"
        className={main ? "mc-button mc-home-go mc-home-start" : "mc-button mc-home-go"}
        aria-label={label}
        aria-describedby={text}
        onClick={() => void navigate(to)}
      >
        {button}
      </button>
    </li>
  );
}

/** What each kind of step says and opens. `first` is a first start: nothing is solved yet. */
function Step({ step, number, first }: { step: Step; number: number; first: boolean }) {
  if (step.kind === "review") {
    const [next] = step.problems;
    if (!next) return null;
    const names = step.problems.map((one) => one.problem.title).join(", ");
    return (
      <StepRow
        number={number}
        title={`Review ${plural(step.problems.length, "problem")}`}
        detail={{
          cut: names,
          rest: step.estimate_seconds ? ` · ${about(step.estimate_seconds)}` : "",
        }}
        button="Start"
        label={`Start: ${next.problem.title}`}
        main
        // What Start did on the problem list: the first, the longest overdue.
        to={problemPath(next.problem.slug, { from: "review" })}
      />
    );
  }
  if (step.kind === "continue") {
    const { problem, draft_saved_at, usual_seconds } = step;
    const parts = [
      DIFFICULTIES[problem.difficulty],
      // Nothing on a problem that is not solved says what it is about while topics are hidden.
      ...(problem.topics_hidden ? [] : problem.topics.slice(0, 1)),
      ...(draft_saved_at == null ? [] : [`your draft from ${draftDay(draft_saved_at)} is kept`]),
    ];
    return (
      <StepRow
        number={number}
        title={`Continue ${problem.title}`}
        detail={{
          cut: parts.join(" · "),
          rest: usual_seconds ? ` · ${about(usual_seconds)}` : "",
        }}
        button="Open"
        label={`Open: ${problem.title}`}
        to={problemPath(problem.slug)}
      />
    );
  }
  const { topic, solved, total, lesson, roadmap } = step;
  return (
    <StepRow
      number={number}
      title={`${first ? "Start the roadmap" : "Next on the roadmap"}: ${topic}`}
      detail={{
        cut: `${solved} of ${total}${lesson ? ` · read ${lesson.title} first, in Learn` : ""}`,
        rest: "",
      }}
      button={lesson ? "Read" : "Open"}
      label={lesson ? `Read: ${lesson.title}` : `Open: ${topic}`}
      to={
        lesson
          ? wikiPath(lesson.slug)
          : `/roadmap/${encodeURIComponent(roadmap)}?topic=${encodeURIComponent(topic)}`
      }
    />
  );
}

/** An area: how far you are, this week's solves, and today's steps in order. */
export function AreaCard({ area }: { area: Area }) {
  const heading = useId();
  const share = area.total > 0 ? (area.solved / area.total) * 100 : 0;
  const first = area.solved === 0;
  return (
    <section className="mc-home-card mc-home-area" aria-labelledby={heading}>
      <div className="mc-home-area-head">
        <h2 id={heading}>{area.name}</h2>
        <span className="mc-home-of">
          {area.solved} of {area.total} solved
        </span>
        <span className="mc-home-this-week">{area.solved_this_week} this week</span>
      </div>
      <div
        className="mc-home-meter"
        role="progressbar"
        aria-label={`${area.name}: solved`}
        aria-valuemin={0}
        aria-valuemax={area.total}
        aria-valuenow={area.solved}
      >
        <i style={{ width: `${share}%` }} />
      </div>
      <h3 className="mc-home-label">Today, in order</h3>
      {area.steps.length > 0 ? (
        <ol className="mc-home-steps">
          {area.steps.map((step, at) => (
            <Step key={step.kind} step={step} number={at + 1} first={first} />
          ))}
        </ol>
      ) : (
        <p className="mc-home-nothing">
          Nothing left for today. Any problem in Practice is a good next one.
        </p>
      )}
      <div className="mc-home-links">
        <Link to="/problems">Practice</Link>
        <Link to="/wiki">Learn</Link>
        <Link to="/progress">See progress</Link>
      </div>
    </section>
  );
}
