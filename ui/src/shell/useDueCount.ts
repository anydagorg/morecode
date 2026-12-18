/*
 * The sidebar's due badge (docs/architecture/ui.md, "The sidebar"): how many reviews are due today.
 */
import { useEffect, useState } from "react";
import type { Api } from "../api/client";
import { unwrap } from "../api/client";

/**
 * How many reviews are due today, read again each time `when` changes (a move to another screen),
 * as no event announces a solve or a review; `0` until it is known, and when a read fails.
 */
export function useDueCount(api: Api, when: unknown): number {
  const [due, setDue] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `when` asks for the read again.
  useEffect(() => {
    const controller = new AbortController();
    api.client
      .GET("/api/reviews", { signal: controller.signal })
      .then(unwrap)
      .then(
        (reviews) => {
          if (!controller.signal.aborted) setDue(reviews.today.length);
        },
        () => {},
      );
    return () => controller.abort();
  }, [api, when]);
  return due;
}
