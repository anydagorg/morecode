import { useCallback, useEffect, useRef, useState } from "react";
import type { Api } from "../../api/client";
import { fetchSet, type ProblemSet } from "./sets";

interface Read {
  readonly id: string;
  readonly set?: ProblemSet;
  readonly failure?: Error;
}

/** The picked set, read from the server. */
export function useSet(api: Api, id: string) {
  const [read, setRead] = useState<Read>({ id: "" });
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
    reload();
  }, [reload]);

  // Another set's answer is no answer for this one.
  const current: Read = read.id === id ? read : { id };
  return { set: current.set, failure: current.failure, reload };
}
