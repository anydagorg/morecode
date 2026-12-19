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
/** System design's learning path: the Learn screen of its section (S5). */
export const SD_LEARN = "/sd/learn";
/** System design's Cards & quizzes (S9). */
export const CARDS = "/cards";

/** What a pack teaches (`GET /api/subjects`): the sections of the sidebar are its subjects (S1). */
export type SubjectId = Schemas["Subject"];
export const ALGORITHMS: SubjectId = "algorithms";
export const SYSTEM_DESIGN: SubjectId = "system-design";

/** A subject's learning path, as Learn shows it: Algorithms' is `/learn`, System design's `/sd/learn`. */
export const learnPath = (subject: SubjectId = ALGORITHMS): string =>
  subject === SYSTEM_DESIGN ? SD_LEARN : LEARN;

/**
 * A topic's lesson, `/learn/<topic slug>`, or one of its parts, `/learn/<topic slug>/<page slug>`
 * (`/sd/learn/…` for System design). The overview is the lesson's own address, so give no `part`
 * for it.
 */
export const lessonPath = (topic: string, part?: string, subject: SubjectId = ALGORITHMS): string =>
  `${learnPath(subject)}/${encodeURIComponent(topic)}${part ? `/${encodeURIComponent(part)}` : ""}`;

/** A card session: `/study/<subject>/<topic>`; its pathname, and the subject and topic in it. */
export const STUDY_PATH = /^\/study\/([^/]+)\/([^/]+)\/?$/;
/** A quiz: `/quiz/<slug>`; its pathname, and the slug in it. */
export const QUIZ_PATH = /^\/quiz\/([^/]+)\/?$/;

/**
 * A topic's card session (S7, S10), full screen: its due cards, or with `all` every card (`?all=1`).
 * Where the user opened it from is what its back names, and where it goes (`shell/referrer.ts`).
 */
export const studyAddress = (
  subject: string,
  topic: string,
  opts: { all?: boolean } = {},
): string =>
  `/study/${encodeURIComponent(subject)}/${encodeURIComponent(topic)}${opts.all ? "?all=1" : ""}`;

/** A quiz (S8, S10), full screen, by the slug `GET /api/quizzes` gives. */
export const quizAddress = (slug: string): string => `/quiz/${encodeURIComponent(slug)}`;

/** Whether an address is a card session or a quiz: they have a bar of their own, as a problem has. */
export const isSessionPath = (pathname: string): boolean =>
  STUDY_PATH.test(pathname) || QUIZ_PATH.test(pathname);
