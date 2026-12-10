import type { Text } from "@codemirror/state";
import { RotateCcw, Star, WandSparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { type Schemas, unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import { useStars } from "../problems/useStars";
import { CodeEditor, type EditorHandle } from "./CodeEditor";
import { toDiagnostics } from "./diagnostics";
import { draftSaver } from "./drafts";
import { Timer } from "./Timer";

type Problem = Schemas["ProblemDetail"];

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Ruff on the code. Without an answer there is nothing to mark, and the next edit asks again. */
function useLint() {
  const api = useApi();
  const [error, setError] = useState<string>();
  const lint = useCallback(
    async (code: string, doc: Text) => {
      try {
        const result = unwrap(await api.client.POST("/api/lint", { body: { code } }));
        setError(undefined);
        return toDiagnostics(result.diagnostics, doc);
      } catch (failure) {
        setError(`Lint is not available: ${reason(failure)}`);
        return [];
      }
    },
    [api],
  );
  return { lint, error };
}

/** The workspace's header and the editor under it. */
export function CodePane({ problem, code }: { problem: Problem; code: string }) {
  const api = useApi();
  const editor = useRef<EditorHandle>(null);
  const saver = draftSaver(api, problem.slug);
  const save = useSyncExternalStore(saver.subscribe, saver.snapshot);
  const { stars, toggle, error: starError } = useStars(api);
  const starred = stars.get(problem.slug) ?? problem.starred;
  const { lint, error: lintError } = useLint();
  const [formatError, setFormatError] = useState<string>();
  const [confirming, setConfirming] = useState(false);

  const onChange = useCallback(
    (next: string) => {
      setFormatError(undefined);
      saver.edit(next);
    },
    [saver],
  );

  const format = useCallback(async () => {
    const before = editor.current?.code();
    if (before === undefined) return;
    setFormatError(undefined);
    try {
      const formatted = unwrap(await api.client.POST("/api/format", { body: { code: before } }));
      // Typed since: formatting what was there before would take that away.
      if (editor.current?.code() === before) editor.current.replace(formatted.code);
    } catch (failure) {
      setFormatError(`Could not format: ${reason(failure)}`);
    }
    await saver.flush();
  }, [api, saver]);

  const reset = () => {
    setConfirming(false);
    setFormatError(undefined);
    editor.current?.replace(problem.starter, true);
    saver.reset();
  };

  // The save shortcut formats, wherever the focus is.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      if (!event.repeat) void format();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [format]);

  // What is waiting goes as soon as the window is left, and when the problem is.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") void saver.flush();
    };
    const onPageHide = () => void saver.flush(true);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      void saver.flush();
    };
  }, [saver]);

  // A save that succeeds after failing says the server is back: ask it again about the code.
  const failed = useRef(false);
  useEffect(() => {
    if (save.status === "saved" && failed.current) editor.current?.lint();
    if (save.status !== "saving") failed.current = save.status === "failed";
  }, [save.status]);

  const error = starError ?? formatError ?? lintError;

  return (
    <section className="mc-ws-right" aria-label="Solution">
      {/* #21 adds Run and Submit at the end of this bar, and its console under the editor. */}
      <div className="mc-ws-bar">
        <button
          type="button"
          className="mc-button mc-ws-star"
          aria-pressed={starred}
          aria-label={`Star ${problem.title}`}
          onClick={() => toggle({ ...problem, starred })}
        >
          <Star aria-hidden="true" />
          Star
        </button>
        <span className={`mc-ws-save mc-ws-save-${save.status}`} role="status">
          {save.status === "saved" && "Saved"}
          {save.status === "saving" && "Saving…"}
          {save.status === "failed" && `Not saved: ${save.error}`}
        </span>
        {save.status === "failed" && (
          <button type="button" className="mc-button" onClick={() => void saver.flush()}>
            Retry now
          </button>
        )}
        <span className="mc-ws-gap" />
        <Timer slug={problem.slug} />
        {confirming ? (
          <>
            <span>Replace your code with the starter code?</span>
            <button type="button" className="mc-button mc-ws-danger" onClick={reset}>
              Reset code
            </button>
            <button type="button" className="mc-button" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button type="button" className="mc-button" onClick={() => setConfirming(true)}>
            <RotateCcw aria-hidden="true" />
            Reset
          </button>
        )}
        <button
          type="button"
          className="mc-button"
          aria-keyshortcuts="Control+S Meta+S"
          title="Format (Ctrl+S)"
          onClick={() => void format()}
        >
          <WandSparkles aria-hidden="true" />
          Format
        </button>
      </div>
      {error && (
        <p className="mc-ws-error" role="alert">
          {error}
        </p>
      )}
      <CodeEditor ref={editor} initialCode={code} onChange={onChange} lint={lint} />
    </section>
  );
}
