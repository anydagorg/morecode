import { BookOpen, type LucideIcon, TextAlignStart, Workflow } from "lucide-react";
import { progressLine, type Subject, share } from "./rows";

/** A subject's drawing, by its id; any other subject gets the open book. */
const ICONS: Record<string, LucideIcon> = {
  algorithms: TextAlignStart,
  "system-design": Workflow,
};

/** The tile's colours: the first subject the accent's, the second the warning's, then muted. */
const TONES = ["accent", "warning", "muted"] as const;

/**
 * One card per subject: its drawing, name, figures and a bar of what is done. The chosen one is
 * pressed, with a ring in the accent.
 */
export function SubjectCards({
  subjects,
  chosen,
  onChoose,
}: {
  subjects: readonly Subject[];
  chosen: string;
  onChoose: (id: string) => void;
}) {
  return (
    <fieldset className="mc-subjects">
      <legend className="mc-sr-only">Subjects</legend>
      {subjects.map((subject, at) => {
        const Icon = ICONS[subject.id] ?? BookOpen;
        const done = Math.round(share(subject) * 100);
        return (
          <button
            key={subject.id}
            type="button"
            className="mc-subject"
            aria-pressed={subject.id === chosen}
            onClick={() => onChoose(subject.id)}
          >
            <span className={`mc-subject-tile mc-subject-tile-${TONES[Math.min(at, 2)]}`}>
              <Icon aria-hidden="true" />
            </span>
            <span className="mc-subject-text">
              <span className="mc-subject-name">{subject.title}</span>
              <span className="mc-subject-line">{progressLine(subject)}</span>
              <span className="mc-learn-meter" aria-hidden="true">
                <span style={{ width: `${done}%` }} />
              </span>
            </span>
            {subject.problems > 0 && (
              <span className="mc-subject-count" aria-hidden="true">
                {subject.solved}
              </span>
            )}
          </button>
        );
      })}
    </fieldset>
  );
}
