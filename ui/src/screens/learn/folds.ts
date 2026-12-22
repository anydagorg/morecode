/*
 * Which topics of Learn fold open into their parts, and what Learn says then (C6;
 * docs/architecture/ui.md, "Learn"). The server decides every state; nothing here counts one.
 */
import { useCallback } from "react";
import type { SubjectId } from "../../addresses";
import { type Schemas, unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import { useLoad } from "../../shell/useLoad";
import type { DeckPart, Quiz } from "../cards/cards";
import { type Part, type Path, readPath, type Topic } from "./path";

/** A lesson part as a row of Learn: its page, and its cards when it has some. */
export interface PartRow {
  part: Part;
  cards: DeckPart | undefined;
}

/**
 * A topic's parts, when it folds open into them: two parts or more have cards or a quiz of their
 * own, as a deck's do (P5). Null for a topic that stays one row.
 */
export function foldsInto(
  topic: Pick<Topic, "slug" | "lesson">,
  decks: readonly Pick<Schemas["DeckState"], "topic" | "parts">[],
  quizzes: readonly Pick<Quiz, "part">[],
): PartRow[] | null {
  const deck = decks.find((one) => one.topic === topic.slug);
  const rows = topic.lesson.parts.map((part) => ({
    part,
    cards: deck?.parts.find((one) => one.slug === part.slug && one.cards > 0),
  }));
  const practised = rows.filter(
    ({ part, cards }) => cards || quizzes.some((quiz) => quiz.part === part.slug),
  );
  return practised.length >= 2 ? rows : null;
}

/**
 * Where Continue is in the current topic: on its next unread part while it is open, else (null) on
 * its own row, which is also where it stays when every part is read and only cards are left.
 */
export const continueIn = (parts: readonly PartRow[] | null, open: boolean): string | null =>
  (open && parts?.find(({ part }) => !part.read)?.part.slug) || null;

/** The parts of every lesson of the path, and how many are read: what the counter says. */
export function partsRead(topics: readonly Pick<Topic, "lesson">[]) {
  const parts = topics.flatMap((topic) => topic.lesson.parts);
  return { read: parts.filter((part) => part.read).length, total: parts.length };
}

/** Whether a group's label only says its one topic's name again. */
export const repeatsTopic = (group: string | null, topics: readonly Pick<Topic, "name">[]) =>
  topics.length === 1 && topics[0]?.name === group;

export interface LearnData {
  path: Path;
  /** The topics that fold open, by slug, with their parts. */
  folds: ReadonlyMap<string, PartRow[]>;
}

/** What Learn draws: the subject's path, with the cards and quizzes of its parts. */
export function useLearn(subject: SubjectId) {
  const api = useApi();
  const load = useCallback(
    async (signal: AbortSignal): Promise<LearnData> => {
      const params = { query: { subject } };
      const [path, decks, quizzes] = await Promise.all([
        readPath(api, signal, subject),
        api.client.GET("/api/decks", { params, signal }).then((answer) => unwrap(answer)),
        api.client.GET("/api/quizzes", { params, signal }).then((answer) => unwrap(answer)),
      ]);
      const folds = new Map<string, PartRow[]>();
      for (const topic of path.topics) {
        const parts = foldsInto(topic, decks, quizzes);
        if (parts) folds.set(topic.slug, parts);
      }
      return { path, folds };
    },
    [api, subject],
  );
  return useLoad(load);
}
