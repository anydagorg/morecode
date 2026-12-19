import { useCallback } from "react";
import type { SubjectId } from "../../addresses";
import type { Schemas } from "../../api/client";
import { unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import { useLoad } from "../../shell/useLoad";

/**
 * A topic's deck (`GET /api/decks/{subject}/{topic}`), for a lesson's Practice part (P5): its parts
 * and their counts. Undefined while it loads or when it cannot be read: the lesson is there to read
 * all the same.
 */
export function useDeck(subject: SubjectId, topic: string): Schemas["DeckState"] | undefined {
  const api = useApi();
  const load = useCallback(
    async (signal: AbortSignal) =>
      unwrap(
        await api.client.GET("/api/decks/{subject}/{topic}", {
          params: { path: { subject, topic } },
          signal,
        }),
      ).deck,
    [api, subject, topic],
  );
  const result = useLoad(load);
  return result.status === "ready" ? result.data : undefined;
}
