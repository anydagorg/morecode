/*
 * The screens' addresses, in the URL hash (docs/architecture/ui.md, "Addresses"). The sidebar, the
 * routes and the redirects of the old addresses all take them from here.
 */
import type { Schemas } from "./api/client";

/** Home, whose title is Today, and where the app opens. */
export const TODAY = "/today";
/** The review queue. */
export const REVIEW = "/review";
/** The problem list; a problem is `/problems/<slug>`. */
export const PROBLEMS = "/problems";
/** The learning path. */
export const LEARN = "/learn";
/** All the settings. */
export const SETTINGS = "/settings";
/** System design's learning path: its subject's Learn tab (S5, C9). */
export const SD_LEARN = "/sd/learn";
/** System design's Cards & quizzes (S9). */
export const CARDS = "/cards";

/** What a pack teaches (`GET /api/subjects`): the sidebar has a row for each (C9). */
export type SubjectId = Schemas["Subject"];
export const ALGORITHMS: SubjectId = "algorithms";
export const SYSTEM_DESIGN: SubjectId = "system-design";

/** Only Algorithms has problems: every other subject is practised with its Cards & quizzes. */
export const hasProblems = (subject: SubjectId): boolean => subject === ALGORITHMS;

/**
 * The addresses of the subjects that came before a subject had a page. They keep them; every other
 * subject has its own under `/subjects/<id>` (C9).
 */
const OWN: Readonly<Record<string, { readonly learn: string; readonly cards?: string }>> = {
  [ALGORITHMS]: { learn: LEARN },
  [SYSTEM_DESIGN]: { learn: SD_LEARN, cards: CARDS },
};
const underSubject = (subject: string, place: string): string =>
  `/subjects/${encodeURIComponent(subject)}/${place}`;

/** A subject's learning path, as Learn shows it: Algorithms' is `/learn`, System design's `/sd/learn`. */
export const learnPath = (subject: SubjectId = ALGORITHMS): string =>
  OWN[subject]?.learn ?? underSubject(subject, "learn");

/** A subject's Cards & quizzes: System design's is `/cards`. */
export const cardsPath = (subject: SubjectId = SYSTEM_DESIGN): string =>
  OWN[subject]?.cards ?? underSubject(subject, "cards");

/** Cards & quizzes opened at a topic (C4): its row is open, and in view. */
export const cardsAt = (topic: string, subject: SubjectId = SYSTEM_DESIGN): string =>
  `${cardsPath(subject)}?topic=${encodeURIComponent(topic)}`;

/**
 * A topic's lesson, `/learn/<topic slug>`, or one of its parts, `/learn/<topic slug>/<page slug>`
 * (`/sd/learn/…` for System design). The overview is the lesson's own address, so give no `part`
 * for it.
 */
export const lessonPath = (topic: string, part?: string, subject: SubjectId = ALGORITHMS): string =>
  `${learnPath(subject)}/${encodeURIComponent(topic)}${part ? `/${encodeURIComponent(part)}` : ""}`;

/** What an address of a subject names: its Cards & quizzes, or its learning path or a lesson of it. */
export interface SubjectAddress {
  readonly subject: SubjectId;
  readonly place: "learn" | "cards";
  /** The lesson's topic and part, on an address of one. */
  readonly topic?: string;
  readonly part?: string;
}

/** The subject an address under `/subjects/<id>/` names. */
const UNDER_SUBJECT = /^\/subjects\/([^/]+)\//;

/**
 * `learnPath`, `cardsPath` and `lessonPath` read back: what a pathname names, whichever subject's it
 * is; null for any other address.
 */
export function readSubjectAddress(pathname: string): SubjectAddress | null {
  const path = pathname.replace(/\/$/, "");
  const named = UNDER_SUBJECT.exec(path)?.[1];
  const subjects = Object.keys(OWN) as SubjectId[];
  if (named !== undefined) subjects.push(decodeURIComponent(named) as SubjectId);
  for (const subject of subjects) {
    if (path === cardsPath(subject)) return { subject, place: "cards" };
    const learn = learnPath(subject);
    if (path === learn) return { subject, place: "learn" };
    if (!path.startsWith(`${learn}/`)) continue;
    const [topic, part, more] = path.slice(learn.length + 1).split("/");
    if (!topic || more !== undefined) return null;
    return {
      subject,
      place: "learn",
      topic: decodeURIComponent(topic),
      ...(part ? { part: decodeURIComponent(part) } : {}),
    };
  }
  return null;
}

/**
 * A card session: `/study/<subject>/<topic>`, or `/study/<subject>` for the section's; its pathname,
 * and the subject and the topic (if any) in it.
 */
export const STUDY_PATH = /^\/study\/([^/]+)(?:\/([^/]+))?\/?$/;
/** A quiz: `/quiz/<slug>`; its pathname, and the slug in it. */
export const QUIZ_PATH = /^\/quiz\/([^/]+)\/?$/;

/**
 * A session of a topic's flashcards (S7, S10): `/study/<subject>/<topic>`, its due cards, or with
 * `all` every card (`?all=1`), or with `part` only the cards of one lesson part (`?part=<slug>`).
 * A deck row of Today and Review, and a deck Ctrl K finds, open it.
 */
export const studyAddress = (
  subject: string,
  topic: string,
  opts?: { all?: boolean; part?: string },
): string =>
  `/study/${encodeURIComponent(subject)}/${encodeURIComponent(topic)}` +
  (opts?.part !== undefined || opts?.all
    ? `?${
        opts?.part !== undefined ? `part=${encodeURIComponent(opts.part)}` : ""
      }${opts?.part !== undefined && opts?.all ? "&" : ""}${opts?.all ? "all=1" : ""}`
    : "");

/**
 * The section's own review (S9): one session of every due card of `subject`, across its decks, in
 * the path's order: `/study/<subject>`. **Study the N due** on Cards & quizzes opens it.
 */
export const studyDueAddress = (subject: string): string => `/study/${encodeURIComponent(subject)}`;

/** A quiz (S8, S10): `/quiz/<slug>`. A quiz Ctrl K finds opens it. */
export const quizAddress = (slug: string): string => `/quiz/${encodeURIComponent(slug)}`;

/** Whether an address is a card session or a quiz: they have a bar of their own, as a problem has. */
export const isSessionPath = (pathname: string): boolean =>
  STUDY_PATH.test(pathname) || QUIZ_PATH.test(pathname);
