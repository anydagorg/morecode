import { useCallback, useEffect, useState } from "react";

export type Load<T> =
  | { readonly status: "loading" }
  | { readonly status: "error"; readonly error: Error }
  | { readonly status: "ready"; readonly data: T };

/**
 * Runs `load` and tracks it. Wrap `load` in `useCallback`: a new function loads again, and an
 * answer to an old one is dropped.
 */
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [result, setResult] = useState<{ of: typeof load; state: Load<T> }>();
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` re-runs the same load.
  useEffect(() => {
    const controller = new AbortController();
    const settle = (state: Load<T>) => {
      if (!controller.signal.aborted) setResult({ of: load, state });
    };
    load(controller.signal).then(
      (data) => settle({ status: "ready", data }),
      (error: unknown) =>
        settle({
          status: "error",
          error: error instanceof Error ? error : new Error(String(error)),
        }),
    );
    return () => controller.abort();
  }, [load, attempt]);

  const reload = useCallback(() => {
    setResult(undefined);
    setAttempt((n) => n + 1);
  }, []);
  const state: Load<T> = result?.of === load ? result.state : { status: "loading" };
  return { ...state, reload };
}
