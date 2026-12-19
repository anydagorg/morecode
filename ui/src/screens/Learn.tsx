/*
 * `#/learn` and `#/sd/learn`: Learn, the learning path's screen (M9, M10, B6, B7, S5;
 * docs/design/mvp.md, "Learn"; docs/architecture/ui.md, "Learn"). Every topic of `GET /api/path`
 * in its order, under the group the pack gives it, each a row to its lesson with its status dot,
 * its read time and its problems solved. The dot says the state, once. Topics have no number: the
 * order is a suggestion (B13). The current topic, the one in progress worked on last (B14), has the
 * row's fill, its name in 600 and a Continue pill. System design's Learn is this screen, fed its
 * subject's path: where Algorithms says "2 of 6 solved" it says "6 of 14 known" (S5).
 */
import { BookOpen } from "lucide-react";
import { Link } from "react-router";
import { ALGORITHMS, lessonPath, type SubjectId, SYSTEM_DESIGN } from "../addresses";
import { ActionPill } from "../components/ActionPill";
import { SectionLabel } from "../components/SectionLabel";
import { STATUS_OF, StatusDot } from "../components/StatusDot";
import { EmptyState, ErrorState, Loading } from "../shell/states";
import { groupsOf, knownOf, percent, type Topic, usePath } from "./learn/path";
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

/** What Learn counts of a topic: the problems solved, or for System design what is known (S5). */
function Count({ topic, subject }: { topic: Topic; subject: SubjectId }) {
  if (subject === SYSTEM_DESIGN) {
    const { known, total } = knownOf(topic);
    return total > 0 ? (
      <>
        <Bar className="mc-share-progress" value={percent(known, total)} />
        {known} of {total} known
      </>
    ) : (
      "No lesson yet"
    );
  }
  const { solved, total } = topic;
  return total > 0 ? (
    <>
      <Bar className="mc-share-progress" value={percent(solved, total)} />
      {solved} of {total} solved
    </>
  ) : (
    "No problems"
  );
}

function Row({ topic, current, subject }: { topic: Topic; current: boolean; subject: SubjectId }) {
  const { lesson, state } = topic;
  return (
    <li>
      <Link
        className="mc-learn-row"
        to={lessonPath(topic.slug, undefined, subject)}
        data-current={current || undefined}
        aria-current={current ? "step" : undefined}
      >
        {/* The dot is the state: its accessible name says it in words, and no chip repeats it. */}
        <span className="mc-learn-dot">
          <StatusDot status={STATUS_OF[state]} />
        </span>
        <span className="mc-learn-title">
          <span className="mc-learn-name">{topic.name}</span>
          {current && <ActionPill>Continue</ActionPill>}
        </span>
        <span className="mc-learn-time">
          {lesson.minutes > 0 ? `${lesson.minutes} min read` : ""}
        </span>
        <span className="mc-learn-solved">
          <Count topic={topic} subject={subject} />
        </span>
      </Link>
    </li>
  );
}

export function Learn({ subject = ALGORITHMS }: { subject?: SubjectId }) {
  const result = usePath(subject);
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
        <p>
          {subject === SYSTEM_DESIGN
            ? "No system design pack has a learning path to show."
            : "No problem pack has a learning path to show."}
        </p>
      </EmptyState>
    );
  }
  return (
    <div className="mc-page mc-learn">
      <div className="mc-page-inner">
        <WikiTimerBar />
        <header className="mc-learn-head">
          <div>
            <SectionLabel subject={subject} />
            <h1 className="mc-page-title">Learn</h1>
          </div>
          <p className="mc-learn-lede">
            {path.total} topics, easiest first. Start with any one: read its lesson, then{" "}
            {subject === SYSTEM_DESIGN ? "study its cards" : "solve its problems"}.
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
                  <Row
                    key={topic.slug}
                    topic={topic}
                    current={topic.slug === path.current}
                    subject={subject}
                  />
                ))}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
}
