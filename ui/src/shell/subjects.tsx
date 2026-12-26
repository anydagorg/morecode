/*
 * The subjects the installed packs teach (`GET /api/subjects`; S2, C9): their order, their names and
 * their icons, for the sidebar's rows, a subject's page and every screen that names one. The server
 * says which there are and in what order. Read when the shell opens and again each time the whole
 * data changed (Reset, Import).
 */
import { BookOpen, ChartLine, Code, Database, type LucideIcon, Network } from "lucide-react";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { ALGORITHMS, type SubjectId } from "../addresses";
import { type Schemas, unwrap } from "../api/client";
import { useApi } from "../api/context";
import { useDataVersion } from "./dataChange";

export type SubjectSummary = Schemas["SubjectSummary"];

/** The subjects, Algorithms first; null until the server has said, or when it could not. */
const Subjects = createContext<readonly SubjectSummary[] | null>(null);

export function SubjectsProvider({ children }: { children: ReactNode }) {
  const api = useApi();
  const version = useDataVersion();
  const [subjects, setSubjects] = useState<readonly SubjectSummary[] | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` asks for the read again.
  useEffect(() => {
    const controller = new AbortController();
    api.client
      .GET("/api/subjects", { signal: controller.signal })
      .then(unwrap)
      .then(
        (found) => {
          if (!controller.signal.aborted) setSubjects(found);
        },
        // Not known: the sidebar has Algorithms' row alone.
        () => {},
      );
    return () => controller.abort();
  }, [api, version]);
  return <Subjects value={subjects}>{children}</Subjects>;
}

/** One list for "none", so that what depends on the subjects does not read again on each draw. */
const NONE: readonly SubjectSummary[] = [];

/** The subjects that are known, or none. */
export const useSubjects = (): readonly SubjectSummary[] => useContext(Subjects) ?? NONE;

/** What the UI knows of a subject by itself: one it does not know needs nothing here to have a page. */
interface Look {
  /** Its name until the server has said it. */
  readonly name: string;
  readonly icon: LucideIcon;
}

const LOOKS: Readonly<Record<string, Look>> = {
  algorithms: { name: "Algorithms", icon: Code },
  "system-design": { name: "System design", icon: Network },
  "data-engineering": { name: "Data engineering", icon: Database },
  "machine-learning": { name: "Machine learning", icon: ChartLine },
};

/** A subject's icon, or the one of every subject the UI does not know. */
export const subjectIcon = (subject: SubjectId): LucideIcon => LOOKS[subject]?.icon ?? BookOpen;

/** A subject's name where the server's list is not at hand; a component has `useSubjectName`. */
export const subjectName = (subject: SubjectId): string => LOOKS[subject]?.name ?? subject;

/** A subject's name as the server says it, and the UI's own until it has. */
export function useSubjectName(subject: SubjectId): string {
  return useSubjects().find((one) => one.id === subject)?.name ?? subjectName(subject);
}

const UNKNOWN = [{ id: ALGORITHMS, name: subjectName(ALGORITHMS) }] as const;

/**
 * The rows of the sidebar (C9): the subjects, in the server's order. Algorithms alone until it has
 * said, or when it could not, as there is always a way to the problems.
 */
export function useSubjectRows(): readonly Pick<SubjectSummary, "id" | "name">[] {
  const subjects = useSubjects();
  return subjects.length > 0 ? subjects : UNKNOWN;
}
