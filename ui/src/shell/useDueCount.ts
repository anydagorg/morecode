/*
 * The sidebar's due badge (docs/architecture/ui.md, "The sidebar"): how many rows today's queue
 * has, a deck with cards due counted once (S12), and what is due in each section for its folded
 * label.
 */
import { useEffect, useState } from "react";
import type { Api } from "../api/client";
import { unwrap } from "../api/client";

/** What is due today: the badge's rows, the problems among them, and the decks by subject. */
export interface DueCount {
  /** The queue's rows: the Review badge. */
  readonly rows: number;
  /** The problems due: Algorithms' folded label ("3 due"). */
  readonly problems: number;
  /** The decks with cards due, by subject: a folded label of a subject with cards ("2 decks due"). */
  readonly decks: Readonly<Record<string, number>>;
}

const NONE: DueCount = { rows: 0, problems: 0, decks: {} };

/**
 * What is due today, read again each time `when` changes (a move to another screen), as no event
 * announces a solve, a review or a card answered; nothing until it is known, and when a read fails.
 */
export function useDueCount(api: Api, when: unknown): DueCount {
  const [due, setDue] = useState(NONE);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `when` asks for the read again.
  useEffect(() => {
    const controller = new AbortController();
    api.client
      .GET("/api/reviews", { signal: controller.signal })
      .then(unwrap)
      .then(
        (reviews) => {
          if (controller.signal.aborted) return;
          const decks: Record<string, number> = {};
          for (const row of reviews.queue) {
            if (row.kind === "deck") decks[row.subject] = (decks[row.subject] ?? 0) + 1;
          }
          setDue({ rows: reviews.due, problems: reviews.today.length, decks });
        },
        () => {},
      );
    return () => controller.abort();
  }, [api, when]);
  return due;
}
