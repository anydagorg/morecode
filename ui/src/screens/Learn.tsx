/*
 * `#/learn` and `#/sd/learn`: Learn, the learning path's screen (M9, M10, B6, B7, S5;
 * docs/design/mvp.md, "Learn"; docs/architecture/ui.md, "Learn"). Every topic of `GET /api/path`
 * in its order, under the group the pack gives it, each a row to its lesson with its status dot,
 * its read time and its problems solved. The dot says the state, once. Topics have no number: the
 * order is a suggestion (B13). The current topic, the one in progress worked on last (B14), has the
 * row's fill, its name in 600 and a Continue pill. System design's Learn is this screen, fed its
 * subject's path: where Algorithms says "2 of 6 solved" it says "6 of 14 known" (S5). A topic whose
 * parts have cards or a quiz of their own folds open into them, as a deck does (C6): a row per part
 * under it, Continue on the next unread one, and the page counts parts.
 */
import { BookOpen, ChevronDown, ChevronRight } from "lucide-react";
import { Link } from "react-router";
import { ALGORITHMS, lessonPath, type SubjectId, SYSTEM_DESIGN } from "../addresses";
import { useApi } from "../api/context";
import { ActionPill } from "../components/ActionPill";
import { SectionLabel } from "../components/SectionLabel";
import { STATUS_OF, StatusDot } from "../components/StatusDot";
import { openTopic, useOpenTopics } from "../openTopics";
import { EmptyState, ErrorState, Loading } from "../shell/states";
import { plural } from "./cards/cards";
import { continueIn, type PartRow, partsRead, repeatsTopic, useLearn } from "./learn/folds";
import { groupsOf, knownOf, partName, partPath, percent, type Topic } from "./learn/path";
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
      "No cards yet"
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

/**
 * The row of a topic that folds open (C6), and, open, its parts' rows. The fold is a button of its
 * own, so the row is not one link: the name's link covers the rest of it (learn.css).
 */
function FoldingRow({
  topic,
  parts,
  current,
  open,
  onToggle,
  subject,
}: {
  topic: Topic;
  parts: readonly PartRow[];
  current: boolean;
  open: boolean;
  onToggle: () => void;
  subject: SubjectId;
}) {
  const next = current ? continueIn(parts, open) : null;
  const here = current && next === null;
  return (
    <li>
      <div
        className="mc-learn-row mc-learn-folding"
        data-current={here || undefined}
        data-within={next !== null || undefined}
      >
        <span className="mc-learn-dot">
          <StatusDot status={STATUS_OF[topic.state]} />
        </span>
        <span className="mc-learn-title">
          <button
            type="button"
            className="mc-learn-chevron"
            aria-expanded={open}
            aria-label={
              open ? `Hide the parts of ${topic.name}` : `Show the parts of ${topic.name}`
            }
            onClick={onToggle}
          >
            {open ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
          </button>
          <Link
            className="mc-learn-name mc-learn-link"
            to={lessonPath(topic.slug, undefined, subject)}
            aria-current={here ? "step" : undefined}
          >
            {topic.name}
          </Link>
          <span className="mc-learn-parts">{plural(parts.length, "part")}</span>
          {here && <ActionPill>Continue</ActionPill>}
        </span>
        <span className="mc-learn-time">{topic.lesson.minutes} min read</span>
        <span className="mc-learn-solved">
          <Count topic={topic} subject={subject} />
        </span>
      </div>
      {open && (
        <ol className="mc-learn-part-list" aria-label={`The parts of ${topic.name}`}>
          {parts.map((row) => (
            <LessonPartRow
              key={row.part.slug}
              row={row}
              to={partPath(topic, row.part.slug, subject)}
              next={row.part.slug === next}
            />
          ))}
        </ol>
      )}
    </li>
  );
}

/** A lesson part's row (C6): read or not, its name, its minutes and how many of its cards are known. */
function LessonPartRow({ row, to, next }: { row: PartRow; to: string; next: boolean }) {
  const { part, cards } = row;
  return (
    <li>
      <Link
        className="mc-learn-row mc-learn-part"
        to={to}
        data-current={next || undefined}
        aria-current={next ? "step" : undefined}
      >
        <span className="mc-learn-dot">
          <StatusDot status={part.read ? "done" : "todo"} />
        </span>
        <span className="mc-learn-title">
          <span className="mc-learn-name">{partName(part)}</span>
          {next && <ActionPill>Continue</ActionPill>}
        </span>
        <span className="mc-learn-time">{part.minutes} min read</span>
        <span className="mc-learn-solved">
          {cards && (
            <>
              <Bar className="mc-share-progress" value={percent(cards.known, cards.cards)} />
              {cards.new === cards.cards
                ? plural(cards.cards, "card")
                : `${cards.known} of ${cards.cards} known`}
            </>
          )}
        </span>
      </Link>
    </li>
  );
}

/** The line under the title: where topics fold open, a part at a time is what to read (C6). */
function lede(topics: number, parts: number | null, subject: SubjectId): string {
  const first = plural(topics, "topic") + (parts === null ? "" : ` in ${plural(parts, "part")}`);
  const order = topics === 1 ? ". " : ", easiest first. Start with any one: ";
  const read = parts === null ? "read its lesson" : "read a part";
  const then = subject === SYSTEM_DESIGN ? "study its cards" : "solve its problems";
  return `${first}${order}${topics === 1 ? read.replace("r", "R") : read}, then ${then}.`;
}

export function Learn({ subject = ALGORITHMS }: { subject?: SubjectId }) {
  const api = useApi();
  const kept = useOpenTopics(api);
  const result = useLearn(subject);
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
  const { path, folds } = result.data;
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
  const keyOf = (slug: string) => `${subject}/${slug}`;
  // The current topic is open until one was opened or folded; from then on the kept list says.
  const open =
    kept === null
      ? path.topics.flatMap(({ slug }) =>
          slug === path.current && folds.has(slug) ? [keyOf(slug)] : [],
        )
      : (kept ?? []);
  const parts = folds.size > 0 ? partsRead(path.topics) : null;
  const done = parts ? parts.read : path.done;
  const total = parts ? parts.total : path.total;
  return (
    <div className="mc-page mc-learn">
      <div className="mc-page-inner">
        <WikiTimerBar />
        <header className="mc-learn-head">
          <div>
            <SectionLabel subject={subject} />
            <h1 className="mc-page-title">Learn</h1>
          </div>
          <p className="mc-learn-lede">{lede(path.total, parts?.total ?? null, subject)}</p>
          <p className="mc-learn-done">
            <Bar className="mc-share-action" value={percent(done, total)} />
            {parts ? (
              <span>
                <b>{done}</b> of {plural(total, "part")} read
              </span>
            ) : (
              `${done} of ${plural(total, "topic")} done`
            )}
          </p>
        </header>
        {groupsOf(path.topics).map(({ group, topics }) => {
          const [first] = topics;
          const labelled = group !== null && !repeatsTopic(group, topics);
          const id = `mc-learn-group-${first?.slug ?? "none"}`;
          return (
            <section
              key={id}
              className="mc-learn-group"
              aria-labelledby={labelled ? id : undefined}
            >
              {labelled && (
                <h2 className="mc-learn-label" id={id}>
                  {group}
                </h2>
              )}
              <ol className="mc-learn-list">
                {topics.map((topic) => {
                  const own = folds.get(topic.slug);
                  const current = topic.slug === path.current;
                  if (!own) {
                    return (
                      <Row key={topic.slug} topic={topic} current={current} subject={subject} />
                    );
                  }
                  const key = keyOf(topic.slug);
                  const shown = open.includes(key);
                  return (
                    <FoldingRow
                      key={topic.slug}
                      topic={topic}
                      parts={own}
                      current={current}
                      open={shown}
                      onToggle={() => void openTopic(api, key, !shown, open).catch(() => {})}
                      subject={subject}
                    />
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
}
