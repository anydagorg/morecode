/*
 * The one back of a card session or a quiz (S10, B3): "‹ Review", "‹ Cards & quizzes" or
 * "‹ Caching · lesson", named after the place the screen was opened from and going back to it. The
 * address says where when it can (`?from=…`, `opened.ts`); without that the shell knows the place
 * that came before (`shell/referrer.tsx`); with neither, the back is Cards & quizzes.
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
import { type Api, ApiError } from "../../api/client";
import { useApi } from "../../api/context";
import { type Place, useReferrer } from "../../shell/referrer";
import { useLoad } from "../../shell/useLoad";
import { useBarBack } from "../../shell/WorkspaceBar";
import { lessonOf, readPath } from "../learn/path";
import { wikiPath } from "../wiki/links";
import type { ProblemBack } from "../workspace/setNavigation";
import { type Opened, readOpened } from "./opened";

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

/** A lesson part the back leads to, by its address or by the page it shows. */
type Lesson =
  | {
      readonly by: "address";
      readonly subject: SubjectId;
      readonly topic: string;
      readonly part: string | undefined;
      readonly to: Place;
    }
  | { readonly by: "page"; readonly page: string };

function lessonAt(place: Place): Lesson | null {
  const found = LESSON.exec(place.pathname);
  if (!found) return null;
  const [, sd, topic = "", part] = found;
  return {
    by: "address",
    subject: sd ? SYSTEM_DESIGN : ALGORITHMS,
    topic: decodeURIComponent(topic),
    part: part === undefined ? undefined : decodeURIComponent(part),
    to: place,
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

/** What a lesson part is called and where it is: null when no path could say. */
interface Found {
  readonly name: string;
  readonly to: Place;
}

/** The part's title (the topic's name for an overview) and the address of the lesson that shows it. */
async function findLesson(api: Api, lesson: Lesson, signal: AbortSignal): Promise<Found | null> {
  try {
    if (lesson.by === "address") {
      const { topics } = await readPath(api, signal, lesson.subject);
      const topic = topics.find((one) => one.slug === lesson.topic);
      const part = topic?.lesson.parts.find((one) => one.slug === lesson.part);
      const name = part && !part.overview ? part.title : topic?.name;
      return name === undefined ? null : { name, to: lesson.to };
    }
    // A page: the lesson of either subject that has it as a part.
    for (const subject of [SYSTEM_DESIGN, ALGORITHMS]) {
      const { topics } = await readPath(api, signal, subject).catch((error: unknown) => {
        if (error instanceof ApiError) return { topics: [] };
        throw error;
      });
      const at = lessonOf(topics, lesson.page, subject);
      const topic = topics.find((one) => one.slug === at?.topic);
      const part = topic?.lesson.parts.find((one) => one.slug === lesson.page);
      if (at && topic && part) {
        return {
          name: part.overview ? topic.name : part.title,
          to: { pathname: at.address, search: "" },
        };
      }
    }
    return null;
  } catch {
    // The part's name is a nicety: the back still goes to its page.
    return null;
  }
}

/** The lesson the back leads to, if it leads to one: where the address or the shell says. */
function lessonOfBack(opened: Opened | null, from: Place | null): Lesson | null {
  if (opened) return opened.from === "wiki" ? { by: "page", page: opened.page } : null;
  return from ? lessonAt(from) : null;
}

/**
 * The back of the session screen at this address, from the first paint unless it was opened from a
 * lesson, whose part's title is read from the path first: `null` until then.
 */
export function useSessionBack(): ProblemBack | null {
  const api = useApi();
  const { pathname, search } = useLocation();
  const referred = useReferrer()?.openedFrom(pathname) ?? null;
  const opened = useMemo(() => readOpened(new URLSearchParams(search)), [search]);
  const lesson = useMemo(() => lessonOfBack(opened, referred), [opened, referred]);
  const read = useCallback(
    async (signal: AbortSignal) => (lesson ? findLesson(api, lesson, signal) : null),
    [api, lesson],
  );
  const result = useLoad(read);
  // What the memo depends on is the lesson's name and address, never `result`: it is a new object
  // each render, and a back that changed with it would never settle in the bar.
  const loading = result.status === "loading";
  const name = result.status === "ready" ? (result.data?.name ?? null) : null;
  const pathOf = result.status === "ready" ? (result.data?.to.pathname ?? null) : null;
  return useMemo(() => {
    if (lesson) {
      if (loading) return null;
      // A page the path does not have is still a page: the wiki's own address leads to it.
      const to: Place =
        pathOf !== null
          ? { pathname: pathOf, search: "" }
          : lesson.by === "address"
            ? lesson.to
            : { pathname: wikiPath(lesson.page), search: "" };
      const title = name ?? (lesson.by === "address" ? (lesson.part ?? lesson.topic) : lesson.page);
      return { name: title, kind: "lesson", title: `Back to the lesson, at ${title}`, to };
    }
    if (opened) {
      const place = { pathname: opened.from === "review" ? REVIEW : CARDS, search: "" };
      return named(place) ?? CARDS_AND_QUIZZES;
    }
    return referred ? (named(referred) ?? CARDS_AND_QUIZZES) : CARDS_AND_QUIZZES;
  }, [lesson, loading, name, pathOf, opened, referred]);
}

/** Puts the session's back in the bar, and gives it to the screen for its own way out. */
export function useSessionBar(): ProblemBack | null {
  const back = useSessionBack();
  useBarBack(back);
  return back;
}
