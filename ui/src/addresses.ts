/*
 * The screens' addresses, in the URL hash (docs/architecture/ui.md, "Addresses"). The sidebar, the
 * routes and the redirects of the old addresses all take them from here.
 */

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

/**
 * A topic's lesson, `/learn/<topic slug>`, or one of its parts, `/learn/<topic slug>/<page slug>`.
 * The overview is the lesson's own address, so give no `part` for it.
 */
export const lessonPath = (topic: string, part?: string): string =>
  `${LEARN}/${encodeURIComponent(topic)}${part ? `/${encodeURIComponent(part)}` : ""}`;
