/*
 * The subjects the installed packs teach (`GET /api/subjects`; S1, S2): the sidebar has a section
 * for each when there is more than one, and the screens of a section say it over their title (S4).
 * With one, the app is as it was before subjects: no sections and no label. Read when the shell
 * opens and again each time the whole data changed (Reset, Import).
 */
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import type { SubjectId } from "../addresses";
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
        // Not known: the app is as it is with one subject.
        () => {},
      );
    return () => controller.abort();
  }, [api, version]);
  return <Subjects value={subjects}>{children}</Subjects>;
}

/** The subjects that are known, or none. */
export const useSubjects = (): readonly SubjectSummary[] => useContext(Subjects) ?? [];

/** Whether there is a section per subject (S1): more than one subject is taught. */
export const useSectioned = (): boolean => useSubjects().length > 1;

/**
 * The name of `subject` for the small label over the title of its places (S4): null while the app
 * has one subject, which needs none.
 */
export function useSectionName(subject: SubjectId): string | null {
  const subjects = useSubjects();
  return subjects.length > 1 ? (subjects.find((one) => one.id === subject)?.name ?? null) : null;
}
