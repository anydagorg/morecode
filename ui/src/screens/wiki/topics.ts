/* What a wiki page is called beside the others of its topic (`docs/architecture/catalog.md`, "The wiki"). */
import type { Schemas } from "../../api/client";

export type Page = Schemas["WikiPageSummary"];

/** The topic a page belongs to: the first of its `topics`, or "" for none. */
export const topicOf = (page: Page) => page.topics[0] ?? "";

export const topicName = (id: string) => id || "Basics";

/** What a page is called among the pages of its topic. */
export const pageName = (page: Page) => (page.overview === null ? page.title : "Overview");
