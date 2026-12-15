import { GraduationCap } from "lucide-react";
import { useCallback } from "react";
import { useSearchParams } from "react-router";
import { unwrap } from "../api/client";
import { useApi } from "../api/context";
import { EmptyState, ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { LessonTable } from "./learn/LessonTable";
import { learnSearch } from "./learn/paths";
import { figures, kindOf, listTitle, rowsOf, type Subject } from "./learn/rows";
import { SubjectCards } from "./learn/SubjectCards";
import { RoadmapView } from "./Roadmap";
import "./learn/learn.css";

const NUMBERS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];

/** "Two subjects", in words while it is short. */
const subjectsIn = (n: number) => `${NUMBERS[n] ?? n} subject${n === 1 ? "" : "s"}`;

/**
 * `#/learn?subject=<id>&view=roadmap&roadmap=<id>&topic=<name>`: a card for each subject the packs
 * teach, then the chosen one's topics or lessons, as a list or as its roadmap. With one subject there
 * are no cards, and its name is the heading.
 */
export function Learn() {
  const api = useApi();
  const [params, setParams] = useSearchParams();
  const load = useCallback(
    async (signal: AbortSignal) => {
      const [subjects, roadmaps] = await Promise.all([
        api.client.GET("/api/subjects", { signal }).then(unwrap),
        api.client.GET("/api/roadmaps", { signal }).then(unwrap),
      ]);
      return { subjects, roadmaps };
    },
    [api],
  );
  const result = useLoad(load);

  if (result.status === "error") {
    return <ErrorState title="Could not load Learn" error={result.error} onRetry={result.reload} />;
  }
  if (result.status === "loading") {
    return (
      <>
        <h1 className="mc-sr-only">Learn</h1>
        <Loading />
      </>
    );
  }
  const { subjects, roadmaps } = result.data;
  // The subject asked for; else the one of the roadmap asked for, as an old `#/roadmap/<id>` names.
  const wantedRoadmap = roadmaps.find((one) => one.id === params.get("roadmap"));
  const subject =
    subjects.find((one) => one.id === params.get("subject")) ??
    subjects.find((one) => one.id === wantedRoadmap?.subject) ??
    subjects[0];
  if (!subject) {
    return (
      <EmptyState icon={GraduationCap} title="Learn">
        <p>No problem pack is installed.</p>
      </EmptyState>
    );
  }
  const roadmap =
    wantedRoadmap?.subject === subject.id ? wantedRoadmap.id : (subject.roadmaps[0] ?? null);
  const view = params.get("view") === "roadmap" && roadmap ? "roadmap" : "list";
  const go = (next: { subject?: string; view?: "list" | "roadmap" }) =>
    setParams(
      new URLSearchParams(
        learnSearch({
          subject: next.subject ?? subject.id,
          view: next.view ?? view,
          // A roadmap and a topic are the subject's: another subject starts from its first.
          roadmap: next.subject === undefined ? (params.get("roadmap") ?? undefined) : undefined,
          topic: next.subject === undefined ? (params.get("topic") ?? undefined) : undefined,
        }),
      ),
    );

  const many = subjects.length > 1;
  return (
    <div className={view === "roadmap" ? "mc-learn mc-learn-roadmap" : "mc-learn"}>
      <header className="mc-learn-head">
        <h1>{many ? "Learn" : subject.title}</h1>
        <p>
          {many ? `${subjectsIn(subjects.length)}. Pick one to see its lessons.` : figures(subject)}
        </p>
      </header>
      {many && (
        <SubjectCards
          subjects={subjects}
          chosen={subject.id}
          onChoose={(id) => go({ subject: id })}
        />
      )}
      <SubjectBody
        key={`${subject.id} ${roadmap}`}
        subject={subject}
        roadmap={roadmap}
        view={view}
        onView={(next) => go({ view: next })}
      />
    </div>
  );
}

/** The chosen subject: the heading of its list, the List | Roadmap switch, and the list or graph. */
function SubjectBody({
  subject,
  roadmap,
  view,
  onView,
}: {
  subject: Subject;
  roadmap: string | null;
  view: "list" | "roadmap";
  onView: (view: "list" | "roadmap") => void;
}) {
  const api = useApi();
  const load = useCallback(
    async (signal: AbortSignal) => {
      const [pages, laidOut] = await Promise.all([
        api.client
          .GET("/api/wiki", { params: { query: { subject: subject.id } }, signal })
          .then(unwrap),
        roadmap === null
          ? null
          : api.client
              .GET("/api/roadmaps/{id}", { params: { path: { id: roadmap } }, signal })
              .then(unwrap),
      ]);
      return { pages, roadmap: laidOut };
    },
    [api, subject.id, roadmap],
  );
  const result = useLoad(load);

  const title =
    result.status === "ready"
      ? listTitle(subject, result.data.roadmap)
      : kindOf(subject) === "Topic"
        ? "Topics"
        : "Lessons";
  return (
    <>
      <div className="mc-learn-bar">
        <h2>{title}</h2>
        {roadmap !== null && (
          <fieldset className="mc-segmented">
            <legend className="mc-sr-only">View</legend>
            {(["list", "roadmap"] as const).map((one) => (
              <button
                key={one}
                type="button"
                aria-pressed={view === one}
                onClick={() => onView(one)}
              >
                {one === "list" ? "List" : "Roadmap"}
              </button>
            ))}
          </fieldset>
        )}
      </div>
      {view === "roadmap" && roadmap !== null ? (
        <div className="mc-learn-graph">
          <RoadmapView id={roadmap} subject={subject.id} />
        </div>
      ) : result.status === "error" ? (
        <ErrorState
          title={`Could not load ${subject.title}`}
          error={result.error}
          onRetry={result.reload}
        />
      ) : result.status === "loading" ? (
        <Loading />
      ) : (
        <LessonTable
          rows={rowsOf(subject, result.data.roadmap, result.data.pages)}
          label={`${subject.title}: ${title}`}
        />
      )}
    </>
  );
}
