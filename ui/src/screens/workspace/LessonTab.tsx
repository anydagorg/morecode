/*
 * The problem's Lesson tab: the lesson of its main topic (`topics[0]`), as Learn has it
 * (docs/architecture/ui.md, "A problem"). Its parts are the folded contents here, always (the pane
 * is narrow), and buttons, as a part has no address beside a problem; **Open the lesson** goes to the
 * part on its own screen. The title and the facts are the part's, as on that screen, with the topic
 * over the title as the way back to the overview (C5). A `wiki:` link in it opens the panel under the
 * problem, as anywhere on the problem's side. Stuck on the Question tab opens this tab at the part it names.
 */
import { EyeOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { lessonPath } from "../../addresses";
import type { Schemas } from "../../api/client";
import { ErrorState, Loading } from "../../shell/states";
import { Facts } from "../learn/LessonFacts";
import { LessonPart, Parts } from "../learn/LessonParts";
import { LessonRead } from "../learn/LessonRead";
import { pageOf, partOf, partPath, type Topic } from "../learn/path";
import { useProblemPath } from "./ProblemPath";
import "../learn/learn.css";

type Problem = Schemas["ProblemDetail"];

/** A part of the lesson to show, asked for from outside it: Stuck. `at` is new for each ask. */
export interface AskedPart {
  readonly slug: string;
  readonly at: number;
}

function Lesson({
  topic,
  part: asked,
  onChange,
}: {
  topic: Topic;
  part: AskedPart | undefined;
  onChange: () => Promise<void>;
}) {
  const [shown, setShown] = useState<string | undefined>(asked?.slug);
  const box = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const show = (slug: string) => {
    setShown(slug);
    // A part starts at its top, as a page does.
    const panel = box.current?.closest(".mc-ws-panel");
    if (panel) panel.scrollTop = 0;
  };
  // Asked again, also for the part that was shown before: it starts at its top.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new ask moves the part.
  useEffect(() => {
    if (asked) show(asked.slug);
  }, [asked?.at]);
  const part = partOf(topic, shown) ?? topic.lesson.parts[0];
  if (!part) {
    return (
      <p className="mc-ws-empty">
        {topic.name} has no lesson to read yet.{" "}
        <Link to={lessonPath(topic.slug)}>See the topic on the learning path.</Link>
      </p>
    );
  }
  const page = pageOf(topic, part);
  const overview = topic.lesson.parts[0];
  return (
    <div className="mc-ws-lesson" ref={box}>
      <div className="mc-ws-lesson-head">
        {page && overview && (
          <div className="mc-ws-lesson-crumb">
            <button
              type="button"
              onClick={() => {
                show(overview.slug);
                // The button goes with the part: the focus stays at the head of the lesson.
                heading.current?.focus({ preventScroll: true });
              }}
            >
              {topic.name}
            </button>
          </div>
        )}
        <h2 className="mc-ws-lesson-title" ref={heading} tabIndex={-1}>
          {page ? page.part.title : topic.name}
        </h2>
        <Link to={partPath(topic, part.slug)}>Open the lesson</Link>
        <Facts topic={topic} part={part} />
      </div>
      <Parts topic={topic} current={part} form="folded" onPick={show} />
      <LessonPart key={part.slug} slug={part.slug} />
      <div className="mc-ws-lesson-end">
        <LessonRead topic={topic} onChange={onChange} />
      </div>
    </div>
  );
}

function TopicLesson({ problem, part }: { problem: Problem; part: AskedPart | undefined }) {
  const result = useProblemPath();
  if (result.status === "loading") return <Loading label="Opening the lesson…" />;
  if (result.status === "error") {
    return (
      <ErrorState title="Could not open the lesson" error={result.error} onRetry={result.reload} />
    );
  }
  const [main] = problem.topics;
  const topic = result.data.topics.find((one) => one.name === main);
  if (!topic)
    return <p className="mc-ws-empty">This problem is on no topic of the learning path.</p>;
  return <Lesson topic={topic} part={part} onChange={result.refresh} />;
}

/**
 * The tab's content. It reads the path the first time the tab is shown, not before; with topics
 * hidden it says nothing of the topic until **Show** brings it back.
 */
export function LessonTab({
  problem,
  active,
  part,
  topicsHidden,
  onShowTopics,
}: {
  problem: Problem;
  active: boolean;
  /** The part to show, when it was asked for. */
  part?: AskedPart | undefined;
  topicsHidden: boolean;
  onShowTopics: () => void;
}) {
  const [asked, setAsked] = useState(active);
  useEffect(() => {
    if (active) setAsked(true);
  }, [active]);
  if (topicsHidden) {
    return (
      <p className="mc-ws-empty mc-ws-lesson-hidden">
        <EyeOff aria-hidden="true" />
        The lesson would say what this problem is about.
        <button type="button" className="mc-button" onClick={onShowTopics}>
          Show
        </button>
      </p>
    );
  }
  return asked ? <TopicLesson problem={problem} part={part} /> : null;
}
