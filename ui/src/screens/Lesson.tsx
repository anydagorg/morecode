/*
 * `#/learn/<topic>` and `#/learn/<topic>/<part>` (`#/sd/learn/…` for System design): a topic's lesson (M8; docs/design/mvp.md, "A
 * lesson"; docs/architecture/ui.md, "A lesson"). The topic's wiki pages are its parts, the overview
 * first; the page shown is the part the address names. Around it, what `GET /api/path` says of the
 * topic: its place, read time, the topics it builds on and its problems in one line under the title,
 * and the way on: each part ends with the next, and the last with the problems, Read and the next
 * topic.
 */
import { FileQuestion } from "lucide-react";
import { Fragment, type ReactNode, useCallback } from "react";
import { Link, Navigate, useLocation, useParams } from "react-router";
import {
  ALGORITHMS,
  learnPath,
  lessonPath,
  quizAddress,
  type SubjectId,
  SYSTEM_DESIGN,
} from "../addresses";
import { type Status, StatusDot } from "../components/StatusDot";
import { EmptyState, ErrorState, Loading } from "../shell/states";
import { TopicIcon } from "../topics/TopicIcon";
import {
  bestLabel,
  type DeckPart,
  deckStatus,
  partLabel,
  plural,
  quizStatus,
  studyOf,
  studyOfPart,
} from "./cards/cards";
import { openedFrom } from "./cards/origin";
import { useDeck } from "./cards/useDeck";
import { useTopicQuizzes } from "./cards/useQuizzes";
import { LessonPart, Parts, useContentsBeside } from "./learn/LessonParts";
import { LessonRead } from "./learn/LessonRead";
import {
  knownOf,
  lessonOf,
  neighbours,
  nextTopic,
  nextUnsolved,
  type Part,
  type Path,
  partName,
  partOf,
  partPath,
  shownProblems,
  type Topic,
  usePath,
} from "./learn/path";
import { DIFFICULTIES } from "./problems/filters";
import { problemPath } from "./problems/ProblemTable";
import { WikiAddressProvider } from "./wiki/WikiLink";
import { WikiTimerBar } from "./wiki/WikiTimer";
import "./problems/problems.css";
import "./wiki/wiki.css";
import "./workspace/workspace.css";
import "./learn/learn.css";

type Problem = Topic["problems"][number];

/** A problem opened from the lesson comes back to the part it was opened from. */
const problemOpened = (problem: Problem, part: Part | undefined) =>
  problemPath(problem.slug, part ? { from: "wiki", page: part.slug } : undefined);

export function Difficulty({ of }: { of: Problem["difficulty"] }) {
  return (
    <span className="mc-learn-difficulty" data-difficulty={of}>
      {DIFFICULTIES[of]}
    </span>
  );
}

/**
 * The lesson's facts, in one line under its title: its group, its read time, the topics it builds
 * on (links) and how many of its problems are solved. What a topic has not
 * (a group, a topic before it) is left out of the line rather than said.
 */
function Facts({ topic, subject }: { topic: Topic; subject: SubjectId }) {
  const { lesson, builds_on, solved, total } = topic;
  const known = knownOf(topic);
  const facts: { key: string; fact: ReactNode }[] = [
    ...(topic.group !== null ? [{ key: "group", fact: topic.group }] : []),
    {
      key: "time",
      fact: lesson.minutes > 0 ? `${lesson.minutes} min read` : "No lesson yet",
    },
    ...(builds_on.length > 0
      ? [
          {
            key: "builds-on",
            fact: (
              <>
                builds on{" "}
                {builds_on.map((before, at) => (
                  <Fragment key={before.slug}>
                    {at > 0 && ", "}
                    <Link to={lessonPath(before.slug, undefined, subject)}>{before.name}</Link>
                  </Fragment>
                ))}
              </>
            ),
          },
        ]
      : []),
    // What Algorithms solves, System design knows (S5).
    subject === SYSTEM_DESIGN
      ? {
          key: "known",
          fact:
            known.total > 0 ? (
              <>
                <strong className="mc-lesson-solved">{known.known}</strong> of {known.total} cards
                known
              </>
            ) : (
              "No cards yet"
            ),
        }
      : {
          key: "solved",
          fact:
            total > 0 ? (
              <>
                <strong className="mc-lesson-solved">{solved}</strong> of {total} solved
              </>
            ) : (
              "No problems"
            ),
        },
  ];
  return (
    <p className="mc-lesson-facts">
      {facts.map(({ key, fact }, at) => (
        <Fragment key={key}>
          {at > 0 && <span aria-hidden="true"> · </span>}
          {fact}
        </Fragment>
      ))}
    </p>
  );
}

/** A row of Practice that is not a problem: the topic's deck or one of its quizzes (S9). */
function PracticeRow({
  to,
  status,
  name,
  meta,
  action,
}: {
  to: string;
  status: Status;
  name: string;
  meta: string;
  /** A button's words at the row's end (P5); the row itself opens it all the same. */
  action?: string;
}) {
  return (
    <li>
      <Link className="mc-lesson-problem" to={to}>
        <StatusDot status={status} />
        <span className="mc-lesson-problem-name">{name}</span>
        <span className="mc-lesson-practice-meta">{meta}</span>
        {action && <span className="mc-button mc-lesson-practice-action">{action}</span>}
      </Link>
    </li>
  );
}

/** What a part's flashcards row says of them: "5 cards · new", "5 cards · 3 of 5 known", "5 cards · 1 due". */
const partMeta = (part: DeckPart): string => {
  const cards = plural(part.cards, "card");
  if (part.due > 0) return `${cards} · ${plural(part.due, "due")}`;
  return part.known === 0 ? `${cards} · new` : `${cards} · ${part.known} of ${part.cards} known`;
};

/**
 * The end of every part (P5): the part's own flashcards and its quiz, when one belongs to it, each
 * a row that opens it, above the part's way on. A quiz belongs to the part when every one of its
 * questions links to it (the quiz's `part`). None when the part has no cards and no quiz.
 */
function PracticePart({ topic, part, subject }: { topic: Topic; part: Part; subject: SubjectId }) {
  const deck = useDeck(subject, topic.slug);
  const quizzes = useTopicQuizzes(subject, topic.name);
  const of = deck?.parts.find((one) => one.slug === part.slug);
  const own = quizzes.filter((quiz) => quiz.part === part.slug);
  if (!of && own.length === 0) return null;
  const opened = (address: string) => openedFrom(address, { from: "wiki", page: part.slug });
  return (
    <section className="mc-lesson-practice" aria-labelledby="mc-lesson-practice-part">
      <div className="mc-lesson-practice-head">
        <h2 id="mc-lesson-practice-part">Practice this part</h2>
      </div>
      <ul>
        {of && (
          <PracticeRow
            to={opened(studyOfPart(subject, topic, of))}
            status={deckStatus(of)}
            name={`Flashcards: ${partLabel(of)}`}
            meta={partMeta(of)}
            action="Study"
          />
        )}
        {own.map((quiz) => (
          <PracticeRow
            key={quiz.slug}
            to={opened(quizAddress(quiz.slug))}
            status={quizStatus(quiz)}
            name={`Quiz: ${quiz.title}`}
            meta={`${plural(quiz.question_count, "question")} · ${bestLabel(quiz)}`}
            action={quiz.attempts > 0 ? "Retake" : "Take"}
          />
        ))}
      </ul>
    </section>
  );
}

/**
 * The end of a lesson's last part: what to practise next (S9). The topic's problems, its deck
 * (**Flashcards**, with how many are due) and its quizzes (with the best score), each a row that
 * opens it. A session or quiz opened from here comes back to the part.
 */
function Practice({
  topic,
  part,
  subject,
}: {
  topic: Topic;
  part: Part | undefined;
  subject: SubjectId;
}) {
  const quizzes = useTopicQuizzes(subject, topic.name);
  if (topic.total === 0 && topic.cards === 0 && quizzes.length === 0) return null;
  const shown = shownProblems(topic);
  const hidden = topic.total - shown.length;
  const opened = (address: string) =>
    openedFrom(address, part ? { from: "wiki", page: part.slug } : { from: "cards" });
  const counts = [
    ...(topic.total > 0 ? [`${topic.solved} of ${topic.total} solved`] : []),
    ...(topic.cards > 0 ? [`${topic.known} of ${topic.cards} cards known`] : []),
  ];
  return (
    <section className="mc-lesson-practice" aria-labelledby="mc-lesson-practice">
      <div className="mc-lesson-practice-head">
        <h2 id="mc-lesson-practice">Practice this topic</h2>
        <span>{counts.join(" · ")}</span>
      </div>
      <ul>
        {shown.map((problem) => (
          <li key={problem.slug}>
            <Link className="mc-lesson-problem" to={problemOpened(problem, part)}>
              <StatusDot
                status={
                  problem.solved ? "done" : problem.status === "attempted" ? "progress" : "todo"
                }
              />
              <span className="mc-lesson-problem-name">{problem.title}</span>
              <Difficulty of={problem.difficulty} />
            </Link>
          </li>
        ))}
        {topic.cards > 0 && (
          <PracticeRow
            to={opened(studyOf(subject, topic))}
            status={deckStatus(topic)}
            name="Flashcards"
            meta={`${plural(topic.cards, "card")}${topic.due > 0 ? ` · ${topic.due} due` : ""}`}
          />
        )}
        {quizzes.map((quiz) => (
          <PracticeRow
            key={quiz.slug}
            to={opened(quizAddress(quiz.slug))}
            status={quizStatus(quiz)}
            name={`Quiz: ${quiz.title}`}
            meta={bestLabel(quiz)}
          />
        ))}
      </ul>
      {hidden > 0 && (
        <p className="mc-lesson-hidden">
          {hidden === 1 ? "1 more is" : `${hidden} more are`} not listed while topics are hidden.
        </p>
      )}
    </section>
  );
}

/**
 * The end of a part. A part that is not the last ends with the part before it and a primary Next to
 * the one after, which opens at its top. The last ends with the lesson's way on: the part before
 * it, **Read** (which marks the whole lesson, so it is offered here only), the next topic on the
 * path and the problem to solve next.
 */
function End({
  path,
  topic,
  part,
  subject,
  onChange,
}: {
  path: Path;
  topic: Topic;
  part: Part | undefined;
  subject: SubjectId;
  onChange: () => Promise<void>;
}) {
  const { previous, next: following } = neighbours(topic, part);
  const onward = nextTopic(path.topics, topic.slug);
  const next = nextUnsolved(topic);
  return (
    <nav className="mc-lesson-end" aria-label="Lesson">
      {previous ? (
        <Link className="mc-button" to={partPath(topic, previous.slug, subject)} rel="prev">
          <span aria-hidden="true">←</span>
          {partName(previous)}
        </Link>
      ) : (
        <span />
      )}
      <span className="mc-lesson-end-right">
        {following ? (
          <Link
            className="mc-button mc-button-primary"
            to={partPath(topic, following.slug, subject)}
            rel="next"
          >
            Next: {partName(following)}
            <span aria-hidden="true">→</span>
          </Link>
        ) : (
          <>
            <LessonRead topic={topic} onChange={onChange} />
            {onward && (
              <Link
                className="mc-button"
                to={lessonPath(onward.slug, undefined, subject)}
                rel="next"
              >
                Next topic: {onward.name}
                <span aria-hidden="true">→</span>
              </Link>
            )}
            {next && (
              <Link className="mc-button mc-button-primary" to={problemOpened(next, part)}>
                Solve {next.title}
              </Link>
            )}
            {/* The topic's cards: the due ones, or all of them when none is due (S9). */}
            {topic.cards > 0 && (
              <Link
                className="mc-button mc-button-primary"
                to={openedFrom(
                  studyOf(subject, topic),
                  part ? { from: "wiki", page: part.slug } : { from: "cards" },
                )}
              >
                {topic.due > 0 ? `Study ${plural(topic.due, "card")}` : "Study cards"}
              </Link>
            )}
          </>
        )}
      </span>
    </nav>
  );
}

function LessonScreen({
  path,
  topic,
  part,
  subject,
  onChange,
}: {
  path: Path;
  topic: Topic;
  part: Part | undefined;
  subject: SubjectId;
  onChange: () => Promise<void>;
}) {
  const { hash, key } = useLocation();
  const address = useCallback(
    (slug: string) => lessonOf(path.topics, slug, subject)?.address ?? null,
    [path.topics, subject],
  );
  // The parts are a list beside the text in a wide window, and tabs over it in a narrow one; a
  // lesson of one part has neither (S14).
  const beside = useContentsBeside() && topic.lesson.parts.length > 1;
  return (
    <WikiAddressProvider address={address}>
      <div className="mc-page mc-lesson">
        <div className={`mc-page-inner mc-lesson-inner${beside ? " mc-lesson-inner-beside" : ""}`}>
          <WikiTimerBar />
          <div className="mc-lesson-layout">
            <div className="mc-lesson-main">
              <nav className="mc-lesson-crumbs" aria-label="Breadcrumb">
                {/* System design's lessons say their section, as its Learn does (S4). */}
                <Link to={learnPath(subject)}>
                  {subject === SYSTEM_DESIGN ? "System design" : "Learn"}
                </Link>
                <span aria-hidden="true"> / </span>
                <span aria-current="page">{topic.name}</span>
              </nav>
              <header className="mc-lesson-head">
                <span className="mc-lesson-tile" aria-hidden="true">
                  <TopicIcon topic={topic.name} size={24} />
                </span>
                <h1 className="mc-lesson-title">{topic.name}</h1>
                <Facts topic={topic} subject={subject} />
                {part && !beside && (
                  <Parts topic={topic} current={part} form="tabs" subject={subject} />
                )}
              </header>
              {part ? (
                <LessonPart key={part.slug} slug={part.slug} hash={hash} nonce={key} />
              ) : (
                <p className="mc-lesson-none">This topic has no lesson to read yet.</p>
              )}
              {part && <PracticePart topic={topic} part={part} subject={subject} />}
              {neighbours(topic, part).next === undefined && (
                <Practice topic={topic} part={part} subject={subject} />
              )}
              <End path={path} topic={topic} part={part} subject={subject} onChange={onChange} />
            </div>
            {part && beside && (
              <aside className="mc-lesson-aside">
                <Parts topic={topic} current={part} form="contents" subject={subject} />
              </aside>
            )}
          </div>
        </div>
      </div>
    </WikiAddressProvider>
  );
}

export function Lesson({ subject = ALGORITHMS }: { subject?: SubjectId }) {
  const params = useParams();
  const { hash } = useLocation();
  const result = usePath(subject);
  if (result.status === "loading") {
    return (
      <>
        <h1 className="mc-sr-only">Lesson</h1>
        <Loading label="Opening the lesson…" />
      </>
    );
  }
  if (result.status === "error") {
    return (
      <ErrorState title="Could not open the lesson" error={result.error} onRetry={result.reload} />
    );
  }
  const path = result.data;
  const topic = path.topics.find((one) => one.slug === params.topic);
  if (!topic) {
    return (
      <EmptyState icon={FileQuestion} title="No such topic">
        <p>
          The learning path has no topic called “{params.topic}”.{" "}
          <Link to={learnPath(subject)}>See them all</Link>.
        </p>
      </EmptyState>
    );
  }
  const part = partOf(topic, params.part);
  // The first part's address is the lesson's own, and a page of another lesson goes to it.
  if (params.part !== undefined && (!part || part === topic.lesson.parts[0])) {
    const elsewhere = lessonOf(path.topics, params.part, subject);
    return (
      <Navigate
        to={{ pathname: elsewhere?.address ?? lessonPath(topic.slug, undefined, subject), hash }}
        replace
      />
    );
  }
  return (
    // Another topic or part is another page: it starts at its top.
    <LessonScreen
      key={`${topic.slug}/${part?.slug ?? ""}`}
      path={path}
      topic={topic}
      part={part}
      subject={subject}
      onChange={result.refresh}
    />
  );
}
