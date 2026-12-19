import { useCallback } from "react";
import type { SubjectId } from "../../addresses";
import { unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import { useLoad } from "../../shell/useLoad";
import type { Quiz } from "./cards";

/**
 * The quizzes on a topic (`GET /api/quizzes?subject=&topic=`), for a lesson's Practice section. None
 * while they load or when they cannot be read: the lesson is there to read all the same.
 */
export function useTopicQuizzes(subject: SubjectId, topic: string): readonly Quiz[] {
  const api = useApi();
  const load = useCallback(
    async (signal: AbortSignal) =>
      unwrap(
        await api.client.GET("/api/quizzes", { params: { query: { subject, topic } }, signal }),
      ),
    [api, subject, topic],
  );
  const result = useLoad(load);
  return result.status === "ready" ? result.data : [];
}
