/*
 * `#/learn/<topic>` and `#/learn/<topic>/<part>` (`#/sd/learn/…` for System design): a topic's lesson (M8; docs/design/mvp.md, "A
 * lesson"; docs/architecture/ui.md, "A lesson"). The topic's wiki pages are its parts, the overview
 * first; the page shown is the part the address names, and the title and the line of facts under it
 * are that part's (C5; `learn/LessonFacts.tsx`): the topic's on the overview. Then the way on: each
 * part ends with the next, and the last with the problems, or the topic's cards and quizzes (C11),
 * Read and the next topic.
 */
import { FileQuestion } from "lucide-react";
import { type ReactNode, useCallback } from "react";
import { Link, Navigate, useLocation, useParams } from "react-router";
import {
  ALGORITHMS,
  cardsAt,
  hasProblems,
  learnPath,
  lessonPath,
  quizAddress,
  type SubjectId,
} from "../addresses";
import { RowChevron, RowLink } from "../components/RowLink";
import { type Status, StatusDot } from "../components/StatusDot";
import { EmptyState, ErrorState, Loading } from "../shell/states";
import { useSubjectName } from "../shell/subjects";
import {
  bestLabel,
  type DeckPart,
  deckMeta,
  deckStatus,
  partLabel,
  plural,
  quizDoes,
  quizStatus,
  quizzesStatus,
  studyDoes,
  studyOf,
  studyOfPart,
} from "./cards/cards";
import { openedFrom } from "./cards/origin";
import { useDeck } from "./cards/useDeck";
import { useTopicQuizzes } from "./cards/useQuizzes";
import { Facts } from "./learn/LessonFacts";
import { LessonPart, Parts, useContentsBeside } from "./learn/LessonParts";
import { LessonRead } from "./learn/LessonRead";
import {
  lessonOf,
  neighbours,
  nextTopic,
  nextUnsolved,
  type Part,
  type Path,
  pageOf,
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

/** A row of Practice, which is its own link (C3): a problem, a deck or a quiz (S9). */
function PracticeRow({
  to,
  status,
  name,
  does,
  children,
}: {
  to: string;
  status: Status;
  name: string;
  /** What opening it does, for the link's name (components/RowLink.tsx). */
  does: string;
  /** What the row says beside its name. */
  children: ReactNode;
}) {
  return (
    <li className="mc-link-row mc-lesson-problem">
      <StatusDot status={status} />
      <span className="mc-lesson-problem-name">
        <RowLink to={to} does={does}>
          {name}
        </RowLink>
      </span>
      {children}
      <RowChevron />
    </li>
  );
}

const Meta = ({ children }: { children: string }) => (
  <span className="mc-lesson-practice-meta">{children}</span>
);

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
            does={studyDoes(of)}
          >
            <Meta>{partMeta(of)}</Meta>
          </PracticeRow>
        )}
        {own.map((quiz) => (
          <PracticeRow
            key={quiz.slug}
            to={opened(quizAddress(quiz.slug))}
            status={quizStatus(quiz)}
            name={`Quiz: ${quiz.title}`}
            does={quizDoes(quiz)}
          >
            <Meta>{`${plural(quiz.question_count, "question")} · ${bestLabel(quiz)}`}</Meta>
          </PracticeRow>
        ))}
      </ul>
    </section>
  );
}

/**
 * The end of the last part of a lesson with no problems to solve (System design's and every subject
 * but Algorithms), after Practice this part (C11): the topic's
 * flashcards and its quizzes, a row each, which open Cards & quizzes at the topic. The quizzes are
 * not listed, as each part has offered its own.
 */
function WholeTopic({ topic, subject }: { topic: Topic; subject: SubjectId }) {
  const quizzes = useTopicQuizzes(subject, topic.name);
  if (topic.cards === 0 && quizzes.length === 0) return null;
  const cards = deckMeta(topic);
  const passed = `${quizzes.filter((quiz) => quiz.passed).length} of ${quizzes.length} passed`;
  return (
    <section className="mc-lesson-practice" aria-labelledby="mc-lesson-whole-topic">
      <div className="mc-lesson-practice-head">
        <h2 id="mc-lesson-whole-topic">The whole topic</h2>
      </div>
      <ul>
        {topic.cards > 0 && (
          <PracticeRow
            to={cardsAt(topic.slug, subject)}
            status={deckStatus(topic)}
            name="Flashcards"
            does={`${topic.name}, ${cards}, open in Cards & quizzes`}
          >
            <Meta>{cards}</Meta>
          </PracticeRow>
        )}
        {quizzes.length > 0 && (
          <PracticeRow
            to={cardsAt(topic.slug, subject)}
            status={quizzesStatus(quizzes)}
            name="Quizzes"
            does={`${passed}, open in Cards & quizzes`}
          >
            <Meta>{passed}</Meta>
          </PracticeRow>
        )}
      </ul>
    </section>
  );
}

/**
 * The end of an algorithms lesson's last part: what to practise next. The topic's problems, then its
 * deck and its quizzes should a pack bring some (S9), each a row that opens it. A session or quiz
 * opened from here comes back to the part.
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
          <PracticeRow
            key={problem.slug}
            to={problemOpened(problem, part)}
            status={problem.solved ? "done" : problem.status === "attempted" ? "progress" : "todo"}
            name={problem.title}
            does={problem.solved ? "solve again" : "solve"}
          >
            <Difficulty of={problem.difficulty} />
          </PracticeRow>
        ))}
        {topic.cards > 0 && (
          <PracticeRow
            to={opened(studyOf(subject, topic))}
            status={deckStatus(topic)}
            name="Flashcards"
            does={studyDoes(topic)}
          >
            <Meta>{deckMeta(topic)}</Meta>
          </PracticeRow>
        )}
        {quizzes.map((quiz) => (
          <PracticeRow
            key={quiz.slug}
            to={opened(quizAddress(quiz.slug))}
            status={quizStatus(quiz)}
            name={`Quiz: ${quiz.title}`}
            does={quizDoes(quiz)}
          >
            <Meta>{bestLabel(quiz)}</Meta>
          </PracticeRow>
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
  const name = useSubjectName(subject);
  const address = useCallback(
    (slug: string) => lessonOf(path.topics, slug, subject)?.address ?? null,
    [path.topics, subject],
  );
  // The parts are a list beside the text from 1000 px of window, and folded to one line over it
  // in a narrower one; a lesson of one part has neither (S14, P1).
  const beside = useContentsBeside() && topic.lesson.parts.length > 1;
  const page = pageOf(topic, part);
  return (
    <WikiAddressProvider address={address}>
      <div className="mc-page mc-lesson">
        <div className={`mc-page-inner mc-lesson-inner${beside ? " mc-lesson-inner-beside" : ""}`}>
          <WikiTimerBar />
          <div className="mc-lesson-layout">
            <div className="mc-lesson-main">
              <nav className="mc-lesson-crumbs" aria-label="Breadcrumb">
                {/* The subject, whose page opens at its Learn tab (C9). */}
                <Link to={learnPath(subject)}>{name}</Link>
                <span aria-hidden="true"> / </span>
                {/* On a part the title is the part, so the topic is a link to its overview (C5). */}
                {page ? (
                  <Link to={lessonPath(topic.slug, undefined, subject)}>{topic.name}</Link>
                ) : (
                  <span aria-current="page">{topic.name}</span>
                )}
              </nav>
              <header className="mc-lesson-head">
                <h1 className="mc-lesson-title">{page ? page.part.title : topic.name}</h1>
                <Facts topic={topic} part={part} subject={subject} />
                {part && !beside && (
                  <Parts topic={topic} current={part} form="folded" subject={subject} />
                )}
              </header>
              {part ? (
                <LessonPart key={part.slug} slug={part.slug} hash={hash} nonce={key} />
              ) : (
                <p className="mc-lesson-none">This topic has no lesson to read yet.</p>
              )}
              {part && <PracticePart topic={topic} part={part} subject={subject} />}
              {neighbours(topic, part).next === undefined &&
                (hasProblems(subject) ? (
                  <Practice topic={topic} part={part} subject={subject} />
                ) : (
                  <WholeTopic topic={topic} subject={subject} />
                ))}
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
