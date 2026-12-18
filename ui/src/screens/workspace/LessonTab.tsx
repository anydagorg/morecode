/*
 * The problem's Lesson tab: the lesson of its main topic (`topics[0]`), as Learn has it
 * (docs/architecture/ui.md, "A problem"). Its parts are buttons here, as a part has no address
 * beside a problem; **Open the lesson** goes to the part on its own screen. A `wiki:` link in it
 * opens the panel under the problem, as anywhere on the problem's side.
 */
import { EyeOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { lessonPath } from "../../addresses";
import type { Schemas } from "../../api/client";
import { ErrorState, Loading } from "../../shell/states";
import { LessonPart, PartButtons } from "../learn/LessonParts";
import { LessonRead } from "../learn/LessonRead";
import { partOf, partPath, type Topic, usePath } from "../learn/path";
import "../learn/learn.css";

type Problem = Schemas["ProblemDetail"];

function Lesson({ topic, onChange }: { topic: Topic; onChange: () => void }) {
  const [shown, setShown] = useState<string>();
  const box = useRef<HTMLDivElement>(null);
  const part = partOf(topic, shown) ?? topic.lesson.parts[0];
  if (!part) {
    return (
      <p className="mc-ws-empty">
        {topic.name} has no lesson to read yet.{" "}
        <Link to={lessonPath(topic.slug)}>See the topic on the learning path.</Link>
      </p>
    );
  }
  return (
    <div className="mc-ws-lesson" ref={box}>
      <div className="mc-ws-lesson-head">
        <h2 className="mc-ws-lesson-title">{topic.name}</h2>
        <Link to={partPath(topic, part.slug)}>Open the lesson</Link>
      </div>
      <PartButtons
        topic={topic}
        current={part}
        onPick={(slug) => {
          setShown(slug);
          // A part starts at its top, as a page does.
          const panel = box.current?.closest(".mc-ws-panel");
          if (panel) panel.scrollTop = 0;
        }}
      />
      <LessonPart key={part.slug} slug={part.slug} />
      <div className="mc-ws-lesson-end">
        <LessonRead key={String(topic.lesson.read)} topic={topic} onChange={onChange} />
      </div>
    </div>
  );
}

function TopicLesson({ problem }: { problem: Problem }) {
  const result = usePath();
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
  return <Lesson topic={topic} onChange={result.refresh} />;
}

/**
 * The tab's content. It reads the path the first time the tab is shown, not before; with topics
 * hidden it says nothing of the topic until **Show** brings it back.
 */
export function LessonTab({
  problem,
  active,
  topicsHidden,
  onShowTopics,
}: {
  problem: Problem;
  active: boolean;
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
  return asked ? <TopicLesson problem={problem} /> : null;
}
