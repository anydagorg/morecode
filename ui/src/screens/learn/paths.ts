/*
 * The Learn screen's addresses: `#/learn?subject=<id>&view=roadmap&roadmap=<id>&topic=<name>` for the
 * list or the roadmap of a subject, and `#/learn/<slug>` for a lesson (a wiki page). Each part is
 * left out when it is the default: the first subject, the list, its first roadmap.
 */

export interface LearnPlace {
  readonly subject?: string;
  readonly view?: "list" | "roadmap";
  readonly roadmap?: string;
  readonly topic?: string;
}

/** The search part of a Learn address, `?…`, or "" for the first subject's list. */
export function learnSearch({ subject, view, roadmap, topic }: LearnPlace): string {
  const params = new URLSearchParams();
  if (subject) params.set("subject", subject);
  if (view === "roadmap") params.set("view", "roadmap");
  if (roadmap) params.set("roadmap", roadmap);
  if (topic) params.set("topic", topic);
  const search = params.toString();
  return search ? `?${search}` : "";
}

/** Where a Learn address leads, for a `Link`. */
export const learnPath = (place: LearnPlace = {}) => ({
  pathname: "/learn",
  search: learnSearch(place),
});

/** The address of a lesson: a wiki page, by its slug. */
export const lessonPath = (slug: string) => `/learn/${encodeURIComponent(slug)}`;
