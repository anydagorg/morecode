/*
 * What a tab of a subject's page says beside its name (C9): how many problems there are ("152"), or
 * how many cards are due ("15 due"), and nothing for Learn.
 */
import { useEffect, useState } from "react";
import type { SubjectId } from "../../addresses";
import { unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import { type PlaceId, placesOf } from "../../shell/places";
import { useSubjects } from "../../shell/subjects";

/**
 * The count of each place; null for one that has none, for no card due, and until it is known. The
 * cards due are read again each time `when` changes: a session on another screen answers some.
 */
export function useTabCount(subject: SubjectId, when: unknown): (place: PlaceId) => string | null {
  const api = useApi();
  const problems = useSubjects().find((one) => one.id === subject)?.problems ?? 0;
  const [due, setDue] = useState(0);
  const hasCards = placesOf(subject).some((place) => place.id === "cards");
  // biome-ignore lint/correctness/useExhaustiveDependencies: `when` asks for the read again.
  useEffect(() => {
    if (!hasCards) return;
    const controller = new AbortController();
    api.client
      .GET("/api/decks", { params: { query: { subject } }, signal: controller.signal })
      .then(unwrap)
      .then(
        (decks) => {
          if (!controller.signal.aborted) setDue(decks.reduce((sum, deck) => sum + deck.due, 0));
        },
        () => {},
      );
    return () => controller.abort();
  }, [api, subject, hasCards, when]);
  return (place) => {
    if (place === "problems" && problems > 0) return `${problems}`;
    return place === "cards" && due > 0 ? `${due} due` : null;
  };
}
