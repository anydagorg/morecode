/*
 * The one back of a card session or a quiz (S10, B3): "‹ Review", "‹ Cards & quizzes" or
 * "‹ Caching · lesson", named after the place the screen was opened from and going back to it
 * (`shell/referrer.tsx` keeps that place). With none, Cards & quizzes.
 */
import { useCallback, useMemo } from "react";
import { useLocation } from "react-router";
import {
  ALGORITHMS,
  CARDS,
  LEARN,
  PROBLEMS,
  REVIEW,
  SD_LEARN,
  SETTINGS,
  type SubjectId,
  SYSTEM_DESIGN,
  TODAY,
} from "../../addresses";
import { useApi } from "../../api/context";
import { type Place, useReferrer } from "../../shell/referrer";
import { useLoad } from "../../shell/useLoad";
import { useBarBack } from "../../shell/WorkspaceBar";
import { readPath } from "../learn/path";
import type { ProblemBack } from "../workspace/setNavigation";

/** The places that are the same wherever they were opened from, by their pathname. */
const PLACES: Readonly<Record<string, string>> = {
  [CARDS]: "Cards & quizzes",
  [REVIEW]: "Review",
  [TODAY]: "Today",
  [LEARN]: "Learn",
  [SD_LEARN]: "Learn",
  [PROBLEMS]: "Problems",
  [SETTINGS]: "Settings",
};

/** `/learn/<topic>/<part>` and `/sd/learn/<topic>/<part>`: the lesson part it names. */
const LESSON = /^\/(sd\/)?learn\/([^/]+)(?:\/([^/]+))?\/?$/;

interface Lesson {
  readonly subject: SubjectId;
  readonly topic: string;
  readonly part: string | undefined;
}

function lessonAt(place: Place): Lesson | null {
  const found = LESSON.exec(place.pathname);
  if (!found) return null;
  const [, sd, topic = "", part] = found;
  return {
    subject: sd ? SYSTEM_DESIGN : ALGORITHMS,
    topic: decodeURIComponent(topic),
    part: part === undefined ? undefined : decodeURIComponent(part),
  };
}

const CARDS_AND_QUIZZES: ProblemBack = {
  name: "Cards & quizzes",
  title: "Back to Cards & quizzes",
  to: { pathname: CARDS, search: "" },
};

/** What the back says of a place that is not a lesson; null for one that has no name. */
function named(place: Place): ProblemBack | null {
  const name = PLACES[place.pathname.replace(/\/$/, "")];
  return name === undefined ? null : { name, title: `Back to ${name}`, to: place };
}

/**
 * The back of the session screen at this address, from the first paint unless it was opened from a
 * lesson, whose part's title is read from the path first: `null` until then.
 */
export function useSessionBack(): ProblemBack | null {
  const api = useApi();
  const { pathname } = useLocation();
  const from = useReferrer()?.openedFrom(pathname) ?? null;
  const lesson = useMemo(() => (from ? lessonAt(from) : null), [from]);
  const read = useCallback(
    async (signal: AbortSignal) => {
      if (!lesson) return null;
      try {
        const { topics } = await readPath(api, signal, lesson.subject);
        const topic = topics.find((one) => one.slug === lesson.topic);
        const part = topic?.lesson.parts.find((one) => one.slug === lesson.part);
        return part && !part.overview ? part.title : (topic?.name ?? null);
      } catch {
        // The part's name is a nicety: the back still goes there, named after its address.
        return null;
      }
    },
    [api, lesson],
  );
  const result = useLoad(read);
  // What the memo depends on is the name and whether it is still being read, never `result`: it is a
  // new object each render, and a back that changed with it would never settle in the bar.
  const loading = result.status === "loading";
  const name = result.status === "ready" ? result.data : null;
  return useMemo(() => {
    if (!from) return CARDS_AND_QUIZZES;
    if (!lesson) return named(from) ?? CARDS_AND_QUIZZES;
    if (loading) return null;
    const title = name ?? lesson.part ?? lesson.topic;
    return { name: title, kind: "lesson", title: `Back to the lesson, at ${title}`, to: from };
  }, [from, lesson, loading, name]);
}

/** Puts the session's back in the bar, and gives it to the screen for its own way out. */
export function useSessionBar(): ProblemBack | null {
  const back = useSessionBack();
  useBarBack(back);
  return back;
}
