/*
 * What a card session or a quiz puts in the problem's bar (S10, C7): after the one back, "/" and its
 * name, and where Run and Submit are the score so far ("1 right so far"). How far along it is, the
 * progress line alone says (`Progress`), and the back says where it was opened from, so there are no
 * pills. The bar is the shell's (`WorkspaceBar`); this fills its two slots, as the workspace does.
 */
import type { SubjectId } from "../../addresses";
import { BarPortal } from "../../shell/WorkspaceBar";
import "../workspace/bar.css";
import "./session.css";

/** A subject's name as the app says it. */
export const SUBJECT_NAMES: Readonly<Record<SubjectId, string>> = {
  algorithms: "Algorithms",
  "system-design": "System design",
};

/** The score as the bar says it: from the first answer, right or wrong. */
export const rightSoFar = (right: number, answered: boolean): string | null =>
  answered ? `${right} right so far` : null;

export function SessionBar({ title, count }: { title: string; count: string | null }) {
  return (
    <>
      <BarPortal side="problem">
        <span className="mc-bar-slash" aria-hidden="true">
          /
        </span>
        <span className="mc-bar-name" title={title}>
          {title}
        </span>
      </BarPortal>
      <BarPortal side="actions">
        {/* There before it says anything, so that a screen reader hears the first score too. */}
        <span className="mc-bar-count" aria-live="polite">
          {count}
        </span>
      </BarPortal>
    </>
  );
}
