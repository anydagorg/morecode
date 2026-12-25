/*
 * What is due, in a group per subject (C2; docs/architecture/ui.md, "Reviews"): the order of the
 * groups, what is in each and the words of its label. `DueGroups.tsx` draws them. The rows keep the
 * queue's order inside their group.
 */
import { ALGORITHMS, type SubjectId } from "../../addresses";
import { type SubjectSummary, subjectName } from "../../shell/subjects";
import { plural } from "../cards/cards";
import type { DeckRow, QueueRow } from "./queue";

export type ProblemRow = Extract<QueueRow, { kind: "problem" }>;

export interface DueGroup {
  readonly subject: SubjectId;
  /** The subject's name, as the sidebar says it. */
  readonly name: string;
  /** At least one: a subject with nothing due has no group. */
  readonly rows: readonly QueueRow[];
}

/** The subject of a row. A problem has none of its own: only Algorithms has problems. */
export const subjectOf = (row: QueueRow): SubjectId =>
  row.kind === "deck" ? row.subject : ALGORITHMS;

/** The groups of `rows`, in the order of `subjects` (the sidebar's), then any it does not name. */
export function dueGroups(
  rows: readonly QueueRow[],
  subjects: readonly Pick<SubjectSummary, "id" | "name">[],
): readonly DueGroup[] {
  const order = new Set([...subjects.map(({ id }) => id), ...rows.map(subjectOf)]);
  return [...order].flatMap((subject) => {
    const own = rows.filter((row) => subjectOf(row) === subject);
    const name = subjects.find(({ id }) => id === subject)?.name ?? subjectName(subject);
    return own.length > 0 ? [{ subject, name, rows: own }] : [];
  });
}

export const problemsIn = (rows: readonly QueueRow[]): readonly ProblemRow[] =>
  rows.filter((row) => row.kind === "problem");

export const decksIn = (rows: readonly QueueRow[]): readonly DeckRow[] =>
  rows.filter((row) => row.kind === "deck");

/** "5 problems", "1 deck", or both for a subject that has both due. */
export function countOf(rows: readonly QueueRow[]): string {
  const problems = problemsIn(rows).length;
  const decks = decksIn(rows).length;
  return [problems > 0 && plural(problems, "problem"), decks > 0 && plural(decks, "deck")]
    .filter(Boolean)
    .join(" · ");
}
