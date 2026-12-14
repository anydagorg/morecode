import { useCallback, useRef, useState } from "react";
import { type Api, type Schemas, unwrap } from "../../api/client";

type Problem = Pick<Schemas["ProblemSummary"], "slug" | "title" | "starred">;

/**
 * Stars show at once and are saved behind. The requests for one problem go one after the other, so
 * the last click is the one the server keeps; if it is refused, the star goes back to what the
 * server last confirmed.
 */
export function useStars(api: Api) {
  const [stars, setStars] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [error, setError] = useState<string>();
  const confirmed = useRef(new Map<string, boolean>());
  const sending = useRef(new Map<string, Promise<void>>());

  const toggle = useCallback(
    ({ slug, title, starred }: Problem) => {
      const next = !starred;
      const show = (value: boolean) => setStars((before) => new Map(before).set(slug, value));
      if (!confirmed.current.has(slug)) confirmed.current.set(slug, starred);
      show(next);
      setError(undefined);

      const send = async () => {
        const options = { params: { path: { slug } } };
        unwrap(
          next
            ? await api.client.PUT("/api/stars/{slug}", options)
            : await api.client.DELETE("/api/stars/{slug}", options),
        );
      };
      const request: Promise<void> = (sending.current.get(slug) ?? Promise.resolve())
        .then(send)
        .then(
          () => {
            confirmed.current.set(slug, next);
          },
          (reason: unknown) => {
            if (sending.current.get(slug) !== request) return;
            show(confirmed.current.get(slug) ?? starred);
            const why = reason instanceof Error ? reason.message : String(reason);
            setError(`Could not ${next ? "star" : "unstar"} ${title}: ${why}`);
          },
        );
      sending.current.set(slug, request);
    },
    [api],
  );

  return { stars, toggle, error };
}
