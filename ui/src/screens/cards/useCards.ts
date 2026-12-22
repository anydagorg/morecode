import { useCallback } from "react";
import type { SubjectId } from "../../addresses";
import { unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import { useLoad } from "../../shell/useLoad";
import { readPath } from "../learn/path";
import { decksOf, type TopicRow, topicRows, totalsOf } from "./cards";

/** What Cards & quizzes shows of a subject: its rows, and what they add up to. */
export interface CardsData {
  /** Whether the subject has a learning path at all. */
  path: boolean;
  rows: readonly TopicRow[];
  totals: ReturnType<typeof totalsOf>;
}

/** Reads a subject's decks and quizzes: its path, `GET /api/decks` and `GET /api/quizzes`. */
export function useCards(subject: SubjectId) {
  const api = useApi();
  const load = useCallback(
    async (signal: AbortSignal): Promise<CardsData> => {
      const params = { query: { subject } };
      const [path, decks, quizzes] = await Promise.all([
        readPath(api, signal, subject),
        api.client.GET("/api/decks", { params, signal }).then((answer) => unwrap(answer)),
        api.client.GET("/api/quizzes", { params, signal }).then((answer) => unwrap(answer)),
      ]);
      return {
        path: path.topics.length > 0,
        rows: topicRows(path, decks, quizzes),
        totals: totalsOf(decksOf(path), quizzes),
      };
    },
    [api, subject],
  );
  return useLoad(load);
}
