import type { Text } from "@codemirror/state";
import { Check, CloudUpload, ListPlus, Play, RotateCcw, Star, WandSparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { type Schemas, unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import { type Review, reviewing } from "../../reviews";
import { SandboxNotice } from "../../shell/SandboxNotice";
import { useSolveTimer } from "../../shell/SolveTimer";
import { listenKeys } from "../../shell/shortcuts";
import { ListsPopover } from "../problems/ListsPopover";
import { useStars } from "../problems/useStars";
import { nodeClassesFor } from "./autocomplete";
import { CodeEditor, type EditorHandle } from "./CodeEditor";
import { Console, type ConsoleView } from "./Console";
import { customCases } from "./customCases";
import { toDiagnostics } from "./diagnostics";
import { draftSaver } from "./drafts";
import { placeOf } from "./place";
import { ResizeHandle } from "./ResizeHandle";
import { RestoreBar, type RestoreRequest } from "./RestoreBar";
import { ReviewBar } from "./ReviewBar";
import { busy, type RunKind, runSession, type Solve } from "./runs";
import type { ProblemSetNav } from "./setNavigation";
import { Timer, TimerNotice } from "./Timer";

type Problem = Schemas["ProblemDetail"];

/** The Accepted Submits that have stopped the timer. */
const stopped = new WeakSet<Solve>();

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

/** "Save to a problem set" in the header: the button and its popover. */
function Lists({ slug, title }: { slug: string; title: string }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  return (
    <>
      <button
        type="button"
        className="mc-button mc-ws-save-set"
        aria-label="Save to a problem set"
        title="Save to a problem set"
        aria-haspopup="dialog"
        aria-expanded={anchor !== null}
        onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
      >
        <ListPlus aria-hidden="true" />
        Save
      </button>
      {anchor && <ListsPopover slug={slug} title={title} anchor={anchor} onClose={close} />}
    </>
  );
}

/** The workspace's header, the editor under it and the console under that, with its handle. */
export function CodePane({
  problem,
  code,
  restore,
  onHint,
  nav,
  onNavigate,
  onAccepted,
  review,
}: {
  problem: Problem;
  code: string;
  restore?: RestoreRequest;
  onHint: () => void;
  nav?: ProblemSetNav | null;
  onNavigate?: (slug: string) => void;
  onAccepted?: () => void;
  /** Its review when it was opened. */
  review?: Review | null;
}) {
  // As it was when the problem was opened: a review solved on the way is still this one.
  const [inReview] = useState(() => reviewing(review));
  const api = useApi();
  const timer = useSolveTimer();
  const editor = useRef<EditorHandle>(null);
  const place = placeOf(api, problem.slug);
  const saver = draftSaver(api, problem.slug);
  const save = useSyncExternalStore(saver.subscribe, saver.snapshot);
  const { stars, toggle, error: starError } = useStars(api);
  const starred = stars.get(problem.slug) ?? problem.starred;
  const { lint, error: lintError } = useLint();
  const [formatError, setFormatError] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  /** The restored code's bar: the code before the restore and when the restored code is from. */
  const [restored, setRestored] = useState<{ before: string; from: number; at: number } | null>(
    null,
  );
  const handledRestore = useRef(0);
  const session = runSession(api, problem.slug);
  const run = useSyncExternalStore(session.subscribe, session.snapshot);
  const running = busy(run);
  // A run that is under way, or has answered, is shown when the problem is opened again.
  const [view, setView] = useState<ConsoleView | null>(() => (run ? "result" : null));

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
    saver.reset(problem.starter);
  };

  // An old submission's code was asked back: replace the editor's code at once, as the draft.
  useEffect(() => {
    if (!restore || restore.at === handledRestore.current) return;
    const before = editor.current?.code();
    if (before === undefined) return;
    handledRestore.current = restore.at;
    // The draft it replaces is kept by the server first, if it was never run.
    saver.restore(restore.code);
    editor.current?.replace(restore.code);
    setRestored({ before, from: restore.createdAt, at: restore.at });
  }, [restore, saver]);

  const undoRestore = () => {
    if (!restored) return;
    editor.current?.replace(restored.before);
    setRestored(null);
    editor.current?.focus();
  };

  const closeRestore = () => {
    setRestored(null);
    editor.current?.focus();
  };

  const start = useCallback(
    (kind: RunKind) => {
      const code = editor.current?.code();
      if (code === undefined) return;
      setView("result");
      // What the timer says at the press, not when the judge answers.
      void session.start(kind, code, kind === "submit" ? timer.submitSeconds() : undefined);
    },
    [session, timer],
  );

  // An Accepted Submit stops the timer at the time it was pressed, even if the judge took longer.
  // Once: its result is still here after a visit to the Wiki, when a new timer may be held.
  const accepted =
    run?.phase === "finished" && run.kind === "submit" && run.finished?.verdict === "accepted";
  const solve = run?.solve;
  useEffect(() => {
    if (!accepted || !solve || stopped.has(solve)) return;
    stopped.add(solve);
    timer.accept(problem.slug, solve.seconds);
  }, [accepted, problem.slug, solve, timer]);

  // The set's progress changed with the accepted Submit: read it again so the count is true.
  useEffect(() => {
    if (accepted) onAccepted?.();
  }, [accepted, onAccepted]);

  // Ctrl/Cmd+Enter runs, with Shift it submits. Caught before the editor, which would add a line.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key !== "Enter") return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) start(event.shiftKey ? "submit" : "run");
    };
    return listenKeys(onKey, { capture: true });
  }, [start]);

  useEffect(() => void customCases(api, problem.slug).load(), [api, problem.slug]);

  // The save shortcut formats, wherever the focus is.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      if (!event.repeat) void format();
    };
    return listenKeys(onKey);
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
      <div className="mc-ws-bar">
        <button
          type="button"
          className="mc-button mc-ws-star"
          aria-pressed={starred}
          aria-label={`Star ${problem.title}`}
          onClick={() => toggle({ ...problem, starred })}
        >
          <Star aria-hidden="true" />
          <span className="mc-ws-star-word">Star</span>
        </button>
        <Lists slug={problem.slug} title={problem.title} />
        <span
          className={`mc-ws-save mc-ws-save-${save.status}`}
          role="status"
          title={save.status === "saved" ? "Code saved" : undefined}
        >
          {save.status === "saved" && (
            <>
              <Check aria-hidden="true" />
              <span className="mc-sr-only">Code saved</span>
            </>
          )}
          {save.status === "saving" && "Saving…"}
          {save.status === "failed" && `Not saved: ${save.error}`}
        </span>
        {save.status === "failed" && (
          <button type="button" className="mc-button" onClick={() => void saver.flush()}>
            Retry now
          </button>
        )}
        <span className="mc-ws-gap" />
        <Timer />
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
        <button
          type="button"
          className="mc-button"
          disabled={running}
          aria-keyshortcuts="Control+Enter Meta+Enter"
          title="Run the examples and your test cases (Ctrl+Enter)"
          onClick={() => start("run")}
        >
          <Play aria-hidden="true" />
          Run
        </button>
        <button
          type="button"
          className="mc-button mc-ws-submit"
          disabled={running}
          aria-keyshortcuts="Control+Shift+Enter Meta+Shift+Enter"
          title="Submit against every case (Ctrl+Shift+Enter)"
          onClick={() => start("submit")}
        >
          <CloudUpload aria-hidden="true" />
          Submit
        </button>
      </div>
      <TimerNotice />
      <SandboxNotice />
      {inReview && review && <ReviewBar review={review} />}
      {restored && (
        <RestoreBar
          key={restored.at}
          from={restored.from}
          onUndo={undoRestore}
          onClose={closeRestore}
        />
      )}
      {error && (
        <p className="mc-ws-error" role="alert">
          {error}
        </p>
      )}
      <CodeEditor
        ref={editor}
        initialCode={code}
        onChange={onChange}
        lint={lint}
        globals={nodeClassesFor(problem)}
        place={place.editor}
        onPlace={(next) => {
          place.editor = next;
        }}
      />
      <ResizeHandle
        pane="below"
        label="Resize the console"
        variable="--ws-console"
        initial={50}
        storageKey="morecode.workspace.console"
        hidden={view === null}
      />
      <Console
        problem={problem}
        session={session}
        view={view}
        onView={setView}
        onRetry={() => start(run?.kind ?? "run")}
        onHint={onHint}
        setProgress={nav?.progress ?? null}
        onNavigate={onNavigate}
        inReview={inReview}
      />
    </section>
  );
}
