import { useCallback, useEffect, useRef, useState } from "react";
import type { Api } from "../../api/client";
import { fetchSet, moved, moveInList, type ProblemSet } from "./sets";

interface Read {
  readonly id: string;
  readonly set?: ProblemSet;
  readonly failure?: Error;
}

/**
 * The picked set, and moving its problems. A move shows at once; the set is then read again, so
 * what is shown after a refused one is what the server has.
 */
export function useSet(api: Api, id: string) {
  const [read, setRead] = useState<Read>({ id: "" });
  const [error, setError] = useState<string>();
  /** Counts the reads: only the newest one's answer is shown. */
  const latest = useRef(0);

  const reload = useCallback(() => {
    latest.current += 1;
    const mine = latest.current;
    if (!id) return;
    const show = (next: Read) => {
      if (mine === latest.current) setRead(next);
    };
    fetchSet(api, id).then(
      (set) => show({ id, set }),
      (failure: unknown) =>
        show({ id, failure: failure instanceof Error ? failure : new Error(String(failure)) }),
    );
  }, [api, id]);

  useEffect(() => {
    setError(undefined);
    reload();
  }, [reload]);

  const move = useCallback(
    (slug: string, position: number) => {
      setError(undefined);
      setRead((before) =>
        before.set ? { id: before.id, set: moved(before.set, slug, position) } : before,
      );
      moveInList(api, id, slug, position).catch((failure: unknown) => {
        const why = failure instanceof Error ? failure.message : String(failure);
        setError(`Could not move the problem: ${why}`);
      });
      reload();
    },
    [api, id, reload],
  );

  // Another set's answer is no answer for this one.
  const current: Read = read.id === id ? read : { id };
  return { set: current.set, failure: current.failure, error, reload, move };
}
