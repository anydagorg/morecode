import { Fragment, type ReactNode } from "react";
import { Link } from "react-router";
import { ALGORITHMS, lessonPath, type SubjectId, SYSTEM_DESIGN } from "../../addresses";
import { useDeck } from "../cards/useDeck";
import { knownOf, type Part, pageOf, type Topic } from "./path";

type Fact = { key: string; fact: ReactNode };

function Line({ facts, children }: { facts: readonly Fact[]; children?: ReactNode }) {
  return (
    <p className="mc-lesson-facts">
      {facts.map(({ key, fact }, at) => (
        <Fragment key={key}>
          {at > 0 && <Dot />}
          {fact}
        </Fragment>
      ))}
      {children}
    </p>
  );
}

const Dot = () => <span aria-hidden="true"> · </span>;

const Known = ({ known, total }: { known: number; total: number }) => (
  <>
    <strong className="mc-lesson-solved">{known}</strong> of {total} cards known
  </>
);

/** The part's cards, from the deck's parts (P5): nothing for a part that has none, or until read. */
function PartCards({ topic, part, subject }: { topic: Topic; part: Part; subject: SubjectId }) {
  const own = useDeck(subject, topic.slug)?.parts.find((one) => one.slug === part.slug);
  if (!own || own.cards === 0) return null;
  return (
    <>
      <Dot />
      <Known known={own.known} total={own.cards} />
    </>
  );
}

/**
 * The topic's facts: its group, its read time, the topics it builds on (links) and how much of it is
 * solved or known. What a topic has not (a group, a topic before it) is left out of the line rather
 * than said, and so is a group that has the topic's own name, which the title says (C5).
 */
function topicFacts(topic: Topic, subject: SubjectId): Fact[] {
  const { group, lesson, builds_on, solved, total } = topic;
  const known = knownOf(topic);
  return [
    ...(group !== null && group !== topic.name ? [{ key: "group", fact: group }] : []),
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
            known.total > 0 ? <Known known={known.known} total={known.total} /> : "No cards yet",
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
}

/**
 * The facts of the page that is open, in one line under its title (C5): the topic's totals on the
 * overview, and on any other part the part's own place, read time and cards. Algorithms' parts have
 * no cards to say.
 */
export function Facts({
  topic,
  part,
  subject = ALGORITHMS,
}: {
  topic: Topic;
  part: Part | undefined;
  subject?: SubjectId;
}) {
  const page = pageOf(topic, part);
  if (!page) return <Line facts={topicFacts(topic, subject)} />;
  return (
    <Line
      facts={[
        { key: "place", fact: `Part ${page.number} of ${topic.lesson.parts.length}` },
        { key: "time", fact: `${page.part.minutes} min read` },
      ]}
    >
      {subject === SYSTEM_DESIGN && topic.cards > 0 && (
        <PartCards topic={topic} part={page.part} subject={subject} />
      )}
    </Line>
  );
}
