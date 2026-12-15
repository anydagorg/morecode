/*
 * What Learn lists for a subject: its topics in the order to read them, each a row of the table.
 * The subject's first roadmap gives that order and the counts; a subject without one lists its wiki
 * pages by topic, in the server's order. Nothing here asks the server.
 */
import type { Schemas } from "../../api/client";
import { byTopic, type Page, topicName } from "../wiki/topics";
import { learnPath, lessonPath } from "./paths";

export type Subject = Schemas["Subject"];
type Roadmap = Schemas["Roadmap"];

/** A subject with problems lists topics; one without lists lessons, each a wiki page. */
export type Kind = "Topic" | "Lesson";

export const kindOf = (subject: Subject): Kind => (subject.problems > 0 ? "Topic" : "Lesson");

export interface Row {
  /** The topic's name, or "" for the pages about no topic. */
  readonly key: string;
  /** From 1, as the table shows it: `01`. */
  readonly number: string;
  readonly name: string;
  readonly kind: Kind;
  /** Its overview (or first page), else the topic in the roadmap. */
  readonly to: string | ReturnType<typeof learnPath>;
  /** The problems whose main topic it is, when the subject has problems and the roadmap the topic. */
  readonly problems: { readonly solved: number; readonly total: number } | null;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The figures of a subject in one line, as the heading shows them when it is the only one. */
export function figures(subject: Subject): string {
  const parts: string[] = [];
  if (subject.topics > 0) parts.push(plural(subject.topics, "topic"));
  if (subject.problems > 0) {
    parts.push(plural(subject.problems, "problem"), `${subject.solved} solved`);
  } else {
    parts.push(plural(subject.pages, "lesson"));
  }
  return parts.join(" · ");
}

/** A subject card's line: what is done of it. */
export function progressLine(subject: Subject): string {
  return subject.problems > 0
    ? `${subject.solved} of ${plural(subject.problems, "problem")} solved`
    : plural(subject.pages, "lesson");
}

/** The share of the subject that is done, from 0 to 1. Lessons count once read marks exist. */
export const share = (subject: Subject) =>
  subject.problems > 0 ? subject.solved / subject.problems : 0;

/** The heading over the list. */
export function listTitle(subject: Subject, roadmap: Roadmap | null): string {
  if (kindOf(subject) === "Topic") return roadmap ? "Topics, in roadmap order" : "Topics";
  return roadmap?.title ?? "Lessons";
}

/**
 * The rows: the pages about no topic first, as the wiki lists them, then the roadmap's topics in
 * the order to read them, then the topics of pages that no roadmap has.
 */
export function rowsOf(subject: Subject, roadmap: Roadmap | null, pages: readonly Page[]): Row[] {
  const kind = kindOf(subject);
  const topics = byTopic(pages);
  const inRoadmap = [...(roadmap?.topics ?? [])].sort((a, b) => a.order - b.order);
  const named = new Set(inRoadmap.map((topic) => topic.name));
  const basics = topics.filter((topic) => topic.id === "");
  const others = topics.filter((topic) => topic.id !== "" && !named.has(topic.id));
  const pageRow = (topic: (typeof topics)[number]) => ({
    key: topic.id,
    // A lesson is called by its overview's title; a topic by its name.
    name: kind === "Lesson" && topic.overview ? topic.overview.title : topicName(topic.id),
    to: lessonPath((topic.overview ?? topic.pages[0]).slug),
    problems: null,
  });
  const rows = [
    ...basics.map(pageRow),
    ...inRoadmap.map((topic) => {
      const listed = topics.find((one) => one.id === topic.name);
      const first = listed?.overview ?? listed?.pages[0];
      return {
        key: topic.name,
        name: kind === "Lesson" && listed?.overview ? listed.overview.title : topic.name,
        to: first
          ? lessonPath(first.slug)
          : learnPath({
              subject: subject.id,
              view: "roadmap",
              roadmap: roadmap?.id,
              topic: topic.name,
            }),
        problems: kind === "Topic" ? { solved: topic.solved, total: topic.total } : null,
      };
    }),
    ...others.map(pageRow),
  ];
  return rows.map((row, at) => ({ ...row, kind, number: String(at + 1).padStart(2, "0") }));
}
