/*
 * The learning path, read once for the problem: its Lesson tab shows a topic's lesson from it, and
 * every link from the problem to a wiki page, in the statement or the reading panel, writes the
 * lesson's address (`/learn/<topic>/<part>`) from it, not the wiki's (docs/architecture/ui.md, "A
 * problem").
 */
import { createContext, type ReactNode, useCallback, useContext } from "react";
import { lessonOf, usePath } from "../learn/path";
import { WikiAddressProvider } from "../wiki/WikiLink";

type Loaded = ReturnType<typeof usePath>;

const ProblemPath = createContext<Loaded | null>(null);

/** The path as the problem's side reads it; `refresh` reads it again after a lesson part is read. */
export function useProblemPath(): Loaded {
  const path = useContext(ProblemPath);
  if (!path) throw new Error("There is no learning path for this problem");
  return path;
}

/** Reads the path and gives it, and the addresses of the lessons, to the problem's side. */
export function ProblemPathProvider({ children }: { children: ReactNode }) {
  const path = usePath();
  const topics = path.status === "ready" ? path.data.topics : null;
  const address = useCallback(
    (slug: string) => (topics ? (lessonOf(topics, slug)?.address ?? null) : null),
    [topics],
  );
  return (
    <ProblemPath.Provider value={path}>
      <WikiAddressProvider address={address}>{children}</WikiAddressProvider>
    </ProblemPath.Provider>
  );
}
