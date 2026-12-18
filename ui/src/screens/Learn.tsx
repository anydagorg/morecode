/*
 * `#/learn`: Learn, the learning path's screen (M9, M10, B6, B7; docs/design/mvp.md, "Learn";
 * docs/architecture/ui.md, "Learn"). Every topic of `GET /api/path` in its order, under the group
 * the pack gives it, each a row to its lesson with its number in its status dot, its read time and
 * its problems solved. The dot says the state, once. The current topic, the one in progress worked on
 * last (B14), has the row's fill, its name in 600 and a Continue pill.
 */
import { BookOpen } from "lucide-react";
import { Link } from "react-router";
import { lessonPath } from "../addresses";
import { ActionPill } from "../components/ActionPill";
import { StatusDot } from "../components/StatusDot";
import { STATUS_OF } from "../shell/learningPath";
import { EmptyState, ErrorState, Loading } from "../shell/states";
import { groupsOf, percent, type Topic, usePath } from "./learn/path";
import { WikiTimerBar } from "./wiki/WikiTimer";
import "./wiki/wiki.css";
import "./learn/learn.css";

/** A thin bar of a share; what it says is in the text beside it. */
export function Bar({ value, className }: { value: number; className: string }) {
  return (
    <span className={`mc-share ${className}`} aria-hidden="true">
      <span style={{ width: `${value}%` }} />
    </span>
  );
}

function Row({ topic, current }: { topic: Topic; current: boolean }) {
  const { lesson, solved, total, state } = topic;
  return (
    <li>
      <Link
        className="mc-learn-row"
        to={lessonPath(topic.slug)}
        data-current={current || undefined}
        aria-current={current ? "step" : undefined}
      >
        {/* The dot is the state: its accessible name says it in words, and no chip repeats it. */}
        <span className="mc-learn-dot">
          <StatusDot status={STATUS_OF[state]} number={topic.number} />
        </span>
        <span className="mc-learn-title">
          <span className="mc-learn-name">
            <span className="mc-sr-only">{topic.number}. </span>
            {topic.name}
          </span>
          {current && <ActionPill>Continue</ActionPill>}
        </span>
        <span className="mc-learn-time">
          {lesson.minutes > 0 ? `${lesson.minutes} min read` : ""}
        </span>
        <span className="mc-learn-solved">
          {total > 0 ? (
            <>
              <Bar className="mc-share-progress" value={percent(solved, total)} />
              {solved} of {total} solved
            </>
          ) : (
            "No problems"
          )}
        </span>
      </Link>
    </li>
  );
}

export function Learn() {
  const result = usePath();
  if (result.status === "loading") {
    return (
      <>
        <h1 className="mc-sr-only">Learn</h1>
        <Loading label="Reading the learning path…" />
      </>
    );
  }
  if (result.status === "error") {
    return (
      <ErrorState
        title="Could not read the learning path"
        error={result.error}
        onRetry={result.reload}
      />
    );
  }
  const path = result.data;
  if (path.topics.length === 0) {
    return (
      <EmptyState icon={BookOpen} title="Learn">
        <p>No problem pack has a learning path to show.</p>
      </EmptyState>
    );
  }
  return (
    <div className="mc-page mc-learn">
      <div className="mc-page-inner">
        <WikiTimerBar />
        <header className="mc-learn-head">
          <h1 className="mc-page-title">Learn</h1>
          <p className="mc-learn-lede">
            {path.total} topics, in order. For each one, read the lesson, then solve its problems.
          </p>
          <p className="mc-learn-done">
            <Bar className="mc-share-action" value={percent(path.done, path.total)} />
            {path.done} of {path.total} topics done
          </p>
        </header>
        {groupsOf(path.topics).map(({ group, topics }) => {
          const [first] = topics;
          const id = `mc-learn-group-${first?.slug ?? "none"}`;
          return (
            <section
              key={id}
              className="mc-learn-group"
              aria-labelledby={group === null ? undefined : id}
            >
              {group !== null && (
                <h2 className="mc-learn-label" id={id}>
                  {group}
                </h2>
              )}
              <ol className="mc-learn-list">
                {topics.map((topic) => (
                  <Row key={topic.slug} topic={topic} current={topic.slug === path.current} />
                ))}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
}
