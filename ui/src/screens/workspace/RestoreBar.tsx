import { CircleCheck, Undo2, X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { formatRestored } from "./format";
import "./RestoreBar.css";

/** A request to put a submission's code back in the editor. */
export interface RestoreRequest {
  readonly code: string;
  /** When the submission was made. */
  readonly createdAt: number;
  /** Rises with each request, so restoring the same code again is a new one. */
  readonly at: number;
}

/** Where the code is under the problem (workspace.css). */
const STACKED = "(max-width: 759px)";

/**
 * The bar over the editor after an old submission's code was put back: the date it is from, Undo
 * (one step in the editor's history, back to the code before the restore) and Close.
 */
export function RestoreBar({
  from,
  onUndo,
  onClose,
}: {
  from: number;
  onUndo: () => void;
  onClose: () => void;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const undo = useRef<HTMLButtonElement>(null);
  const textId = useId();

  useEffect(() => {
    // The button that restored the code is off now, so the keyboard lands on Undo.
    undo.current?.focus({ preventScroll: true });
    // Under 760 px the code is under the problem, so the bar is brought into view.
    if (window.matchMedia?.(STACKED).matches) {
      bar.current?.scrollIntoView?.({ block: "start" });
    }
  }, []);

  return (
    <div className="mc-restore" role="status" ref={bar}>
      <CircleCheck className="lucide" aria-hidden="true" />
      <span className="mc-restore-text" id={textId}>
        Your code from {formatRestored(from)} is back.
      </span>
      {/* Described by the sentence: a region that appears with its text in it may not be read out. */}
      <button
        type="button"
        className="mc-button mc-restore-undo"
        aria-describedby={textId}
        ref={undo}
        onClick={onUndo}
      >
        <Undo2 aria-hidden="true" />
        Undo
      </button>
      <button
        type="button"
        className="mc-restore-close"
        aria-label="Close"
        title="Close"
        onClick={onClose}
      >
        <X aria-hidden="true" />
      </button>
    </div>
  );
}
