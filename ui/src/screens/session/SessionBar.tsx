/*
 * What a card session or a quiz puts in the problem's bar (S10): after the one back, "/", its name
 * and its pills (the subject, the topic), and where Run and Submit are the counter ("Card 4 of 14 ·
 * 3 due", "Question 3 of 10 · 2 right so far"). The bar is the shell's (`WorkspaceBar`); this fills
 * its two slots, as the workspace does.
 */
import type { SubjectId } from "../../addresses";
import { BarPortal } from "../../shell/WorkspaceBar";
import "../workspace/bar.css";
import "./session.css";

/** A subject's name as the app says it, for a pill. */
export const SUBJECT_NAMES: Readonly<Record<SubjectId, string>> = {
  algorithms: "Algorithms",
  "system-design": "System design",
};

export function SessionBar({
  title,
  subject,
  topic,
  part,
  count,
}: {
  title: string;
  subject: SubjectId;
  /** The topic's pill; none for a session of the whole section. */
  topic?: string;
  /** The part's pill after the topic's (P5); none for a whole deck or section. */
  part?: string;
  count: string;
}) {
  return (
    <>
      <BarPortal side="problem">
        <span className="mc-bar-slash" aria-hidden="true">
          /
        </span>
        <span className="mc-bar-name" title={title}>
          {title}
        </span>
        <span className="mc-bar-pills">
          <span className="mc-pill mc-bar-pill mc-pill-main">{SUBJECT_NAMES[subject]}</span>
          {topic !== undefined && <span className="mc-pill mc-bar-pill">{topic}</span>}
          {part !== undefined && <span className="mc-pill mc-bar-pill">{part}</span>}
        </span>
      </BarPortal>
      <BarPortal side="actions">
        <span className="mc-bar-count" aria-live="polite">
          {count}
        </span>
      </BarPortal>
    </>
  );
}
