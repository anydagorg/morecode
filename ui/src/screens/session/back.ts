/*
 * The one back of a card session or a quiz (S10, B3): "‹ Review", "‹ Cards & quizzes" or
 * "‹ Caching · lesson", named after the place the screen was opened from and going back to it. The
 * address says where when it can (`?from=…`, `opened.ts`); without that the shell knows the place
 * that came before (`shell/referrer.tsx`); with neither, the back is Cards & quizzes. Cards & quizzes
 * is that of the session's subject, which the screen says once it knows it.
 */
import { useCallback, useMemo } from "react";
import { useLocation } from "react-router";
import {
  CARDS,
  cardsPath,
  hasProblems,
  PROBLEMS,
  REVIEW,
  readSubjectAddress,
  SETTINGS,
  type SubjectId,
  TODAY,
} from "../../addresses";
import { type Api, unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import { type Place, useReferrer } from "../../shell/referrer";
import { useLoad } from "../../shell/useLoad";
import { useBarBack } from "../../shell/WorkspaceBar";
import { lessonOf, readPath } from "../learn/path";
import { wikiPath } from "../wiki/links";
import type { ProblemBack } from "../workspace/setNavigation";
import { type Opened, readOpened } from "./opened";

/** The places that are no subject's, by their pathname. */
const PLACES: Readonly<Record<string, string>> = {
  [REVIEW]: "Review",
  [TODAY]: "Today",
  [PROBLEMS]: "Problems",
  [SETTINGS]: "Settings",
};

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
  const at = readSubjectAddress(place.pathname);
  if (at?.topic === undefined) return null;
  return { by: "address", subject: at.subject, topic: at.topic, part: at.part, to: place };
}

/** What the back says of a place that is not a lesson; null for one that has no name. */
function named(place: Place): ProblemBack | null {
  const at = readSubjectAddress(place.pathname);
  let name = PLACES[place.pathname.replace(/\/$/, "")];
  // A subject's places: its Learn and its Cards & quizzes. A lesson of it is not named here.
  if (at && at.topic === undefined) name = at.place === "cards" ? "Cards & quizzes" : "Learn";
  return name === undefined ? null : { name, title: `Back to ${name}`, to: place };
}

/**
 * The Cards & quizzes of the session's subject. Algorithms has none of its own, so its sessions keep
 * System design's, `/cards`, as does a session of a subject that is not known.
 */
function cardsAndQuizzes(subject: SubjectId | undefined): ProblemBack {
  const pathname = subject === undefined || hasProblems(subject) ? CARDS : cardsPath(subject);
  return {
    name: "Cards & quizzes",
    title: "Back to Cards & quizzes",
    to: { pathname, search: "" },
  };
}

/** What a lesson part is called and where it is: null when no path could say. */
interface Found {
  readonly name: string;
  readonly to: Place;
}

/** The topic's name, which is the lesson's title, and the address of the part the user came from. */
async function findLesson(api: Api, lesson: Lesson, signal: AbortSignal): Promise<Found | null> {
  try {
    if (lesson.by === "address") {
      const { topics } = await readPath(api, signal, lesson.subject);
      const topic = topics.find((one) => one.slug === lesson.topic);
      return topic ? { name: topic.name, to: lesson.to } : null;
    }
    // A page: the lesson of its own subject that has it as a part.
    const { subject } = unwrap(
      await api.client.GET("/api/wiki/{slug}", {
        params: { path: { slug: lesson.page } },
        signal,
      }),
    );
    const { topics } = await readPath(api, signal, subject);
    const at = lessonOf(topics, lesson.page, subject);
    const topic = topics.find((one) => one.slug === at?.topic);
    return at && topic ? { name: topic.name, to: { pathname: at.address, search: "" } } : null;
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
 * lesson, whose topic's name is read from the path first: `null` until then. `subject` is the
 * session's, when the screen knows it: a quiz's only once it has been read.
 */
export function useSessionBack(subject?: SubjectId): ProblemBack | null {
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
      const title = name ?? (lesson.by === "address" ? lesson.topic : lesson.page);
      return { name: title, kind: "lesson", title: `Back to the lesson on ${title}`, to };
    }
    // Until the screen knows the subject, it is that of the place the screen was opened from.
    const cards = cardsAndQuizzes(
      subject ?? (referred ? readSubjectAddress(referred.pathname)?.subject : undefined),
    );
    if (opened?.from === "review") return named({ pathname: REVIEW, search: "" }) ?? cards;
    if (opened) return cards;
    return (referred && named(referred)) ?? cards;
  }, [lesson, loading, name, pathOf, opened, referred, subject]);
}

/** Puts the session's back in the bar, and gives it to the screen for its own way out. */
export function useSessionBar(subject?: SubjectId): ProblemBack | null {
  const back = useSessionBack(subject);
  useBarBack(back);
  return back;
}
