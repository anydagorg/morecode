/*
 * The wiki by topic. The server lists the pages in the order to read them, topic by topic
 * (`docs/architecture/catalog.md`, "The wiki"): nothing here sorts them.
 */
import type { Schemas } from "../../api/client";

export type Page = Schemas["WikiPageSummary"];

/** A topic with its pages, or the pages about no topic, whose `id` is empty. */
export interface Topic {
  readonly id: string;
  readonly name: string;
  /** The topic in one line; a topic without an overview has none. */
  readonly idea: string | null;
  readonly overview: Page | undefined;
  /** At least one, the overview first. */
  readonly pages: readonly [Page, ...Page[]];
}

/** The topic a page belongs to, as a `Topic`'s `id`. */
export const topicOf = (page: Page) => page.topics[0] ?? "";

export const topicName = (id: string) => id || "Basics";

/** What a page is called among the pages of its topic. */
export const pageName = (page: Page) => (page.overview === null ? page.title : "Overview");

/** The topics in the order their pages are listed, each with the pages that belong to it. */
export function byTopic(pages: readonly Page[]): Topic[] {
  const groups = new Map<string, [Page, ...Page[]]>();
  for (const page of pages) {
    const group = groups.get(topicOf(page));
    if (group) group.push(page);
    else groups.set(topicOf(page), [page]);
  }
  return [...groups].map(([id, group]) => {
    const overview = group.find((page) => page.overview !== null);
    return {
      id,
      name: topicName(id),
      idea: id ? (overview?.overview ?? null) : "Read these once",
      overview,
      pages: group,
    };
  });
}
