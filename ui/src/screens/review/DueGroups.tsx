import { type ReactNode, useId } from "react";
import { useSubjects } from "../../shell/subjects";
import { countOf, type DueGroup, dueGroups } from "./groups";
import type { QueueRow } from "./queue";
import "../learn/learn.css";
import "./dueGroups.css";

/**
 * What is due in a group per subject (C2), each under Learn's label with its count: "Algorithms ·
 * 5 problems". With one subject installed there is no label (rule 7 of docs/design/mvp.md). What a
 * group looks like is the screen's: `children` draws the rows of one.
 */
export function DueGroups({
  rows,
  heading: Heading = "h2",
  children,
}: {
  rows: readonly QueueRow[];
  /** The label's level, one under the heading the list is under. */
  heading?: "h2" | "h3";
  children: (group: DueGroup) => ReactNode;
}) {
  const subjects = useSubjects();
  const id = useId();
  const groups = dueGroups(rows, subjects);
  // Two groups are told apart even while the subjects are not known.
  const labelled = subjects.length > 1 || groups.length > 1;
  return groups.map((group) => {
    const label = `${id}-${group.subject}`;
    return (
      <section
        key={group.subject}
        className="mc-due-group"
        aria-labelledby={labelled ? label : undefined}
      >
        {labelled && (
          <Heading className="mc-learn-label" id={label}>
            {group.name} <span className="mc-due-group-count">· {countOf(group.rows)}</span>
          </Heading>
        )}
        {children(group)}
      </section>
    );
  });
}
